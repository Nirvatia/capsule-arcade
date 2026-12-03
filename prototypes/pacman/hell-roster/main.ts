import { DOOM_PICKUP_TILES, GRID_DOOM } from '../../../src/games/pacman/config/mazes/doom';
import { abyssFrame } from '../../../src/games/pacman/render/doom/abyssLair';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import { fuelSprites } from '../../../src/games/pacman/render/doom/fuelArt';
import { drawBoss, drawGhost } from '../../../src/games/pacman/render/doom/hellActors';
import { drawImp } from '../../../src/games/pacman/render/doom/HellImpView';

const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d', { alpha: false })!;
const backdrop = document.createElement('canvas');
const ground = backdrop.getContext('2d', { alpha: false })!;
const world = new DoomWorld(GRID_DOOM, DOOM_PICKUP_TILES);
const lair = abyssFrame(1, 2);

const bosses = [
	{ x: 5.5, y: 8.5, phase: 1, caption: 'Блинки · фаза I' },
	{ x: 12.5, y: 8.5, phase: 2, caption: 'Блинки · фаза II' },
	{ x: 19.5, y: 8.5, phase: 3, caption: 'Блинки · фаза III' }
] as const;
const imps = [
	{ x: 5.5, y: 18.5, kind: 'pinky' },
	{ x: 12.5, y: 18.5, kind: 'inky' },
	{ x: 19.5, y: 18.5, kind: 'clyde' }
] as const;
const ghosts = [
	{ x: 5.5, y: 22.5, kind: 0, name: 'Блинки' },
	{ x: 10.5, y: 22.5, kind: 1, name: 'Пинки' },
	{ x: 14.5, y: 22.5, kind: 2, name: 'Инки' },
	{ x: 19.5, y: 22.5, kind: 3, name: 'Клайд' }
] as const;
const actors = [...bosses, ...imps, ...ghosts];

const x = (column: number) => world.layout.offsetX + column * world.layout.tileSize;
const y = (row: number) => world.layout.offsetY + row * world.layout.tileSize;
let scale = 1;
world.setMood(true, true);

function label(text: string, cx: number, cy: number, size: number): void {
	ground.font = `600 ${size}px system-ui`;
	ground.textAlign = 'center';
	ground.textBaseline = 'middle';
	ground.lineJoin = 'round';
	ground.lineWidth = size * 0.22;
	ground.strokeStyle = '#190d12';
	ground.strokeText(text, cx, cy);
	ground.fillStyle = '#fff0dd';
	ground.fillText(text, cx, cy);
}

function resize(): void {
	const width = canvas.clientWidth;
	const height = canvas.clientHeight;
	if (!width || !height) return;
	scale = Math.min(window.devicePixelRatio || 1, 2560 / width, 1440 / height);
	canvas.width = backdrop.width = Math.round(width * scale);
	canvas.height = backdrop.height = Math.round(height * scale);
	ground.setTransform(scale, 0, 0, scale, 0, 0);
	world.resize(width, height, scale);
	for (let i = 0; i < 80; i++) world.update(1 / 60);
	const tile = world.layout.tileSize;
	world.drawWorld(ground, lair);
	world.drawMood(
		ground,
		bosses.map((boss) => ({ x: boss.x, y: boss.y, r: 3.2, tint: 0xff3a2a, a: 0.85 }))
	);
	const food = fuelSprites(tile * scale).quiet;
	GRID_DOOM.forEach((row, cy) => row.forEach((token, cx) => {
		if (token === 'DT' && !actors.some((actor) => actor.x === cx + 0.5 && actor.y === cy + 0.5)) {
			ground.drawImage(food, x(cx), y(cy), tile, tile);
		}
	}));
	world.drawLairAir(ground, lair);
	world.drawOverlay(ground);
	const font = Math.max(10, tile * 0.31);
	for (const boss of bosses) label(boss.caption, x(boss.x), y(boss.y - 0.9), font);
	label('Импы', x(12.5), y(17.65), font);
	label('Призраки распада', x(12.5), y(21.3), font);
	for (const ghost of ghosts) label(ghost.name, x(ghost.x), y(ghost.y + 0.65), font * 0.88);
	ctx.resetTransform();
	ctx.drawImage(backdrop, 0, 0);
}

const start = performance.now();
function render(now: number): void {
	const time = (now - start) / 1000;
	const tile = world.layout.tileSize;
	// Only the sprites animate over this comparison frame.
	ctx.resetTransform();
	const side = Math.ceil(2.4 * tile * scale);
	for (const at of actors) {
		const left = Math.floor(x(at.x) * scale - side / 2);
		const top = Math.floor(y(at.y) * scale - side / 2);
		ctx.drawImage(backdrop, left, top, side, side, left, top, side, side);
	}
	ctx.setTransform(scale, 0, 0, scale, 0, 0);
	for (const boss of bosses) {
		drawBoss(ctx, x(boss.x), y(boss.y), tile, time, {
			phase: boss.phase, mode: 'chase', dir: 'DOWN', k: 0, look: { x: 0, y: 1 }
		});
	}
	for (const imp of imps) drawImp(ctx, imp.kind, x(imp.x), y(imp.y), tile, 'RIGHT', time, 1);
	for (const ghost of ghosts) {
		drawGhost(ctx, x(ghost.x), y(ghost.y), tile, time, {
			kind: ghost.kind, mode: 'walk', dir: 'DOWN', k: 0
		});
	}
	requestAnimationFrame(render);
}

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(render);
