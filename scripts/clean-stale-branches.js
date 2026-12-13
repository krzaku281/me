import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const gitExecutable =
	process.platform === 'win32' ? 'C:\\Program Files\\Git\\cmd\\git.exe' : '/usr/bin/git';

export function runGit(args, stdio = ['ignore', 'pipe', 'inherit']) {
	return execFileSync(gitExecutable, args, { encoding: 'utf8', stdio });
}

export function cleanStaleBranches({ git = runGit, log = console.log } = {}) {
	log('Pruning deleted remote branches from origin...');
	git(['fetch', '--prune', 'origin'], 'inherit');

	const currentBranch = git(['branch', '--show-current']).trim();
	const branchRefs = git([
		'for-each-ref',
		'--format=%(refname:short)%09%(upstream:remotename)%09%(upstream:track)',
		'refs/heads'
	]);
	const staleBranches = branchRefs
		.split(/\r?\n/)
		.filter(Boolean)
		.flatMap((line) => {
			const [name, remote, tracking] = line.split('\t');
			return remote === 'origin' && tracking === '[gone]' ? [name] : [];
		});

	if (staleBranches.length === 0) {
		log('No stale local branches tracking origin were found.');
		return 0;
	}

	const mergedBranches = new Set(
		git(['branch', '--format=%(refname:short)', '--merged', 'HEAD']).split(/\r?\n/).filter(Boolean)
	);
	let removedCount = 0;

	for (const branch of staleBranches) {
		if (branch === currentBranch) {
			log(`Keeping ${branch}: it is currently checked out.`);
			continue;
		}

		if (!mergedBranches.has(branch)) {
			log(`Keeping ${branch}: it is not merged into ${currentBranch || 'HEAD'}.`);
			continue;
		}

		log(`Deleting ${branch}...`);
		git(['branch', '-d', '--', branch], 'inherit');
		removedCount += 1;
	}

	log(`Removed ${removedCount} stale local branch(es).`);
	return removedCount;
}

const isDirectExecution =
	process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectExecution) cleanStaleBranches();
