import { DOOM_PICKUP_TILES, GRID_DOOM } from '../../../src/games/pacman/config/mazes/doom';
import type { DoomPickupKind } from '../../../src/games/pacman/logic/doom/DoomPickupModel';
import { drawRebel } from '../../../src/games/pacman/render/actors/hero/rebelArt';
import { ABYSS_AT_REST } from '../../../src/games/pacman/render/doom/abyssLair';
import { core } from '../../../src/games/pacman/render/doom/bossArt';
import {
	drawCrystalCore,
	drawCrystalSocket
} from '../../../src/games/pacman/render/doom/crystalEnergizer';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import { fuelSprites } from '../../../src/games/pacman/render/doom/fuelArt';
import { drawBoss, drawGhost } from '../../../src/games/pacman/render/doom/hellActors';
import {
	drawPickupPad,
	drawPickupVisual,
	PICKUP_ARRIVAL
} from '../../../src/games/pacman/render/doom/pickupSpawnArt';
import {
	REFERENCES,
	referenceButtons,
	referenceNavigation,
	type Choice
} from '../common/referenceUi';
import {
	actors,
	attackSheet,
	bossEffects,
	weapons,
	worldEffects,
	type Clip,
	type Row
} from './sheets';

const pages = {
	scene: 'hell',
	boss: 'boss',
	attacks: 'attacks',
	fx: 'fxWeapons',
	weapons: 'fxWeapons',
	'fx-weapons': 'fxWeapons',
	'fx-boss': 'fxBoss',
	'fx-world': 'fxWorld'
} as const;
type Page = keyof typeof pages;
const requested = document.documentElement.dataset.view;
const view = requested && Object.hasOwn(pages, requested) ? (requested as Page) : 'scene';
const filename = `hell-reference-${view}`;
const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d', { alpha: false })!;
const download = document.querySelector<HTMLButtonElement>('#download')!;
const options = document.querySelector<HTMLElement>('#options')!;
const frames = document.querySelector<HTMLElement>('#frames')!;
const heading = document.querySelector('h1')!;
const status = document.querySelector<HTMLElement>('#status')!;
const title = REFERENCES[pages[view]][1];
heading.textContent = title;
document.title = `Pac-Man · ${title}`;
canvas.setAttribute('aria-label', title);
referenceNavigation(pages[view], document.querySelector('nav')!);
document.body.classList.toggle('full', view === 'scene');

download.onclick = () => {
	const link = document.createElement('a');
	link.download = `${filename}-${canvas.dataset.state ?? 'frame'}.png`;
	link.href = canvas.toDataURL('image/png');
	link.click();
};

const TIME = 4.65;
const sceneChoices = [
	['day', 'День'],
	['weapons', 'Все предметы'],
	['storm', 'Пепельная буря'],
	['night', 'Ночь'],
	['split', 'Распад · Энерджайзеры']
] as const;
type SceneState = (typeof sceneChoices)[number][0];

const propKinds: readonly DoomPickupKind[] = ['berserk', 'plasma', 'bfg', 'medkit'];
const sceneWorld = new DoomWorld(GRID_DOOM, DOOM_PICKUP_TILES);
let mood = '';

function drawLevel(choice: SceneState): void {
	const width = Math.max(1, canvas.clientWidth);
	const height = Math.max(1, canvas.clientHeight);
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	canvas.width = Math.round(width * dpr);
	canvas.height = Math.round(height * dpr);
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	sceneWorld.resize(width, height, dpr);
	const storm = choice === 'storm' || choice === 'night';
	const night = choice === 'night';
	const split = choice === 'split';
	const nextMood = `${storm},${night}`;
	if (mood !== nextMood) {
		sceneWorld.setMood(storm, night);
		for (let i = 0; i < 80; i++) sceneWorld.update(0.1);
		mood = nextMood;
	}
	const { tileSize: tile, offsetX, offsetY } = sceneWorld.layout;
	const X = (x: number) => offsetX + x * tile;
	const Y = (y: number) => offsetY + y * tile;
	const pickups = DOOM_PICKUP_TILES.flatMap((p, index) => {
		if (split || (choice !== 'weapons' && index !== 2)) return [];
		return [
			{
				x: X(p.x + 0.5),
				y: Y(p.y + 0.5),
				tile,
				kind: propKinds[index],
				time: TIME,
				age: PICKUP_ARRIVAL,
				phase: 0,
				ready: true
			}
		];
	});
	const crystals = GRID_DOOM.flatMap((line, y) =>
		line.flatMap((token, x) => (token === 'EU' ? [{ x: x + 0.5, y: y + 0.5 }] : []))
	);
	sceneWorld.drawWorld(ctx, ABYSS_AT_REST);
	for (const pickup of pickups) drawPickupPad(ctx, pickup);
	if (split) for (const p of crystals) drawCrystalSocket(ctx, X(p.x), Y(p.y), tile, TIME);
	sceneWorld.drawMood(
		ctx,
		split ? crystals.map((p) => ({ ...p, r: 2.3, a: 0.8, tint: 0xf05ade })) : []
	);
	sceneWorld.drawLairAir(ctx, ABYSS_AT_REST);
	const sprite = fuelSprites(tile * dpr).quiet;
	let count = 0;
	for (const [row, cells] of GRID_DOOM.entries())
		for (const [column, token] of cells.entries()) {
			if (token !== 'DT') continue;
			ctx.drawImage(sprite, X(column), Y(row), tile, tile);
			count++;
		}
	for (const pickup of pickups) drawPickupVisual(ctx, pickup);
	if (split) {
		for (const p of crystals) drawCrystalCore(ctx, X(p.x), Y(p.y), tile, TIME);
		core(ctx, X(12.5), Y(10.5), tile, TIME);
		for (const kind of [0, 1, 2, 3] as const) {
			drawGhost(ctx, X(5.5 + kind * 4.4), Y(6.5), tile, TIME, {
				kind,
				mode: 'walk',
				dir: kind % 2 ? 'LEFT' : 'RIGHT',
				k: 0
			});
		}
	} else {
		drawBoss(ctx, X(12.5), Y(10.5), tile, TIME, {
			phase: night ? 3 : storm ? 2 : 1,
			mode: 'chase',
			dir: 'DOWN',
			k: 0,
			look: { x: 0, y: 1 }
		});
	}
	drawRebel(ctx, X(10.5), Y(20.5), tile, TIME, { hero: 'blitz', run: 1, vx: 1, dist: 0.88 });
	sceneWorld.drawOverlay(ctx);
	canvas.dataset.state = choice;
	canvas.dataset.fuel = String(count);
	canvas.dataset.pickups = String(pickups.length);
	canvas.dataset.crystals = String(split ? crystals.length : 0);
	status.textContent = sceneChoices.find(([key]) => key === choice)![1];
}

const GAP = 14;
const MARGIN = 19;
const SHADE = '#120e13';
const frameChoices = [
	['all', 'Все кадры'],
	['0', 'Первый'],
	['1', 'Второй'],
	['2', 'Третий']
] as const;
type FrameChoice = (typeof frameChoices)[number][0];

function prepareTerrain() {
	const terrain = document.createElement('canvas');
	terrain.width = 1600;
	terrain.height = 1230;
	const terrainCtx = terrain.getContext('2d', { alpha: false })!;
	const world = new DoomWorld(GRID_DOOM, []);
	world.resize(terrain.width, terrain.height, 1);
	world.update(1 / 60);
	world.drawWorld(terrainCtx, ABYSS_AT_REST);
	world.drawMood(terrainCtx);
	world.drawLairAir(terrainCtx, ABYSS_AT_REST);
	world.drawOverlay(terrainCtx);
	return { terrain, layout: world.layout };
}

function setupSheet(rows: readonly Row[]): void {
	const { terrain, layout: base } = prepareTerrain();
	let topic = rows[0].id;
	let frame: FrameChoice = 'all';
	const topics: Choice<string>[] = rows.map((row) => [row.id, row.title]);

	function drawSheet(): void {
		const row = rows.find((r) => r.id === topic)!;
		const all = frame === 'all';
		const chosen = all ? row.frames : [row.frames[Number(frame)]];
		const cellW = all ? 367 : 735;
		const cellH = all ? 218 : 435;
		canvas.width = MARGIN * 2 + cellW * chosen.length + GAP * (chosen.length - 1);
		canvas.height = MARGIN * 2 + cellH + 76;
		ctx.fillStyle = SHADE;
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.font = '650 19px system-ui, sans-serif';
		ctx.fillStyle = '#f6e5d6';
		ctx.fillText(row.title, MARGIN, MARGIN + 23);

		for (const [i, [caption, paint]] of chosen.entries()) {
			const x = MARGIN + i * (cellW + GAP);
			const y = MARGIN + 37;
			const tile = cellW / (row.width ?? 8.6);
			const left = row.focus.x - cellW / tile / 2;
			const upper = row.focus.y - cellH / tile / 2;
			const unit = base.tileSize / tile;
			ctx.save();
			ctx.translate(x, y);
			ctx.beginPath();
			ctx.rect(0, 0, cellW, cellH);
			ctx.clip();
			ctx.drawImage(
				terrain,
				base.offsetX + left * base.tileSize,
				base.offsetY + upper * base.tileSize,
				cellW * unit,
				cellH * unit,
				0,
				0,
				cellW,
				cellH
			);
			const offsetX = -left * tile;
			const offsetY = -upper * tile;
			paint({
				ctx,
				tile,
				width: cellW,
				height: cellH,
				layout: { tileSize: tile, offsetX, offsetY },
				X: (col) => offsetX + col * tile,
				Y: (line) => offsetY + line * tile
			});
			ctx.restore();
			ctx.font = '500 14px system-ui, sans-serif';
			ctx.fillStyle = '#c9b8b2';
			ctx.fillText(caption, x, y + cellH + 22, cellW);
		}
		canvas.dataset.state = topic;
		canvas.dataset.frame = frame;
		status.textContent = row.title;
	}
	referenceButtons(options, 'Что показать', topics, topic, (value) => {
		topic = value;
		drawSheet();
	});
	referenceButtons(frames, 'Кадр', frameChoices, frame, (value) => {
		frame = value;
		drawSheet();
	});
	drawSheet();
}

function setupAnimation(clips: readonly Clip[]): void {
	const { terrain, layout: base } = prepareTerrain();
	const width = 960;
	const height = 496;
	canvas.width = width;
	canvas.height = height;
	const toggle = document.createElement('button');
	toggle.type = 'button';
	const restart = document.createElement('button');
	restart.type = 'button';
	restart.textContent = 'С начала';
	const seek = document.createElement('input');
	seek.type = 'range';
	seek.min = '0';
	seek.step = '0.01';
	seek.setAttribute('aria-label', 'Позиция в анимации');
	const clock = document.createElement('output');
	frames.append(toggle, restart, seek, clock);
	let clip = clips[0];
	let time = 0;
	let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
	let tick = 0;
	let previous: number | undefined;

	function draw(): void {
		const tile = width / clip.width;
		const left = clip.focus.x - width / tile / 2;
		const top = clip.focus.y - height / tile / 2;
		const unit = base.tileSize / tile;
		ctx.fillStyle = SHADE;
		ctx.fillRect(0, 0, width, height);
		ctx.drawImage(
			terrain,
			base.offsetX + left * base.tileSize,
			base.offsetY + top * base.tileSize,
			width * unit,
			height * unit,
			0,
			0,
			width,
			height
		);
		const offsetX = -left * tile;
		const offsetY = -top * tile;
		ctx.save();
		clip.draw(
			{
				ctx,
				tile,
				width,
				height,
				layout: { tileSize: tile, offsetX, offsetY },
				X: (col) => offsetX + col * tile,
				Y: (row) => offsetY + row * tile
			},
			time
		);
		ctx.restore();
		seek.value = String(time);
		clock.value = time.toFixed(1) + ' / ' + clip.duration.toFixed(1) + ' c';
		canvas.dataset.state = clip.id;
		let label = clip.cues[0][1];
		for (const [start, cue] of clip.cues) {
			if (start > time) break;
			label = cue;
		}
		canvas.dataset.cue = label;
		if (status.textContent !== label) status.textContent = label;
	}

	function animate(now: number): void {
		const dt = previous === undefined ? 0 : Math.min(0.05, (now - previous) / 1000);
		previous = now;
		time = (time + dt) % clip.duration;
		draw();
		tick = requestAnimationFrame(animate);
	}

	function playback(active: boolean): void {
		cancelAnimationFrame(tick);
		playing = active;
		previous = undefined;
		toggle.textContent = playing ? 'Пауза' : 'Воспроизвести';
		if (playing) tick = requestAnimationFrame(animate);
	}

	function select(value: string): void {
		clip = clips.find(({ id }) => id === value)!;
		time = 0;
		seek.max = String(clip.duration);
		previous = undefined;
		draw();
	}

	toggle.onclick = () => playback(!playing);
	restart.onclick = () => select(clip.id);
	seek.oninput = () => {
		playback(false);
		time = Number(seek.value);
		draw();
	};
	referenceButtons(
		options,
		'Что показать',
		clips.map(({ id, title }) => [id, title]),
		clip.id,
		select
	);
	select(clip.id);
	playback(playing);
}

if (view === 'scene') {
	let choice: SceneState = 'day';
	referenceButtons(options, 'Состояние ада', sceneChoices, choice, (value) => {
		choice = value;
		drawLevel(choice);
	});
	new ResizeObserver(() => drawLevel(choice)).observe(canvas);
	drawLevel(choice);
} else if (view === 'boss') {
	setupSheet(actors);
} else {
	setupAnimation(
		{
			attacks: attackSheet,
			fx: weapons,
			weapons,
			'fx-weapons': weapons,
			'fx-boss': bossEffects,
			'fx-world': worldEffects
		}[view]
	);
}
download.disabled = false;
document.body.dataset.ready = 'true';
