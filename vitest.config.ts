import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['scripts/**/*.test.js'],
		coverage: {
			provider: 'v8',
			reportsDirectory: 'coverage-reports/unit',
			reporter: ['text', 'lcov'],
			include: ['scripts/**/*.js'],
			exclude: ['scripts/**/*.test.js']
		}
	}
});
