export function normalizeLcovPaths(report) {
	return report.replace(/^SF:(.+)$/gm, (_, sourcePath) => `SF:${sourcePath.replaceAll('\\', '/')}`);
}
