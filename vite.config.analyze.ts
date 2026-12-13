import { visualizer } from 'rollup-plugin-visualizer';
import { mergeConfig } from 'vite';

import viteConfig from './vite.config.ts';

const templates = [
	'treemap',
	'sunburst',
	'network',
	'flamegraph',
	'treemap-v2',
	'treemap-3d'
] as const;
type Template = (typeof templates)[number];

function isTemplate(value: string): value is Template {
	return (templates as readonly string[]).includes(value);
}

const template = process.env.BUNDLE_VISUALIZER_TEMPLATE ?? 'treemap';
if (!isTemplate(template)) {
	throw new Error(`Unsupported bundle visualization template: ${template}`);
}

export default mergeConfig(viteConfig, {
	plugins: [
		visualizer({
			template,
			filename: `coverage-reports/bundle-visualizer/${template}.html`,
			title: `Bundle visualization: ${template}`,
			open: process.env.BUNDLE_VISUALIZER_OPEN !== 'false',
			gzipSize: true,
			brotliSize: true
		})
	]
});
