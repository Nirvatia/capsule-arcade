import { GRID_DOOM, DOOM_PICKUP_TILES } from '../../../src/games/pacman/config/mazes/doom';
import { FRUIT_BODY_RATIO, OrangeHero } from '../../../src/games/pacman/render/actors/hero/FruitHero';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import { HellBlinkyView } from '../../../src/games/pacman/render/doom/HellBlinkyView';
import { fleshFoodSprite } from '../../../src/games/pacman/render/doom/fleshKit';
import { fuelLight, fuelSprites } from '../../../src/games/pacman/render/doom/fuelArt';
import { ember, tooth } from './art';

const view = document.querySelector('canvas')!;
const ctx = view.getContext('2d')!;
const scene = document.createElement('canvas');
const world = new DoomWorld(GRID_DOOM, DOOM_PICKUP_TILES);
const background = scene.getContext('2d')!;
const heroAt = { x: 8.5, y: 18.5 };
const bossAt = { x: 17.5, y: 18.5 };
const boss = new HellBlinkyView();
const fuelButtons = document.querySelectorAll<HTMLButtonElement>('[data-fuel]');
const stateButtons = document.querySelectorAll<HTMLButtonElement>('[data-state]');
const replay = document.querySelector<HTMLButtonElement>('#replay')!;
const charge = document.querySelector<HTMLLabelElement>('#charge')!;
const meter = charge.querySelector('progress')!;
type Sprite = 'current' | 'cell' | 'tooth' | 'ember' | 'quiet';
type Fuel = Sprite | 'near' | 'pickup';
let fuel: Fuel = 'cell';
let full = false;
let sprites: Record<Sprite, HTMLCanvasElement>;
let hero: OrangeHero;
let scaleX = 1;
let scaleY = 1;
const speed = 5.2;
const distance = 6.2;
const runTime = distance / speed;
const duration = runTime + 0.3;
let elapsed = 0;
let animation = 0;

function spriteFor(draw: typeof tooth, size: number) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = Math.round(size);
	const sprite = canvas.getContext('2d')!;
	draw(sprite, canvas.width / 2, canvas.height / 2, canvas.width);
	return canvas;
}

function resize() {
	const { width, height } = view.getBoundingClientRect();
	const dpr = window.devicePixelRatio || 1;
	view.width = scene.width = Math.round(width * dpr);
	view.height = scene.height = Math.round(height * dpr);
	scaleX = view.width / width;
	scaleY = view.height / height;
	world.resize(width, height, dpr);
	const { offsetX, offsetY, tileSize: tile } = world.layout;
	background.setTransform(scaleX, 0, 0, scaleY, 0, 0);
	world.drawWorld(background);
	world.drawMood(background, [
		{ ...heroAt, r: 6.5, tint: 0xffe2b0, a: 1 },
		{ ...bossAt, r: 3.2, tint: 0xff3a2a, a: 0.85 }
	]);

	hero = new OrangeHero();
	hero.setRadius(tile * FRUIT_BODY_RATIO);
	hero.update(1 / 30, {
		x: offsetX + heroAt.x * tile, y: offsetY + heroAt.y * tile, angle: 0,
		moving: true, power: false, ending: false, season: 'hell'
	});
	const spriteSize = tile * dpr;
	const { quiet, lit } = fuelSprites(spriteSize);
	sprites = {
		current: fleshFoodSprite(spriteSize),
		cell: lit,
		tooth: spriteFor(tooth, spriteSize * 2),
		ember: spriteFor(ember, spriteSize * 2),
		quiet
	};
	render();
}

function render(dt = 0) {
	const layout = world.layout;
	const { offsetX, offsetY, tileSize: tile } = layout;
	const heroX = heroAt.x + Math.min(distance, elapsed * speed);
	const last = full ? 8 : Math.floor(heroX - 0.5);
	const glowAge = elapsed - (last + 0.5 - heroAt.x) / speed;
	const flash = fuel === 'pickup' && last > 8 ? Math.max(0, 1 - glowAge / 0.16) : 0;
	const sprite = sprites[fuel === 'near' || fuel === 'pickup' ? 'quiet' : fuel];
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.clearRect(0, 0, view.width, view.height);
	ctx.drawImage(scene, 0, 0);
	ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
	ctx.globalAlpha = full ? 0.45 : 1;
	for (const [row, tokens] of GRID_DOOM.entries()) {
		for (const [col, token] of tokens.entries()) {
			if (token !== 'DT' || (row === 18 && ((col >= 4 && col <= last) || col === 17))) continue;
			const x = offsetX + col * tile;
			const y = offsetY + row * tile;
			ctx.drawImage(sprite, x, y, tile, tile);
			const ahead = col + 0.5 - heroX;
			const brightness = fuelLight(ahead);
			if (fuel === 'near' && !full && row === 18 && brightness > 0) {
				ctx.globalAlpha = brightness;
				ctx.drawImage(sprites.cell, x, y, tile, tile);
				ctx.globalAlpha = 1;
			}
		}
	}
	ctx.globalAlpha = 1;
	if (flash > 0) {
		ctx.save();
		ctx.translate(offsetX + (last + 0.5) * tile, offsetY + heroAt.y * tile);
		ctx.rotate(-0.49);
		ctx.globalAlpha = flash;
		ctx.fillStyle = '#ffe797';
		const spark = tile * (0.25 + 0.1 * (1 - flash));
		ctx.fillRect(-spark / 2, -tile * 0.045, spark, tile * 0.09);
		ctx.restore();
	}
	boss.draw(ctx, { ...bossAt, phase: 1, state: 'CHASE', dir: 'LEFT',
		shape: 'normal', progress: 0, alpha: 1, intro: 1, look: Math.PI, hit: 0, echo: false },
		layout, 0.45);
	hero.update(dt, {
		x: offsetX + heroX * tile, y: offsetY + heroAt.y * tile, angle: 0,
		moving: elapsed < runTime, power: false, ending: false, season: 'hell'
	});
	hero.draw(ctx);
	world.drawOverlay(ctx);

	for (const button of fuelButtons) button.setAttribute('aria-pressed', String(button.dataset.fuel === fuel));
	for (const button of stateButtons) button.setAttribute('aria-pressed', String((button.dataset.state === 'full') === full));
	charge.hidden = fuel !== 'pickup';
	charge.dataset.flash = String(flash > 0);
	meter.value = full ? meter.max : Math.min(meter.max, last - 8);
}

function reset() {
	cancelAnimationFrame(animation);
	elapsed = 0;
	hero.reset();
	render();
}

for (const button of fuelButtons) button.onclick = () => {
	fuel = button.dataset.fuel as Fuel;
	reset();
};
for (const button of stateButtons) button.onclick = () => {
	full = button.dataset.state === 'full';
	reset();
};
replay.onclick = () => {
	reset();
	const start = performance.now();
	const tick = (now: number) => {
		const next = Math.min(duration, (now - start) / 1000);
		const dt = next - elapsed;
		elapsed = next;
		render(dt);
		if (elapsed < duration) animation = requestAnimationFrame(tick);
	};
	animation = requestAnimationFrame(tick);
};
window.addEventListener('resize', resize);
resize();
