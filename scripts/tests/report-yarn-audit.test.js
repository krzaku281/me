import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { createAuditReport, writeAuditReport } from '../report-yarn-audit.js';

const temporaryDirectories = [];

function createTemporaryDirectory() {
	const directory = mkdtempSync(join(tmpdir(), 'yarn-audit-test-'));
	temporaryDirectories.push(directory);
	return directory;
}

afterEach(() => {
	for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true });
});

function auditOutput(vulnerabilities, advisories = []) {
	return [
		JSON.stringify({
			type: 'auditSummary',
			data: { totalDependencies: 23, vulnerabilities }
		}),
		...advisories.map((advisory) => JSON.stringify({ type: 'auditAdvisory', data: { advisory } }))
	].join('\n');
}

describe('createAuditReport', () => {
	it('reports a clean audit without advisory details', () => {
		const report = createAuditReport({
			auditOutput: auditOutput({ info: 0, low: 0, moderate: 0, high: 0, critical: 0 }),
			packageJson: {},
			exitCode: 0
		});

		expect(report).toContain('| - | - | - | No advisory details returned by Yarn. |');
		expect(report).toContain('Audited 23 dependencies.');
		expect(report).toContain('No vulnerabilities found.');
	});

	it('identifies direct dependencies and escapes Markdown table cells', () => {
		const report = createAuditReport({
			auditOutput: auditOutput({ info: 0, low: 0, moderate: 1, high: 0, critical: 0 }, [
				{
					severity: 'moderate|low',
					module_name: 'vulnerable-package',
					title: 'Bad|issue\nsecond line',
					findings: [
						{
							version: '1.2.3',
							paths: ['direct-package>nested', 'transitive>direct-package']
						}
					]
				},
				{
					severity: 'moderate',
					module_name: 'other-package',
					title: 'Indirect',
					findings: [{ version: '4.5.6', paths: ['unknown>nested'] }]
				}
			]),
			packageJson: { dependencies: { 'direct-package': '1.0.0' } },
			exitCode: 4
		});

		expect(report).toContain(
			'| moderate\\|low | vulnerable-package@1.2.3 | direct-package | Bad\\|issue second line |'
		);
		expect(report).toContain('other-package@4.5.6 | Not found in package.json');
		expect(report).toContain('No HIGH or CRITICAL findings.');
	});

	it('finds direct dependencies across package sections and handles advisories without findings', () => {
		const report = createAuditReport({
			auditOutput: auditOutput({ info: 0, low: 1, moderate: 1, high: 0, critical: 0 }, [
				{
					severity: 'low',
					module_name: 'dev-package',
					title: 'Development dependency',
					findings: [
						{ version: '1.0.0', paths: ['dev-package>nested'] },
						{ version: '2.0.0', paths: ['optional-package>nested'] },
						{ version: '3.0.0', paths: ['peer-package>nested'] },
						{ version: '4.0.0' }
					]
				},
				{ severity: 'moderate', module_name: 'no-findings', title: 'No details' }
			]),
			packageJson: {
				devDependencies: { 'dev-package': '1.0.0' },
				optionalDependencies: { 'optional-package': '2.0.0' },
				peerDependencies: { 'peer-package': '3.0.0' }
			},
			exitCode: 6
		});

		expect(report).toContain('dev-package@1.0.0 | dev-package');
		expect(report).toContain('dev-package@2.0.0 | optional-package');
		expect(report).toContain('dev-package@3.0.0 | peer-package');
		expect(report).toContain('dev-package@4.0.0 | Not found in package.json');
		expect(report).not.toContain('no-findings@');
	});

	it('flags high and critical vulnerabilities for review', () => {
		const report = createAuditReport({
			auditOutput: auditOutput({ info: 0, low: 0, moderate: 1, high: 1, critical: 1 }),
			packageJson: {},
			exitCode: 28
		});

		expect(report).toContain('Review recommended:** 2 HIGH or CRITICAL finding(s).');
	});

	it.each([
		['missing summary', '', {}, 0, 'did not return a vulnerability summary'],
		[
			'missing dependency count',
			JSON.stringify({ type: 'auditSummary', data: { vulnerabilities: {} } }),
			{},
			0,
			'did not return a dependency count'
		],
		[
			'inconsistent exit code',
			auditOutput({ info: 0, low: 1, moderate: 0, high: 0, critical: 0 }),
			{},
			0,
			'inconsistent summary'
		]
	])('rejects %s', (_description, output, packageJson, exitCode, message) => {
		expect(() => createAuditReport({ auditOutput: output, packageJson, exitCode })).toThrow(
			message
		);
	});

	it('reads audit input and appends the report to the requested summary file', () => {
		const directory = createTemporaryDirectory();
		const auditFile = join(directory, 'audit.json');
		const packageFile = join(directory, 'package.json');
		const summaryFile = join(directory, 'summary.md');
		writeFileSync(
			auditFile,
			`${auditOutput({ info: 0, low: 0, moderate: 0, high: 0, critical: 0 })}\n`
		);
		writeFileSync(packageFile, JSON.stringify({}));
		writeFileSync(summaryFile, 'Existing content\n');

		const report = writeAuditReport({ auditFile, packageFile, summaryFile, exitCode: 0 });

		expect(readFileSync(summaryFile, 'utf8')).toBe(`Existing content\n${report}`);
	});
});
