import { describe, expect, it, vi } from 'vitest';

import { runExternalLinkCheck } from '../check-external-links.js';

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
	it('uses the Warsaw clock to skip scheduled runs outside the configured hour', async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2024-01-01T00:00:00Z'));
		const fetchImpl = vi.fn();
		const log = vi.fn();

		try {
			const result = await runExternalLinkCheck({
				env: { GITHUB_EVENT_NAME: 'schedule' },
				fetchImpl,
				log
			});

			expect(result.skipped).toBe(true);
			expect(fetchImpl).not.toHaveBeenCalled();
		} finally {
			vi.useRealTimers();
		}
	});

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

	it('parses href variants, ignores local and non-HTTP links, and reports malformed URLs', async () => {
		const html = [
			`<a href='https://external.test/single'>single</a>`,
			'<a href=https://external.test/unquoted>unquoted</a>',
			'<a href="mailto:person@example.test">email</a>',
			'<a href="/local">local</a>',
			'<a>missing</a>',
			'<a href="">empty</a>',
			'<a href="http://[">invalid</a>'
		].join('');
		const fetchImpl = vi.fn(async (url) => {
			const requestUrl = String(url);
			if (requestUrl === sitemapUrl) {
				return response(200, `<loc>${pageUrl}</loc>`);
			}
			if (requestUrl === pageUrl) return response(200, html);
			if (requestUrl.endsWith('/single')) return response(404);
			return response(200);
		});

		const result = await runExternalLinkCheck({
			env: {},
			fetchImpl,
			delayImpl: async () => {},
			log: vi.fn()
		});

		expect(result.externalLinks).toBe(2);
		expect(result.results).toHaveLength(2);
		expect(result.errors).toContain('Invalid link on https://krzaku281.github.io/me/en/: http://[');
		expect(result.errors).toContain(
			'External link returned HTTP 404: https://external.test/single'
		);
	});

	it.each([
		[new Error('page failed'), 'Page check failed: page failed'],
		['page unavailable', 'Page check failed: page unavailable']
	])('records page failures (%s)', async (failure, message) => {
		const fetchImpl = vi.fn(async (url) => {
			if (String(url) === sitemapUrl) return response(200, `<loc>${pageUrl}</loc>`);
			return { ...response(200), text: async () => Promise.reject(failure) };
		});

		const result = await runExternalLinkCheck({
			env: {},
			fetchImpl,
			delayImpl: async () => {},
			log: vi.fn()
		});

		expect(result.errors).toEqual([message]);
		expect(result.externalLinks).toBe(0);
	});

	it.each([
		[
			new Error('fetch failed', { cause: new Error('connection reset') }),
			'fetch failed: connection reset'
		],
		['plain fetch failure', 'plain fetch failure']
	])('retries thrown sitemap errors and preserves their cause', async (failure, message) => {
		const fetchImpl = vi.fn(async () => {
			throw failure;
		});
		const delayImpl = vi.fn(async () => {});

		await expect(
			runExternalLinkCheck({ env: {}, fetchImpl, delayImpl, log: vi.fn() })
		).rejects.toThrow(`GET ${sitemapUrl}: ${message}`);
		expect(fetchImpl).toHaveBeenCalledTimes(3);
		expect(delayImpl.mock.calls.map(([milliseconds]) => milliseconds)).toEqual([1000, 2000]);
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

		await expect(
			runExternalLinkCheck({ env: {}, fetchImpl, delayImpl, log: vi.fn() })
		).rejects.toThrow(`${sitemapUrl}: HTTP 503`);
		expect(fetchImpl).toHaveBeenCalledTimes(3);
		expect(delayImpl.mock.calls.map(([milliseconds]) => milliseconds)).toEqual([1000, 2000]);
	});

	it('records non-certificate failures when checking external links', async () => {
		const fetchImpl = vi.fn(async (url, { method }) => {
			if (String(url) === sitemapUrl) return response(200, `<loc>${pageUrl}</loc>`);
			if (String(url) === pageUrl) {
				return response(200, '<a href="https://external.test/failure">external</a>');
			}
			if (method === 'HEAD') throw new Error('connection refused');
			return response(200);
		});
		const delayImpl = vi.fn(async () => {});

		const result = await runExternalLinkCheck({
			env: {},
			fetchImpl,
			delayImpl,
			log: vi.fn()
		});

		expect(result.errors).toEqual(['HEAD https://external.test/failure: connection refused']);
		expect(result.warnings).toEqual([]);
		expect(delayImpl.mock.calls.map(([milliseconds]) => milliseconds)).toEqual([1000, 2000]);
	});

	it('rejects a sitemap without page URLs', async () => {
		const fetchImpl = vi.fn(async () => response(200, '<urlset></urlset>'));

		await expect(runExternalLinkCheck({ env: {}, fetchImpl, log: vi.fn() })).rejects.toThrow(
			'No page URLs found in https://krzaku281.github.io/me/sitemap.xml'
		);
	});
});
