// Prototype: the station B-7 as the game draws it (`render/station/b7`: the scene, since v4 the
// lamps' light and the walls' black lacquer, the soft light of the escape) with the game's
// quarantine ring, its lure (the cyan flare) and its squad, the centipedes, running the maze; the
// game's heroes (the orange and the watermelon) walk a corridor. Everything is switched by
// the buttons on top; a panel shows the squad large.
import { GRID_STATION } from '../../../src/games/pacman/config/mazes';
import type { GhostKind } from '../../../src/games/pacman/logic/actors/GhostModel';
import type { QuarantineRing } from '../../../src/games/pacman/logic/station/StationSquad';
import { B7World } from '../../../src/games/pacman/render/station/b7/B7World';
import {
	centipedeSegments,
	drawPretender,
	drawStepperCreature,
	RailGait,
	type PretenderOpts
} from '../../../src/games/pacman/render/station/pretender';
import { drawRing } from '../../../src/games/pacman/render/station/quarantineRing';
import { planZone, zoneSpots, type ZoneKind } from '../../../src/games/pacman/logic/station/QuarantineZone';
import { drawLureFlare, LURE_RGB } from '../../../src/games/pacman/render/station/lureFlare';
import { CJ_BODY_RATIO } from '../../../src/games/pacman/render/actors/hero/vesselHero';
import { CinnabarHero } from '../../../src/games/pacman/render/actors/hero/CinnabarHero';
import { FRUIT_BODY_RATIO, MelonHero, OrangeHero } from '../../../src/games/pacman/render/actors/hero/FruitHero';
import { GAME_FEEL } from '../../../src/games/pacman/render/actors/HeroView';
import { drawHeroGlow } from '../../../src/games/pacman/render/station/pretender';
import type { PretenderState } from '../../../src/games/pacman/render/station/pretender';
type CandState = PretenderState;
import * as kit from './kit';


const view = document.getElementById('view') as HTMLCanvasElement;
const ctx = view.getContext('2d') as CanvasRenderingContext2D;
const bar = document.getElementById('bar') as HTMLDivElement;
const D = Math.min(window.devicePixelRatio || 1, 2);
const mainWorld = new B7World(GRID_STATION);
/** «Арт → Новый»: the same scene without its props, the candidates (`kit.ts`) drawn in their place. */
let bareWorld: B7World | null = null;
let world = mainWorld;
const heroView = new CinnabarHero();
heroView.setFeel(GAME_FEEL);
// the game's heroes today, the orange and the watermelon, walking the same run toward each other
const orange = new OrangeHero();
const melon = new MelonHero();
orange.setFeel(GAME_FEEL);
melon.setFeel(GAME_FEEL);
mainWorld.setQuality('medium');

// The v4 look (the lamps' light, the walls' lacquer, the smaller food, the soft escape) and the
// centipedes are the game's own since 2026-11-29; the stepper stays on «Мимики → Шагатель» (kept
// for another world, `drawStepperCreature`).
const grid = GRID_STATION;
const H = grid.length;
const W = grid[0].length;
const OPEN = new Set(['DT', 'EU', 'FL', 'PM', 'CE', 'FT', 'BY', 'PY', 'IY']);
const open = (x: number, y: number) => y >= 0 && y < H && x >= 0 && x < W && OPEN.has(grid[y][x]);

// ------------------------------------------------------------------------------ what is shown

type RingMode = 'cycle' | 'guide' | 'charge' | 'lit' | 'press' | 'torn' | 'off';
type Pick = 'now' | 'off';
type Mim = 'now' | 'stepper' | 'off';
type Lure = 'on' | 'off';
const st = {
	inf: 0.65,
	alarm: false,
	ring: 'off' as RingMode,
	zoom: 1,
	mimic: 'now' as Mim,
	rage: 'off' as Pick,
	lure: 'off' as Lure,
	big: false,
	hero: 'fruit' as 'fruit' | 'red',
	art: 'now' as 'now' | 'new' | 'sheet',
	grow: false,
	wave: false,
	goal: 'console' as 'console' | 'hatch'
};

const NOTES: Record<string, string> = {
	'rage-now': 'Ярость как в игре: красный маньяк',
	'look-lacquer': 'Лак + лайм: гладкий чёрный лак, больной свет лаймовый',
	'look-chitin': 'Хитин: крупные гладкие пластины тёмного фиолетово-серого панциря, больной свет холодный фиолетовый',
	'look-resin': 'Смола: тёмный янтарь, внутри тлеет тёплый свет, больной свет янтарный, еда холодная',
	'look-membrane': 'Мембрана: матовая тёмная кожа, жилы под ней мягкими тенями, больной свет малиновый',
	'lit-lit': 'Свет v4: пятна от ламп станции на полу, тени у подножия стен и падающие вниз-вправо, сталь стен темнее пола, глянец ловит лампы, еда мельче; лампы гаснут с заражением',
	'mimic-caterpillar': 'Гусеница 2.0: голова размером с шагателя и 3 сегмента по следу; встаёт на дыбы (подсказка), гармошка (испуг), раздувается (ярость); сегменты у видов свои',
	'mimic-centipede': 'Сороконожка: та же, но длина растёт с заражением; здесь по видам: BLINKY 1, PINKY 2, INKY 3, CLYDE 4 сегмента',
	'mimic-brood': 'Выводок: шагатель и двое малышей гуськом; копируют её с запозданием, в испуге разбегаются',
	'mimic-diver': 'Ныряльщик: голова плывёт сквозь пол, тело выгибается из пола и обратно; в засаде уходит под пол',
	'mute-soft': 'Лайм в побеге мягче (только в тревоге): насыщенность света ниже, яркость пола та же, тени у стен чуть глубже',
	'mute-full': 'Лайм в побеге приглушён (только в тревоге): больной свет серо-оливковый, пятна меньше и темнее, тени у стен глубже',
	'mimic-now': 'Мимики как в игре: степперы',
	'lure-on': 'Приманка: циановая шашка, как в игре',
	'ring-cycle': 'Круг, как в игре: контур → зарядка по контуру → горит',
};

interface Group {
	label: string;
	key: keyof typeof st;
	items: Array<[string, string | number | boolean]>;
	after?: (v: string | number | boolean) => void;
}
const GROUPS: Group[] = [
	{
		label: 'Арт',
		key: 'art',
		items: [
			['Сейчас', 'now'],
			['Новый', 'new'],
			['Лист', 'sheet']
		],
		after: (v) => {
			if (v === 'now') world = mainWorld;
			else {
				if (!bareWorld) {
					bareWorld = new B7World(GRID_STATION, { props: false });
					bareWorld.setQuality('medium');
				}
				world = bareWorld;
			}
		}
	},
	{
		label: 'Вибрация',
		key: 'wave',
		items: [
			['Волна каждые 4 с', true],
			['Выкл', false]
		],
		after: (v) => {
			if (v) st.alarm = true;
		}
	},
	{
		label: 'Рост',
		key: 'grow',
		items: [
			['Растёт (0→100% за 60 с)', true],
			['Стоит', false]
		]
	},
	{
		label: 'Цель',
		key: 'goal',
		items: [
			['Пульт', 'console'],
			['Люк', 'hatch']
		],
		after: () => {
			st.alarm = true;
		}
	},
	{
		label: 'Круг',
		key: 'ring',
		items: [
			['Цикл', 'cycle'],
			['Контур', 'guide'],
			['Зарядка', 'charge'],
			['Горит', 'lit'],
			['Давит', 'press'],
			['Разрыв', 'torn'],
			['Выкл', 'off']
		],
		after: (v) => {
			if (v !== 'off') st.alarm = false;
		}
	},
	{
		label: 'Вид',
		key: 'zoom',
		items: [
			['Станция', 1],
			['Зона', 2]
		]
	},


	{
		label: 'Герой',
		key: 'hero',
		items: [
			['Апельсин и арбуз', 'fruit'],
			['Красный (старый)', 'red']
		]
	},

	{
		label: 'Мимики',
		key: 'mimic',
		items: [
			['Сороконожка (игра)', 'now'],
			['Шагатель (резерв)', 'stepper'],
			['Выкл', 'off']
		]
	},
	{
		label: 'Ярость',
		key: 'rage',
		items: [
			['Вкл', 'now'],
			['Выкл', 'off']
		],
		after: (v) => {
			if (v !== 'off') {
				st.alarm = true;
				st.inf = 1;
			}
		}
	},
	{
		label: 'Приманка',
		key: 'lure',
		items: [
			['Шашка', 'on'],
			['Выкл', 'off']
		],
		after: (v) => {
			if (v !== 'off') {
				st.alarm = true;
				st.inf = 1;
			}
		}
	},
	{
		label: 'Свет',
		key: 'alarm',
		items: [
			['Карантин', false],
			['Тревога', true]
		]
	},
	{
		label: 'Заражение',
		key: 'inf',
		items: [
			['0%', 0],
			['35%', 0.35],
			['65%', 0.65],
			['100%', 1]
		],
		after: () => {
			st.grow = false;
		}
	},
	{
		label: 'Крупно',
		key: 'big',
		items: [
			['Вкл', true],
			['Выкл', false]
		]
	}
];

const note = document.createElement('div');
note.className = 'note';
function render(): void {
	bar.textContent = '';
	for (const g of GROUPS) {
		const row = document.createElement('div');
		row.className = 'grp';
		const lab = document.createElement('span');
		lab.textContent = g.label;
		row.append(lab);
		for (const [text, value] of g.items) {
			const b = document.createElement('button');
			b.textContent = text;
			if (st[g.key] === value) b.className = 'on';
			b.onclick = () => {
				(st as Record<string, unknown>)[g.key] = value;
				g.after?.(value);
				render();
			};
			row.append(b);
		}
		bar.append(row);
	}
	const lines = [
		st.ring === 'cycle' ? NOTES['ring-cycle'] : '',
		st.mimic !== 'off' ? NOTES[`mimic-${st.mimic}`] : '',
		st.rage !== 'off' ? NOTES[`rage-${st.rage}`] : '',
		st.lure !== 'off' ? NOTES[`lure-${st.lure}`] : ''
	].filter(Boolean);
	note.textContent = lines.join('\n');
	bar.append(note);
}
render();

// ------------------------------------------------------------------------- the ring's layout

/** The game's zone (`StationSquad.ringPlan`) round a tile: its seals and two posts on its doors. */
function planRing(tx: number, ty: number, seed: number): QuarantineRing {
	const kind = (x: number, y: number): ZoneKind => {
		const tk = grid[y][x];
		if (tk === 'ES') return 'void';
		if (['LE', 'LT', 'BY', 'IY', 'PY', 'CE'].includes(tk)) return 'lair';
		return OPEN.has(tk) ? 'open' : 'wall';
	};
	let n = seed;
	const random = () => ((n = (Math.imul(n, 1103515245) + 12345) >>> 0) % 100000) / 100000;
	const hero = { x: tx, y: ty };
	const plan = planZone(kind, W, H, hero, hero, [9, 11], random);
	if (!plan) throw new Error('no zone here');
	const seals = plan.doors.map((d, i) => ({
		x: d.x + d.dx,
		y: d.y + d.dy,
		dx: d.dx,
		dy: d.dy,
		weak: i === 1
	}));
	const posts = zoneSpots(plan, hero, false).map((p, i) => ({
		kind: (['BLINKY', 'PINKY'] as GhostKind[])[i],
		x: p.x,
		y: p.y,
		a: p.a,
		charge: 0
	}));
	return { zone: plan.tiles, width: plan.width, edges: plan.edges, posts, seals, lit: false, push: 0, broken: false };
}

function nearestOpen(fx: number, fy: number): [number, number] {
	let best: [number, number] = [1, 1];
	let bd = Infinity;
	for (let y = 0; y < H; y++)
		for (let x = 0; x < W; x++) {
			const d = Math.hypot(x - fx, y - fy);
			if (open(x, y) && d < bd) [best, bd] = [[x, y], d];
		}
	return best;
}

const q = new URLSearchParams(location.search);
const [fx0, fy0] = (q.get('at') ?? '0.3,0.5').split(',').map(Number);
const [zx, zy] = nearestOpen(W * fx0, H * fy0);
const ring = planRing(zx, zy, Number(q.get('seed') ?? 1));
const [lx, ly] = nearestOpen(W * 0.7, H * 0.42);
/** The middle of the zone, in tiles, to centre the zone view on. */
const zoneMid = (() => {
	let x0 = Infinity;
	let y0 = Infinity;
	let x1 = -Infinity;
	let y1 = -Infinity;
	for (const k of ring.zone) {
		const x = k % ring.width;
		const y = Math.floor(k / ring.width);
		x0 = Math.min(x0, x);
		y0 = Math.min(y0, y);
		x1 = Math.max(x1, x + 1);
		y1 = Math.max(y1, y + 1);
	}
	return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
})();

// ------------------------------------------------------------------- the enraged on their runs

/** Straight runs of open tiles (at least 5), the nearest four to the lure. */
function runs(): Array<{ x0: number; y0: number; dx: number; dy: number; n: number }> {
	const out: Array<{ x0: number; y0: number; dx: number; dy: number; n: number; d: number }> = [];
	for (const [dx, dy] of [
		[1, 0],
		[0, 1]
	]) {
		for (let y = 0; y < H; y++)
			for (let x = 0; x < W; x++) {
				if (!open(x, y) || open(x - dx, y - dy)) continue;
				let n = 0;
				while (open(x + dx * n, y + dy * n)) n++;
				if (n < 5) continue;
				const mx = x + (dx * (n - 1)) / 2;
				const my = y + (dy * (n - 1)) / 2;
				out.push({ x0: x, y0: y, dx, dy, n, d: Math.hypot(mx - lx, my - ly) });
			}
	}
	return out.sort((a, b) => a.d - b.d).slice(0, 8);
}
const KINDS: GhostKind[] = ['BLINKY', 'PINKY', 'INKY', 'CLYDE'];
const SPEED = 5.2;

// ------------------------------------------------------------------ the squad running the maze
// Each runs the maze from tile centre to tile centre, picks a way at a junction (back only from a
// dead end), rounds every corner on an arc (its head is the path averaged over a short window), and
// keeps its head's points so a body can follow it exactly round the corners.
interface Runner {
	kind: GhostKind;
	gait: RailGait;
	path: Array<[number, number]>;
	s: number;
	hist: Array<{ x: number; y: number }>;
	seed: number;
	/** Stunned by the vibration until then (s); the wave that did it. */
	stun: number;
	stunBy: number;
}
const ROUND = 0.42;
// eight of them: four calm, all eight in the rage (the owner)
const runners: Runner[] = runs().map((r, i) => ({
	kind: KINDS[i % 4],
	gait: new RailGait(),
	path: [
		[r.x0, r.y0],
		[r.x0 + r.dx, r.y0 + r.dy]
	],
	s: 0.3,
	hist: [],
	seed: 17 + i * 31,
	stun: 0,
	stunBy: -1
}));
function rnd(r: Runner): number {
	r.seed = (r.seed * 16807) % 2147483647;
	return r.seed / 2147483647;
}
function extend(r: Runner): void {
	const [ax, ay] = r.path[r.path.length - 2];
	const [bx, by] = r.path[r.path.length - 1];
	const dir: [number, number] = [bx - ax, by - ay];
	const ways = (
		[
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1]
		] as Array<[number, number]>
	).filter(([dx, dy]) => open(bx + dx, by + dy) && !(dx === -dir[0] && dy === -dir[1]));
	const pick = ways.length ? ways[Math.floor(rnd(r) * ways.length)] : ([-dir[0], -dir[1]] as [number, number]);
	r.path.push([bx + pick[0], by + pick[1]]);
}
function pathAt(r: Runner, s: number): [number, number] {
	const i = Math.max(0, Math.min(r.path.length - 2, Math.floor(s)));
	const f = Math.max(0, Math.min(1, s - i));
	const [ax, ay] = r.path[i];
	const [bx, by] = r.path[i + 1];
	return [ax + (bx - ax) * f + 0.5, ay + (by - ay) * f + 0.5];
}
/** The head: the path averaged over a short window, so a corner becomes an arc. */
function headOf(r: Runner, s: number): [number, number] {
	let x = 0;
	let y = 0;
	const n = 7;
	for (let k = 0; k < n; k++) {
		const [px, py] = pathAt(r, s + ((k / (n - 1)) * 2 - 1) * ROUND);
		x += px;
		y += py;
	}
	return [x / n, y / n];
}
function runStep(r: Runner, dt: number, speed: number): { x: number; y: number; dx: number; dy: number } {
	r.s += speed * dt;
	while (r.path.length - 1 < r.s + 2) extend(r);
	while (r.s > 4) {
		r.path.shift();
		r.s -= 1;
	}
	const [x, y] = headOf(r, r.s);
	const [ax, ay] = headOf(r, r.s - 0.12);
	const [bx, by] = headOf(r, r.s + 0.12);
	const l = Math.hypot(bx - ax, by - ay) || 1;
	const last = r.hist[0];
	if (!last || Math.hypot(last.x - x, last.y - y) > 0.03) {
		r.hist.unshift({ x, y });
		if (r.hist.length > 80) r.hist.pop();
	}
	return { x, y, dx: (bx - ax) / l, dy: (by - ay) / l };
}

/** A stand-in hero on the longest straight run, back and forth, for the walls to notice. */
const heroRun = (() => {
	let best = { x0: 2, y0: 2, dx: 1, dy: 0, n: 2 };
	for (const [dx, dy] of [
		[1, 0],
		[0, 1]
	])
		for (let y = 0; y < H; y++)
			for (let x = 0; x < W; x++) {
				if (!open(x, y) || open(x - dx, y - dy)) continue;
				let n = 0;
				while (open(x + dx * n, y + dy * n)) n++;
				if (n > best.n && y > 3 && y < H - 4) best = { x0: x, y0: y, dx, dy, n };
			}
	return best;
})();
function heroAt(t: number): { x: number; y: number; dx: number; dy: number } {
	const len = heroRun.n - 1;
	const u = (t * 6) / len;
	const f = u % 2;
	const s = f < 1 ? f : 2 - f;
	const dir = f < 1 ? 1 : -1;
	return {
		x: heroRun.x0 + heroRun.dx * s * len + 0.5,
		y: heroRun.y0 + heroRun.dy * s * len + 0.5,
		dx: heroRun.dx * dir,
		dy: heroRun.dy * dir
	};
}


// ------------------------------------------------------------------------------- the frame

function ringPhase(t: number): { guide: number; charge: number; lit: boolean; press?: number; broken?: boolean } | null {
	if (st.ring === 'off') return null;
	if (st.ring === 'guide') return { guide: 1, charge: 0, lit: false };
	if (st.ring === 'charge') return { guide: 1, charge: 0.5, lit: false };
	if (st.ring === 'lit') return { guide: 0, charge: 1, lit: true };
	if (st.ring === 'press') return { guide: 0, charge: 1, lit: true, press: 0.85 };
	if (st.ring === 'torn') return { guide: 0, charge: 1, lit: true, broken: true };
	const u = t % 7.3;
	if (u < 1.8) return { guide: Math.min(1, u / 0.25), charge: 0, lit: false };
	if (u < 3.3) return { guide: 1, charge: (u - 1.8) / 1.5, lit: false };
	if (u < 6.3) return { guide: 0, charge: 1, lit: true };
	return null;
}

function look(g: RailGait, dx: number, dy: number, t: number): PretenderOpts {
	return { lookX: dx, lookY: dy, faceX: g.faceX, faceY: g.faceY, time: t, step: g.step, reveal: g.reveal };
}

function drawRage(c: CanvasRenderingContext2D, x: number, y: number, S: number, kind: GhostKind, o: PretenderOpts): void {
	if (st.rage === 'now') drawPretender(c, x, y, S, kind, 'rage', o);
}

/** The level's food, for the mimicry (a 34 px tile's spore scaled to `S`). */
function sporeAt(S: number, t: number) {
	return (c: CanvasRenderingContext2D, alpha: number, scale: number) => {
		c.save();
		c.globalAlpha *= alpha;
		c.scale(S / world.scene.TILE, S / world.scene.TILE);
		world.scene.drawSporeAt(c, 0, 0, scale * (1 + 0.04 * Math.sin(t * 2.0 + Math.PI)));
		c.restore();
	};
}

/** The squad's look (the game's stepper) in `cs`. */
function drawMimic(
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	S: number,
	kind: GhostKind,
	cs: CandState,
	o: PretenderOpts,
	trail: ReadonlyArray<{ x: number; y: number }> = []
): void {
	if (st.mimic === 'off') return;
	if (st.mimic === 'stepper') {
		drawStepperCreature(c, x, y, S, kind, cs, o);
		return;
	}
	// the game's centipede: its body on its path (tiles), as long as the infection makes it
	const segments = cs === 'rage' ? 4 : centipedeSegments(st.inf, false);
	drawPretender(c, x, y, S, kind, cs, { ...o, trail: trail.map((q) => ({ x: q.x / S, y: q.y / S })), segments });
	return;
	drawPretender(c, x, y, S, kind, cs, o);
}

/** The sheet: the four kinds, the headings and the tell, the fright, the eyes and the mimicry. */
function sheet(c: CanvasRenderingContext2D, vw: number, t: number): void {
	const w = 452;
	const x0 = vw - w - 14;
	const y0 = 150;
	const h = 590;
	c.save();
	c.fillStyle = 'rgba(8, 11, 12, 0.92)';
	c.strokeStyle = 'rgba(160, 175, 170, 0.5)';
	c.lineWidth = 1;
	c.fillRect(x0, y0, w, h);
	c.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
	c.beginPath();
	c.rect(x0, y0, w, h);
	c.clip();
	c.font = '11px ui-monospace, monospace';
	const S = 72;
	const u = (t % 5.2) / 5.2;
	const fold = smoothstep(0.12, 0.42, u) * (1 - smoothstep(0.72, 0.95, u));
	const flashWhite = Math.floor(t * 4) % 2 === 0;
	const cells: Array<[string, GhostKind, CandState, number, number, Partial<PretenderOpts>]> = [
		['BLINKY →', 'BLINKY', 'hunt', 1, 0, {}],
		['PINKY →', 'PINKY', 'hunt', 1, 0, {}],
		['INKY →', 'INKY', 'hunt', 1, 0, {}],
		['CLYDE →', 'CLYDE', 'hunt', 1, 0, {}],
		['←', 'BLINKY', 'hunt', -1, 0, {}],
		['↑', 'PINKY', 'hunt', 0, -1, {}],
		['↓', 'INKY', 'hunt', 0, 1, {}],
		['подсказка', 'CLYDE', 'tell', 1, 0, {}],
		['испуг', 'BLINKY', 'fright', 1, 0, {}],
		['конец испуга', 'PINKY', 'fright', -1, 0, { flashing: true, white: flashWhite }],
		['съеден', 'INKY', 'eyes', -1, 0, {}],
		['маскировка', 'CLYDE', 'mimic', 0, 1, { fold }],
		['ярость →', 'BLINKY', 'rage', 1, 0, { reveal: 1 }],
		['ярость ←', 'PINKY', 'rage', -1, 0, { reveal: 1 }],
		['ярость ↑', 'INKY', 'rage', 0, -1, { reveal: 1 }],
		['ярость ↓', 'CLYDE', 'rage', 0, 1, { reveal: 1 }]
	];
	cells.forEach(([label, kind, cs, dx, dy, extra], i) => {
		const cx = x0 + 58 + (i % 4) * 112;
		const cy = y0 + 70 + Math.floor(i / 4) * 140;
		const o: PretenderOpts = {
			lookX: dx,
			lookY: dy,
			faceX: dx,
			faceY: dy,
			time: t,
			step: cs === 'mimic' ? 0 : t * 9,
			spore: sporeAt(S, t),
			...extra
		};
		drawMimic(c, cx, cy, S, kind, cs, o, Array.from({ length: 9 }, (_, j) => ({ x: -dx * (j + 1) * S * 0.08, y: -dy * (j + 1) * S * 0.08 })));
		c.fillStyle = '#9fb0aa';
		c.textAlign = 'center';
		c.fillText(label, cx, cy + 62);
	});
	c.restore();
}

function smoothstep(e0: number, e1: number, x: number): number {
	const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
	return k * k * (3 - 2 * k);
}

/** The panel: the picked rage in its four headings and the lure, large. */
function panel(c: CanvasRenderingContext2D, vw: number, t: number): void {
	if (!st.big) return;
	if (st.mimic !== 'off') {
		sheet(c, vw, t);
		return;
	}
	if (st.rage === 'off' && st.lure === 'off') return;
	const w = 340;
	const x0 = vw - w - 14;
	const y0 = 150;
	const h = 470;
	c.save();
	c.fillStyle = 'rgba(8, 11, 12, 0.9)';
	c.strokeStyle = 'rgba(160, 175, 170, 0.5)';
	c.lineWidth = 1;
	c.fillRect(x0, y0, w, h);
	c.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
	c.beginPath();
	c.rect(x0, y0, w, h);
	c.clip();
	c.font = '12px ui-monospace, monospace';
	c.fillStyle = '#cfd8d4';
	if (st.rage !== 'off') {
		c.fillText('ярость: → ← ↑ ↓', x0 + 12, y0 + 20);
		const S = 72;
		const heads: Array<[number, number]> = [
			[1, 0],
			[-1, 0],
			[0, -1],
			[0, 1]
		];
		heads.forEach(([dx, dy], i) => {
			const cx = x0 + 85 + (i % 2) * 170;
			const cy = y0 + 85 + Math.floor(i / 2) * 120;
			const o: PretenderOpts = { lookX: dx, lookY: dy, faceX: dx, faceY: dy, time: t, step: t * 9, reveal: 1 };
			drawRage(c, cx, cy, S, KINDS[i], o);
		});
	}
	if (st.lure !== 'off') {
		c.fillStyle = '#cfd8d4';
		c.fillText('приманка', x0 + 12, y0 + 318);
		drawLureFlare(c, x0 + w / 2, y0 + 395, 90, t, 1);
	}
	c.restore();
}

// ------------------------------------------------------------------ the candidates (kit.ts)

/** Where the props stand, read from the maze. */
const KIT = (() => {
	const at = (x: number, y: number) => grid[y]?.[x] ?? 'ES';
	const sideOf = (x: number, y: number): kit.Side | null =>
		y === 1 ? 'top' : y === H - 2 ? 'bottom' : x === 1 ? 'left' : x === W - 2 ? 'right' : null;
	const food: Array<[number, number]> = [];
	const cells: Array<[number, number]> = [];
	const ports: Array<{ x: number; y: number; side: kit.Side; letter: string; shaft: boolean }> = [];
	let hatch = { x: 0, y: 0, side: 'top' as kit.Side };
	let consoleAt = { x: 0, y: 0 };
	let lair = { x0: W, y0: H, x1: 0, y1: 0 };
	for (let y = 0; y < H; y++)
		for (let x = 0; x < W; x++) {
			const tk = at(x, y);
			if (tk === 'DT') food.push([x, y]);
			else if (tk === 'EU') cells.push([x, y]);
			else if (tk === 'EX') hatch = { x, y, side: sideOf(x, y) ?? 'top' };
			else if (tk === 'CN') consoleAt = { x, y };
			else if (/^0[A-Z]$/.test(tk)) {
				const side = sideOf(x, y);
				if (side) ports.push({ x, y, side, letter: tk[1], shaft: side === 'top' || side === 'bottom' });
			}
			if (['LE', 'LT', 'BY', 'IY', 'PY', 'CE'].includes(tk))
				lair = { x0: Math.min(lair.x0, x), y0: Math.min(lair.y0, y), x1: Math.max(lair.x1, x), y1: Math.max(lair.y1, y) };
		}
	// the containment's beacons on its wall's four corners
	const beacons: Array<[number, number]> = [
		[lair.x0 - 1, lair.y0],
		[lair.x1 + 1, lair.y0],
		[lair.x0 - 1, lair.y1 + 1],
		[lair.x1 + 1, lair.y1 + 1]
	].filter(([x, y]) => at(x, y) === 'WL') as Array<[number, number]>;
	return { food, cells, ports, hatch, console: consoleAt, beacons };
})();

function drawKit(c: CanvasRenderingContext2D, L: { tileSize: number; offsetX: number; offsetY: number }, t: number, pass: kit.Pass): void {
	const S = L.tileSize;
	const cx = (x: number) => L.offsetX + (x + 0.5) * S;
	const cy = (y: number) => L.offsetY + (y + 0.5) * S;
	const mode: kit.BeaconMode = st.alarm ? 'red' : st.inf >= 0.35 ? 'amber' : 'off';
	const hatchState: kit.HatchState = st.alarm ? (st.goal === 'hatch' ? 'open' : 'armed') : 'shut';
	const consoleState: kit.ConsoleState = st.alarm ? (st.goal === 'console' ? 'armed' : 'done') : 'idle';
	if (pass === 'glow') c.save();
	for (const p of KIT.ports) kit.drawPort(c, cx(p.x), cy(p.y), S, t, p.side, p.letter, st.alarm && p.shaft, pass);
	kit.drawHatch(c, cx(KIT.hatch.x), cy(KIT.hatch.y), S, t, KIT.hatch.side, hatchState, pass);
	kit.drawConsole(c, cx(KIT.console.x), cy(KIT.console.y), S, t, consoleState, pass);
	KIT.beacons.forEach(([x, y], i) => kit.drawBeacon(c, cx(x), cy(y), S, t, mode, pass, i * 1.7));
	for (const [x, y] of KIT.food) kit.drawFood(c, cx(x), cy(y), S, t, pass);
	KIT.cells.forEach(([x, y], i) => kit.drawCell(c, cx(x), cy(y), S, t, pass, i * 2.3));
	if (pass === 'glow') {
		c.restore();
		if (st.alarm) {
			const g = st.goal === 'hatch' ? KIT.hatch : KIT.console;
			kit.drawGoal(c, cx(g.x), cy(g.y), S, t, st.goal === 'hatch' ? 'ЛЮК' : 'ПУЛЬТ', g.y < 3);
		}
	}
}

/** «Арт → Лист»: every candidate large, in its states, on the routine's light floor and on the
 *  hive's floor. */
function kitSheet(c: CanvasRenderingContext2D, vw: number, vh: number, t: number): void {
	const top = Math.ceil(bar.getBoundingClientRect().bottom) + 8;
	c.fillStyle = 'rgba(8, 11, 12, 0.96)';
	c.fillRect(0, top, vw, vh - top);
	const S = Math.min(64, (vw - 40) / 15);
	const cellW = S * 2.4;
	const cellH = S * 2.5;
	const floors = ['#8e9a97', '#4b5236'];
	type Item = [string, (x: number, y: number, pass: kit.Pass) => void, number?];
	const items: Item[] = [
		['Еда', (x, y, p) => kit.drawFood(c, x, y, S, t, p)],
		['Энерджайзер', (x, y, p) => kit.drawCell(c, x, y, S, t, p)],
		['Люк: закрыт', (x, y, p) => kit.drawHatch(c, x, y, S, t, 'top', 'shut', p), -0.5],
		['Люк: заряжен', (x, y, p) => kit.drawHatch(c, x, y, S, t, 'top', 'armed', p), -0.5],
		['Люк: открыт', (x, y, p) => kit.drawHatch(c, x, y, S, t, 'top', 'open', p), -0.5],
		['Пульт: ждёт', (x, y, p) => kit.drawConsole(c, x, y, S, t, 'idle', p)],
		['Пульт: жми', (x, y, p) => kit.drawConsole(c, x, y, S, t, 'armed', p)],
		['Пульт: готово', (x, y, p) => kit.drawConsole(c, x, y, S, t, 'done', p)],
		['Шахта открыта', (x, y, p) => kit.drawPort(c, x, y, S, t, 'top', 'B', false, p), -0.5],
		['Шахта закрыта', (x, y, p) => kit.drawPort(c, x, y, S, t, 'top', 'B', true, p), -0.5],
		['Туннель сбоку', (x, y, p) => kit.drawPort(c, x, y, S, t, 'left', 'A', false, p)],
		['Мигалка: будни', (x, y, p) => kit.drawBeacon(c, x, y, S, t, 'off', p)],
		['Мигалка: заражение', (x, y, p) => kit.drawBeacon(c, x, y, S, t, 'amber', p)],
		['Мигалка: тревога', (x, y, p) => kit.drawBeacon(c, x, y, S, t, 'red', p)]
	];
	const perRow = Math.max(1, Math.floor((vw - 20) / cellW));
	c.font = '12px system-ui, sans-serif';
	c.textAlign = 'center';
	items.forEach(([name, draw, dy], i) => {
		for (let f = 0; f < 2; f++) {
			const k = i * 2 + f;
			const col = k % perRow;
			const row = Math.floor(k / perRow);
			const x0 = 10 + col * cellW;
			const y0 = top + 10 + row * cellH;
			c.save();
			c.beginPath();
			c.rect(x0 + 3, y0 + 3, cellW - 6, cellH - 22);
			c.clip();
			c.fillStyle = floors[f];
			c.fillRect(x0, y0, cellW, cellH);
			const x = x0 + cellW / 2;
			const y = y0 + (cellH - 18) / 2 + (dy ?? 0) * S * 0.6;
			draw(x, y, 'body');
			draw(x, y, 'glow');
			c.restore();
			c.fillStyle = '#c9d4d0';
			c.fillText(name + (f ? ' · улей' : ''), x0 + cellW / 2, y0 + cellH - 6);
		}
	});
	// the zone's membrane on a door, in its states (a corridor across the cell, the door mid-way)
	const zs: Array<[string, kit.ZoneLook, boolean, boolean]> = [
		['Зона: растёт', { guide: 1, charge: 0.55, lit: 0, pressed: null, press: 0 }, false, false],
		['Зона: закрыта', { guide: 0, charge: 1, lit: 1, pressed: null, press: 0 }, false, false],
		['Зона: тонкая', { guide: 0, charge: 1, lit: 1, pressed: null, press: 0 }, true, false],
		['Зона: давит', { guide: 0, charge: 1, lit: 1, pressed: { x: 1, y: 2, dx: 0, dy: 1, weak: true }, press: 0.9 }, true, false],
		['Зона: разрыв', { guide: 0, charge: 1, lit: 1, pressed: null, press: 0 }, true, true]
	];
	const zRow = Math.ceil((items.length * 2) / perRow);
	zs.forEach(([name, look, weak, broken], i) => {
		const x0 = 10 + i * cellW;
		const y0 = top + 10 + zRow * cellH;
		const L = { tileSize: S * 0.9, offsetX: x0 + cellW / 2 - S * 0.9 * 1.5, offsetY: y0 + 4 - S * 0.9 * 0.2 };
		c.save();
		c.beginPath();
		c.rect(x0 + 3, y0 + 3, cellW - 6, cellH - 22);
		c.clip();
		c.fillStyle = '#20262a';
		c.fillRect(x0, y0, cellW, cellH);
		c.fillStyle = floors[1];
		c.fillRect(L.offsetX + L.tileSize, y0, L.tileSize, cellH);
		const r = {
			zone: new Set([1 * 3 + 1, 0 * 3 + 1]),
			width: 3,
			edges: [[1, 1, 0, 1]] as Array<[number, number, number, number]>,
			posts: [],
			seals: [{ x: 1, y: 2, dx: 0, dy: 1, weak }],
			lit: look.lit > 0,
			push: 0,
			broken
		};
		kit.drawHiveZone(c, L, r, look, t);
		c.restore();
		c.fillStyle = '#c9d4d0';
		c.fillText(name, x0 + cellW / 2, y0 + cellH - 6);
	});
	// the goal, on its own
	const gk = items.length * 2;
	const gx = 10 + (gk % perRow) * cellW + cellW;
	const gy = top + 10 + Math.floor(gk / perRow) * cellH;
	c.fillStyle = floors[0];
	c.fillRect(gx - cellW + 3, gy + 3, cellW * 2 - 6, cellH * 1.6);
	kit.drawConsole(c, gx, gy + cellH * 1.1, S, t, 'armed', 'body');
	kit.drawConsole(c, gx, gy + cellH * 1.1, S, t, 'armed', 'glow');
	kit.drawGoal(c, gx, gy + cellH * 1.1, S, t, 'ПУЛЬТ', false);
}

let wave: kit.Wave | null = null;
let waveN = 0;
function waveTick(t: number): void {
	if (!st.wave) {
		wave = null;
		return;
	}
	const n = Math.floor(t / 4);
	if (n !== waveN || !wave) {
		waveN = n;
		const h = heroAt(t);
		const x = Math.floor(h.x);
		const y = Math.floor(h.y);
		wave = { field: kit.stepField(open, W, H, x, y), W, H, t0: t, x, y };
	}
	// whoever the front has passed is stunned, once a wave
	const r = kit.waveRadius(wave, t);
	for (const w of runners) {
		const p = w.hist[0];
		if (!p || w.stunBy === waveN) continue;
		const dv = wave.field[Math.floor(p.y) * W + Math.floor(p.x)];
		if (dv !== Infinity && dv <= r && dv <= kit.WAVE.reach) {
			w.stun = t + kit.stunFor(dv);
			w.stunBy = waveN;
		}
	}
}

let last = 0;
function frame(now: number): void {
	const t = now / 1000;
	const dt = last ? Math.min(0.05, t - last) : 1 / 60;
	last = t;
	const vw = window.innerWidth;
	const vh = window.innerHeight;
	// the zone view draws a stage Z times larger and shifts it so the zone sits mid-screen
	const Z = st.zoom;
	const Dv = Z > 1 ? Math.min(D, 1.25) : D;
	if (view.width !== Math.round(vw * Dv)) {
		view.width = Math.round(vw * Dv);
		view.height = Math.round(vh * Dv);
	}
	ctx.setTransform(Dv, 0, 0, Dv, 0, 0);
	world.resize(vw * Z, vh * Z, Dv);
	if (Z > 1) {
		const zl = world.layout;
		ctx.setTransform(Dv, 0, 0, Dv, Dv * (vw / 2 - (zl.offsetX + zoneMid.x * zl.tileSize)), Dv * (vh / 2 - (zl.offsetY + zoneMid.y * zl.tileSize)));
	}
	const sc = world.scene;
	const lights = [];
	if (st.lure !== 'off') {
		lights.push({
			x: sc.MAZE_X + (lx + 0.5) * 34,
			y: sc.MAZE_Y + (ly + 0.5) * 34,
			r: 34 * 3.2,
			rgb: LURE_RGB,
			alpha: 0.8 + 0.15 * Math.sin(t * 5)
		});
	}
	if (st.alarm) {
		// the hero's flashlight in the escape, as the game's (StationLevelRenderer: FLASHLIGHT): a
		// round pool on him and a brighter core
		const h0 = heroAt(t);
		const fx = sc.MAZE_X + h0.x * 34;
		const fy = sc.MAZE_Y + h0.y * 34;
		lights.push({ x: fx, y: fy, r: 34 * 3.8, rgb: '236, 242, 230', alpha: 0.95 });
		lights.push({ x: fx, y: fy, r: 34 * 1.6, rgb: '236, 242, 230', alpha: 0.95 });
	}
	sc.setExtraLights(lights);
	if (st.grow) st.inf = Math.min(1, (t / 60) % 1.08);
	waveTick(t);
	world.drawScene(ctx, t, dt, st.inf, true);
	const hero = heroAt(t);
	if (st.art !== 'now') drawKit(ctx, world.layout, t, 'body');
	world.drawLight(ctx, t, st.inf, st.alarm ? 'alert' : 'quarantine', true);
	const L = world.layout;
	const S = L.tileSize;
	if (st.art !== 'now') drawKit(ctx, L, t, 'glow');
	if (wave) kit.drawVibration(ctx, L, wave, t);
	const ph = ringPhase(t);
	if (ph) {
		ring.lit = ph.lit;
		ring.broken = !!ph.broken;
		const thin = ring.seals.find((x) => x.weak) ?? null;
		const ringLook = { guide: ph.guide, charge: ph.charge, lit: ph.lit ? 1 : 0, pressed: ph.press ? thin : null, press: ph.press ?? 0 };
		if (st.art === 'now') drawRing(ctx, L, ring, ringLook, t);
		else kit.drawHiveZone(ctx, L, ring, ringLook, t);
		for (const p of ring.posts) {
			const g = new RailGait();
			drawPretender(ctx, L.offsetX + (p.x + 0.5) * S, L.offsetY + (p.y + 0.5) * S, S, p.kind, ph.lit ? 'hunt' : 'tell', look(g, 0, 1, t));
		}
	}
	if (st.rage !== 'off' || st.mimic !== 'off') {
		for (const [ri, w] of runners.entries()) {
			if (ri >= 4 && st.rage === 'off') continue;
			const stunned = w.stun > t;
			const p = runStep(w, dt, stunned ? 0 : SPEED * (st.rage !== 'off' ? 1.15 : 1));
			if (stunned) p.x += Math.sin(t * 47 + ri) * 0.025;
			w.gait.update(dt, p.x, p.y, p.dx, p.dy, st.rage !== 'off');
			const o = look(w.gait, p.dx, p.dy, t);
			if (st.mimic !== 'off') {
				const px = L.offsetX + p.x * S;
				const py = L.offsetY + p.y * S;
				// its head's past points, newest first: the body follows them round the corners
				const trail = w.hist.slice(1).map((q) => ({ x: L.offsetX + q.x * S - px, y: L.offsetY + q.y * S - py }));
				drawMimic(ctx, px, py, S, w.kind, st.rage !== 'off' && !stunned ? 'rage' : 'hunt', o, trail);
				if (stunned) kit.drawStun(ctx, px, py, S, t, w.stun - t);
			} else drawRage(ctx, L.offsetX + p.x * S, L.offsetY + p.y * S, S, w.kind, o);
		}
	}
	{
		// the heroes: the game's orange and watermelon (toward each other on the run), or the old red
		const walkers2: Array<[CinnabarHero | OrangeHero | MelonHero, number, ReturnType<typeof heroAt>]> =
			st.hero === 'red'
				? [[heroView, CJ_BODY_RATIO, hero]]
				: [
						[orange, FRUIT_BODY_RATIO, hero],
						[melon, FRUIT_BODY_RATIO, heroAt(t + (heroRun.n - 1) / 6)]
					];
		for (const [view, ratio, h] of walkers2) {
			const hx = L.offsetX + h.x * S;
			const hy = L.offsetY + h.y * S;
			drawHeroGlow(ctx, hx, hy, S);
			view.setRadius(S * ratio);
			view.update(dt, { x: hx, y: hy, angle: Math.atan2(h.dy, h.dx), moving: true, power: false, ending: false });
			view.draw(ctx);
		}
	}
	if (st.lure !== 'off') drawLureFlare(ctx, L.offsetX + (lx + 0.5) * S, L.offsetY + (ly + 0.5) * S, S, t, 1);
	world.drawGrain(ctx, t);
	ctx.setTransform(Dv, 0, 0, Dv, 0, 0);
	if (st.art === 'sheet') kitSheet(ctx, vw, vh, t);
	else panel(ctx, vw, t);
	requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
