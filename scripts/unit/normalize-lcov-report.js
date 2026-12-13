import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { normalizeLcovPaths } from './normalize-lcov.js';

export async function normalizeLcovReport(reportPath) {
	if (!reportPath) throw new Error('Expected an LCOV report path.');

	const report = await readFile(reportPath, 'utf8');
	const normalized = normalizeLcovPaths(report);
	await writeFile(reportPath, normalized);
	return normalized;
}

const isDirectExecution =
	process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectExecution) await normalizeLcovReport(process.argv[2]);
