import { flushSync, mount, unmount } from 'svelte';
import type { GridMatrix } from '../../../src/games/pacman/config/gridConfig';
import { bossHudLayoutFor, hudLayoutFor } from '../../../src/games/pacman/config/hudLayout';
import {
	firstLevelOfSeason,
	seasonForLevel,
	secretSeason,
	stationSeason,
	type SeasonName
} from '../../../src/games/pacman/logic/level/SeasonCatalog';
import { stationLayout } from '../../../src/games/pacman/logic/station/stationLayout';
import type { QuarantineRing } from '../../../src/games/pacman/logic/station/StationSquad';
import { SEASON_GHOST, drawCuteGhost } from '../../../src/games/pacman/render/actors/cuteGhost';
import { drawRebel } from '../../../src/games/pacman/render/actors/hero/rebelArt';
import {
	ArcadeView,
	type ArcadeGhostLook
} from '../../../src/games/pacman/render/arcade/ArcadeView';
import { ArcadeScreen } from '../../../src/games/pacman/render/arcade/ArcadeScreen';
import { drawIntermission } from '../../../src/games/pacman/render/arcade/ArcadeIntermission';
import { MeadowWorld } from '../../../src/games/pacman/render/seasons/meadow/MeadowWorld';
import { meadowThemeFor } from '../../../src/games/pacman/render/seasons/meadow/meadowThemes';
import { B7World } from '../../../src/games/pacman/render/station/b7/B7World';
import { IDLE_PROPS } from '../../../src/games/pacman/render/station/b7/b7Props';
import {
	drawHeroGlow,
	drawLurkerEye,
	drawPretender
} from '../../../src/games/pacman/render/station/pretender';
import {
	drawGoal,
	drawHiveZone,
	drawStun,
	drawVibration
} from '../../../src/games/pacman/render/station/stationProps';
import type { GridLayout } from '../../../src/games/pacman/render/maze/GridView';
import type { HudSnapshot, HudWorld } from '../../../src/games/pacman/ui/hud/hudSnapshot';
import ArcadeHud from '../../../src/games/pacman/ui/hud/ArcadeHud.svelte';
import SeasonHud from '../../../src/games/pacman/ui/hud/season/SeasonHud.svelte';
import SeasonHudStack from '../../../src/games/pacman/ui/hud/season/SeasonHudStack.svelte';
import StationHud from '../../../src/games/pacman/ui/hud/season/StationHud.svelte';
import {
	REFERENCES,
	referenceButtons,
	referenceNavigation,
	type Choice
} from '../common/referenceUi';

type View = SeasonName | 'arcade' | 'station';
type Point = readonly [x: number, y: number];
const TIME = 4.65;
const KINDS = ['BLINKY', 'PINKY', 'INKY', 'CLYDE'] as const;
const VIEWS: readonly string[] = ['spring', 'summer', 'autumn', 'winter', 'arcade', 'station'];
const requested = document.documentElement.dataset.view ?? '';
const view: View = VIEWS.includes(requested) ? (requested as View) : 'spring';
const title = REFERENCES[view][1];
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const ctx = canvas.getContext('2d', { alpha: false })!;
const hudTarget = document.querySelector<HTMLElement>('#hud')!;
const controls = document.querySelector<HTMLElement>('#states')!;
const status = document.querySelector<HTMLElement>('#status')!;
document.title = `Pac-Man · ${title}`;
document.querySelector('h1')!.textContent = title;
canvas.setAttribute('aria-label', title);
referenceNavigation(view, document.querySelector('nav')!);

interface Frame {
	readonly width: number;
	readonly height: number;
	readonly dpr: number;
}

interface Scene {
	readonly choices: readonly Choice<string>[];
	draw(frame: Frame, choice: string): HudSnapshot;
}

const noop = () => undefined;
let hud: Record<string, unknown> | undefined;
function showHud(frame: Frame, snap: HudSnapshot): void {
	if (hud) void unmount(hud);
	const layout = hudLayoutFor(frame.width, frame.height);
	const base = { snap, scale: layout.scale, onpause: noop, onfire: noop };
	if (snap.world === 'secret') {
		hud = mount(ArcadeHud, { target: hudTarget, props: { snap } });
	} else if (snap.world === 'station') {
		const bossLayout = bossHudLayoutFor(frame.width, frame.height);
		hud = mount(StationHud, {
			target: hudTarget,
			props: { ...base, mode: bossLayout.mode, scale: bossLayout.scale * 0.85 }
		});
	} else if (layout.mode === 'side') {
		hud = mount(SeasonHud, { target: hudTarget, props: base });
	} else {
		hud = mount(SeasonHudStack, { target: hudTarget, props: base });
	}
	flushSync();
}

function readings(world: HudWorld, patch: Partial<HudSnapshot> = {}): HudSnapshot {
	return {
		state: 'playing',
		underPause: 'playing',
		paused: false,
		fade: 0,
		phase: '',
		afterDeath: false,
		remaining: 0,
		duration: 0,
		profile: 'pacman',
		world,
		level: 1,
		score: 1240,
		highScore: 5600,
		lives: 3,
		dots: 0,
		timer: null,
		power: null,
		ability: null,
		fruits: [],
		boss: null,
		station: null,
		...patch
	};
}

/** Snap a chosen composition point onto the nearest open corridor in the actual level map. */
function corridor(grid: GridMatrix, want: Point): Point {
	let best: Point = want;
	let distance = Infinity;
	for (const [y, line] of grid.entries()) {
		for (const [x, tile] of line.entries()) {
			if (tile !== 'DT' && tile !== 'FL' && tile !== 'PM') continue;
			const d = (want[0] - x - 0.5) ** 2 + (want[1] - y - 0.5) ** 2;
			if (d < distance) {
				distance = d;
				best = [x + 0.5, y + 0.5];
			}
		}
	}
	return best;
}

function screen(layout: GridLayout, [x, y]: Point): Point {
	return [layout.offsetX + x * layout.tileSize, layout.offsetY + y * layout.tileSize];
}

function meadow(season: SeasonName): Scene {
	const level = firstLevelOfSeason(season);
	const { grid } = seasonForLevel(level);
	const world = new MeadowWorld(grid, meadowThemeFor(season)!);
	const hero = corridor(grid, [12.5, 20.5]);
	const ghosts = [
		[5.5, 4.5],
		[18.5, 8.5],
		[4.5, 18.5],
		[20.5, 17.5]
	].map(([x, y]) => corridor(grid, [x, y]));
	const weather: Record<SeasonName, string> = {
		spring: 'Весеннее ненастье',
		summer: 'Летняя непогода',
		autumn: 'Осенняя буря',
		winter: 'Метель'
	};
	const states = [
		['day', 'День'],
		['night', 'Ночь'],
		['weather', weather[season]],
		['night-weather', 'Ночь и непогода'],
		['power', 'Энерджайзер']
	] as const;
	return {
		choices: states,
		draw({ width, height, dpr }, choice) {
			const night = choice === 'night' || choice === 'night-weather';
			const storm = choice === 'weather' || choice === 'night-weather';
			const powered = choice === 'power';
			world.resize(width, height, dpr);
			world.setMood(Number(storm), Number(night));
			// Advance the renderer's weather interpolation only. The actors are fixed poses.
			for (let i = 0; i < 80; i++) world.update(0.1);
			world.drawWorld(ctx);
			world.drawMood(ctx);
			world.drawFood(ctx, () => false);
			const layout = world.layout;
			for (const [i, point] of ghosts.entries()) {
				const [x, y] = screen(layout, point);
				drawCuteGhost(ctx, x, y, (layout.tileSize / 25) * 0.78, {
					shape: SEASON_GHOST[season],
					kind: KINDS[i],
					state: powered ? 'scared' : 'normal',
					lookX: i % 2 ? -1 : 1,
					lookY: 0,
					time: TIME,
					step: i * 0.9
				});
			}
			drawRebel(ctx, ...screen(layout, hero), layout.tileSize, TIME, {
				hero: 'blitz',
				run: 1,
				vx: 1,
				dist: 0.88,
				overdrive: powered
			});
			world.drawOverlay(ctx);
			return readings(season, {
				level,
				dots: night ? 0.8 : storm ? 0.5 : 0.12,
				power: powered ? { kind: 'power', duration: 5, remaining: 3.4 } : null
			});
		}
	};
}

function arcade(): Scene {
	const { grid } = secretSeason();
	const arcade = new ArcadeView(grid);
	const crt = new ArcadeScreen();
	const intermission = document.createElement('canvas');
	intermission.width = arcade.canvas.width;
	intermission.height = arcade.canvas.height;
	const fruit = corridor(grid, [12.5, 15.5]);
	const pac = corridor(grid, [12.5, 20.5]);
	const actors = [
		[10.5, 11.5],
		[8.5, 14.5],
		[16.5, 14.5],
		[18.5, 20.5]
	].map(([x, y]) => corridor(grid, [x, y]));
	return {
		choices: [
			['round', 'Раунд'],
			['power', 'Энерджайзер'],
			['flash', 'Призраки мигают'],
			['death', 'Гибель'],
			['clear', 'Раунд пройден'],
			['intermission', 'Интермедия']
		],
		draw({ width, height, dpr }, choice) {
			const look: ArcadeGhostLook =
				choice === 'power' ? 'scared' : choice === 'flash' ? 'flash' : 'normal';
			arcade.draw({
				// Tick 144 shows both the lit energizers and the white half of the ghost blink.
				time: 4.8,
				pac: { x: pac[0], y: pac[1], dir: 'LEFT', travel: 1.75 },
				food: (x, y) =>
					choice === 'clear'
						? null
						: grid[y]?.[x] === 'DT'
							? 'dot'
							: grid[y]?.[x] === 'EU'
								? 'energizer'
								: null,
				death: choice === 'death' ? 0.46 : null,
				ghosts:
					choice === 'clear' || choice === 'death'
						? []
						: actors.map(([x, y], i) => ({
								kind: KINDS[i],
								x,
								y,
								dir: i % 2 ? 'LEFT' : 'RIGHT',
								look
							})),
				fruit: choice === 'round' ? { kind: 'CHERRY', x: fruit[0], y: fruit[1] } : null,
				popups: [],
				flash: choice === 'clear',
				frozen: false
			});
			let source = arcade.canvas;
			if (choice === 'intermission') {
				drawIntermission(
					intermission.getContext('2d')!,
					intermission.width,
					intermission.height,
					2.5
				);
				source = intermission;
			}
			const zoom = Math.max(
				0.1,
				Math.min((width - 16) / source.width, (height - 56 - 44) / source.height)
			);
			const w = source.width * zoom;
			const h = source.height * zoom;
			ctx.fillStyle = '#000';
			ctx.fillRect(0, 0, width, height);
			crt.present(ctx, source, (width - w) / 2, 56 + (height - 100 - h) / 2, w, h, dpr);
			return readings('secret', { score: 1240, highScore: 5200, lives: 2 });
		}
	};
}

type StationPhase = 'deck' | 'breach' | 'relay' | 'hive' | 'alarm' | 'escape' | 'exit';
function station(): Scene {
	const { grid } = stationSeason();
	const marks = stationLayout(grid);
	const world = new B7World(grid);
	const W = grid[0].length;
	const H = grid.length;
	const point = (p: { x: number; y: number }): Point => [p.x + 0.5, p.y + 0.5];
	const actors = [
		[5.5, 8.5],
		[18.5, 12.5],
		[6.5, 16.5],
		[18.5, 20.5]
	].map(([x, y]) => corridor(grid, [x, y]));
	const ward = corridor(grid, [10.5, 6.5]);
	const wardY = Math.floor(ward[1]);
	const wardX = Math.floor(ward[0]) - 1;
	const ring: QuarantineRing = {
		width: W,
		zone: new Set([0, 1, 2].map((n) => wardY * W + wardX + n)),
		edges: [
			[wardX, wardY, -1, 0],
			[wardX + 2, wardY, 1, 0],
			...[0, 1, 2].flatMap(
				(n) =>
					[
						[wardX + n, wardY, 0, -1],
						[wardX + n, wardY, 0, 1]
					] as const
			)
		],
		seals: [
			{ x: wardX + 3, y: wardY, dx: 1, dy: 0, weak: true },
			{ x: wardX - 1, y: wardY, dx: -1, dy: 0, weak: false }
		],
		posts: [],
		lit: true,
		push: 0,
		broken: false
	};
	const wave = new Int32Array(W * H).fill(-1);
	const [waveX, waveY] = corridor(grid, point(marks.console)).map(Math.floor);
	for (const [dy, line] of grid.entries())
		for (const [dx, tile] of line.entries()) {
			if (tile === 'DT' || tile === 'FL' || tile === 'CN')
				wave[dy * W + dx] = Math.abs(dx - waveX) + Math.abs(dy - waveY);
		}
	const choices: readonly Choice<StationPhase>[] = [
		['deck', 'I · Верхняя палуба'],
		['breach', 'II · Прорыв'],
		['relay', 'II · Реле'],
		['hive', 'III · Заражение и мембраны'],
		['alarm', 'Тревога · Пульт'],
		['escape', 'Побег · Вибрация'],
		['exit', 'Открытый люк']
	];
	const lacquerPreview = document.createElement('canvas').getContext('2d')!;
	const infect: Record<StationPhase, number> = {
		deck: 0.08,
		breach: 0.35,
		relay: 0.56,
		hive: 0.88,
		alarm: 0.95,
		escape: 1,
		exit: 1
	};
	return {
		choices,
		draw({ width, height, dpr }, selected) {
			const state = selected as StationPhase;
			const infection = infect[state];
			const escaping = state === 'escape' || state === 'exit';
			const armed = state === 'alarm';
			const goal = escaping ? 'hatch' : armed ? 'console' : state === 'relay' ? 'relay' : null;
			const hero =
				state === 'deck'
					? corridor(grid, [11.5, 3.5])
					: state === 'escape'
						? ([waveX + 0.5, waveY + 0.5] as const)
						: goal
							? corridor(grid, point(marks[goal]))
							: corridor(grid, [12.5, 20.5]);
			world.resize(width, height, dpr);
			world.setProps({
				...IDLE_PROPS,
				infection,
				alarm: escaping,
				hatch: escaping ? 'open' : armed ? 'armed' : 'shut',
				console: escaping ? 'done' : armed ? 'armed' : 'idle',
				breach: state === 'deck' ? -1 : state === 'breach' ? 0.45 : 99,
				relay: state === 'deck' ? 'dormant' : infection < 0.72 ? 'live' : 'on',
				relaySince: infection < 0.72 ? -1 : 1.2,
				shut: () => (escaping ? { k: 1, since: 2.4 } : { k: 0, since: -1 })
			});
			const scene = world.scene;
			const x = scene.MAZE_X + hero[0] * 34;
			const y = scene.MAZE_Y + hero[1] * 34;
			scene.setExtraLights(
				escaping
					? [
							{ x, y, r: 34 * 3.8, rgb: '236, 242, 230', alpha: 0.95 },
							{ x, y, r: 34 * 1.6, rgb: '236, 242, 230', alpha: 0.6 }
						]
					: []
			);
			// B7World records the selected light mode for its lamp pass on the next draw.
			world.drawLight(ctx, TIME, infection, escaping ? 'alert' : 'quarantine', true);
			// Start the lacquer surge offscreen, then capture its settled coverage for this phase.
			world.drawScene(lacquerPreview, TIME - 1.5, 0, infection, true);
			world.drawScene(ctx, TIME, 0, infection, true);
			world.drawLight(ctx, TIME, infection, escaping ? 'alert' : 'quarantine', true);
			const layout = world.layout;
			const S = layout.tileSize;
			if (state === 'hive') {
				drawHiveZone(
					ctx,
					layout,
					ring,
					{ guide: 0, charge: 1, lit: 1, pressed: null, press: 0 },
					TIME
				);
			}
			if (state === 'escape') drawVibration(ctx, layout, wave, W, H, waveX, waveY, 5, 30);
			if (goal)
				drawGoal(
					ctx,
					...screen(layout, point(marks[goal])),
					S,
					TIME,
					goal === 'hatch' ? 'ЛЮК' : goal === 'console' ? 'ПУЛЬТ' : 'РЕЛЕ',
					marks[goal].y < 3
				);
			for (const [i, spot] of actors.entries()) {
				if (state === 'deck' || state === 'exit') break;
				const [ax, ay] = screen(layout, spot);
				if (state === 'relay' && i === 3) {
					drawLurkerEye(ctx, ax, ay, 0.92, hero[0] - spot[0], hero[1] - spot[1]);
					continue;
				}
				drawPretender(ctx, ax, ay, S, KINDS[i], escaping ? 'rage' : i === 1 ? 'tell' : 'hunt', {
					lookX: i % 2 ? -1 : 1,
					lookY: 0,
					faceX: i % 2 ? -1 : 1,
					faceY: 0,
					time: TIME,
					step: i * 0.9,
					reveal: escaping ? 1 : 0
				});
				if (state === 'escape' && i === 1) drawStun(ctx, ax, ay, S, TIME, 0.8);
			}
			drawHeroGlow(ctx, ...screen(layout, hero), S);
			drawRebel(ctx, ...screen(layout, hero), S, TIME, {
				hero: 'blitz',
				run: 1,
				vx: 1,
				dist: 0.88
			});
			world.drawGrain(ctx, TIME);
			return readings('station', {
				level: 10,
				station: {
					hp: escaping ? 2 : 3,
					hpMax: 3,
					hurt: 0,
					infection,
					charge: escaping || armed ? 1 : infection * 0.75,
					escape: escaping,
					goal,
					waves: state === 'escape' ? 1 : 2,
					wavesMax: 2
				}
			});
		}
	};
}

const scene = view === 'arcade' ? arcade() : view === 'station' ? station() : meadow(view);
let active = scene.choices[0][0];

function draw(): void {
	const width = Math.max(1, canvas.clientWidth);
	const height = Math.max(1, canvas.clientHeight);
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	canvas.width = Math.round(width * dpr);
	canvas.height = Math.round(height * dpr);
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	const frame = { width, height, dpr };
	showHud(frame, scene.draw(frame, active));
	canvas.dataset.state = active;
	status.textContent = scene.choices.find(([key]) => key === active)?.[1] ?? '';
	document.body.dataset.ready = 'true';
}

referenceButtons(controls, 'Состояние сцены', scene.choices, active, (choice) => {
	active = choice;
	draw();
});
new ResizeObserver(draw).observe(canvas);
