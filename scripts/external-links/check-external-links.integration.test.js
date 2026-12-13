import { describe, expect, it, vi } from 'vitest';

import { runExternalLinkCheck } from './check-external-links.js';

const sitemapUrl = 'https://krzaku281.github.io/me/sitemap.xml';
const pageUrl = 'https://krzaku281.github.io/me/en/';

function response(status, text = '') {
	return {
		status,
		ok: status >= 200 && status < 300,
		text: async () => text,
		body: { cancel: vi.fn(async () => {}) }
	};
}

describe('runExternalLinkCheck', () => {
	it('skips scheduled runs outside the configured hour without fetching', async () => {
		const fetchImpl = vi.fn();
		const log = vi.fn();

		const result = await runExternalLinkCheck({
			env: { GITHUB_EVENT_NAME: 'schedule' },
			fetchImpl,
			isWithinSchedule: () => false,
			log
		});

		expect(result.skipped).toBe(true);
		expect(fetchImpl).not.toHaveBeenCalled();
		expect(log).toHaveBeenCalledWith(
			'Skipping the UTC schedule slot outside 04:00-04:59 Europe/Warsaw.'
		);
	});

	it('retries the sitemap, checks page links, and falls back from HEAD to GET', async () => {
		let sitemapAttempts = 0;
		const fetchImpl = vi.fn(async (url, { method }) => {
			const requestUrl = String(url);
			if (requestUrl === sitemapUrl) {
				sitemapAttempts += 1;
				return sitemapAttempts === 1
					? response(429)
					: response(200, `<urlset><url><loc>${pageUrl}</loc></url></urlset>`);
			}
			if (requestUrl === pageUrl) {
				return response(
					200,
					'<a href="https://external.test/path?a=1&amp;b=2#fragment">external</a>'
				);
			}
			if (method === 'HEAD') return response(405);
			return response(200);
		});
		const delayImpl = vi.fn(async () => {});
		const appendSummary = vi.fn();
		const log = vi.fn();

		const result = await runExternalLinkCheck({
			env: { GITHUB_STEP_SUMMARY: 'summary.md' },
			fetchImpl,
			delayImpl,
			appendSummary,
			log
		});

		expect(result.errors).toEqual([]);
		expect(result.pages).toBe(1);
		expect(result.externalLinks).toBe(1);
		expect(result.results).toEqual([{ url: 'https://external.test/path?a=1&b=2', status: 200 }]);
		expect(fetchImpl.mock.calls.map(([, options]) => options.method)).toEqual([
			'GET',
			'GET',
			'GET',
			'HEAD',
			'GET'
		]);
		expect(delayImpl).toHaveBeenCalledWith(1000);
		expect(appendSummary).toHaveBeenCalledWith(
			'summary.md',
			expect.stringContaining('Checked 1 published pages and 1 unique external links.')
		);
		expect(log).toHaveBeenCalledWith(expect.stringContaining('No problems found.'));
	});

	it('reports unexpected sitemap URLs and certificate failures as escaped GitHub warnings', async () => {
		const fetchImpl = vi.fn(async (url) => {
			const requestUrl = String(url);
			if (requestUrl === sitemapUrl) {
				return response(200, `<loc>${pageUrl}</loc><loc>https://unexpected.test/page</loc>`);
			}
			if (requestUrl === pageUrl) {
				return response(200, '<a href="https://external.test/">external</a>');
			}
			throw new TypeError('fetch failed\ncertificate issue %', {
				cause: Object.assign(new Error('expired'), { code: 'CERT_HAS_EXPIRED' })
			});
		});
		const log = vi.fn();

		const result = await runExternalLinkCheck({
			env: { GITHUB_ACTIONS: 'true' },
			fetchImpl,
			delayImpl: async () => {},
			log
		});

		expect(result.errors).toContain('Unexpected sitemap URL: https://unexpected.test/page');
		expect(result.warnings).toHaveLength(1);
		expect(log).toHaveBeenCalledWith(
			'::warning title=External link TLS certificate::HEAD https://external.test/: fetch failed%0Acertificate issue %25: expired'
		);
		expect(log).toHaveBeenCalledWith(expect.stringContaining('### Errors'));
	});

	it('reports HTTP failures after exhausting retries', async () => {
		const fetchImpl = vi.fn(async () => response(503));
		const delayImpl = vi.fn(async () => {});

		await expect(runExternalLinkCheck({ fetchImpl, delayImpl, log: vi.fn() })).rejects.toThrow(
			`${sitemapUrl}: HTTP 503`
		);
		expect(fetchImpl).toHaveBeenCalledTimes(3);
		expect(delayImpl.mock.calls.map(([milliseconds]) => milliseconds)).toEqual([1000, 2000]);
	});
});
