// The owner's maze maker (2026-11-29), rebuilt on the game's own summer: the world is the game's
// meadow bake (`bakeMeadow`, the summer theme), the food, the power cells, the portals and the
// lair's gate are the game's summer sprites, the lair holds the summer ghosts (the turtles) and the
// start shows the hero (the orange). The maker's logic is the owner's tool's, kept: the tools, the
// mirror, the checks (the owner's maze rules, DESIGN.md §4) with their cells lit, undo and redo,
// the draft, the test drive.
// No lag and no shifting patterns: a full bake places the meadow's decor from the whole maze (one
// tile changed moves ~9% of the pixels far away), so an edit re-bakes only a patch round the tiles
// it changed and pastes it into the standing world; «Перерисовать всё» re-bakes the whole on demand.
// A map comes in as a .ts file (the button, a drop on the page, or Ctrl+V), with a clear message
// when it does not parse.
//   `node prototypes/pacman/build.mjs maze-maker`, open the file.
import { GRID_01, GRID_02, GRID_03, GRID_04, GRID_STATION } from '../../../src/games/pacman/config/mazes';
import { GRID_DOOM } from '../../../src/games/pacman/config/mazes/grid_doom';
import { GRID_STATION_V4 } from '../../../src/games/pacman/config/mazes/grid_station_v4';
import type { GridMatrix } from '../../../src/games/pacman/config/gridConfig';
import type { GhostKind } from '../../../src/games/pacman/logic/actors/GhostModel';
import { GAME_FEEL } from '../../../src/games/pacman/render/actors/HeroView';
import { FRUIT_BODY_RATIO, OrangeHero } from '../../../src/games/pacman/render/actors/hero/FruitHero';
import { SEASON_GHOST, drawCuteGhost, type CuteState } from '../../../src/games/pacman/render/actors/cuteGhost';
import { glowTexture } from '../../../src/games/pacman/render/common/textures';
import { T, bakeMeadow } from '../../../src/games/pacman/render/seasons/meadow/MeadowBake';
import type { MeadowTheme } from '../../../src/games/pacman/render/seasons/meadow/MeadowTheme';
import { drawLairGate } from '../../../src/games/pacman/render/seasons/meadow/lairGate';
import { meadowThemeFor } from '../../../src/games/pacman/render/seasons/meadow/meadowThemes';
import { drawRipplePad } from '../../../src/games/pacman/render/seasons/meadow/ripplePad';

type Grid = string[][];
type Cell = [number, number];
type Ctx = CanvasRenderingContext2D;

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const THEME = meadowThemeFor('summer') as MeadowTheme;
const LIVE = THEME.live;

// ------------------------------------------------------------------------------------ the tiles

const WALK = (t: string | undefined): boolean =>
	t === 'DT' || t === 'EU' || t === 'PM' || t === 'FT' || t === 'FL' || t === 'CN' || (!!t && t[0] === '0');
const LAIR_SET = new Set(['LT', 'LE', 'BY', 'IY', 'PY', 'CE']);
const LAIR_T = [
	['WL', 'WL', 'LE', 'LE', 'LE', 'WL', 'WL'],
	['WL', 'LT', 'LT', 'LT', 'LT', 'LT', 'WL'],
	['WL', 'BY', 'IY', 'LT', 'PY', 'CE', 'WL'],
	['WL', 'LT', 'LT', 'LT', 'LT', 'LT', 'WL'],
	['WL', 'WL', 'WL', 'WL', 'WL', 'WL', 'WL']
];
const GHOSTS: ReadonlyArray<{ k: string; kind: GhostKind; dc: number }> = [
	{ k: 'BY', kind: 'BLINKY', dc: 1 },
	{ k: 'IY', kind: 'INKY', dc: 2 },
	{ k: 'PY', kind: 'PINKY', dc: 4 },
	{ k: 'CE', kind: 'CLYDE', dc: 5 }
];
const KIND_OF: Record<string, GhostKind> = Object.fromEntries(GHOSTS.map((g) => [g.k, g.kind]));
const TOKENS = new Set(['ES', 'WL', 'DT', 'EU', 'LE', 'LT', 'BY', 'IY', 'PY', 'CE', 'FT', 'PM', 'FL', 'DB', 'EX', 'CN']);
const isToken = (t: string) => TOKENS.has(t) || /^0[A-Z]$/.test(t);

interface Tool {
	id: string;
	label: string;
	key: string;
}
const TOOLS: Tool[] = [
	{ id: 'WL', label: 'Стена', key: '1' },
	{ id: 'DT', label: 'Еда', key: '2' },
	{ id: 'EU', label: 'Энерджайзер', key: '3' },
	{ id: 'TP', label: 'Телепорт ↔', key: '4' },
	{ id: 'TV', label: 'Телепорт ↕', key: '=' },
	{ id: 'PM', label: 'Старт игрока', key: '5' },
	{ id: 'FT', label: 'Фрукт', key: '6' },
	{ id: 'LAIR', label: 'Логово', key: '7' },
	{ id: 'ES', label: 'Пусто', key: '8' },
	{ id: 'FL', label: 'Пол без еды', key: '9' },
	{ id: 'EX', label: 'Люк (станция)', key: '0' },
	{ id: 'CN', label: 'Пульт (станция)', key: '-' }
];
const BRUSH_TOOLS = new Set(['WL', 'DT', 'EU', 'ES', 'FL']);

const OLD_H = 26;
const NEW_H = 27;
const upgradeGrid = (G: Grid): Grid => (G.length !== OLD_H ? G : [G[0].map(() => 'ES'), ...G]);
const copy = (G: readonly (readonly string[])[]): Grid => G.map((r) => r.slice());

const PRESETS: Array<{ name: string; id: string; rows: GridMatrix }> = [
	{ name: 'GRID_01 (сезон)', id: 'classic01', rows: GRID_01 },
	{ name: 'GRID_02 (сезон)', id: 'classic02', rows: GRID_02 },
	{ name: 'GRID_03 (сезон)', id: 'classic03', rows: GRID_03 },
	{ name: 'GRID_04 (сезон)', id: 'classic04', rows: GRID_04 },
	{ name: 'GRID_DOOM (ад)', id: 'grid_doom', rows: GRID_DOOM },
	{ name: 'GRID_STATION (станция)', id: 'grid_station', rows: GRID_STATION },
	{ name: 'GRID_STATION_V4 (кандидат)', id: 'grid_station_v4', rows: GRID_STATION_V4 }
];

let grid: Grid = copy(PRESETS[0].rows);
let tool = 'WL';
let mirror = true;
let showGrid = true;
let showErr = true;
let undoS: Grid[] = [];
let redoS: Grid[] = [];
const gh = () => grid.length;
const gw = () => grid[0].length;
const snap = () => copy(grid);
const same = (a: Grid, b: Grid) =>
	a.length === b.length && a.every((r, i) => r.length === b[i].length && r.every((t, j) => t === b[i][j]));

function findAll(G: Grid, t: string): Cell[] {
	const a: Cell[] = [];
	for (let r = 0; r < G.length; r++) for (let c = 0; c < G[0].length; c++) if (G[r][c] === t) a.push([r, c]);
	return a;
}
function findLairs(G: Grid): Array<{ r: number; c: number }> {
	const out: Array<{ r: number; c: number }> = [];
	for (let r = 0; r + 5 <= G.length; r++)
		for (let c = 0; c + 7 <= G[0].length; c++) {
			let ok = true;
			for (let i = 0; i < 5 && ok; i++) for (let j = 0; j < 7 && ok; j++) if (G[r + i][c + j] !== LAIR_T[i][j]) ok = false;
			if (ok) out.push({ r, c });
		}
	return out;
}

// ----------------------------------------------------------------------------------- the checks

interface Issue {
	lvl: 'err' | 'warn';
	msg: string;
	cells: Cell[];
}
/** The owner's tool's checks, plus the maze rules written down (DESIGN.md §4): the dots, the
 *  largest wall square; the station's vents (a pair down one column at the top and the bottom). */
function validate(G: Grid): Issue[] {
	const H = G.length;
	const W = G[0].length;
	const out: Issue[] = [];
	const add = (lvl: Issue['lvl'], msg: string, cells: Cell[]) => out.push({ lvl, msg, cells });
	const inb = (r: number, c: number) => r >= 0 && c >= 0 && r < H && c < W;
	const N4 = (r: number, c: number): Cell[] => [
		[r + 1, c],
		[r - 1, c],
		[r, c + 1],
		[r, c - 1]
	];
	if (H !== NEW_H || W !== 25) add('err', `Размер ${W}×${H}, в игре все лабиринты 25×27`, []);
	const pm = findAll(G, 'PM');
	const ft = findAll(G, 'FT');
	const eu = findAll(G, 'EU');
	if (pm.length !== 1) add('err', pm.length ? `Старт игрока (PM) должен быть один, сейчас ${pm.length}` : 'Нет старта игрока (PM)', pm);
	if (ft.length !== 1) add('err', ft.length ? `Фрукт (FT) должен быть один, сейчас ${ft.length}` : 'Нет фрукта (FT)', ft);
	if (eu.length !== 4) add('warn', `Энерджайзеров ${eu.length}, обычно их 4 (в углах)`, eu);
	for (const tk of ['EX', 'CN']) {
		const a = findAll(G, tk);
		if (a.length > 1) add('err', `${tk === 'EX' ? 'Люк (EX)' : 'Пульт (CN)'} должен быть один, сейчас ${a.length}`, a);
	}
	const lairs = findLairs(G);
	if (lairs.length !== 1) {
		const cells: Cell[] = [];
		for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (LAIR_SET.has(G[r][c])) cells.push([r, c]);
		add('err', lairs.length ? 'Логово встречается несколько раз' : 'Логово не найдено или повреждено', cells);
	} else {
		const { r, c } = lairs[0];
		if (!inb(r - 1, c + 3) || !WALK(G[r - 1][c + 3])) add('err', 'Над входом в логово нужен коридор', [[r - 1, c + 3]]);
	}
	// the station's hatch is a wall until the escape: it does not break the symmetry
	const solid = (t: string) => t === 'WL' || t === 'EX';
	const asym: Cell[] = [];
	for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (solid(G[r][c]) !== solid(G[r][W - 1 - c])) asym.push([r, c]);
	if (asym.length) add('warn', 'Лабиринт несимметричен', asym);
	const wide = new Map<string, Cell>();
	for (let r = 0; r < H - 1; r++)
		for (let c = 0; c < W - 1; c++)
			if (WALK(G[r][c]) && WALK(G[r + 1][c]) && WALK(G[r][c + 1]) && WALK(G[r + 1][c + 1]))
				for (const p of [
					[r, c],
					[r + 1, c],
					[r, c + 1],
					[r + 1, c + 1]
				] as Cell[])
					wide.set(p + '', p);
	if (wide.size) add('err', 'Коридор шире одной клетки', [...wide.values()]);
	const leak: Cell[] = [];
	for (let r = 0; r < H; r++)
		for (let c = 0; c < W; c++)
			if (WALK(G[r][c]) && G[r][c][0] !== '0' && N4(r, c).some(([a, b]) => !inb(a, b) || G[a][b] === 'ES')) leak.push([r, c]);
	if (leak.length) add('err', 'Коридор выходит в пустоту без стены', leak);
	const seen = new Set<number>();
	const rect: Cell[] = [];
	const thick = new Map<string, Cell>();
	for (let r = 0; r < H; r++)
		for (let c = 0; c < W; c++) {
			if (G[r][c] !== 'WL' || seen.has(r * W + c)) continue;
			const comp: Cell[] = [];
			const st: Cell[] = [[r, c]];
			seen.add(r * W + c);
			while (st.length) {
				const [a, b] = st.pop() as Cell;
				comp.push([a, b]);
				for (const [x, y] of N4(a, b))
					if (inb(x, y) && G[x][y] === 'WL' && !seen.has(x * W + y)) {
						seen.add(x * W + y);
						st.push([x, y]);
					}
			}
			const rs = comp.map((p) => p[0]);
			const cs = comp.map((p) => p[1]);
			const h = Math.max(...rs) - Math.min(...rs) + 1;
			const w = Math.max(...cs) - Math.min(...cs) + 1;
			if (comp.length === h * w) {
				if (Math.min(h, w) > 2) rect.push(...comp);
			} else {
				const s = new Set(comp.map((p) => p + ''));
				for (const [a, b] of comp)
					if (s.has([a, b + 1] + '') && s.has([a + 1, b] + '') && s.has([a + 1, b + 1] + ''))
						for (const p of [
							[a, b],
							[a, b + 1],
							[a + 1, b],
							[a + 1, b + 1]
						] as Cell[])
							thick.set(p + '', p);
			}
		}
	if (rect.length) add('err', 'Прямоугольный островок толще 2 клеток', rect);
	if (thick.size) add('err', 'Фигурный островок толще одной клетки', [...thick.values()]);
	const tp: Record<string, Cell[]> = {};
	for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (G[r][c][0] === '0') (tp[G[r][c]] ||= []).push([r, c]);
	for (const [k, v] of Object.entries(tp)) {
		const L = k[1];
		if (v.length !== 2) {
			add('err', `Телепорт ${L}: нужна ровно одна пара, сейчас ${v.length}`, v);
			continue;
		}
		const row = v[0][0] === v[1][0] && new Set(v.map((p) => p[1])).has(1) && new Set(v.map((p) => p[1])).has(W - 2);
		const col = v[0][1] === v[1][1] && new Set(v.map((p) => p[0])).has(1) && new Set(v.map((p) => p[0])).has(H - 2);
		if (!row && !col) add('err', `Телепорт ${L}: пара должна стоять друг напротив друга на краях (в одной строке или в одном столбце)`, v);
		const uns = v.filter(([r, c]) =>
			row ? G[r - 1]?.[c] !== 'WL' || G[r + 1]?.[c] !== 'WL' : G[r]?.[c - 1] !== 'WL' || G[r]?.[c + 1] !== 'WL'
		);
		if (uns.length) add('err', `Телепорт ${L}: закройте стенами по бокам`, uns);
		if (row || col) {
			const inner = (r: number, c: number): Cell =>
				row ? [r, c === 1 ? 2 : W - 3] : [r === 1 ? 2 : H - 3, c];
			const shut = v.filter(([r, c]) => {
				const [a, b] = inner(r, c);
				return !WALK(G[a]?.[b]);
			});
			if (shut.length) add('err', `Телепорт ${L}: к нему не ведёт коридор`, shut);
		}
	}
	const dead: Cell[] = [];
	for (let r = 0; r < H; r++)
		for (let c = 0; c < W; c++)
			if (WALK(G[r][c]) && G[r][c][0] !== '0' && N4(r, c).filter(([a, b]) => inb(a, b) && WALK(G[a][b])).length <= 1) dead.push([r, c]);
	if (dead.length) add('err', 'Тупик', dead);
	if (pm.length === 1) {
		const reach = new Set([pm[0] + '']);
		const st: Cell[] = [pm[0]];
		while (st.length) {
			const [r, c] = st.pop() as Cell;
			const nb = N4(r, c);
			if (G[r][c][0] === '0') nb.push(...(tp[G[r][c]] ?? []));
			for (const [a, b] of nb)
				if (inb(a, b) && WALK(G[a][b]) && !reach.has([a, b] + '')) {
					reach.add([a, b] + '');
					st.push([a, b]);
				}
		}
		const un: Cell[] = [];
		for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (WALK(G[r][c]) && !reach.has([r, c] + '')) un.push([r, c]);
		if (un.length) add('err', 'Есть недостижимые клетки', un);
	}
	const dots = findAll(G, 'DT').length;
	if (dots < 245 || dots > 275) add('warn', `Еды ${dots}: в лабиринтах игры 245–275`, []);
	return out;
}

let issues: Issue[] = [];
let selIssue = -1;
let errCells = new Map<string, Issue['lvl']>();
function runValidation(): void {
	issues = validate(grid);
	if (selIssue >= issues.length) selIssue = -1;
	errCells = new Map();
	for (const it of issues) for (const p of it.cells) if (!errCells.has(p + '') || it.lvl === 'err') errCells.set(p + '', it.lvl);
	const nErr = issues.filter((i) => i.lvl === 'err').length;
	const nWarn = issues.length - nErr;
	const sm = $('summary');
	const dots = findAll(grid, 'DT').length;
	const eu = findAll(grid, 'EU').length;
	if (!issues.length) {
		sm.textContent = `Всё в порядке · еды ${dots}, энерджайзеров ${eu}`;
		sm.className = 'ok';
	} else {
		sm.textContent = `Ошибок: ${nErr}, предупреждений: ${nWarn} · еды ${dots}`;
		sm.className = nErr ? 'bad' : 'ok';
	}
	$('issues').innerHTML = issues
		.map(
			(it, i) =>
				`<li class="${it.lvl}${i === selIssue ? ' sel' : ''}" data-i="${i}"><b></b><span>${it.msg}</span>${it.cells.length ? `<small>${it.cells.length} кл.</small>` : ''}</li>`
		)
		.join('');
}
$('issues').addEventListener('click', (e) => {
	const li = (e.target as HTMLElement).closest('li') as HTMLElement | null;
	if (!li) return;
	selIssue = Number(li.dataset.i) === selIssue ? -1 : Number(li.dataset.i);
	runValidation();
});

// ---------------------------------------------------------------------------------- the editing

/** Tiles changed since the world was last patched (they and their neighbours get re-baked). */
const pending = new Set<string>();
const set = (r: number, c: number, t: string) => {
	if (grid[r][c] === t) return;
	grid[r][c] = t;
	pending.add(r + ',' + c);
};
const perim = (r: number, c: number) => r <= 0 || c <= 0 || r >= gh() - 1 || c >= gw() - 1;
/** What a brush cannot paint over: the lair and the two tiles every maze must have (the start and
 *  the fruit move by placing them elsewhere). The station's hatch and console are optional: a brush
 *  paints over them, and a click with their own tool on them takes them away. */
const locked = (t: string) => LAIR_SET.has(t) || t === 'PM' || t === 'FT';
const SINGLES = new Set(['PM', 'FT', 'EX', 'CN']);
/** What a removed single leaves: the hatch is in the hull's wall, the console on a corridor. */
const leftBy = (t: string) => (t === 'EX' ? 'WL' : 'DT');
function brush(r: number, c: number, t: string): void {
	const pts: Cell[] = [[r, c]];
	if (mirror && gw() - 1 - c !== c) pts.push([r, gw() - 1 - c]);
	for (const [a, b] of pts) if (!perim(a, b) && !locked(grid[a][b])) set(a, b, t);
}
function placeSingle(r: number, c: number, t: string): void {
	// the hatch sits in the hull's wall (its top or bottom row), the rest inside the hull
	const hull = r === 1 || r === gh() - 2;
	if (t === 'EX' ? perim(r, c) || !hull : perim(r, c)) {
		if (t === 'EX') toast('Люк ставится в стену корпуса (верхний или нижний ряд)');
		return;
	}
	const here = grid[r][c];
	if ((here === 'EX' || here === 'CN') && here === t) {
		set(r, c, leftBy(t));
		toast(t === 'EX' ? 'Люк убран' : 'Пульт убран');
		return;
	}
	if (LAIR_SET.has(here) || (SINGLES.has(here) && here !== t)) return;
	for (const [a, b] of findAll(grid, t)) set(a, b, leftBy(t));
	set(r, c, t);
}
function placeLair(r: number, c: number): void {
	if (mirror) c = (gw() - 1) >> 1;
	const r0 = r - 2;
	const c0 = c - 3;
	if (r0 < 1 || c0 < 1 || r0 + 5 > gh() - 1 || c0 + 7 > gw() - 1) return toast('Логово 7×5 не помещается здесь');
	for (let a = 0; a < gh(); a++) for (let b = 0; b < gw(); b++) if (LAIR_SET.has(grid[a][b])) set(a, b, 'WL');
	for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) set(r0 + i, c0 + j, LAIR_T[i][j]);
}
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
/** The first letter no portal uses yet. */
function freeLetter(): string | undefined {
	const used = new Set<string>();
	for (const row of grid) for (const t of row) if (t[0] === '0') used.add(t[1]);
	return LETTERS.find((k) => !used.has(k));
}
/** A click on a portal with a portal tool takes its pair away (both ends; with the mirror, the
 *  mirrored pair too). The ends become wall. */
function removeTeleport(r: number, c: number): void {
	const toks = new Set([grid[r][c]]);
	const mc = gw() - 1 - c;
	if (mirror && grid[r][mc]?.[0] === '0') toks.add(grid[r][mc]);
	for (let a = 0; a < gh(); a++) for (let b = 0; b < gw(); b++) if (toks.has(grid[a][b])) set(a, b, 'WL');
}
/** A pair of portals, placed whole by one click anywhere in its line:
 *  ↔ (TP) on the row clicked, at the left and the right edge (the side tunnels);
 *  ↕ (TV) on the column clicked, in the top and the bottom wall of the hull (the station's vents);
 *  with the mirror the column across gets its own pair. Each end gets walls at its sides. */
function placeTeleport(r: number, c: number, vertical: boolean): void {
	const W = gw();
	const H = gh();
	if (grid[r]?.[c]?.[0] === '0') return removeTeleport(r, c);
	const pairs: Array<[Cell, Cell]> = [];
	if (vertical) {
		if (c < 2 || c > W - 3) return toast('Вертикальная пара ставится в столбец внутри лабиринта (не у боковой рамки)');
		pairs.push([
			[1, c],
			[H - 2, c]
		]);
		if (mirror && W - 1 - c !== c)
			pairs.push([
				[1, W - 1 - c],
				[H - 2, W - 1 - c]
			]);
	} else {
		if (r < 2 || r > H - 3) return toast('Горизонтальная пара ставится в строку внутри лабиринта (не у верхней/нижней рамки)');
		pairs.push([
			[r, 1],
			[r, W - 2]
		]);
	}
	for (const pair of pairs) {
		if (pair.some(([a, b]) => grid[a][b][0] === '0' || LAIR_SET.has(grid[a][b]) || locked(grid[a][b]))) {
			toast('Здесь уже стоит портал или занятая клетка');
			continue;
		}
		const L = freeLetter();
		if (!L) return toast('Кончились буквы для телепортов', true);
		for (const [a, b] of pair) {
			set(a, b, '0' + L);
			const sides: Cell[] = vertical
				? [
						[a, b - 1],
						[a, b + 1]
					]
				: [
						[a - 1, b],
						[a + 1, b]
					];
			for (const [x, y] of sides) if (!LAIR_SET.has(grid[x][y]) && grid[x][y][0] !== '0') set(x, y, 'WL');
		}
	}
}

interface Paint {
	prev: Grid;
	btn: number;
	last: string;
	start: Cell;
	line: boolean;
	base: Grid;
}
let painting: Paint | null = null;
function applyAt(r: number, c: number, btn: number, first: boolean): void {
	if (r < 0 || c < 0 || r >= gh() || c >= gw()) return;
	if (btn === 2) return brush(r, c, 'DT');
	if (BRUSH_TOOLS.has(tool)) return brush(r, c, tool);
	if (!first) return;
	if (tool === 'TP' || tool === 'TV') placeTeleport(r, c, tool === 'TV');
	else if (tool === 'PM' || tool === 'FT' || tool === 'EX' || tool === 'CN') placeSingle(r, c, tool);
	else if (tool === 'LAIR') placeLair(r, c);
}
/** Shift + drag: a straight line from where the drag began, along its row or its column. */
function lineTo(p: Paint, r: number, c: number): void {
	// put the line back to how the grid was when the drag began, then lay it again
	for (let a = 0; a < gh(); a++) for (let b = 0; b < gw(); b++) set(a, b, p.base[a][b]);
	const [r0, c0] = p.start;
	const horiz = Math.abs(c - c0) >= Math.abs(r - r0);
	const n = horiz ? Math.abs(c - c0) : Math.abs(r - r0);
	for (let i = 0; i <= n; i++) {
		const rr = horiz ? r0 : r0 + Math.sign(r - r0) * i;
		const cc = horiz ? c0 + Math.sign(c - c0) * i : c0;
		applyAt(rr, cc, p.btn, i === 0);
	}
}
function commit(prev: Grid): void {
	if (same(prev, grid)) return;
	undoS.push(prev);
	if (undoS.length > 300) undoS.shift();
	redoS = [];
	changed();
}
function changed(): void {
	runValidation();
	($('bUndo') as HTMLButtonElement).disabled = !undoS.length;
	($('bRedo') as HTMLButtonElement).disabled = !redoS.length;
	try {
		localStorage.setItem('mazeMaker.draft', JSON.stringify({ grid, name: nameEl.value, id: idEl.value }));
	} catch {
		// no storage: no draft
	}
}
/** Swap to another grid of the same size: only the tiles that differ are re-baked. */
function swapTo(G: Grid): void {
	const sameSize = G.length === gh() && G[0].length === gw();
	if (sameSize) {
		for (let r = 0; r < gh(); r++) for (let c = 0; c < gw(); c++) set(r, c, G[r][c]);
	} else {
		grid = copy(G);
		rebakeAll = true;
	}
}
function undo(): void {
	if (!undoS.length) return;
	redoS.push(snap());
	swapTo(undoS.pop() as Grid);
	changed();
}
function redo(): void {
	if (!redoS.length) return;
	undoS.push(snap());
	swapTo(redoS.pop() as Grid);
	changed();
}
/** A new map: a full bake (its decor is its own). */
function loadGrid(G: Grid): void {
	const prev = snap();
	grid = copy(G);
	pending.clear();
	undoS.push(prev);
	redoS = [];
	rebakeAll = true;
	layout();
	changed();
}
function blankGrid(H = NEW_H, W = 25): Grid {
	const G: Grid = Array.from({ length: H }, (_, r) =>
		Array.from({ length: W }, (_, c) => (r === 0 || c === 0 || r === H - 1 || c === W - 1 ? 'ES' : 'WL'))
	);
	const r0 = 11;
	const c0 = (W - 7) >> 1;
	const mid = (W - 1) >> 1;
	for (let r = r0 - 1; r <= r0 + 5; r++) for (let c = c0 - 1; c <= c0 + 7; c++) G[r][c] = 'DT';
	for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) G[r0 + i][c0 + j] = LAIR_T[i][j];
	G[r0 + 5][mid] = 'FT';
	G[r0 + 9][mid] = 'PM';
	return G;
}

// ------------------------------------------------------------------------- in and out (.ts files)

class MapError extends Error {}
/** A map's .ts (`export const NAME = parseMaze('id', ['ES WL …', …])`) or its rows alone. */
function parseTs(text: string): { rows: Grid; name?: string; id?: string } {
	const head = text.match(/export\s+const\s+([A-Za-z_$][\w$]*)\s*=\s*parseMaze\(\s*['"`]([^'"`]+)['"`]/);
	const strings = [...text.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
	const looksLikeRow = (s: string) => /^\s*[A-Z0-9]{2}(\s+[A-Z0-9]{2}){4,}\s*$/.test(s);
	let raw = strings.filter(looksLikeRow);
	if (!raw.length) {
		// no quotes: rows of tokens, one per line
		raw = text.split('\n').filter(looksLikeRow);
	}
	if (!raw.length)
		throw new MapError(
			"В файле не нашлось строк карты.\nОжидаются строки вида 'ES WL DT …' внутри parseMaze('id', [ … ])."
		);
	const rows = raw.map((s) => s.trim().split(/\s+/));
	const bad: string[] = [];
	rows.forEach((r, i) =>
		r.forEach((t, j) => {
			if (!isToken(t) && bad.length < 4) bad.push(`«${t}» в строке ${i + 1}, столбце ${j + 1}`);
		})
	);
	if (bad.length) throw new MapError(`Неизвестные токены: ${bad.join('; ')}.`);
	const w = rows[0].length;
	const odd = rows.map((r, i) => [i + 1, r.length] as const).filter(([, n]) => n !== w);
	if (odd.length)
		throw new MapError(
			`Строки разной длины: первая — ${w} токенов, а ${odd
				.slice(0, 4)
				.map(([i, n]) => `строка ${i} — ${n}`)
				.join(', ')}.`
		);
	const up = upgradeGrid(rows);
	if (up.length !== NEW_H || w !== 25)
		throw new MapError(`Карта ${w}×${rows.length}, а лабиринты игры 25×27 (или старые 25×26).`);
	return { rows: up, name: head?.[1], id: head?.[2] };
}
const nameEl = $<HTMLInputElement>('eName');
const idEl = $<HTMLInputElement>('eId');
function toTS(): string {
	const name = nameEl.value.trim() || 'GRID_06';
	const id = idEl.value.trim() || 'classic06';
	return `import { parseMaze } from './parseMaze';\n\nexport const ${name} = parseMaze('${id}', [\n${grid.map((r) => "\t'" + r.join(' ') + "'").join(',\n')}\n]);\n`;
}
function openText(text: string, file?: string): void {
	try {
		const m = parseTs(text);
		loadGrid(m.rows);
		if (m.name) nameEl.value = m.name;
		else if (file) nameEl.value = file.replace(/\.\w+$/, '').toUpperCase();
		if (m.id) idEl.value = m.id;
		presetSel.value = 'draft';
		toast(`Карта загружена${file ? `: ${file}` : ''}`);
	} catch (e) {
		toast(e instanceof MapError ? `Не получилось открыть${file ? ` ${file}` : ''}:\n${e.message}` : String(e), true);
	}
}

// -------------------------------------------------------------------------------- the world view

const cv = $<HTMLCanvasElement>('cv');
const ctx = cv.getContext('2d') as Ctx;
/** The world round the maze shown, tiles. */
const MARGIN = 1.2;
const view = { sc: 1, ox: 0, oy: 0, cw: 1, ch: 1, dpr: 1 };
let base: { cv: HTMLCanvasElement; bx: number; by: number; bw: number; bh: number; RS: number } | null = null;
let rebakeAll = true;
function layout(): void {
	const r = cv.getBoundingClientRect();
	const dpr = Math.min(devicePixelRatio || 1, 2);
	cv.width = Math.max(1, Math.round(r.width * dpr));
	cv.height = Math.max(1, Math.round(r.height * dpr));
	const ww = (gw() + MARGIN * 2) * T;
	const wh = (gh() + MARGIN * 2) * T;
	const sc = Math.min(r.width / ww, r.height / wh) * 0.98;
	view.sc = sc;
	view.dpr = dpr;
	view.cw = r.width;
	view.ch = r.height;
	view.ox = r.width / 2 - (gw() * T * sc) / 2;
	view.oy = r.height / 2 - (gh() * T * sc) / 2;
	rebakeAll = true;
}
new ResizeObserver(() => layout()).observe(cv);

function bakeWhole(): void {
	// the whole canvas, as the game bakes its whole view: the meadow round the maze (its grass,
	// stream, trees and the rest) is the season's too
	const m = T;
	const bx = -view.ox / view.sc - m;
	const by = -view.oy / view.sc - m;
	const bw = view.cw / view.sc + 2 * m;
	const bh = view.ch / view.sc + 2 * m;
	let RS = view.sc * view.dpr;
	while (RS * RS * bw * bh > 1.6e7) RS *= 0.92;
	base = { cv: bakeMeadow(grid as unknown as GridMatrix, THEME.bake, bx, by, bw, bh, RS), bx, by, bw, bh, RS };
	pending.clear();
	rebakeAll = false;
}
/** Re-bake a patch round the changed tiles and paste it in: the rest of the world stays as it was. */
function patch(): void {
	if (!base || !pending.size) return;
	const cells = [...pending].map((k) => k.split(',').map(Number) as Cell);
	pending.clear();
	// one patch per cluster: merge into one box when they are few and near, else one box each
	const boxes: Array<[number, number, number, number]> = [];
	for (const [r, c] of cells) {
		const b: [number, number, number, number] = [c - 1, r - 1, c + 2, r + 2];
		const hit = boxes.find((x) => b[0] <= x[2] + 1 && b[2] >= x[0] - 1 && b[1] <= x[3] + 1 && b[3] >= x[1] - 1);
		if (hit) {
			hit[0] = Math.min(hit[0], b[0]);
			hit[1] = Math.min(hit[1], b[1]);
			hit[2] = Math.max(hit[2], b[2]);
			hit[3] = Math.max(hit[3], b[3]);
		} else boxes.push(b);
	}
	const g = base.cv.getContext('2d') as Ctx;
	// the bake leaves its world transform on the canvas: paste in plain pixels
	g.save();
	g.setTransform(1, 0, 0, 1, 0, 0);
	const { RS, bx, by } = base;
	for (const [c0, r0, c1, r1] of boxes) {
		// the patch's pixels on the standing world, whole pixels; baked one tile larger so its edges
		// are the world's, then only the middle pasted
		const px0 = Math.max(0, Math.floor((c0 * T - bx) * RS));
		const py0 = Math.max(0, Math.floor((r0 * T - by) * RS));
		const px1 = Math.min(base.cv.width, Math.ceil((c1 * T - bx) * RS));
		const py1 = Math.min(base.cv.height, Math.ceil((r1 * T - by) * RS));
		if (px1 <= px0 || py1 <= py0) continue;
		const pad = Math.ceil(T * RS);
		const wx = bx + (px0 - pad) / RS;
		const wy = by + (py0 - pad) / RS;
		const ww = (px1 - px0 + pad * 2) / RS;
		const wh = (py1 - py0 + pad * 2) / RS;
		const p = bakeMeadow(grid as unknown as GridMatrix, THEME.bake, wx, wy, ww, wh, RS);
		g.clearRect(px0, py0, px1 - px0, py1 - py0);
		g.drawImage(p, pad, pad, px1 - px0, py1 - py0, px0, py0, px1 - px0, py1 - py0);
	}
	g.restore();
}

// the summer's sprites, the game's
const pelletIm = LIVE.pellet.texture();
const enIm = LIVE.energizer.texture();
const enGlow = glowTexture(LIVE.energizer.glow);
const hero = new OrangeHero();
hero.setFeel(GAME_FEEL);
function sprite(im: CanvasImageSource, x: number, y: number, w: number, h: number, a = 1, rot = 0, add = false): void {
	ctx.save();
	ctx.globalAlpha = a;
	if (add) ctx.globalCompositeOperation = 'lighter';
	ctx.translate(x, y);
	if (rot) ctx.rotate(rot);
	ctx.drawImage(im, -w / 2, -h / 2, w, h);
	ctx.restore();
}
function drawBerries(x: number, y: number): void {
	ctx.save();
	ctx.strokeStyle = '#3b6a58';
	ctx.lineWidth = 1.4;
	ctx.beginPath();
	ctx.moveTo(x - 4, y + 2);
	ctx.quadraticCurveTo(x - 1, y - 8, x + 3, y - 9);
	ctx.moveTo(x + 4, y + 1);
	ctx.quadraticCurveTo(x + 4, y - 6, x + 3, y - 9);
	ctx.stroke();
	ctx.fillStyle = '#3b6a58';
	ctx.beginPath();
	ctx.ellipse(x + 6, y - 9, 4, 2, -0.4, 0, 7);
	ctx.fill();
	for (const [bx, by] of [
		[x - 4, y + 4],
		[x + 4, y + 3]
	]) {
		const g = ctx.createRadialGradient(bx - 1.5, by - 1.5, 0.5, bx, by, 4.6);
		g.addColorStop(0, '#ff8a8a');
		g.addColorStop(1, '#b3202a');
		ctx.fillStyle = g;
		ctx.beginPath();
		ctx.arc(bx, by, 4.6, 0, 7);
		ctx.fill();
	}
	ctx.restore();
}
/** The station's hatch and console, plain marks (the summer has neither). */
function drawStationMark(x: number, y: number, t: string): void {
	ctx.save();
	if (t === 'EX') {
		ctx.fillStyle = '#2b2f36';
		ctx.fillRect(x - T * 0.42, y - T * 0.3, T * 0.84, T * 0.6);
		ctx.beginPath();
		ctx.rect(x - T * 0.42, y - T * 0.3, T * 0.84, T * 0.6);
		ctx.clip();
		ctx.fillStyle = '#f2c230';
		for (let i = -4; i < 6; i++) {
			ctx.beginPath();
			ctx.moveTo(x - T * 0.5 + i * 6, y + T * 0.3);
			ctx.lineTo(x - T * 0.5 + i * 6 + 3, y + T * 0.3);
			ctx.lineTo(x - T * 0.5 + i * 6 + 9, y - T * 0.3);
			ctx.lineTo(x - T * 0.5 + i * 6 + 6, y - T * 0.3);
			ctx.fill();
		}
	} else {
		ctx.fillStyle = '#2a3440';
		ctx.fillRect(x - T * 0.3, y - T * 0.3, T * 0.6, T * 0.6);
		ctx.fillStyle = '#7fe6ff';
		ctx.fillRect(x - T * 0.22, y - T * 0.2, T * 0.44, T * 0.18);
	}
	ctx.restore();
}
const ghostUnit = (T / 25) * 0.78;
function drawGhostAt(x: number, y: number, kind: GhostKind, state: CuteState, lookX: number, lookY: number, t: number, step: number, flashing = false, white = false): void {
	drawCuteGhost(ctx, x, y, ghostUnit, { shape: SEASON_GHOST.summer, kind, state, lookX, lookY, time: t, step, flashing, white });
}
function drawHero(x: number, y: number, angle: number, moving: boolean, dt: number, power = false, scale = 1): void {
	hero.setRadius(T * FRUIT_BODY_RATIO * scale);
	hero.update(dt, { x, y, angle, moving, power, ending: false, season: 'summer' });
	hero.draw(ctx);
}

// ------------------------------------------------------------------------------------- the frame

let hover: Cell | null = null;
let lastT = 0;
function frame(now: number): void {
	const t = now / 1000;
	const dt = lastT ? Math.min(0.05, t - lastT) : 1 / 60;
	lastT = t;
	if (game) stepGame(t);
	if (rebakeAll || !base) bakeWhole();
	else patch();
	const { sc, dpr, ox, oy } = view;
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.fillStyle = '#cfe0c4';
	ctx.fillRect(0, 0, cv.width, cv.height);
	ctx.setTransform(sc * dpr, 0, 0, sc * dpr, ox * dpr, oy * dpr);
	if (base) ctx.drawImage(base.cv, base.bx, base.by, base.bw, base.bh);
	const G = game ? game.G : grid;
	// the lair's gate (runs of LE), the portals, the food, the power cells, the fruit, the marks
	for (let r = 0; r < G.length; r++) {
		let run = -1;
		for (let c = 0; c <= G[0].length; c++) {
			const le = G[r][c] === 'LE';
			if (le && run < 0) run = c;
			if (!le && run >= 0) {
				drawLairGate(ctx, { x0: run * T, x1: c * T, y: (r + 0.5) * T }, game ? 0.6 : 0, THEME);
				run = -1;
			}
		}
	}
	for (let r = 0; r < G.length; r++)
		for (let c = 0; c < G[0].length; c++) {
			const tk = G[r][c];
			const x = (c + 0.5) * T;
			const y = (r + 0.5) * T;
			if (game && game.eaten.has(r * 100 + c)) continue;
			if (tk === 'DT') ctx.drawImage(pelletIm, x - LIVE.pellet.size / 2, y - LIVE.pellet.size / 2, LIVE.pellet.size, LIVE.pellet.size);
			else if (tk === 'EU') {
				const en = LIVE.energizer;
				const s = 1 + 0.05 * Math.sin(t * 2.6 + r + c);
				sprite(enGlow, x, y, en.glowSize * s, en.glowSize * s, 0.7, 0, true);
				sprite(enIm, x, y, en.size * s, en.size * s, 1, en.motion === 'spin' ? t * 0.4 : Math.sin(t * 2 + r) * 0.12);
			} else if (tk[0] === '0') {
				drawRipplePad(ctx, x, y, t, r + c, LIVE.portal.glow, LIVE.portal.deep);
				if (!game) {
					ctx.fillStyle = '#1f2a3a';
					ctx.font = '700 10px system-ui,sans-serif';
					ctx.textAlign = 'center';
					ctx.textBaseline = 'middle';
					ctx.fillText(tk[1], x, y + 0.5);
				}
			} else if (tk === 'FT') drawBerries(x, y);
			else if (tk === 'EX' || tk === 'CN') drawStationMark(x, y, tk);
			else if (!game && tk === 'PM') drawHero(x, y, -Math.PI / 2, false, dt);
			else if (!game && KIND_OF[tk]) drawGhostAt(x, y, KIND_OF[tk], 'normal', 0, 1, t, t * 3 + c);
		}
	if (game) drawGame(t, dt);
	else drawEditorMarks(t);
	requestAnimationFrame(frame);
}

function drawEditorMarks(t: number): void {
	const { sc } = view;
	if (showGrid) {
		ctx.strokeStyle = 'rgba(31,42,58,.16)';
		ctx.lineWidth = 1 / sc;
		ctx.beginPath();
		for (let c = 1; c < gw(); c++) {
			ctx.moveTo(c * T, T);
			ctx.lineTo(c * T, (gh() - 1) * T);
		}
		for (let r = 1; r < gh(); r++) {
			ctx.moveTo(T, r * T);
			ctx.lineTo((gw() - 1) * T, r * T);
		}
		ctx.stroke();
		const mid = (gw() / 2) * T;
		ctx.strokeStyle = 'rgba(31,42,58,.35)';
		ctx.setLineDash([4, 4]);
		ctx.beginPath();
		ctx.moveTo(mid, T * 0.5);
		ctx.lineTo(mid, (gh() - 0.5) * T);
		ctx.stroke();
		ctx.setLineDash([]);
	}
	if (showErr && (errCells.size <= 150 || selIssue >= 0)) {
		const sel = selIssue >= 0 && issues[selIssue] ? new Set(issues[selIssue].cells.map((p) => p + '')) : null;
		for (const [k, lvl] of errCells) {
			const [r, c] = k.split(',').map(Number);
			const on = !!sel && sel.has(k);
			if (sel && !on) continue;
			ctx.strokeStyle = lvl === 'err' ? '#c8323a' : '#d08a16';
			ctx.globalAlpha = on ? 0.55 + 0.45 * Math.sin(t * 6) : 0.8;
			ctx.lineWidth = on ? 3 : 2;
			ctx.beginPath();
			ctx.roundRect(c * T + 2, r * T + 2, T - 4, T - 4, 5);
			ctx.stroke();
			ctx.globalAlpha = 1;
		}
	}
	if (hover && (tool === 'TP' || tool === 'TV') && hover[0] >= 0 && hover[1] >= 0 && hover[0] < gh() && hover[1] < gw()) {
		drawPortalPreview(hover[0], hover[1], tool === 'TV');
	} else if (hover && !(perim(hover[0], hover[1]) && tool !== 'EX')) {
		const pts: Cell[] = [[hover[0], hover[1]]];
		if (mirror && BRUSH_TOOLS.has(tool)) pts.push([hover[0], gw() - 1 - hover[1]]);
		ctx.fillStyle = 'rgba(255,255,255,.3)';
		ctx.strokeStyle = 'rgba(255,255,255,.95)';
		ctx.lineWidth = 2;
		if (tool === 'LAIR') {
			const c0 = (mirror ? (gw() - 1) >> 1 : hover[1]) - 3;
			const r0 = hover[0] - 2;
			ctx.beginPath();
			ctx.rect(c0 * T, r0 * T, 7 * T, 5 * T);
			ctx.fill();
			ctx.stroke();
		} else
			for (const [r, c] of pts) {
				ctx.beginPath();
				ctx.roundRect(c * T + 1, r * T + 1, T - 2, T - 2, 5);
				ctx.fill();
				ctx.stroke();
			}
	}
}

/** Where a portal tool's click lands: the pair's two ends joined by a dashed line (and the
 *  mirrored pair); over a portal, its pair in red (the click takes it away). */
function drawPortalPreview(r: number, c: number, vertical: boolean): void {
	const W = gw();
	const H = gh();
	const pairs: Array<[Cell, Cell]> = [];
	let remove = false;
	if (grid[r][c][0] === '0') {
		remove = true;
		const toks = new Set([grid[r][c]]);
		if (mirror && grid[r][W - 1 - c]?.[0] === '0') toks.add(grid[r][W - 1 - c]);
		for (const tk of toks) {
			const ends = findAll(grid, tk);
			if (ends.length === 2) pairs.push([ends[0], ends[1]]);
			else for (const e of ends) pairs.push([e, e]);
		}
	} else if (vertical) {
		if (c < 2 || c > W - 3) return;
		pairs.push([
			[1, c],
			[H - 2, c]
		]);
		if (mirror && W - 1 - c !== c)
			pairs.push([
				[1, W - 1 - c],
				[H - 2, W - 1 - c]
			]);
	} else {
		if (r < 2 || r > H - 3) return;
		pairs.push([
			[r, 1],
			[r, W - 2]
		]);
	}
	ctx.save();
	ctx.lineWidth = 2;
	ctx.strokeStyle = remove ? 'rgba(200,50,58,.95)' : 'rgba(255,255,255,.95)';
	ctx.fillStyle = remove ? 'rgba(200,50,58,.3)' : 'rgba(255,255,255,.3)';
	for (const [a, b] of pairs) {
		ctx.setLineDash([5, 5]);
		ctx.beginPath();
		ctx.moveTo((a[1] + 0.5) * T, (a[0] + 0.5) * T);
		ctx.lineTo((b[1] + 0.5) * T, (b[0] + 0.5) * T);
		ctx.stroke();
		ctx.setLineDash([]);
		for (const [rr, cc] of [a, b]) {
			ctx.beginPath();
			ctx.roundRect(cc * T + 1, rr * T + 1, T - 2, T - 2, 5);
			ctx.fill();
			ctx.stroke();
		}
	}
	ctx.restore();
}

// ------------------------------------------------------------------------------------ the pointer

function cellAt(e: PointerEvent | MouseEvent): Cell {
	const r = cv.getBoundingClientRect();
	const x = (e.clientX - r.left - view.ox) / view.sc / T;
	const y = (e.clientY - r.top - view.oy) / view.sc / T;
	return [Math.floor(y), Math.floor(x)];
}
function status(): void {
	if (!hover || hover[0] < 0 || hover[1] < 0 || hover[0] >= gh() || hover[1] >= gw()) {
		$('status').textContent = `${gw()}×${gh()}`;
		return;
	}
	$('status').textContent = `строка ${hover[0]}, столбец ${hover[1]} · ${grid[hover[0]][hover[1]]}`;
}
let swipe: [number, number] | null = null;
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
	if (game) {
		swipe = [e.clientX, e.clientY];
		return;
	}
	const [r, c] = cellAt(e);
	if (e.altKey && r >= 0 && c >= 0 && r < gh() && c < gw()) {
		// the eyedropper: the tile under the pointer becomes the tool
		const tk = grid[r][c];
		const vert = tk[0] === '0' && findAll(grid, tk).every((p) => p[1] === c);
		const id = tk[0] === '0' ? (vert ? 'TV' : 'TP') : LAIR_SET.has(tk) ? 'LAIR' : tk;
		if (TOOLS.some((x) => x.id === id)) {
			tool = id;
			renderTools();
			toast(`Инструмент: ${TOOLS.find((x) => x.id === id)?.label}`);
		}
		return;
	}
	cv.setPointerCapture(e.pointerId);
	painting = { prev: snap(), btn: e.button, last: r + ',' + c, start: [r, c], line: e.shiftKey, base: snap() };
	applyAt(r, c, e.button, true);
	hover = [r, c];
	status();
});
cv.addEventListener('pointermove', (e) => {
	if (game) return;
	const [r, c] = cellAt(e);
	hover = [r, c];
	status();
	if (painting && painting.last !== r + ',' + c) {
		painting.last = r + ',' + c;
		if (painting.line || e.shiftKey) {
			painting.line = true;
			lineTo(painting, r, c);
		} else applyAt(r, c, painting.btn, false);
		runValidation();
	}
});
const endPaint = () => {
	if (painting) {
		const p = painting.prev;
		painting = null;
		commit(p);
	}
};
cv.addEventListener('pointerup', (e) => {
	if (game && swipe) {
		const dx = e.clientX - swipe[0];
		const dy = e.clientY - swipe[1];
		if (Math.hypot(dx, dy) > 18) game.want = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
		swipe = null;
		return;
	}
	endPaint();
});
cv.addEventListener('pointercancel', endPaint);
cv.addEventListener('pointerleave', () => {
	if (!painting) {
		hover = null;
		status();
	}
});

// ------------------------------------------------------------------------------------ the panel

function toolIcon(id: string): HTMLCanvasElement {
	const c = document.createElement('canvas');
	c.width = c.height = 52;
	const x = c.getContext('2d') as Ctx;
	x.scale(2, 2);
	const floor = '#c9b98d';
	const bg = (col: string) => {
		x.fillStyle = col;
		x.fillRect(0, 0, 26, 26);
	};
	if (id === 'WL') {
		bg(floor);
		x.fillStyle = '#5f8f52';
		x.beginPath();
		x.roundRect(2, 2, 22, 22, 7);
		x.fill();
		x.fillStyle = '#8cc07a';
		x.beginPath();
		x.ellipse(10, 9, 6, 3.4, 0, 0, 7);
		x.fill();
	} else if (id === 'DT') {
		bg(floor);
		x.drawImage(pelletIm, 8, 8, 10, 10);
	} else if (id === 'EU') {
		bg(floor);
		x.drawImage(enIm, 2, 2, 22, 22);
	} else if (id === 'TP' || id === 'TV') {
		// two small pads joined by an arrow, across or down
		bg(floor);
		const v = id === 'TV';
		const ends: Array<[number, number]> = v
			? [
					[13, 5],
					[13, 21]
				]
			: [
					[5, 13],
					[21, 13]
				];
		x.strokeStyle = '#2f6f9a';
		x.lineWidth = 1.6;
		x.setLineDash([2, 2]);
		x.beginPath();
		x.moveTo(ends[0][0], ends[0][1]);
		x.lineTo(ends[1][0], ends[1][1]);
		x.stroke();
		x.setLineDash([]);
		for (const [ex, ey] of ends) {
			x.fillStyle = '#bfe8ff';
			x.strokeStyle = '#4aa6d8';
			x.lineWidth = 2;
			x.beginPath();
			x.arc(ex, ey, 3.8, 0, 7);
			x.fill();
			x.stroke();
		}
	} else if (id === 'PM') {
		bg(floor);
		x.fillStyle = '#ff9a1c';
		x.beginPath();
		x.arc(13, 14, 8.5, 0, 7);
		x.fill();
		x.fillStyle = '#3d8a3a';
		x.beginPath();
		x.ellipse(15, 5, 4, 2, -0.5, 0, 7);
		x.fill();
	} else if (id === 'FT') {
		bg(floor);
		x.fillStyle = '#c8262f';
		x.beginPath();
		x.arc(9, 16, 4.5, 0, 7);
		x.arc(17, 15, 4.5, 0, 7);
		x.fill();
		x.fillStyle = '#3b6a58';
		x.beginPath();
		x.ellipse(17, 7, 4, 2, -0.4, 0, 7);
		x.fill();
	} else if (id === 'LAIR') {
		bg('#7a8a6a');
		x.fillStyle = '#e8dfc4';
		x.fillRect(4, 8, 18, 12);
		x.fillStyle = '#7a5636';
		x.fillRect(8, 5, 10, 4);
	} else if (id === 'ES') {
		bg('#a9cf8a');
		x.strokeStyle = '#6f9a58';
		x.beginPath();
		x.moveTo(8, 18);
		x.lineTo(9, 13);
		x.moveTo(15, 19);
		x.lineTo(16, 14);
		x.stroke();
	} else if (id === 'FL') {
		bg(floor);
	} else if (id === 'EX') {
		bg('#2b2f36');
		x.fillStyle = '#f2c230';
		for (let i = -2; i < 5; i++) {
			x.beginPath();
			x.moveTo(i * 7, 26);
			x.lineTo(i * 7 + 3, 26);
			x.lineTo(i * 7 + 13, 0);
			x.lineTo(i * 7 + 10, 0);
			x.fill();
		}
	} else if (id === 'CN') {
		bg('#2a3440');
		x.fillStyle = '#7fe6ff';
		x.fillRect(5, 9, 16, 6);
	}
	return c;
}
function renderTools(): void {
	const box = $('tools');
	box.innerHTML = '';
	for (const tl of TOOLS) {
		const b = document.createElement('button');
		b.className = 'tool' + (tl.id === tool ? ' on' : '');
		b.append(toolIcon(tl.id));
		b.insertAdjacentHTML('beforeend', `<span>${tl.label}</span><kbd>${tl.key}</kbd>`);
		b.onclick = () => {
			tool = tl.id;
			renderTools();
		};
		box.append(b);
	}
}
let toastT = 0;
function toast(m: string, bad = false): void {
	const el = $('toast');
	el.textContent = m;
	el.className = bad ? 'bad' : '';
	el.style.display = 'block';
	clearTimeout(toastT);
	toastT = window.setTimeout(() => (el.style.display = 'none'), bad ? 6000 : 2600);
}

const presetSel = $<HTMLSelectElement>('preset');
presetSel.innerHTML =
	PRESETS.map((p, i) => `<option value="${i}">${p.name}</option>`).join('') + '<option value="draft" hidden>Черновик / свой файл</option>';
presetSel.onchange = () => {
	if (presetSel.value === 'draft') return;
	const p = PRESETS[Number(presetSel.value)];
	loadGrid(upgradeGrid(copy(p.rows)));
	nameEl.value = p.name.split(' ')[0];
	idEl.value = p.id;
};
$('bNew').onclick = () => {
	loadGrid(blankGrid());
	presetSel.value = 'draft';
	nameEl.value = 'GRID_06';
	idEl.value = 'classic06';
};
const fileEl = $<HTMLInputElement>('file');
$('bOpen').onclick = () => fileEl.click();
fileEl.onchange = async () => {
	const f = fileEl.files?.[0];
	if (f) openText(await f.text(), f.name);
	fileEl.value = '';
};
// a .ts dropped anywhere on the page
addEventListener('dragover', (e) => {
	e.preventDefault();
	document.body.classList.add('dragging');
});
addEventListener('dragleave', (e) => {
	if (!e.relatedTarget) document.body.classList.remove('dragging');
});
addEventListener('drop', async (e) => {
	e.preventDefault();
	document.body.classList.remove('dragging');
	const f = e.dataTransfer?.files?.[0];
	if (f) openText(await f.text(), f.name);
});
// Ctrl+V with a map's text anywhere but the name fields
addEventListener('paste', (e) => {
	if ((e.target as HTMLElement).closest?.('input,textarea')) return;
	const text = e.clipboardData?.getData('text') ?? '';
	if (text.trim()) openText(text);
});
$('bUndo').onclick = undo;
$('bRedo').onclick = redo;
$('bRedraw').onclick = () => {
	rebakeAll = true;
	toast('Мир перерисован целиком');
};
$<HTMLInputElement>('cMirror').onchange = (e) => (mirror = (e.target as HTMLInputElement).checked);
$<HTMLInputElement>('cGrid').onchange = (e) => (showGrid = (e.target as HTMLInputElement).checked);
$<HTMLInputElement>('cErr').onchange = (e) => (showErr = (e.target as HTMLInputElement).checked);
$('bCopy').onclick = async () => {
	try {
		await navigator.clipboard.writeText(toTS());
		toast('TS скопирован в буфер обмена');
	} catch {
		toast('Буфер обмена недоступен: используйте «Скачать .ts»', true);
	}
};
$('bSave').onclick = () => {
	const a = document.createElement('a');
	a.href = URL.createObjectURL(new Blob([toTS()], { type: 'text/plain' }));
	a.download = (nameEl.value.trim() || 'GRID_06').toLowerCase() + '.ts';
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	if (issues.some((i) => i.lvl === 'err')) toast('Сохранено, но в карте есть ошибки (см. «Проверка»)', true);
};
$('bTest').onclick = () => (game ? stopGame() : startGame());
const setCheck = (id: string, v: boolean) => ($<HTMLInputElement>(id).checked = v);
addEventListener('keydown', (e) => {
	if ((e.target as HTMLElement).closest?.('input,textarea,select')) return;
	const k = e.key;
	const dirs: Record<string, [number, number]> = {
		ArrowUp: [0, -1],
		ArrowDown: [0, 1],
		ArrowLeft: [-1, 0],
		ArrowRight: [1, 0],
		w: [0, -1],
		s: [0, 1],
		a: [-1, 0],
		d: [1, 0],
		W: [0, -1],
		S: [0, 1],
		A: [-1, 0],
		D: [1, 0]
	};
	if (game) {
		if (dirs[k]) {
			game.want = dirs[k];
			e.preventDefault();
		} else if (k === 'Escape' || k === 't' || k === 'T') stopGame();
		else if (k === 'r' || k === 'R') startGame();
		return;
	}
	if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) {
		e.preventDefault();
		if (e.shiftKey) redo();
		else undo();
		return;
	}
	if ((e.ctrlKey || e.metaKey) && (k === 'y' || k === 'Y')) {
		e.preventDefault();
		redo();
		return;
	}
	if ((e.ctrlKey || e.metaKey) && (k === 's' || k === 'S')) {
		e.preventDefault();
		$('bSave').click();
		return;
	}
	if ((e.ctrlKey || e.metaKey) && (k === 'o' || k === 'O')) {
		e.preventDefault();
		fileEl.click();
		return;
	}
	if (e.ctrlKey || e.metaKey || e.altKey) return;
	const tl = TOOLS.find((x) => x.key === k);
	if (tl) {
		tool = tl.id;
		renderTools();
	} else if (k === 'm' || k === 'M') {
		mirror = !mirror;
		setCheck('cMirror', mirror);
	} else if (k === 'g' || k === 'G') {
		showGrid = !showGrid;
		setCheck('cGrid', showGrid);
	} else if (k === 'e' || k === 'E') {
		showErr = !showErr;
		setCheck('cErr', showErr);
	} else if (k === 't' || k === 'T') startGame();
});

// -------------------------------------------------------------------------------- the test drive

type Dir = [number, number];
interface Actor {
	x: number;
	y: number;
	dir: Dir | null;
}
interface GhostActor extends Actor {
	k: string;
	kind: GhostKind;
	dc: number;
	sx: number;
	sy: number;
	idx: number;
	mode: 'wait' | 'leave' | 'chase' | 'eyes';
	fr: boolean;
	release: number;
	step: number;
}
interface Game {
	G: Grid;
	H: number;
	W: number;
	pm: Cell;
	exit: Cell;
	home: Cell;
	partner: Record<string, Cell>;
	pPass: (r: number, c: number) => boolean;
	lPass: (r: number, c: number) => boolean;
	dExit: number[][];
	dHome: number[][];
	total: number;
	eaten: Set<number>;
	score: number;
	lives: number;
	left: number;
	want: Dir | null;
	fright: number;
	chain: number;
	ghosts: GhostActor[];
	player: Actor & { step: number };
	state: 'ready' | 'play' | 'dying' | 'win' | 'over';
	stateT: number;
	last: number | null;
	lastRoam: number;
	roam: Cell;
	playT: number;
}
let game: Game | null = null;
const SPEED = { player: 6.5, chase: 5.6, fright: 3.6, eyes: 12, leave: 3.5 };
function startGame(): void {
	const G = snap();
	const H = G.length;
	const W = G[0].length;
	const pm = findAll(G, 'PM')[0];
	const lairs = findLairs(G);
	if (!pm || lairs.length !== 1) return toast('Для теста нужны старт игрока (PM) и целое логово', true);
	const lair = lairs[0];
	const exit: Cell = [lair.r - 1, lair.c + 3];
	const home: Cell = [lair.r + 2, lair.c + 3];
	if (!WALK(G[exit[0]][exit[1]])) return toast('Над входом в логово нужен коридор', true);
	const tp: Record<string, Cell[]> = {};
	const partner: Record<string, Cell> = {};
	for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (G[r][c][0] === '0') (tp[G[r][c]] ||= []).push([r, c]);
	for (const v of Object.values(tp))
		if (v.length === 2) {
			partner[v[0] + ''] = v[1];
			partner[v[1] + ''] = v[0];
		}
	const inb = (r: number, c: number) => r >= 0 && c >= 0 && r < H && c < W;
	const pPass = (r: number, c: number) => inb(r, c) && WALK(G[r][c]);
	const lPass = (r: number, c: number) => inb(r, c) && (WALK(G[r][c]) || LAIR_SET.has(G[r][c]));
	const bfs = ([sr, sc]: Cell) => {
		const d = G.map((row) => row.map(() => Infinity));
		const q: Cell[] = [[sr, sc]];
		d[sr][sc] = 0;
		for (let i = 0; i < q.length; i++) {
			const [r, c] = q[i];
			const nb: Cell[] = [
				[r + 1, c],
				[r - 1, c],
				[r, c + 1],
				[r, c - 1]
			];
			if (partner[[r, c] + '']) nb.push(partner[[r, c] + '']);
			for (const [a, b] of nb)
				if (lPass(a, b) && d[a][b] === Infinity) {
					d[a][b] = d[r][c] + 1;
					q.push([a, b]);
				}
		}
		return d;
	};
	let total = 0;
	for (const row of G) for (const t of row) if (t === 'DT' || t === 'EU') total++;
	game = {
		G,
		H,
		W,
		pm,
		exit,
		home,
		partner,
		pPass,
		lPass,
		dExit: bfs(exit),
		dHome: bfs(home),
		total,
		eaten: new Set(),
		score: 0,
		lives: 3,
		left: total,
		want: null,
		fright: 0,
		chain: 0,
		ghosts: GHOSTS.map((g, i) => ({
			...g,
			sx: lair.c + g.dc,
			sy: lair.r + 2,
			idx: i,
			x: 0,
			y: 0,
			dir: null,
			mode: 'wait',
			fr: false,
			release: 0,
			step: 0
		})),
		player: { x: 0, y: 0, dir: null, step: 0 },
		state: 'ready',
		stateT: 0,
		last: null,
		lastRoam: 0,
		roam: [1, 1],
		playT: 0
	};
	resetActors();
	document.body.classList.add('testing');
	$('bTest').innerHTML = '■ Остановить <kbd>Esc</kbd>';
	cv.focus();
}
function stopGame(): void {
	game = null;
	document.body.classList.remove('testing');
	$('msg').style.display = 'none';
	$('bTest').innerHTML = '▶ Сыграть <kbd>T</kbd>';
}
function resetActors(): void {
	const g = game as Game;
	g.player = { x: g.pm[1], y: g.pm[0], dir: null, step: 0 };
	g.want = null;
	g.fright = 0;
	g.ghosts.forEach((h, i) => Object.assign(h, { x: h.sx, y: h.sy, dir: null, mode: 'wait', fr: false, release: i * 3 }));
	g.state = 'ready';
	g.stateT = 1.6;
	g.playT = 0;
}
const remain = (e: Actor): number => {
	if (!e.dir) return 0;
	const [dx, dy] = e.dir;
	const f = (v: number, s: number) => (s > 0 ? Math.ceil(v - 1e-7) - v : v - Math.floor(v + 1e-7));
	return dx ? f(e.x, dx) : f(e.y, dy);
};
function move(e: Actor & { step?: number }, dist: number, decide: (e: Actor) => boolean): void {
	for (let guard = 0; dist > 1e-9 && guard < 12; guard++) {
		let rem = remain(e);
		if (rem < 1e-6) {
			e.x = Math.round(e.x);
			e.y = Math.round(e.y);
			if (!decide(e) || !e.dir) return;
			rem = 1;
		}
		const dir = e.dir;
		if (!dir) return;
		const d = Math.min(dist, rem);
		e.x += dir[0] * d;
		e.y += dir[1] * d;
		if (e.step !== undefined) e.step += d * 5.7;
		dist -= d;
	}
}
function teleport(e: Actor): boolean {
	const g = game as Game;
	const r = e.y;
	const c = e.x;
	const p = g.partner[[r, c] + ''];
	if (p && e.dir && !g.pPass(r + e.dir[1], c + e.dir[0])) {
		e.y = p[0];
		e.x = p[1];
		return true;
	}
	return false;
}
function eat(r: number, c: number): void {
	const g = game as Game;
	const k = r * 100 + c;
	const t = g.G[r][c];
	if (g.eaten.has(k)) return;
	if (t === 'DT' || t === 'EU' || t === 'FT') {
		g.eaten.add(k);
		if (t === 'FT') {
			g.score += 100;
			return;
		}
		g.left--;
		g.score += t === 'EU' ? 50 : 10;
		if (t === 'EU') {
			g.fright = 7;
			g.chain = 0;
			for (const h of g.ghosts)
				if (h.mode !== 'eyes') {
					h.fr = true;
					if (h.mode === 'chase' && h.dir) h.dir = [-h.dir[0], -h.dir[1]];
				}
		}
		if (!g.left) g.state = 'win';
	}
}
const DIRS: Dir[] = [
	[0, -1],
	[-1, 0],
	[0, 1],
	[1, 0]
];
function pDecide(e: Actor): boolean {
	const g = game as Game;
	eat(e.y, e.x);
	if (teleport(e)) return true;
	if (g.want && g.pPass(e.y + g.want[1], e.x + g.want[0])) e.dir = g.want;
	else if (!e.dir || !g.pPass(e.y + e.dir[1], e.x + e.dir[0])) {
		e.dir = null;
		return false;
	}
	return true;
}
function bfsStep(h: GhostActor, d: number[][]): boolean {
	const g = game as Game;
	const r = h.y;
	const c = h.x;
	let best: Dir | null = null;
	let bv = d[r][c];
	for (const dd of DIRS) {
		const a = r + dd[1];
		const b = c + dd[0];
		if (g.lPass(a, b) && d[a][b] < bv) {
			bv = d[a][b];
			best = dd;
		}
	}
	const p = g.partner[[r, c] + ''];
	if (p && d[p[0]][p[1]] < bv && h.dir && !g.pPass(r + h.dir[1], c + h.dir[0])) return teleport(h);
	h.dir = best;
	return !!best;
}
function target(h: GhostActor): Cell {
	const g = game as Game;
	const p = g.player;
	const pr = Math.round(p.y);
	const pc = Math.round(p.x);
	if (h.idx === 0) return [pr, pc];
	if (h.idx === 1) {
		const d = p.dir || [0, 0];
		return [pr + d[1] * 4, pc + d[0] * 4];
	}
	if (h.idx === 2) return Math.hypot(h.y - pr, h.x - pc) > 7 ? [pr, pc] : [g.H - 2, 1];
	return g.roam;
}
function gDecide(e: Actor): boolean {
	const h = e as GhostActor;
	const g = game as Game;
	const r = h.y;
	const c = h.x;
	if (h.mode === 'eyes') {
		if (r === g.home[0] && c === g.home[1]) {
			h.mode = 'leave';
			h.fr = false;
		} else return bfsStep(h, g.dHome);
	}
	if (h.mode === 'leave') {
		if (r === g.exit[0] && c === g.exit[1]) {
			h.mode = 'chase';
			h.dir = [h.idx % 2 ? 1 : -1, 0];
		} else return bfsStep(h, g.dExit);
	}
	if (teleport(h)) return true;
	let opts = DIRS.filter((d) => g.pPass(r + d[1], c + d[0]) && !(h.dir && d[0] === -h.dir[0] && d[1] === -h.dir[1]));
	if (!opts.length) {
		const back: Dir | null = h.dir && [-h.dir[0], -h.dir[1]];
		if (back && g.pPass(r + back[1], c + back[0])) opts = [back];
		else {
			h.dir = null;
			return false;
		}
	}
	if (h.fr) {
		h.dir = opts[(Math.random() * opts.length) | 0];
		return true;
	}
	const [tr, tc] = target(h);
	let best = opts[0];
	let bv = Infinity;
	for (const d of opts) {
		const v = (r + d[1] - tr) ** 2 + (c + d[0] - tc) ** 2 + (h.idx === 3 ? Math.random() * 6 : 0);
		if (v < bv) {
			bv = v;
			best = d;
		}
	}
	h.dir = best;
	return true;
}
function stepGame(t: number): void {
	const g = game as Game;
	if (g.last === null) g.last = t;
	const dt = Math.min(0.05, t - g.last);
	g.last = t;
	g.stateT -= dt;
	if (g.state === 'ready') {
		if (g.stateT <= 0) g.state = 'play';
	} else if (g.state === 'dying') {
		if (g.stateT <= 0) {
			g.lives--;
			if (g.lives <= 0) g.state = 'over';
			else resetActors();
		}
	} else if (g.state === 'play') {
		g.playT += dt;
		if (t - g.lastRoam > 3) {
			g.lastRoam = t;
			let r: number;
			let c: number;
			do {
				r = (Math.random() * g.H) | 0;
				c = (Math.random() * g.W) | 0;
			} while (!g.pPass(r, c));
			g.roam = [r, c];
		}
		const p = g.player;
		if (g.want && p.dir && g.want[0] === -p.dir[0] && g.want[1] === -p.dir[1]) p.dir = g.want;
		move(p, SPEED.player * dt, pDecide);
		if (g.fright > 0) {
			g.fright -= dt;
			if (g.fright <= 0) for (const h of g.ghosts) h.fr = false;
		}
		for (const h of g.ghosts) {
			if (h.mode === 'wait') {
				if (g.playT >= h.release) h.mode = 'leave';
				else continue;
			}
			const sp = h.mode === 'eyes' ? SPEED.eyes : h.mode === 'leave' ? SPEED.leave : h.fr ? SPEED.fright : SPEED.chase;
			move(h, sp * dt, gDecide);
		}
		for (const h of g.ghosts) {
			if (h.mode === 'eyes' || h.mode === 'wait') continue;
			if (Math.hypot(h.x - p.x, h.y - p.y) < 0.6) {
				if (h.fr) {
					h.mode = 'eyes';
					h.fr = false;
					g.score += 200 * 2 ** g.chain++;
				} else {
					g.state = 'dying';
					g.stateT = 1.2;
					break;
				}
			}
		}
	}
	$('hScore').textContent = `Очки: ${g.score}`;
	$('hLives').textContent = `Жизни: ${g.lives}`;
	$('hDots').textContent = `Еды: ${g.left} из ${g.total}`;
	const msg = $('msg');
	const show = (h: string, s: string) => {
		msg.innerHTML = h + (s ? `<small>${s}</small>` : '');
		msg.style.display = 'block';
	};
	if (g.state === 'ready') show('Готово!', 'Стрелки или WASD');
	else if (g.state === 'win') show('Уровень пройден!', `Очки: ${g.score} · R заново, Esc выход`);
	else if (g.state === 'over') show('Игра окончена', `Очки: ${g.score} · R заново, Esc выход`);
	else msg.style.display = 'none';
}
function drawGame(t: number, dt: number): void {
	const g = game as Game;
	const P = (v: number) => (v + 0.5) * T;
	for (const h of g.ghosts) {
		const flashing = g.fright > 0 && g.fright < 2;
		const white = flashing && Math.sin(t * 18) > 0;
		const bob = h.mode === 'wait' ? Math.sin(t * 4 + h.idx) * 1.5 : 0;
		const [lx, ly] = h.dir ?? [0, 1];
		const state: CuteState = h.mode === 'eyes' ? 'eyes' : h.fr ? 'scared' : 'normal';
		drawGhostAt(P(h.x), P(h.y) + bob, h.kind, state, lx, ly, t, (h.x + h.y) * 5.7, flashing, white);
	}
	const p = g.player;
	const angle = p.dir ? Math.atan2(p.dir[1], p.dir[0]) : -Math.PI / 2;
	if (g.state === 'dying') {
		ctx.save();
		ctx.globalAlpha = Math.max(0, g.stateT / 1.2);
		drawHero(P(p.x), P(p.y), angle, false, dt, false, Math.max(0.2, g.stateT / 1.2));
		ctx.restore();
	} else if (g.state !== 'over') drawHero(P(p.x), P(p.y), angle, !!p.dir && g.state === 'play', dt, g.fright > 0);
}

// ------------------------------------------------------------------------------------- the start

try {
	const d = JSON.parse(localStorage.getItem('mazeMaker.draft') || 'null') as { grid?: Grid; name?: string; id?: string } | null;
	const G = d?.grid;
	if (Array.isArray(G) && G.length > 4 && G.every((r) => Array.isArray(r) && r.length === G[0].length && r.every((t) => typeof t === 'string' && isToken(t)))) {
		grid = upgradeGrid(copy(G));
		presetSel.value = 'draft';
		if (d?.name) nameEl.value = d.name;
		if (d?.id) idEl.value = d.id;
	}
} catch {
	// no draft
}
renderTools();
layout();
changed();
status();
requestAnimationFrame(frame);
