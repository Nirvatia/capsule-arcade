import { GRID_DOOM, DOOM_PICKUP_TILES } from '../../../src/games/pacman/config/mazes/doom';
import { largeBoardHudLayoutFor } from '../../../src/games/pacman/config/hudLayout';
import { BOSS_HP, PHASE_THRESHOLDS, PLAYER_MAX_HP } from '../../../src/games/pacman/logic/doom/DoomBalance';
import { FRUIT_BODY_RATIO, OrangeHero } from '../../../src/games/pacman/render/actors/hero/FruitHero';
import { boardPlacement } from '../../../src/games/pacman/render/common/boardScale';
import { DOOM_TILE } from '../../../src/games/pacman/render/doom/DoomBake';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import { drawFleshEnergizer } from '../../../src/games/pacman/render/doom/fleshKit';
import { fuelLight, fuelSprites } from '../../../src/games/pacman/render/doom/fuelArt';
import { drawGhost } from '../../../src/games/pacman/render/doom/hellActors';
import { HellBlinkyView } from '../../../src/games/pacman/render/doom/HellBlinkyView';
import type { HudSnapshot } from '../../../src/games/pacman/ui/hud/hudSnapshot';
import { showHud } from './hud';
import { coreLooks } from './coreLooks';

const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const splitBackdrop = document.createElement('canvas');
const splitCtx = splitBackdrop.getContext('2d')!;
const buttons = document.querySelectorAll<HTMLButtonElement>('[data-phase]');
const coreChoices = document.querySelector<HTMLElement>('#core-choices')!;
const coreButtons = coreChoices.querySelectorAll<HTMLButtonElement>('[data-core]');
const world = new DoomWorld(GRID_DOOM, DOOM_PICKUP_TILES);
const hero = new OrangeHero();
const boss = new HellBlinkyView();
const rows = GRID_DOOM.length;
const cols = GRID_DOOM[0].length;
const heroAt = { x: 8.5, y: 18.5 };
const bossAt = { x: 17.5, y: 18.5 };
const states = [
	{ hp: 1275, heroHp: 3, ammo: 0.30 },
	{ hp: 780, heroHp: 2, ammo: 0.64 },
	{ hp: 235, heroHp: 1, ammo: 0.86 },
	{ hp: 1000, heroHp: 2, ammo: 0 }
];
let selection = new URLSearchParams(location.search).has('core') ? 3 : 1;
let coreLook = 'heart';

function snapshot(): HudSnapshot {
	const { hp, heroHp, ammo } = states[selection];
	const split = selection === 3 ? { left: 12, eaten: 2 } : null;
	return {
		state: 'playing', underPause: 'playing', paused: false, fade: 0, phase: '', afterDeath: false,
		remaining: 0, duration: 0, profile: 'pacman', world: 'hell', level: 5, score: 12480,
		highScore: 24800, lives: 3, dots: 0, timer: null, power: null, ability: null, fruits: [],
		boss: {
			name: 'hell', phase: split ? 2 : selection + 1, hp, hpMax: BOSS_HP,
			marks: PHASE_THRESHOLDS.map((mark) => mark / BOSS_HP),
			playerHp: heroHp, playerHpMax: PLAYER_MAX_HP, weapon: split ? '' : 'plasma',
			rush: 0, charge: 0, capacity: split ? 0 : 1, refused: 0, food: ammo, segments: 1,
			split, defeated: false, rewardOffered: false
		},
		station: null
	};
}

function drawCoreChoice() {
	const { offsetX, offsetY, tileSize: tile } = world.layout;
	const dpr = window.devicePixelRatio || 1;
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.drawImage(splitBackdrop, 0, 0);
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	coreLooks[coreLook](ctx, offsetX + bossAt.x * tile, offsetY + bossAt.y * tile, tile, 0.45);
	for (const button of coreButtons) button.setAttribute('aria-pressed', String(button.dataset.core === coreLook));
}

function render() {
	const { width, height } = canvas.getBoundingClientRect();
	const dpr = window.devicePixelRatio || 1;
	canvas.width = Math.round(width * dpr);
	canvas.height = Math.round(height * dpr);
	const hud = largeBoardHudLayoutFor(width, height);
	world.resize(width, height, dpr);
	if (hud.mode === 'stack') {
		// Reserve room for the prototype's phase buttons above the real HUD.
		const board = boardPlacement(width, height, cols, rows, DOOM_TILE, hud.top + 44, hud.bottom, hud.heightShare);
		Object.assign(world, { sc: board.scale, wx: board.x, wy: board.y });
	}
	const layout = world.layout;
	const { tileSize: tile, offsetX, offsetY } = layout;
	const snap = snapshot();
	const bossState = snap.boss!;
	const { phase, split } = bossState;

	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	world.drawWorld(ctx);
	world.drawMood(ctx, [
		{ ...heroAt, r: 6.5, tint: 0xffe2b0, a: 1 }, { ...bossAt, r: 3.2, tint: 0xff3a2a, a: 0.85 }
	]);
	const { quiet, lit } = fuelSprites(tile * dpr);
	for (const [row, tokens] of GRID_DOOM.entries()) {
		for (const [col, token] of tokens.entries()) {
			const x = offsetX + col * tile, y = offsetY + row * tile;
			if (token === 'EU' && split) drawFleshEnergizer(ctx, x + tile / 2, y + tile / 2, tile, 0.45);
			if (token !== 'DT' || (row === 18 && ((col >= 4 && col <= 8) || col === 17))) continue;
			ctx.drawImage(quiet, x, y, tile, tile);
			const alpha = fuelLight(col + 0.5 - heroAt.x);
			if (row === 18 && alpha > 0) {
				ctx.globalAlpha = alpha;
				ctx.drawImage(lit, x, y, tile, tile);
				ctx.globalAlpha = 1;
			}
		}
	}
	if (split) {
		drawGhost(ctx, offsetX + 11.5 * tile, offsetY + 8.5 * tile, tile, 0.45,
			{ kind: 1, dir: 'UP', mode: 'fright', k: 0 });
		drawGhost(ctx, offsetX + 10.5 * tile, offsetY + 16.5 * tile, tile, 0.45,
			{ kind: 3, dir: 'LEFT', mode: 'fright', k: 0 });
	} else {
		boss.draw(ctx, { ...bossAt, phase, state: 'CHASE', dir: 'LEFT', shape: 'normal',
			progress: 0, alpha: 1, intro: 1, look: Math.PI, hit: 0, echo: false }, layout, 0.45);
	}
	hero.setRadius(tile * FRUIT_BODY_RATIO);
	hero.update(0, { x: offsetX + heroAt.x * tile, y: offsetY + heroAt.y * tile,
		angle: 0, moving: true, power: false, ending: false, season: 'hell' });
	hero.draw(ctx);
	world.drawOverlay(ctx);
	if (split) {
		splitBackdrop.width = canvas.width;
		splitBackdrop.height = canvas.height;
		splitCtx.drawImage(canvas, 0, 0);
		drawCoreChoice();
	}

	showHud(snap, hud.mode, hud.scale);
	coreChoices.hidden = !split;
	for (const button of buttons) button.setAttribute('aria-pressed', String(Number(button.dataset.phase) === selection));
}

for (const button of buttons) button.onclick = () => {
	selection = Number(button.dataset.phase);
	render();
};
for (const button of coreButtons) button.onclick = () => {
	coreLook = button.dataset.core!;
	drawCoreChoice();
};
window.addEventListener('resize', render);
render();
