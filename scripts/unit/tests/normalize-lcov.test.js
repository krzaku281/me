import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { normalizeLcovReport } from '../normalize-lcov-report.js';
import { normalizeLcovPaths } from '../normalize-lcov.js';

const coverageReportsDirectory = fileURLToPath(
	new URL('../../../coverage-reports/', import.meta.url)
);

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
			await mkdir(coverageReportsDirectory, { recursive: true });
			const directory = await mkdtemp(join(coverageReportsDirectory, 'normalize-lcov-'));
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

		it('rejects paths outside the coverage reports directory', async () => {
			await expect(normalizeLcovReport('package.json')).rejects.toThrow(
				'Expected the LCOV report to be inside coverage-reports.'
			);
		});

		it('rejects symlinks that point outside the coverage reports directory', async () => {
			await mkdir(coverageReportsDirectory, { recursive: true });
			const directory = await mkdtemp(join(coverageReportsDirectory, 'normalize-lcov-link-'));
			const outsideDirectory = await mkdtemp(join(tmpdir(), 'normalize-lcov-outside-'));
			const targetPath = join(outsideDirectory, 'outside.info');
			const linkedDirectory = join(directory, 'linked');

			try {
				await writeFile(targetPath, 'SF:scripts\\unit\\normalize-lcov.js\n');
				await symlink(outsideDirectory, linkedDirectory, 'junction');

				await expect(normalizeLcovReport(join(linkedDirectory, 'outside.info'))).rejects.toThrow(
					'Expected the LCOV report to be inside coverage-reports.'
				);
			} finally {
				await rm(directory, { recursive: true, force: true });
				await rm(outsideDirectory, { recursive: true, force: true });
			}
		});
	});

	it('leaves already normalized paths unchanged', () => {
		const report = 'SF:scripts/external-links/external-link-errors.js\n';

		expect(normalizeLcovPaths(report)).toBe(report);
	});
});
