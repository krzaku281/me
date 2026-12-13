import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

import { execFileSync } from 'node:child_process';

import { cleanStaleBranches, runGit } from '../clean-stale-branches.js';

describe('cleanStaleBranches', () => {
	let log;

	beforeEach(() => {
		log = vi.fn();
	});

	it('fetches origin and exits when no branch tracks a deleted remote', () => {
		const git = vi.fn((args) => {
			if (args[0] === 'branch' && args[1] === '--show-current') return 'main\n';
			if (args[0] === 'for-each-ref') return 'topic\tupstream\t[gone]\n';
			return '';
		});

		expect(cleanStaleBranches({ git, log })).toBe(0);
		expect(git.mock.calls.map(([args]) => args)).toEqual([
			['fetch', '--prune', 'origin'],
			['branch', '--show-current'],
			[
				'for-each-ref',
				'--format=%(refname:short)%09%(upstream:remotename)%09%(upstream:track)',
				'refs/heads'
			]
		]);
		expect(log).toHaveBeenCalledWith('No stale local branches tracking origin were found.');
	});

	it('deletes only stale branches that are merged and not checked out', () => {
		const git = vi.fn((args) => {
			if (args[0] === 'branch' && args[1] === '--show-current') return 'current\n';
			if (args[0] === 'for-each-ref') {
				return [
					'current\torigin\t[gone]',
					'merged\torigin\t[gone]',
					'unmerged\torigin\t[gone]',
					'other-remote\tupstream\t[gone]',
					'not-gone\torigin\t[ahead 1]'
				].join('\n');
			}
			if (args[0] === 'branch' && args[1] === '--format=%(refname:short)') {
				return 'current\nmerged\n';
			}
			return '';
		});

		expect(cleanStaleBranches({ git, log })).toBe(1);
		expect(git).toHaveBeenCalledWith(['branch', '-d', '--', 'merged'], 'inherit');
		expect(
			git.mock.calls.filter(([args]) => args[0] === 'branch' && args[1] === '-d')
		).toHaveLength(1);
		expect(log).toHaveBeenCalledWith('Keeping current: it is currently checked out.');
		expect(log).toHaveBeenCalledWith('Keeping unmerged: it is not merged into current.');
		expect(log).toHaveBeenCalledWith('Removed 1 stale local branch(es).');
	});

	it('uses HEAD in the message when no branch is checked out', () => {
		const git = vi.fn((args) => {
			if (args[0] === 'branch' && args[1] === '--show-current') return '';
			if (args[0] === 'for-each-ref') return 'unmerged\torigin\t[gone]\n';
			if (args[0] === 'branch' && args[1] === '--format=%(refname:short)') return '';
			return '';
		});

		cleanStaleBranches({ git, log });

		expect(log).toHaveBeenCalledWith('Keeping unmerged: it is not merged into HEAD.');
	});

	it('runs Git with the configured executable and options', () => {
		vi.mocked(execFileSync).mockReturnValueOnce('git version\n');

		expect(runGit(['--version'])).toBe('git version\n');
		expect(execFileSync).toHaveBeenCalledWith(
			process.platform === 'win32' ? 'C:\\Program Files\\Git\\cmd\\git.exe' : '/usr/bin/git',
			['--version'],
			{ encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }
		);
	});
});
