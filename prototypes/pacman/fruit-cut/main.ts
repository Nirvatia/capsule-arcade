import { GRID_DOOM } from '../../../src/games/pacman/config/mazes/grid_doom';
import { FRUIT_BODY_RATIO, MelonHero, OrangeHero } from '../../../src/games/pacman/render/actors/hero/FruitHero';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import { HellBlinkyView } from '../../../src/games/pacman/render/doom/HellBlinkyView';
import { drawFleshFood, drawFleshEnergizer } from '../../../src/games/pacman/render/doom/fleshKit';
import { CutMelon, CutOrange } from './cuts';

const view = document.querySelector('canvas')!;
const ctx = view.getContext('2d')!;
const world = new DoomWorld(GRID_DOOM, []);
const boss = new HellBlinkyView();
const scene = document.createElement('canvas');
const bg = scene.getContext('2d')!;
const buttons = document.querySelectorAll('button');
let fruit: 'orange' | 'melon' = 'orange';
let look: 'current' | 'cut' = 'current';
const heroTypes = {
	orange: { current: OrangeHero, cut: CutOrange },
	melon: { current: MelonHero, cut: CutMelon }
};

function render() {
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.drawImage(scene, 0, 0);
	const { offsetX, offsetY, tileSize: s } = world.layout;
	const hero = new heroTypes[fruit][look]();
	hero.setRadius(s * FRUIT_BODY_RATIO);
	const state = { x: offsetX + 9.5 * s, y: offsetY + 8.5 * s,
		angle: 0, moving: true, power: false, ending: false, season: 'hell' as const };
	hero.update(1 / 30, state);
	ctx.save();
	ctx.scale(view.width / view.clientWidth, view.height / view.clientHeight);
	hero.draw(ctx);
	ctx.restore();
	for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.fruit === fruit || b.dataset.look === look));
}

function layout() {
	const w = view.clientWidth, h = view.clientHeight;
	const d = Math.min(window.devicePixelRatio || 1, 2);
	scene.width = view.width = Math.round(w * d);
	scene.height = view.height = Math.round(h * d);
	world.resize(w, h, d);
	world.setMood(false, false);
	bg.setTransform(view.width / w, 0, 0, view.height / h, 0, 0);
	world.drawWorld(bg);
	const { offsetX, offsetY, tileSize: s } = world.layout;
	GRID_DOOM.forEach((row, y) => row.forEach((token, x) => {
		const cx = offsetX + (x + 0.5) * s, cy = offsetY + (y + 0.5) * s;
		if (token === 'DT' && !(y === 8 && x >= 5 && x <= 9)) drawFleshFood(bg, cx, cy, s);
		if (token === 'EU') drawFleshEnergizer(bg, cx, cy, s, 0.4);
	}));
	boss.draw(bg, { x: 13.5, y: 8.5, phase: 2, state: 'CHASE', shape: 'normal', dir: 'LEFT',
		progress: 0, alpha: 1, intro: 1, look: Math.PI, hit: 0, echo: false }, world.layout, 0.4);
	world.drawMood(bg, []);
	world.drawOverlay(bg);
	// Crop in logical pixels so the contact sheet keeps both actors at playing size.
	view.dataset.crop = JSON.stringify([offsetX + 7 * s, offsetY + 6.5 * s, 9 * s, 4 * s].map(Math.round));
	render();
}

for (const b of buttons) b.onclick = () => {
	if (b.dataset.fruit) fruit = b.dataset.fruit === 'melon' ? 'melon' : 'orange';
	if (b.dataset.look) look = b.dataset.look === 'cut' ? 'cut' : 'current';
	render();
};
window.addEventListener('resize', layout);
layout();
