import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { prepareImages, preparePhoto } from '../prepare-images.js';

describe('prepareImages', () => {
	let tempDir;

	afterEach(async () => {
		if (tempDir) await rm(tempDir, { recursive: true, force: true });
		tempDir = undefined;
	});

	async function makeTempDir() {
		tempDir = await mkdtemp(join(tmpdir(), 'prepare-images-'));
		return tempDir;
	}

	async function makeSource(directory) {
		const source = join(directory, 'source.png');
		await sharp({
			create: {
				width: 12,
				height: 8,
				channels: 3,
				background: { r: 20, g: 80, b: 140 }
			}
		})
			.png()
			.toFile(source);
		return source;
	}

	it('rejects unknown names before processing any photos', async () => {
		const log = vi.fn();

		await expect(prepareImages(['missing'], { photos: {}, outDir: 'unused', log })).rejects.toThrow(
			'Unknown photo(s): missing'
		);
		expect(log).not.toHaveBeenCalled();
	});

	it('processes every configured photo when no names are supplied', async () => {
		const directory = await makeTempDir();
		const src = await makeSource(directory);
		const log = vi.fn();

		await prepareImages([], {
			photos: { sample: { src } },
			outDir: directory,
			log
		});

		const { width, height } = await sharp(join(directory, 'sample.jpg')).metadata();
		expect({ width, height }).toEqual({ width: 12, height: 8 });
		expect(log).toHaveBeenCalledWith(expect.stringContaining('sample.jpg: 12x8,'));
	});

	it('crops, resizes, redacts, and writes the generated image to the requested directory', async () => {
		const directory = await makeTempDir();
		const src = await makeSource(directory);
		const outDir = join(directory, 'output');
		const log = vi.fn();
		await mkdir(outDir);

		await prepareImages(['sample'], {
			photos: {
				sample: {
					src,
					crop: { left: 0, top: 0, width: 10, height: 8 },
					redact: [{ left: 0, top: 0, width: 10, height: 8, fill: '#ffffff' }],
					width: 5,
					tone: { brightness: 1.05 }
				}
			},
			outDir,
			log
		});

		const output = join(outDir, 'sample.jpg');
		const { data, info } = await sharp(await readFile(output))
			.raw()
			.toBuffer({ resolveWithObject: true });
		expect(info.width).toBe(5);
		expect(info.height).toBe(4);
		expect(data[(2 * info.width + 2) * info.channels]).toBeGreaterThan(240);
		expect(log).toHaveBeenCalledWith(expect.stringContaining('sample.jpg: 5x4,'));
	});

	it('supports blurred redactions and does not enlarge small images', async () => {
		const directory = await makeTempDir();
		const src = await makeSource(directory);

		await preparePhoto(
			'blurred',
			{
				src,
				redact: [{ left: 2, top: 2, width: 6, height: 4 }],
				width: 20
			},
			{ outDir: directory, log: vi.fn() }
		);

		const { width, height } = await sharp(join(directory, 'blurred.jpg')).metadata();
		expect(width).toBe(12);
		expect(height).toBe(8);
	});
});
