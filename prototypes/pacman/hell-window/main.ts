import { GRID_DOOM, DOOM_PICKUP_TILES } from '../../../src/games/pacman/config/mazes/doom';
import { SPLIT_FORM_STUN } from '../../../src/games/pacman/logic/doom/DoomBalance';
import { FRUIT_BODY_RATIO, OrangeHero } from '../../../src/games/pacman/render/actors/hero/FruitHero';
import { splitLight, stunOverlay } from '../../../src/games/pacman/render/doom/bossArt';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import { drawFleshFood } from '../../../src/games/pacman/render/doom/fleshKit';
import { HellBlinkyView } from '../../../src/games/pacman/render/doom/HellBlinkyView';
import { exposedBoss } from './marks';

const tile = 32;
const strip = { x: 6, y: 7, w: 8, h: 3 };
const boss = { x: 5.5, y: 1.5 };
const fit = { tileSize: tile, offsetX: 0, offsetY: 0 };
const before = 0.55;
const duration = before + SPLIT_FORM_STUN + 0.65;
const dpr = Math.min(window.devicePixelRatio || 1, 2);
const world = new DoomWorld(GRID_DOOM, DOOM_PICKUP_TILES);
const map = document.createElement('canvas');
map.width = 1240 * dpr;
map.height = 1340 * dpr;
const floor = map.getContext('2d')!;
floor.scale(dpr, dpr);
world.resize(1240, 1340, dpr);
world.update(0.016);
world.drawWorld(floor);
world.drawMood(floor, []);
const { offsetX, offsetY, tileSize } = world.layout;

const moment = document.querySelector<HTMLInputElement>('#moment')!;
const timeLabel = document.querySelector<HTMLOutputElement>('#time')!;
const replay = document.querySelector<HTMLButtonElement>('#replay')!;
moment.max = String(duration);

const hero = new OrangeHero();
hero.setRadius(tile * FRUIT_BODY_RATIO);
hero.update(1 / 30, {
	x: tile * 2.5, y: tile * boss.y, angle: 0, moving: true, power: false, ending: false, season: 'hell'
});
const hud = document.querySelector<HTMLTemplateElement>('#boss-hud')!;
const cards = (['body', 'floor', 'hud'] as const).map((signal, index) => {
	const canvas = document.querySelectorAll('canvas')[index];
	const bar = (hud.content.firstElementChild as HTMLElement).cloneNode(true) as HTMLElement;
	const status = bar.querySelector<HTMLElement>('.boss-status')!;
	canvas.before(bar);
	canvas.width = strip.w * tile * dpr;
	canvas.height = strip.h * tile * dpr;
	canvas.style.width = `${strip.w * tile}px`;
	canvas.style.height = `${strip.h * tile}px`;
	const ctx = canvas.getContext('2d')!;
	ctx.scale(dpr, dpr);
	return { ctx, signal, bar, status, view: new HellBlinkyView() };
});

function render(t: number) {
	const elapsed = t - before;
	const left = SPLIT_FORM_STUN - elapsed;
	const active = elapsed >= 0 && left > 0;
	moment.value = String(t);
	timeLabel.value = `${elapsed.toFixed(2)} с`;
	const bx = boss.x * tile;
	const by = boss.y * tile;
	for (const { ctx, signal, view, bar, status } of cards) {
		const command = active && signal === 'hud';
		bar.dataset.command = String(command);
		status.textContent = command ? 'БЕЙ СЕЙЧАС' : 'BLINKY';
		ctx.drawImage(
			map, (offsetX + strip.x * tileSize) * dpr, (offsetY + strip.y * tileSize) * dpr,
			strip.w * tileSize * dpr, strip.h * tileSize * dpr, 0, 0, strip.w * tile, strip.h * tile
		);
		if (active && signal === 'floor') splitLight(ctx, bx, by, tile, elapsed, left);
		for (const x of [0.5, 6.5, 7.5]) drawFleshFood(ctx, x * tile, boss.y * tile, tile);
		if (active && signal === 'body') {
			exposedBoss(ctx, bx, by, tile, t);
		} else {
			view.draw(ctx, {
				...boss, phase: 2, state: active ? 'STUNNED' : 'CHASE', shape: 'normal',
				dir: 'LEFT', progress: 0, alpha: 1, intro: 1, look: Math.PI, hit: 0, echo: false
			}, fit, t);
		}
		if (active) stunOverlay(ctx, bx, by, tile, t, 0);
		hero.draw(ctx);
	}
}

let frame = 0;
moment.oninput = () => {
	cancelAnimationFrame(frame);
	render(moment.valueAsNumber);
};
replay.onclick = () => {
	cancelAnimationFrame(frame);
	const start = performance.now();
	const advance = (now: number) => {
		const t = Math.min(duration, (now - start) / 1000);
		render(t);
		if (t < duration) frame = requestAnimationFrame(advance);
	};
	render(0);
	frame = requestAnimationFrame(advance);
};
render(before + 0.24);
