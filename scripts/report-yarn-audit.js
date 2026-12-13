import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const severityExitCodes = { info: 1, low: 2, moderate: 4, high: 8, critical: 16 };

export function createAuditReport({ auditOutput, packageJson, exitCode }) {
	const records = auditOutput
		.split(/\r?\n/)
		.filter(Boolean)
		.map((line) => JSON.parse(line));
	const summary = records.find((record) => record.type === 'auditSummary')?.data;
	const advisories = records
		.filter((record) => record.type === 'auditAdvisory')
		.map((record) => record.data.advisory);

	if (!summary?.vulnerabilities) {
		throw new Error('yarn audit did not return a vulnerability summary.');
	}

	const directDependencies = new Set(
		['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'].flatMap(
			(section) => Object.keys(packageJson[section] ?? {})
		)
	);
	const { vulnerabilities } = summary;
	const severities = Object.keys(severityExitCodes);
	const count = (severity) => vulnerabilities[severity] ?? 0;
	const dependencies = summary.totalDependencies;
	const escapeCell = (value) => String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
	const advisoryLines = advisories.flatMap((advisory) =>
		(advisory.findings ?? []).map((finding) => {
			const directPackages = [
				...new Set(
					(finding.paths ?? [])
						.map((path) => path.split('>')[0])
						.filter((name) => directDependencies.has(name))
				)
			];

			return `| ${escapeCell(advisory.severity)} | ${escapeCell(
				`${advisory.module_name}@${finding.version}`
			)} | ${escapeCell(directPackages.join(', ') || 'Not found in package.json')} | ${escapeCell(
				advisory.title
			)} |`;
		})
	);

	if (!Number.isInteger(dependencies)) {
		throw new Error('yarn audit did not return a dependency count.');
	}

	const expectedExitCode = Object.entries(severityExitCodes).reduce(
		(code, [severity, bit]) => code + (count(severity) > 0 ? bit : 0),
		0
	);

	if (Number(exitCode) !== expectedExitCode) {
		throw new Error('yarn audit failed unexpectedly or returned an inconsistent summary.');
	}

	const totalVulnerabilities = severities.reduce((total, severity) => total + count(severity), 0);
	const blockingFindings = count('high') + count('critical');
	const lines = [
		'## Dependency vulnerability audit',
		'',
		'| Severity | Packages | Direct dependency | Issue |',
		'| --- | --- | --- | --- |',
		...(advisoryLines.length > 0
			? advisoryLines
			: ['| - | - | - | No advisory details returned by Yarn. |']),
		'',
		`Audited ${dependencies} dependencies.`,
		blockingFindings > 0
			? `**Review recommended:** ${blockingFindings} HIGH or CRITICAL finding(s). See the dependency-audit-report artifact for details.`
			: totalVulnerabilities > 0
				? 'No HIGH or CRITICAL findings. See the `dependency-audit-report` artifact for details.'
				: 'No vulnerabilities found.'
	];

	return `${lines.join('\n')}\n`;
}

export function writeAuditReport({
	auditFile = 'yarn-audit.json',
	packageFile = 'package.json',
	summaryFile = process.env.GITHUB_STEP_SUMMARY,
	exitCode = process.argv[2]
} = {}) {
	const report = createAuditReport({
		auditOutput: readFileSync(auditFile, 'utf8'),
		packageJson: JSON.parse(readFileSync(packageFile, 'utf8')),
		exitCode
	});

	appendFileSync(summaryFile, report);
	return report;
}

const isDirectExecution =
	process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectExecution) writeAuditReport();
