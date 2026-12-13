import { readFile, realpath, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { normalizeLcovPaths } from './normalize-lcov.js';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const coverageReportsDirectory = resolve(projectRoot, 'coverage-reports');

function isWithinDirectory(directory, filePath) {
	const relativePath = relative(directory, filePath);

	return (
		relativePath !== '' &&
		relativePath !== '..' &&
		!relativePath.startsWith(`..${sep}`) &&
		!isAbsolute(relativePath)
	);
}

export async function normalizeLcovReport(reportPath) {
	if (!reportPath) throw new Error('Expected an LCOV report path.');

	const resolvedReportPath = resolve(projectRoot, reportPath);
	if (!isWithinDirectory(coverageReportsDirectory, resolvedReportPath)) {
		throw new Error('Expected the LCOV report to be inside coverage-reports.');
	}

	const [resolvedCoverageReportsDirectory, canonicalReportPath] = await Promise.all([
		realpath(coverageReportsDirectory),
		realpath(resolvedReportPath)
	]);
	if (!isWithinDirectory(resolvedCoverageReportsDirectory, canonicalReportPath)) {
		throw new Error('Expected the LCOV report to be inside coverage-reports.');
	}

	const report = await readFile(canonicalReportPath, 'utf8');
	const normalized = normalizeLcovPaths(report);
	await writeFile(canonicalReportPath, normalized);
	return normalized;
}

const isDirectExecution =
	process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectExecution) await normalizeLcovReport(process.argv[2]);
