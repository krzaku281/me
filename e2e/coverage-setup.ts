import { coverageOutputDir } from '@me/e2e/coverage-config.ts';
import { rm } from 'node:fs/promises';

export default async function setupCoverage() {
	await rm(coverageOutputDir, { recursive: true, force: true });
}
