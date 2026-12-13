import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const templates = ['treemap', 'sunburst', 'network', 'flamegraph', 'treemap-v2', 'treemap-3d'];

export function visualizeBundle(
	template = process.argv[2] ?? 'treemap',
	{ spawn = spawnSync, env = process.env, log = console.log } = {}
) {
	if (!templates.includes(template)) {
		throw new Error(`Unknown bundle visualization "${template}". Choose: ${templates.join(', ')}`);
	}

	const outputDir = `coverage-reports/bundle-visualizer/${template}`;
	const reportFile = `coverage-reports/bundle-visualizer/${template}.html`;
	const result = spawn(
		process.execPath,
		[resolve('node_modules/vite/bin/vite.js'), 'build', '--config', 'vite.config.analyze.ts'],
		{
			env: {
				...env,
				BUNDLE_VISUALIZER_TEMPLATE: template,
				BUILD_DIR: outputDir
			},
			stdio: 'inherit'
		}
	);

	if (result.error) throw result.error;
	if (result.status !== 0) return result.status ?? 1;

	log(`Bundle visualization saved to ${reportFile}`);
	return 0;
}

const isDirectExecution =
	process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectExecution) process.exitCode = visualizeBundle();
