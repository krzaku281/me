import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { normalizeLcovReport } from './normalize-lcov-report.js';
import { normalizeLcovPaths } from './normalize-lcov.js';

describe('normalizeLcovPaths', () => {
	it('normalizes source paths and preserves other report lines', () => {
		const report =
			'TN:\nSF:scripts\\external-links\\external-link-errors.js\nDA:1,1\nend_of_record\n';

		expect(normalizeLcovPaths(report)).toBe(
			'TN:\nSF:scripts/external-links/external-link-errors.js\nDA:1,1\nend_of_record\n'
		);
	});

	describe('normalizeLcovReport', () => {
		it('normalizes the report in place and returns the normalized contents', async () => {
			const directory = await mkdtemp(join(tmpdir(), 'normalize-lcov-'));
			const reportPath = join(directory, 'lcov.info');

			try {
				await writeFile(reportPath, 'SF:scripts\\unit\\normalize-lcov.js\n');

				await expect(normalizeLcovReport(reportPath)).resolves.toBe(
					'SF:scripts/unit/normalize-lcov.js\n'
				);
				await expect(readFile(reportPath, 'utf8')).resolves.toBe(
					'SF:scripts/unit/normalize-lcov.js\n'
				);
			} finally {
				await rm(directory, { recursive: true, force: true });
			}
		});

		it('requires an LCOV report path', async () => {
			await expect(normalizeLcovReport()).rejects.toThrow('Expected an LCOV report path.');
		});
	});

	it('leaves already normalized paths unchanged', () => {
		const report = 'SF:scripts/external-links/external-link-errors.js\n';

		expect(normalizeLcovPaths(report)).toBe(report);
	});
});
