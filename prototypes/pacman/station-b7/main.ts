// Prototype: the station B-7 as the game draws it (`render/station/b7`: the scene, the hive's
// takeover, the lamps under its film, the heartbeat) with the game's quarantine ring, its lure
// (the cyan flare) and its squad, the steppers (their rage the red maniac), on the real maze, in the
// black parasite's hive; the game's Cinnabar vessel walks a corridor. Everything is switched by
// the buttons on top; a panel shows the squad large.
import { GRID_STATION } from '../../../src/games/pacman/config/mazes';
import type { GhostKind } from '../../../src/games/pacman/logic/actors/GhostModel';
import type { QuarantineRing } from '../../../src/games/pacman/logic/station/StationSquad';
import { B7World } from '../../../src/games/pacman/render/station/b7/B7World';
import { drawPretender, RailGait, type PretenderOpts } from '../../../src/games/pacman/render/station/pretender';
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


import { SICK_RGB, WallHive, type WallMaterial } from './wallHive';
import { drawCousin, type CousinLook } from './cousinLooks';
import { StationLight } from './lightPass';
const view = document.getElementById('view') as HTMLCanvasElement;
const ctx = view.getContext('2d') as CanvasRenderingContext2D;
const bar = document.getElementById('bar') as HTMLDivElement;
const D = Math.min(window.devicePixelRatio || 1, 2);
const world = new B7World(GRID_STATION);
const heroView = new CinnabarHero();
heroView.setFeel(GAME_FEEL);
// the game's heroes today, the orange and the watermelon, walking the same run toward each other
const orange = new OrangeHero();
const melon = new MelonHero();
orange.setFeel(GAME_FEEL);
melon.setFeel(GAME_FEEL);
world.setQuality('medium');

// ------------------------------------------------------------------ the v4 candidates
// «Кандидат v4»: the walls taken whole by the hive's mass (`wallHive`) in place of the game's hive
// layer. «Свет v4»: one value plan held by the station's lamps (`lightPass`): the corridors lit in
// pools, the walls' feet and cast shadows dark, the steel under the floor's value, the gloss
// catching the lamps; the food the game's own capsule at about half its size. The hull is the game's.
type HiveLayer = {
	update(i: number, dt: number): void;
	draw(c: CanvasRenderingContext2D): void;
	drawPulse(c: CanvasRenderingContext2D, i: number, t: number): void;
};
const worldHive = world as unknown as { hive: HiveLayer };
const gameHive = worldHive.hive;
const gameLair = (gameHive as unknown as { lair: HTMLCanvasElement }).lair;
const wallHives: Partial<Record<WallMaterial, WallHive>> = {};
let stationLight: StationLight | null = null;
const lightOn = () => (st.lit === 'lit' ? (stationLight ??= new StationLight(world.scene, GRID_STATION)) : null);
function setLook(v: 'now' | WallMaterial): void {
	if (v === 'now') worldHive.hive = gameHive;
	else {
		const h = (wallHives[v] ??= new WallHive(world.scene, GRID_STATION, gameLair, v));
		h.setLight(lightOn());
		worldHive.hive = h;
	}
}
function setLit(): void {
	for (const h of Object.values(wallHives)) h?.setLight(lightOn());
}
type SceneHooks = {
	drawBioSpores(g: CanvasRenderingContext2D, time: number, showProps: boolean): void;
	drawLiveRoofFans(c: CanvasRenderingContext2D, t: number, ph: number): void;
};
const hooks = world.scene as unknown as SceneHooks;
const spores = hooks.drawBioSpores;
// the resin's light is amber: its food turns cold so the two do not meet (tinted once, cached)
const coldCache = new Map<CanvasImageSource, HTMLCanvasElement>();
function coldOf(img: CanvasImageSource): HTMLCanvasElement {
	let c = coldCache.get(img);
	if (!c) {
		const src = img as HTMLCanvasElement;
		c = document.createElement('canvas');
		c.width = src.width;
		c.height = src.height;
		const cg = c.getContext('2d') as CanvasRenderingContext2D;
		cg.filter = 'hue-rotate(185deg) saturate(0.75) brightness(1.15)';
		cg.drawImage(src, 0, 0);
		coldCache.set(img, c);
	}
	return c;
}
hooks.drawBioSpores = (g, time, showProps) => {
	if (st.lit === 'now') return spores(g, time, showProps);
	// the same capsule, smaller about its own centre
	const k = 0.55;
	const cold = st.look === 'resin';
	const small = {
		drawImage: (img: CanvasImageSource, x: number, y: number, w: number, h: number) =>
			g.drawImage(cold ? coldOf(img) : img, x + (w * (1 - k)) / 2, y + (h * (1 - k)) / 2, w * k, h * k)
	} as unknown as CanvasRenderingContext2D;
	spores(small, time, showProps);
};
// the floor's light goes over the scene's base and its live props, under the hive
const fans = hooks.drawLiveRoofFans;
hooks.drawLiveRoofFans = (c, t, ph) => {
	fans(c, t, ph);
	lightOn()?.drawFloor(c);
};
const grid = GRID_STATION;
const H = grid.length;
const W = grid[0].length;
const OPEN = new Set(['DT', 'EU', 'FL', 'PM', 'CE', 'FT', 'BY', 'PY', 'IY']);
const open = (x: number, y: number) => y >= 0 && y < H && x >= 0 && x < W && OPEN.has(grid[y][x]);

// ------------------------------------------------------------------------------ what is shown

type RingMode = 'cycle' | 'guide' | 'charge' | 'lit' | 'press' | 'torn' | 'off';
type Pick = 'now' | 'off';
type Mim = 'now' | 'off' | CousinLook;
const isCousin = (m: Mim): m is CousinLook => m === 'caterpillar' || m === 'centipede' || m === 'brood' || m === 'diver';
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
	look: 'lacquer' as 'now' | WallMaterial,
	lit: 'lit' as 'now' | 'lit',
	hero: 'fruit' as 'fruit' | 'red',
	mute: 'off' as 'off' | 'soft' | 'full'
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
		label: 'Улей',
		key: 'look',
		items: [
			['Как в игре', 'now'],
			['Лак + лайм', 'lacquer'],
			['Хитин', 'chitin'],
			['Смола', 'resin'],
			['Мембрана', 'membrane']
		],
		after: (v) => setLook(v as 'now' | WallMaterial)
	},
	{
		label: 'Свет v4',
		key: 'lit',
		items: [
			['Как в игре', 'now'],
			['Лампы и тени', 'lit']
		],
		after: () => setLit()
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
		label: 'Лайм в побеге',
		key: 'mute',
		items: [
			['Как есть', 'off'],
			['Мягко', 'soft'],
			['Приглушить', 'full']
		]
	},
	{
		label: 'Мимики',
		key: 'mimic',
		items: [
			['Шагатель', 'now'],
			['Гусеница 2.0', 'caterpillar'],
			['Сороконожка', 'centipede'],
			['Выводок', 'brood'],
			['Ныряльщик', 'diver'],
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
		]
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
		st.look !== 'now' ? NOTES[`look-${st.look}`] : '',
		st.lit !== 'now' ? NOTES[`lit-${st.lit}`] : '',
		st.mute !== 'off' ? NOTES[`mute-${st.mute}`] : '',
		st.mimic !== 'off' ? NOTES[`mimic-${st.mimic}`] : '',
		st.rage !== 'off' ? NOTES[`rage-${st.rage}`] : '',
		st.lure !== 'off' ? NOTES[`lure-${st.lure}`] : ''
	].filter(Boolean);
	note.textContent = lines.join('\n');
	bar.append(note);
}
render();
// open on the v4 candidates (the light, the lacquer)
setLook(st.look);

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
	seed: 17 + i * 31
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
	if (isCousin(st.mimic)) {
		drawCousin(c, x, y, S, kind, cs, st.mimic, { ...o, trail });
		return;
	}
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
	if (st.alarm && st.rage !== 'off') {
		// the hero's flashlight, as if he stood by the lure
		lights.push({ x: sc.MAZE_X + (lx - 2.5) * 34, y: sc.MAZE_Y + (ly + 0.5) * 34, r: 34 * 3.8, rgb: '236, 242, 230', alpha: 0.95 });
	}
	const sl = lightOn();
	if (sl) {
		sl.setSick(SICK_RGB[st.look === 'now' ? 'lacquer' : st.look]);
		sl.setMute(st.alarm ? st.mute : 'off');
		sl.setInfection(st.inf);
		lights.push(...sl.extraLights());
	}
	sc.setExtraLights(lights);
	world.drawScene(ctx, t, dt, st.inf, true);
	const hero = heroAt(t);
	world.drawLight(ctx, t, st.inf, st.alarm ? 'alert' : 'quarantine', true);
	const L = world.layout;
	if (sl) {
		// the infection in the air: the spores in the pools, the heartbeat's wave (stage space)
		const zk = L.tileSize / sc.TILE;
		ctx.save();
		ctx.translate(L.offsetX - sc.tx(0) * zk, L.offsetY - sc.ty(0) * zk);
		ctx.scale(zk, zk);
		sl.drawAir(ctx, t);
		ctx.restore();
	}
	const S = L.tileSize;
	const ph = ringPhase(t);
	if (ph) {
		ring.lit = ph.lit;
		ring.broken = !!ph.broken;
		const thin = ring.seals.find((x) => x.weak) ?? null;
		const ringLook = { guide: ph.guide, charge: ph.charge, lit: ph.lit ? 1 : 0, pressed: ph.press ? thin : null, press: ph.press ?? 0 };
		drawRing(ctx, L, ring, ringLook, t);
		for (const p of ring.posts) {
			const g = new RailGait();
			drawPretender(ctx, L.offsetX + (p.x + 0.5) * S, L.offsetY + (p.y + 0.5) * S, S, p.kind, ph.lit ? 'hunt' : 'tell', look(g, 0, 1, t));
		}
	}
	if (st.rage !== 'off' || st.mimic !== 'off') {
		for (const [ri, w] of runners.entries()) {
			if (ri >= 4 && st.rage === 'off') continue;
			const p = runStep(w, dt, SPEED * (st.rage !== 'off' ? 1.15 : 1));
			w.gait.update(dt, p.x, p.y, p.dx, p.dy, st.rage !== 'off');
			const o = look(w.gait, p.dx, p.dy, t);
			if (st.mimic !== 'off') {
				const px = L.offsetX + p.x * S;
				const py = L.offsetY + p.y * S;
				// its head's past points, newest first: the body follows them round the corners
				const trail = w.hist.slice(1).map((q) => ({ x: L.offsetX + q.x * S - px, y: L.offsetY + q.y * S - py }));
				drawMimic(ctx, px, py, S, w.kind, st.rage !== 'off' ? 'rage' : 'hunt', o, trail);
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
	panel(ctx, vw, t);
	requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
