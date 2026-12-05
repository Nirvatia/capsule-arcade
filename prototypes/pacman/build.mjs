// Builds a prototype page: bundles <name>/main.ts (which imports the game's sources) into
// one IIFE and inlines it into <name>/index.html, writing <name>.html next to this file.
// Run from the repo root: node prototypes/pacman/build.mjs <name> [--minify] [--view=<name>]
import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2];
const reference = name === 'hell-reference' || name === 'scene-reference';
const minify = reference || process.argv.slice(3).includes('--minify');
const view = process.argv
	.slice(3)
	.find((arg) => arg.startsWith('--view='))
	?.slice(7);
if (!name) {
	throw new Error('usage: node prototypes/pacman/build.mjs <name> [--minify] [--view=<name>]');
}
if (view !== undefined && !/^[a-z][a-z0-9-]*$/.test(view)) throw new Error('Invalid view name');
const here = join(root, name);
const template = readFileSync(join(here, 'index.html'), 'utf8');
if (view && !template.includes('/*VIEW*/')) throw new Error(`${name} has no view selector`);
const out = mkdtempSync(join(tmpdir(), `${name}-`));
await build({
	configFile: false,
	logLevel: 'warn',
	// prototypes may mount the game's own Svelte components (CSS injected into the page)
	plugins: [svelte({ configFile: false, compilerOptions: { css: 'injected' } })],
	build: {
		outDir: out,
		emptyOutDir: true,
		minify,
		lib: {
			entry: join(here, 'main.ts'),
			formats: ['iife'],
			name: 'Prototype',
			fileName: () => 'proto.js'
		}
	}
});
const js = readFileSync(join(out, 'proto.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const html = template.replace('/*VIEW*/', view ?? '').replace('/*SCRIPT*/', () => js);
const filename = view ? `${name}-${view}.html` : `${name}.html`;
writeFileSync(join(root, filename), html);
rmSync(out, { recursive: true, force: true });
console.log(`prototypes/pacman/${filename}`, Math.round(Buffer.byteLength(html) / 1024), 'KiB');
