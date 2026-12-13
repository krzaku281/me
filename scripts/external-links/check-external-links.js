import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { isCertificateError } from './external-link-errors.js';

const SITE_URL = new URL('https://krzaku281.github.io/me/');
const CONCURRENCY = 8;
const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 15_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; krzaku281-me-link-checker)';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isWarsawRunHour() {
	return (
		new Intl.DateTimeFormat('en-GB', {
			timeZone: 'Europe/Warsaw',
			hour: '2-digit',
			hourCycle: 'h23'
		}).format(new Date()) === '04'
	);
}

async function fetchWithRetry(url, method = 'GET', { fetchImpl = fetch, delayImpl = delay } = {}) {
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		try {
			const response = await fetchImpl(url, {
				method,
				redirect: 'follow',
				signal: AbortSignal.timeout(TIMEOUT_MS),
				headers: { 'user-agent': USER_AGENT }
			});
			if (response.status !== 429 && response.status < 500) return response;
			await response.body?.cancel();
			if (attempt === MAX_ATTEMPTS) return response;
		} catch (error) {
			if (attempt === MAX_ATTEMPTS) {
				const message = error instanceof Error ? error.message : String(error);
				const reason =
					error instanceof Error && error.cause instanceof Error
						? `${message}: ${error.cause.message}`
						: message;
				throw new Error(`${method} ${url}: ${reason}`, { cause: error });
			}
		}
		await delayImpl(attempt * 1000);
	}

	throw new Error(`Unable to fetch ${url}`);
}

async function getText(url, options) {
	const response = await fetchWithRetry(url, 'GET', options);
	if (!response.ok) {
		await response.body?.cancel();
		throw new Error(`${url}: HTTP ${response.status}`);
	}
	return response.text();
}

function decodeHtml(value) {
	return value.replace(/&(amp|quot|#39|apos|lt|gt);/g, (entity) => {
		const entities = {
			'&amp;': '&',
			'&quot;': '"',
			'&#39;': "'",
			'&apos;': "'",
			'&lt;': '<',
			'&gt;': '>'
		};
		return entities[entity];
	});
}

function linksFrom(html, pageUrl, problems) {
	const links = [];

	for (const [, attributes] of html.matchAll(/<a\b([^>]*)>/gi)) {
		const match = attributes.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
		const rawHref = match?.[1] ?? match?.[2] ?? match?.[3];
		if (!rawHref) continue;

		try {
			const url = new URL(decodeHtml(rawHref), pageUrl);
			if (!['http:', 'https:'].includes(url.protocol) || url.origin === SITE_URL.origin) continue;
			url.hash = '';
			links.push(url.href);
		} catch {
			problems.push(`Invalid link on ${pageUrl}: ${rawHref}`);
		}
	}

	return links;
}

async function mapConcurrent(items, fn) {
	let next = 0;
	await Promise.all(
		Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
			while (next < items.length) {
				const index = next++;
				await fn(items[index]);
			}
		})
	);
}

async function checkLink(url, options) {
	let response = await fetchWithRetry(url, 'HEAD', options);
	if ([403, 405, 501].includes(response.status)) {
		await response.body?.cancel();
		response = await fetchWithRetry(url, 'GET', options);
	}
	const status = response.status;
	await response.body?.cancel();
	return status;
}

export async function runExternalLinkCheck({
	env = process.env,
	fetchImpl = fetch,
	delayImpl = delay,
	appendSummary = appendFileSync,
	log = console.log,
	isWithinSchedule = isWarsawRunHour
} = {}) {
	if (env.GITHUB_EVENT_NAME === 'schedule' && !isWithinSchedule()) {
		log('Skipping the UTC schedule slot outside 04:00-04:59 Europe/Warsaw.');
		return { skipped: true, errors: [], warnings: [], results: [], pages: 0, externalLinks: 0 };
	}

	const errors = [];
	const warnings = [];
	const sitemapUrl = new URL('sitemap.xml', SITE_URL);
	const options = { fetchImpl, delayImpl };
	const sitemap = await getText(sitemapUrl, options);
	const pages = [...sitemap.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map(([, loc]) =>
		decodeHtml(loc.trim())
	);
	if (pages.length === 0) throw new Error(`No page URLs found in ${sitemapUrl}`);

	const externalLinks = new Set();
	await mapConcurrent(pages, async (page) => {
		try {
			const url = new URL(page);
			if (url.origin !== SITE_URL.origin || !url.pathname.startsWith(SITE_URL.pathname)) {
				errors.push(`Unexpected sitemap URL: ${page}`);
				return;
			}
			const html = await getText(url, options);
			for (const link of linksFrom(html, url, errors)) externalLinks.add(link);
		} catch (error) {
			errors.push(`Page check failed: ${error instanceof Error ? error.message : error}`);
		}
	});

	const results = [];
	await mapConcurrent([...externalLinks], async (url) => {
		try {
			const status = await checkLink(url, options);
			results.push({ url, status });
			if (status >= 400) errors.push(`External link returned HTTP ${status}: ${url}`);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			if (isCertificateError(error)) warnings.push(message);
			else errors.push(message);
		}
	});

	const lines = [
		'## External link check',
		'',
		`Checked ${pages.length} published pages and ${externalLinks.size} unique external links.`,
		...(results.length
			? [
					'',
					'| Status | URL |',
					'| --- | --- |',
					...results.map(({ url, status }) => `| ${status} | ${url} |`)
				]
			: [])
	];
	if (warnings.length) lines.push('', '### Warnings', ...warnings.map((warning) => `- ${warning}`));
	if (errors.length) lines.push('', '### Errors', ...errors.map((error) => `- ${error}`));
	if (warnings.length === 0 && errors.length === 0) lines.push('', 'No problems found.');

	const report = `${lines.join('\n')}\n`;
	log(report);
	if (env.GITHUB_STEP_SUMMARY) appendSummary(env.GITHUB_STEP_SUMMARY, report);
	if (env.GITHUB_ACTIONS === 'true') {
		for (const warning of warnings) {
			const message = warning
				.replaceAll('%', '%25')
				.replaceAll('\r', '%0D')
				.replaceAll('\n', '%0A');
			log(`::warning title=External link TLS certificate::${message}`);
		}
	}
	return {
		skipped: false,
		errors,
		warnings,
		results,
		pages: pages.length,
		externalLinks: externalLinks.size
	};
}

const isDirectExecution =
	process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectExecution) {
	const result = await runExternalLinkCheck();
	if (result.errors.length) process.exitCode = 1;
}
