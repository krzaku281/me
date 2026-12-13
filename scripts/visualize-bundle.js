import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const templates = ['treemap', 'sunburst', 'network', 'flamegraph', 'treemap-v2', 'treemap-3d'];
const template = process.argv[2] ?? 'treemap';

if (!templates.includes(template)) {
	throw new Error(`Unknown bundle visualization "${template}". Choose: ${templates.join(', ')}`);
}

const outputDir = `coverage-reports/bundle-visualizer/${template}`;
const reportFile = `coverage-reports/bundle-visualizer/${template}.html`;
const result = spawnSync(
	process.execPath,
	[resolve('node_modules/vite/bin/vite.js'), 'build', '--config', 'vite.config.analyze.ts'],
	{
		env: {
			...process.env,
			BUNDLE_VISUALIZER_TEMPLATE: template,
			BUILD_DIR: outputDir
		},
		stdio: 'inherit'
	}
);

if (result.error) throw result.error;
if (result.status !== 0) process.exitCode = result.status ?? 1;
else console.log(`Bundle visualization saved to ${reportFile}`);
