import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { visualizeBundle } from '../visualize-bundle.js';

describe('visualizeBundle', () => {
	it('uses the default template when none is supplied', () => {
		const spawn = vi.fn(() => ({ status: 0 }));
		const log = vi.fn();

		expect(visualizeBundle(undefined, { spawn, env: {}, log })).toBe(0);
		expect(spawn).toHaveBeenCalledWith(
			process.execPath,
			[resolve('node_modules/vite/bin/vite.js'), 'build', '--config', 'vite.config.analyze.ts'],
			{
				env: {
					BUNDLE_VISUALIZER_TEMPLATE: 'treemap',
					BUILD_DIR: 'coverage-reports/bundle-visualizer/treemap'
				},
				stdio: 'inherit'
			}
		);
	});

	it.each(['treemap', 'sunburst', 'network', 'flamegraph', 'treemap-v2', 'treemap-3d'])(
		'runs the analyzer with the %s template',
		(template) => {
			const spawn = vi.fn(() => ({ status: 0 }));
			const log = vi.fn();

			expect(visualizeBundle(template, { spawn, env: { EXISTING: 'value' }, log })).toBe(0);
			expect(spawn).toHaveBeenCalledWith(
				process.execPath,
				[resolve('node_modules/vite/bin/vite.js'), 'build', '--config', 'vite.config.analyze.ts'],
				{
					env: {
						EXISTING: 'value',
						BUNDLE_VISUALIZER_TEMPLATE: template,
						BUILD_DIR: `coverage-reports/bundle-visualizer/${template}`
					},
					stdio: 'inherit'
				}
			);
			expect(log).toHaveBeenCalledWith(
				`Bundle visualization saved to coverage-reports/bundle-visualizer/${template}.html`
			);
		}
	);

	it('rejects unknown templates without launching a build', () => {
		const spawn = vi.fn();

		expect(() => visualizeBundle('unknown', { spawn })).toThrow(/Unknown bundle visualization/);
		expect(spawn).not.toHaveBeenCalled();
	});

	it('returns a failing child exit code', () => {
		expect(visualizeBundle('treemap', { spawn: () => ({ status: 2 }), log: vi.fn() })).toBe(2);
		expect(visualizeBundle('treemap', { spawn: () => ({ status: null }), log: vi.fn() })).toBe(1);
	});

	it('surfaces spawn failures', () => {
		const error = new Error('spawn failed');

		expect(() => visualizeBundle('treemap', { spawn: () => ({ error }), log: vi.fn() })).toThrow(
			error
		);
	});
});
