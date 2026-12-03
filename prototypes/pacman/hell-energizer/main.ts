import { DOOM_PICKUP_TILES, GRID_DOOM } from '../../../src/games/pacman/config/mazes/doom';
import { CinnabarHero } from '../../../src/games/pacman/render/actors/hero/CinnabarHero';
import { CJ_BODY_RATIO } from '../../../src/games/pacman/render/actors/hero/vesselHero';
import { core } from '../../../src/games/pacman/render/doom/bossArt';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import { drawFleshEnergizer } from '../../../src/games/pacman/render/doom/fleshKit';
import { fuelLight, fuelSprites } from '../../../src/games/pacman/render/doom/fuelArt';
import { drawGhost } from '../../../src/games/pacman/render/doom/hellActors';

const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d', { alpha: false })!;
const backdrop = document.createElement('canvas');
const ground = backdrop.getContext('2d', { alpha: false })!;

const world = new DoomWorld(GRID_DOOM, DOOM_PICKUP_TILES);
world.setMood(true, false);
const heroTile = { x: 8.5, y: 18.5 };
const coreTile = { x: 12.5, y: 8.5 };
const ghosts = [
	{ x: 12.5, y: 5.5, kind: 0, dir: 'LEFT' },
	{ x: 5.5, y: 13.5, kind: 1, dir: 'DOWN' },
	{ x: 19.5, y: 8.5, kind: 2, dir: 'LEFT' },
	{ x: 16.5, y: 18.5, kind: 3, dir: 'RIGHT' }
] as const;
const occupied = [heroTile, coreTile, ...ghosts];
const energizerTiles: { x: number; y: number }[] = [];
const foodTiles: { x: number; y: number; light: number }[] = [];
// The hero is facing right with a clear corridor in this frame of the split.
const litColumns = new Map<number, number>();
for (let ahead = 1; ahead <= 3; ahead++) {
	const column = Math.floor(heroTile.x) + ahead;
	if (GRID_DOOM[Math.floor(heroTile.y)][column] !== 'DT') break;
	litColumns.set(column, fuelLight(ahead));
}
GRID_DOOM.forEach((row, cy) => row.forEach((token, cx) => {
	if (token === 'EU') energizerTiles.push({ x: cx + 0.5, y: cy + 0.5 });
	if (token === 'DT' && !occupied.some((at) => at.x === cx + 0.5 && at.y === cy + 0.5)) {
		const light = cy + 0.5 === heroTile.y ? litColumns.get(cx) ?? 0 : 0;
		foodTiles.push({ x: cx + 0.5, y: cy + 0.5, light });
	}
}));

let scale = 1;
let tile = 0;
const x = (column: number) => world.layout.offsetX * scale + column * tile;
const y = (row: number) => world.layout.offsetY * scale + row * tile;
const hero = new CinnabarHero();
function resize(): void {
	const width = canvas.clientWidth;
	const height = canvas.clientHeight;
	if (!width || !height) return;
	// Match the window's shape and cap the raster size at 1440p.
	scale = Math.min(window.devicePixelRatio || 1, 2560 / width, 1440 / height);
	canvas.width = backdrop.width = Math.round(width * scale);
	canvas.height = backdrop.height = Math.round(height * scale);
	const first = tile === 0;
	world.resize(width, height, scale);
	if (first) {
		for (let frame = 0; frame < 60; frame++) world.update(1 / 60);
	}
	tile = world.layout.tileSize * scale;
	hero.setRadius(tile * CJ_BODY_RATIO);

	ground.setTransform(scale, 0, 0, scale, 0, 0);
	world.drawWorld(ground);
	world.drawMood(ground, [{ ...heroTile, r: 6.5, tint: 0xffe2b0, a: 1 }]);
	ground.resetTransform();
	const { quiet, lit } = fuelSprites(tile);
	for (const at of foodTiles) {
		const left = x(at.x) - tile / 2;
		const top = y(at.y) - tile / 2;
		ground.drawImage(quiet, left, top, tile, tile);
		if (at.light > 0) {
			ground.globalAlpha = at.light;
			ground.drawImage(lit, left, top, tile, tile);
			ground.globalAlpha = 1;
		}
	}
	ground.setTransform(scale, 0, 0, scale, 0, 0);
	world.drawOverlay(ground);
	ctx.drawImage(backdrop, 0, 0);
}

resize();
window.addEventListener('resize', resize);
const animated = [...energizerTiles, ...occupied];
const start = performance.now();
let last = start;
function render(now: number): void {
	const dt = Math.min((now - last) / 1000, 0.05);
	const time = (now - start) / 1000;
	last = now;
	// Repaint the areas around the animated sprites over the fixed camera frame.
	const span = Math.ceil(tile * 3);
	for (const at of animated) {
		const left = Math.floor(x(at.x) - span / 2);
		const top = Math.floor(y(at.y) - span / 2);
		ctx.drawImage(backdrop, left, top, span, span, left, top, span, span);
	}
	for (const at of energizerTiles) drawFleshEnergizer(ctx, x(at.x), y(at.y), tile, time);
	core(ctx, x(coreTile.x), y(coreTile.y), tile, time);
	for (const ghost of ghosts) {
		drawGhost(ctx, x(ghost.x), y(ghost.y), tile, time, {
			kind: ghost.kind, dir: ghost.dir, mode: 'walk', k: 0
		});
	}
	hero.update(dt, {
		x: x(heroTile.x), y: y(heroTile.y), angle: 0, moving: false,
		power: false, ending: false, season: 'hell'
	});
	hero.draw(ctx);
	requestAnimationFrame(render);
}
requestAnimationFrame(render);
