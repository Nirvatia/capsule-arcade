import { DOOM_PICKUP_TILES, GRID_DOOM } from '../../../src/games/pacman/config/mazes/doom';
import { BLINK_TIMING as T } from '../../../src/games/pacman/logic/doom/DoomBalance';
import { GridModel } from '../../../src/games/pacman/logic/maze/GridModel';
import { GridService } from '../../../src/games/pacman/logic/maze/GridService';
import { CinnabarHero } from '../../../src/games/pacman/render/actors/hero/CinnabarHero';
import { CJ_BODY_RATIO } from '../../../src/games/pacman/render/actors/hero/vesselHero';
import { bloodBlinkScene, blinkFuelAlpha, blinkLight, drawBlinkBoss, drawBlinkPools } from '../../../src/games/pacman/render/doom/BloodBlinkView';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import { fuelSprites } from '../../../src/games/pacman/render/doom/fuelArt';

const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d', { alpha: false })!;
const backdrop = document.createElement('canvas');
const ground = backdrop.getContext('2d', { alpha: false })!;
const world = new DoomWorld(GRID_DOOM, DOOM_PICKUP_TILES);
const grid = new GridService(new GridModel(GRID_DOOM));
const hero = new CinnabarHero();
const player = { x: 12.5, y: 18.5 };
const origin = { x: 8, y: 10 };
const entrance = { x: 11, y: 10 };
const exits = { ahead: { x: 20, y: 18 }, behind: { x: 4, y: 18 } };
const food = GRID_DOOM.flatMap((row, y) => row.flatMap((tile, x) =>
	tile === 'DT' && (x !== Math.floor(player.x) || y !== Math.floor(player.y)) ? [{ x, y }] : []
));
const duration = T.land + T.recover;
let side: keyof typeof exits = 'ahead';
let time = 0;
let request = 0;
let hasBackdrop = false;
let quietFuel: HTMLCanvasElement;
world.setMood(true, true);

function resize(): void {
	const width = canvas.clientWidth;
	const height = canvas.clientHeight;
	if (!width || !height) return;
	const scale = Math.min(window.devicePixelRatio || 1, 2560 / width, 1440 / height);
	canvas.width = backdrop.width = Math.round(width * scale);
	canvas.height = backdrop.height = Math.round(height * scale);
	ctx.setTransform(scale, 0, 0, scale, 0, 0);
	ground.setTransform(scale, 0, 0, scale, 0, 0);
	world.resize(width, height, scale);
	if (!hasBackdrop) {
		for (let frame = 0; frame < 110; frame++) world.update(1 / 60);
		hasBackdrop = true;
	}
	world.drawWorld(ground);
	const tile = world.layout.tileSize;
	quietFuel = fuelSprites(tile * scale).quiet;
	hero.setRadius(tile * CJ_BODY_RATIO);
	render(time, 0);
}

function render(t: number, dt: number): void {
	time = t;
	const layout = world.layout;
	const tile = layout.tileSize;
	const scene = bloodBlinkScene({
		origin, entrance, exit: t >= T.warning ? exits[side] : null,
		exitAt: T.warning, returning: false, time: t
	});
	ctx.save();
	ctx.resetTransform();
	ctx.drawImage(backdrop, 0, 0);
	ctx.restore();
	drawBlinkPools(ctx, scene, layout, grid, t, 'floor');
	world.drawMood(ctx, [{ ...player, r: 6.5, tint: 0xffe2b0, a: 1 }, ...blinkLight(scene)]);
	for (const at of food) {
		ctx.globalAlpha = blinkFuelAlpha(scene, at.x, at.y);
		ctx.drawImage(quietFuel, layout.offsetX + at.x * tile, layout.offsetY + at.y * tile, tile, tile);
	}
	ctx.globalAlpha = 1;
	drawBlinkPools(ctx, scene, layout, grid, t, 'back');
	drawBlinkBoss(ctx, scene, layout, player, t);
	drawBlinkPools(ctx, scene, layout, grid, t, 'front');
	hero.update(dt, {
		x: layout.offsetX + player.x * tile, y: layout.offsetY + player.y * tile,
		angle: 0, moving: false, power: false, ending: false, season: 'hell'
	});
	hero.draw(ctx);
	world.drawOverlay(ctx);
}

function replay(): void {
	cancelAnimationFrame(request);
	render(0, 0);
	const start = performance.now();
	let previous = start;
	const tick = (now: number) => {
		const t = Math.min(duration, (now - start) / 1000);
		render(t, Math.min(0.05, (now - previous) / 1000));
		previous = now;
		if (t < duration) request = requestAnimationFrame(tick);
	};
	request = requestAnimationFrame(tick);
}

const choices = document.querySelectorAll<HTMLButtonElement>('[data-side]');
for (const choice of choices) {
	choice.addEventListener('click', () => {
		side = choice.dataset.side as keyof typeof exits;
		for (const option of choices) option.setAttribute('aria-pressed', String(option === choice));
		replay();
	});
}
document.querySelector('#replay')!.addEventListener('click', replay);
window.addEventListener('resize', resize);
resize();
if (hasBackdrop) replay();
