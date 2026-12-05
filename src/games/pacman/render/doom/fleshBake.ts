// The flesh hell, baked once (the owner's accepted scene,
// `prototypes/pacman/art/hell-flesh-scene.html`, ported from its canvas code). The world is one
// flesh with no void: a ground of fibres, pores, veins, half-buried ribs and pools of blood; the
// maze is cut into it, with dark grates in the corridors; its walls are
// foundry steel, with inset tread plate and furnace vents within the same wall cells;
// they sit in the floor: the light comes from the top left, a hot seam lies on the floor at the
// foot of the lit sides, the far sides lie in a cast shadow; the tunnels are iron gateways drawn
// live (`fleshTeleport`).
//
// Everything is painted in the scene's own units (a tile is 32, the maze's top-left corner is at
// (MX, MY)) and `FleshWorld` draws the result scaled to the game's world. Only what moves is not
// here: the blood in the veins, the pools' ripples, the cysts, the heartbeat glow (`fleshLive`).
import type { GridMatrix } from '../../config/gridConfig';
import { isTeleportToken } from '../../config/gridConfig';
import type { Gate } from './fleshGate';
import type { Tunnel } from './fleshTeleport';
import { gateOf } from './fleshGate';
import { paintFoundryWalls } from './foundryWalls';
import type { Rng, Vein } from './fleshNoise';
import {
	blur,
	clipTo,
	context,
	dilate,
	edgeOf,
	fibres,
	growVein,
	makeCanvas,
	mixHex,
	mixN,
	moved,
	rgbaOf,
	rng,
	threshold,
	tint,
	without
} from './fleshNoise';

/** One tile of the scene. */
export const SCENE_TILE = 32;
/** The maze's top-left corner in the scene's frame. */
export const MX = 400;
export const MY = 84;
/** The frame the veins and the ribs live in (the scene's own stage). */
const BOX = { w: 1600, h: 1000 } as const;
/** The baked ground: the stage and a wide margin, so any screen shape stays inside flesh. */
export const FRAME = { x0: -700, y0: -300, w: 3000, h: 1700 } as const;
/** Margin round the maze in the maze-sized layers. */
const MARGIN = 96;

export const ABYSS_ROOM = { col: 10, row: 12, cols: 5, rows: 3 } as const;
export const ABYSS_SURROUND = {
	x: MX + (ABYSS_ROOM.col - 1.5) * SCENE_TILE,
	y: MY + (ABYSS_ROOM.row - 1.5) * SCENE_TILE,
	w: (ABYSS_ROOM.cols + 3) * SCENE_TILE,
	h: (ABYSS_ROOM.rows + 3) * SCENE_TILE
} as const;

const PAL = {
	pit: '#12030a',
	bloodMid: '#6b0b10',
	vein: '#34122a',
	fat: '#e3b49a',
	glow: '#ff4a32',
	glowHot: '#ffb06a',
	boneDark: '#8d7a66',
	bone: '#d9c9ae'
} as const;

/** Cast shadows and the local seam light, in scene pixels. */
const WALL = {
	lip: 2,
	cord: '255,112,48',
	outline: 'rgba(14,8,10,.97)',
	floorShade: 0.62,
	ao: 0.5,
	bgDim: 0.3,
	seam: 1.2,
	seamGlow: 1.5,
	seamSpread: 3,
	cast: { dx: 6, dy: 8, alpha: 0.78 },
	crease: 0.6
} as const;

type Kind = 'none' | 'wall' | 'floor' | 'lair' | 'tele';
const LAIR_TOKENS: ReadonlySet<string> = new Set(['LT', 'BY', 'IY', 'PY', 'CE', 'DB', 'LE']);

export interface Pool {
	readonly x: number;
	readonly y: number;
	readonly r: number;
	readonly ph: number;
}

export interface Cyst {
	readonly x: number;
	readonly y: number;
	readonly r: number;
	readonly sprite: HTMLCanvasElement;
	readonly ph: number;
}

export interface FleshBake {
	/** The ground, FRAME-sized. */
	readonly ground: HTMLCanvasElement;
	/** Corridors, blood, walls: maze-sized, origin (local.x, local.y). */
	readonly maze: HTMLCanvasElement;
	readonly detailScale: 1 | 2;
	/** What glows in the walls (additive), and its blur. */
	readonly emis: HTMLCanvasElement;
	readonly glow: HTMLCanvasElement;
	readonly cordEmis: HTMLCanvasElement;
	readonly cordGlow: HTMLCanvasElement;
	readonly floorGlow: HTMLCanvasElement;
	readonly nightRim: HTMLCanvasElement;
	readonly wallsOverlay: HTMLCanvasElement | null;
	readonly local: { readonly x: number; readonly y: number };
	readonly veins: readonly Vein[];
	readonly pools: readonly Pool[];
	readonly cysts: readonly Cyst[];
	/** The tunnel pads, for the live gateways (`fleshTeleport`). */
	readonly tunnels: readonly Tunnel[];
	/** The lair's centre, scene units. */
	readonly lair: { readonly x: number; readonly y: number };
	/** The lair's gate, drawn live (`FleshLive`), or null. */
	readonly gate: Gate | null;
	/** Scene units per tile row and column. */
	readonly cols: number;
	readonly rows: number;
}

function kindOf(S: GridMatrix, c: number, r: number): Kind {
	const t = S[r]?.[c];
	if (t === undefined || t === 'ES') {
		return 'none';
	}
	if (t === 'WL') {
		return 'wall';
	}
	if (isTeleportToken(t)) {
		return 'tele';
	}
	return LAIR_TOKENS.has(t) ? 'lair' : 'floor';
}

export function isHellGrate(grid: GridMatrix, col: number, row: number): boolean {
	return kindOf(grid, col, row) === 'floor';
}

const tx = (c: number): number => MX + c * SCENE_TILE;
const ty = (r: number): number => MY + r * SCENE_TILE;

function paintFloorGrate(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	horizontal: boolean,
	variation: number
): void {
	const T = SCENE_TILE;
	const v = Math.round((variation - 0.5) * 4);
	ctx.fillStyle = `rgb(${19 + v},${19 + v},${26 + v})`;
	ctx.fillRect(x, y, T, T);

	const pad = 4.5;
	const well = T - pad * 2;
	ctx.fillStyle = '#0c0b11';
	ctx.fillRect(x + pad, y + pad, well, well);
	const centerX = x + T / 2;
	const centerY = y + T / 2;
	const recess = ctx.createRadialGradient(centerX, centerY, 1, centerX, centerY, T * 0.44);
	recess.addColorStop(0, 'rgba(38,14,20,0.45)');
	recess.addColorStop(1, 'rgba(12,11,17,0)');
	ctx.fillStyle = recess;
	ctx.fillRect(x + pad, y + pad, well, well);

	ctx.fillStyle = '#16161e';
	for (let bar = 8.5; bar <= T - 8; bar += 5) {
		if (horizontal) {
			ctx.fillRect(x + pad, y + bar, well, 1.8);
		} else {
			ctx.fillRect(x + bar, y + pad, 1.8, well);
		}
	}

	const rivet = 2.4;
	ctx.fillStyle = 'rgba(5,5,10,0.8)';
	for (const [dx, dy] of [
		[rivet, rivet],
		[T - rivet, rivet],
		[rivet, T - rivet],
		[T - rivet, T - rivet]
	]) {
		ctx.beginPath();
		ctx.arc(x + dx, y + dy, 0.9, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.strokeStyle = 'rgba(5,5,10,0.82)';
	ctx.lineWidth = 1;
	ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
}

/** The hot line round the islands: its width, its glow's blur and the warm spread on the floor, px. */
export interface CordLook {
	readonly seam: number;
	readonly glow: number;
	readonly spread: number;
}

export function bakeFlesh(
	S: GridMatrix,
	look: Partial<CordLook> = {},
	detailScale: 1 | 2 = 1
): FleshBake {
	const st = WALL;
	const seam = look.seam ?? st.seam;
	const glowBlur = look.glow ?? st.seamGlow;
	const spread = look.spread ?? st.seamSpread;
	const rows = S.length;
	const cols = S[0].length;
	const isWall = (c: number, r: number): boolean => kindOf(S, c, r) === 'wall';
	const isDeck = (c: number, r: number): boolean => kindOf(S, c, r) !== 'none';
	const T = SCENE_TILE;

	// the maze-sized layers: the maze and a margin, painted in scene coordinates
	const LX = MX - MARGIN;
	const LY = MY - MARGIN;
	const LW = cols * T + 2 * MARGIN;
	const LH = rows * T + 2 * MARGIN;

	// ---- the ground of the whole world ----
	const ground = makeCanvas(FRAME.w, FRAME.h);
	const g = context(ground);
	g.translate(-FRAME.x0, -FRAME.y0);
	const area = (FRAME.w * FRAME.h) / (BOX.w * BOX.h);
	const r = rng(5);
	const gg = g.createLinearGradient(0, FRAME.y0, 0, FRAME.y0 + FRAME.h);
	gg.addColorStop(0, '#3d1216');
	gg.addColorStop(0.5, '#34100f');
	gg.addColorStop(1, '#3b1216');
	g.fillStyle = gg;
	g.fillRect(FRAME.x0, FRAME.y0, FRAME.w, FRAME.h);
	for (let i = 0; i < 110 * area; i += 1) {
		const bx = FRAME.x0 + r() * FRAME.w;
		const by = FRAME.y0 + r() * FRAME.h;
		const br = 60 + r() * 190;
		const kind = r();
		const col = kind < 0.45 ? '#1a0406' : kind < 0.8 ? '#6a2a28' : '#b98a6a';
		const bg = g.createRadialGradient(bx, by, 0, bx, by, br);
		bg.addColorStop(0, rgbaOf(col, kind < 0.45 ? 0.3 : kind < 0.8 ? 0.2 : 0.1));
		bg.addColorStop(1, rgbaOf(col, 0));
		g.fillStyle = bg;
		g.fillRect(bx - br, by - br, br * 2, br * 2);
	}
	fibres(
		g,
		16000 * area,
		r,
		FRAME.x0,
		FRAME.y0,
		FRAME.w,
		FRAME.h,
		'rgba(14,3,8,.26)',
		'rgba(150,60,56,.12)'
	);
	// pores and bumps
	for (let i = 0; i < 520 * area; i += 1) {
		const qx = FRAME.x0 + r() * FRAME.w;
		const qy = FRAME.y0 + r() * FRAME.h;
		const qr = 2 + r() * 5;
		g.fillStyle = 'rgba(0,0,0,.28)';
		g.beginPath();
		g.arc(qx + 1.2, qy + 1.4, qr, 0, 7);
		g.fill();
		g.fillStyle = 'rgba(210,120,110,.16)';
		g.beginPath();
		g.arc(qx - 0.8, qy - 1, qr * 0.8, 0, 7);
		g.fill();
	}
	g.lineCap = 'round';
	// the corridors and the walls' foot are painted from the bare flesh, before the veins, the
	// ribs and the pools lie on it (as in the scene): a copy of the maze's part of the ground
	const baseLocal = makeCanvas(LW, LH);
	context(baseLocal).drawImage(ground, FRAME.x0 - LX, FRAME.y0 - LY);

	// veins: dark under the skin; a few thick ones come in from the edges of the stage
	const veins: Vein[] = [];
	const rv = rng(9);
	for (let i = 0; i < 7; i += 1) {
		const edge = i % 4;
		const sx = edge === 0 ? -10 : edge === 1 ? BOX.w + 10 : rv() * BOX.w;
		let sy = edge === 2 ? -10 : edge === 3 ? BOX.h + 10 : rv() * BOX.h;
		if (edge < 2) {
			sy = rv() * BOX.h;
		}
		const ang = edge === 0 ? 0 : edge === 1 ? Math.PI : edge === 2 ? Math.PI / 2 : -Math.PI / 2;
		growVein(sx, sy, ang + (rv() - 0.5) * 0.8, 6, 90, 0, rv, veins, BOX);
	}
	for (const v of veins) {
		g.lineJoin = 'round';
		const passes: ReadonlyArray<readonly [number, string]> = [
			[v.w + 3.5, 'rgba(10,2,8,.8)'],
			[v.w + 0.5, '#3b1630'],
			[v.w * 0.35, 'rgba(150,70,100,.45)']
		];
		passes.forEach(([width, color], k) => {
			g.strokeStyle = color;
			g.lineWidth = width;
			g.beginPath();
			v.pts.forEach((p, ii) => {
				const o = k === 2 ? -0.8 : 0;
				if (ii) {
					g.lineTo(p[0] + o, p[1] + o);
				} else {
					g.moveTo(p[0] + o, p[1] + o);
				}
			});
			g.stroke();
		});
	}

	// ribs: the chest of the beast closes in on both sides, bones half buried in flesh
	const rrb = rng(3);
	const ribPts: Array<readonly [number, number]> = [];
	const cx0 = MX + (cols * T) / 2;
	const cy0 = MY + (rows * T) / 2;
	const ribArc = (rx: number, ry: number, a0: number, a1: number, lw: number): void => {
		const segs = 2 + Math.floor(rrb() * 2);
		const span = (a1 - a0) / segs;
		for (let sg = 0; sg < segs; sg += 1) {
			const s0 = a0 + sg * span + rrb() * 0.04;
			const s1 = a0 + (sg + 1) * span - rrb() * 0.07;
			g.save();
			g.lineCap = 'round';
			const arc = (w2: number, col: string, ox: number, oy: number): void => {
				g.strokeStyle = col;
				g.lineWidth = w2;
				g.beginPath();
				g.ellipse(cx0 + ox, cy0 + oy, rx, ry, 0, s0, s1, false);
				g.stroke();
			};
			g.shadowColor = 'rgba(0,0,0,.75)';
			g.shadowBlur = 14;
			g.shadowOffsetY = 5;
			arc(lw + 8, '#12030a', 0, 0);
			g.shadowBlur = 0;
			g.shadowOffsetY = 0;
			arc(lw + 5, '#12030a', 0, 0);
			arc(lw, '#6e5e4e', 0, 0);
			arc(lw * 0.72, '#9c8a72', -1.2, -1.2);
			arc(lw * 0.36, '#c8b898', -2.6, -2.6);
			arc(2.4, 'rgba(255,240,215,.5)', -4, -4);
			g.restore();
			for (let q = 0; q < 14; q += 1) {
				const aa = mixN(s0, s1, rrb());
				ribPts.push([cx0 + Math.cos(aa) * rx, cy0 + Math.sin(aa) * ry]);
			}
		}
	};
	const ribsLeft: ReadonlyArray<readonly [number, number, number, number, number]> = [
		[480, 600, Math.PI - 0.6, Math.PI + 0.85, 26],
		[610, 690, Math.PI - 0.45, Math.PI + 0.55, 30],
		[740, 780, Math.PI - 0.85, Math.PI + 0.3, 24]
	];
	const ribsRight: ReadonlyArray<readonly [number, number, number, number, number]> = [
		[500, 590, -0.8, 0.55, 28],
		[630, 700, -0.5, 0.7, 24],
		[760, 770, -0.35, 0.9, 30]
	];
	for (const p of [...ribsLeft, ...ribsRight]) {
		ribArc(p[0], p[1], p[2], p[3], p[4]);
	}
	// flesh grows over the bones: patches and fibres drawn back on top
	for (const q of ribPts) {
		const bg2 = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], 26);
		bg2.addColorStop(0, 'rgba(72,22,24,.75)');
		bg2.addColorStop(1, 'rgba(72,22,24,0)');
		g.fillStyle = bg2;
		g.fillRect(q[0] - 26, q[1] - 26, 52, 52);
	}
	for (const q of ribPts) {
		fibres(g, 14, rrb, q[0] - 22, q[1] - 22, 44, 44, 'rgba(14,3,8,.3)', 'rgba(170,70,62,.2)');
	}
	// blood on the bones, pools in the corners
	const rbn = rng(13);
	for (let i = 0; i < 70; i += 1) {
		const sx2 = rbn() < 0.5 ? rbn() * 380 : BOX.w - rbn() * 380;
		const sy2 = rbn() * BOX.h;
		g.fillStyle = rgbaOf(PAL.bloodMid, 0.5 + rbn() * 0.3);
		g.beginPath();
		g.arc(sx2, sy2, 2 + rbn() * 9, 0, 7);
		g.fill();
	}
	const pools: Pool[] = [];
	const poolSpots: ReadonlyArray<readonly [number, number, number]> = [
		[190, 240, 100],
		[130, 770, 120],
		[1450, 280, 110],
		[1500, 740, 100]
	];
	poolSpots.forEach((p, pi) => {
		const pts: Array<[number, number]> = [];
		const n = 64;
		const f1 = pi * 1.3;
		const f2 = pi * 2.1 + 1;
		const f3 = pi * 0.7 + 2;
		for (let k = 0; k < n; k += 1) {
			const a = (k / n) * 6.2832;
			const rr2 =
				p[2] *
				(1 +
					0.14 * Math.sin(a * 2 + f1) +
					0.09 * Math.sin(a * 3 + f2) +
					0.05 * Math.sin(a * 5 + f3));
			pts.push([p[0] + Math.cos(a) * rr2 * 1.35, p[1] + Math.sin(a) * rr2]);
		}
		const path = (sc: number): void => {
			g.beginPath();
			pts.forEach((q, ii) => {
				const x1 = p[0] + (q[0] - p[0]) * sc;
				const y1 = p[1] + (q[1] - p[1]) * sc;
				if (ii) {
					g.lineTo(x1, y1);
				} else {
					g.moveTo(x1, y1);
				}
			});
			g.closePath();
		};
		g.save();
		g.shadowColor = 'rgba(0,0,0,.6)';
		g.shadowBlur = 12;
		path(1.06);
		g.fillStyle = '#12030a';
		g.fill();
		g.restore();
		path(1);
		g.fillStyle = '#4c0a10';
		g.fill();
		const pg = g.createRadialGradient(
			p[0] - p[2] * 0.2,
			p[1] - p[2] * 0.2,
			0,
			p[0],
			p[1],
			p[2] * 1.45
		);
		pg.addColorStop(0, '#2a0409');
		pg.addColorStop(0.6, '#3d060c');
		pg.addColorStop(1, '#5c0b12');
		path(0.93);
		g.fillStyle = pg;
		g.fill();
		g.strokeStyle = 'rgba(210,90,90,.5)';
		g.lineWidth = 2;
		path(1);
		g.stroke();
		g.strokeStyle = 'rgba(255,225,215,.32)';
		g.lineWidth = 3.2;
		g.lineCap = 'round';
		g.beginPath();
		g.ellipse(p[0] - p[2] * 0.32, p[1] - p[2] * 0.28, p[2] * 0.5, p[2] * 0.2, -0.25, 3.5, 4.5);
		g.stroke();
		g.strokeStyle = 'rgba(255,225,215,.18)';
		g.lineWidth = 2;
		g.beginPath();
		g.ellipse(p[0] + p[2] * 0.3, p[1] + p[2] * 0.3, p[2] * 0.25, p[2] * 0.1, -0.2, 0.2, 1.4);
		g.stroke();
		pools.push({ x: p[0], y: p[1], r: p[2], ph: pi * 1.7 });
	});
	// the ground outside the maze recedes separately from the deck
	if (st.bgDim > 0) {
		g.fillStyle = `rgba(8,2,4,${st.bgDim})`;
		g.fillRect(FRAME.x0, FRAME.y0, FRAME.w, FRAME.h);
	}

	// ---- the maze: layers the size of the maze and a margin, painted in scene coordinates ----
	const layer = (scale: 1 | 2 = 1): { cv: HTMLCanvasElement; x: CanvasRenderingContext2D } => {
		const cv = makeCanvas(LW * scale, LH * scale);
		const x = context(cv);
		x.setTransform(scale, 0, 0, scale, -LX * scale, -LY * scale);
		return { cv, x };
	};
	const maskOf = (
		pred: (c: number, rr: number) => boolean,
		scale: 1 | 2 = 1
	): HTMLCanvasElement => {
		const m = layer(scale);
		m.x.fillStyle = '#fff';
		for (let rr = 0; rr < rows; rr += 1) {
			for (let c = 0; c < cols; c += 1) {
				if (pred(c, rr)) {
					m.x.fillRect(tx(c), ty(rr), T, T);
				}
			}
		}
		// At double density, keep the same blur footprint in scene units.
		return threshold(blur(m.cv, scale === 2 ? 4 : 3, true), 5);
	};
	const wallM = maskOf(isWall);
	const deckM = maskOf(isDeck);
	const detailWall = detailScale === 2 ? maskOf(isWall, detailScale) : wallM;
	const detailDeck = detailScale === 2 ? maskOf(isDeck, detailScale) : deckM;

	// the deck: recessed grates in the corridors, flesh beneath the walls and the lair
	const ra = rng(17);
	const rg = rng(607);
	const arena = layer(detailScale);
	{
		const a = arena.x;
		a.drawImage(baseLocal, LX, LY);
		a.fillStyle = `rgba(16,3,7,${st.floorShade})`;
		a.fillRect(MX - 8, MY - 8, cols * T + 16, rows * T + 16);
		const sh = a.createLinearGradient(MX, MY, MX + cols * T, MY + rows * T);
		sh.addColorStop(0, 'rgba(255,170,160,.05)');
		sh.addColorStop(0.5, 'rgba(255,170,160,0)');
		sh.addColorStop(1, 'rgba(255,170,160,.04)');
		a.fillStyle = sh;
		a.fillRect(MX, MY, cols * T, rows * T);
		for (let rr = 0; rr < rows; rr += 1) {
			for (let c = 0; c < cols; c += 1) {
				const k = kindOf(S, c, rr);
				if (k === 'none' || k === 'wall') {
					continue;
				}
				const X = tx(c);
				const Y = ty(rr);
				if (k === 'lair') {
					a.fillStyle = mixHex('#4a0e14', '#5e1519', ra());
					a.fillRect(X, Y, T, T);
				} else if (k === 'floor') {
					paintFloorGrate(a, X, Y, (c + rr) % 2 === 0, rg());
				}
			}
		}
	}
	{
		// the lair's veins run across its whole floor in common coordinates (not tile by tile, so
		// no line breaks at a tile's edge) and are cut to the lair's shape
		const lairM = maskOf((c, rr) => kindOf(S, c, rr) === 'lair');
		const veinsL = layer();
		let n = 0;
		let c0 = cols;
		let c1 = -1;
		let r0 = rows;
		let r1 = -1;
		for (let rr = 0; rr < rows; rr += 1) {
			for (let c = 0; c < cols; c += 1) {
				if (kindOf(S, c, rr) === 'lair') {
					n += 1;
					c0 = Math.min(c0, c);
					c1 = Math.max(c1, c);
					r0 = Math.min(r0, rr);
					r1 = Math.max(r1, rr);
				}
			}
		}
		const x = veinsL.x;
		x.strokeStyle = 'rgba(20,3,8,.7)';
		x.lineWidth = 1.2;
		x.lineCap = 'round';
		const rl = rng(19);
		for (let q = 0; q < n * 3; q += 1) {
			const px0 = tx(c0) + rl() * (c1 - c0 + 1) * T;
			const py0 = ty(r0) + rl() * (r1 - r0 + 1) * T;
			const a0 = rl() * 6.28;
			const len = 30 + rl() * 60;
			x.beginPath();
			x.moveTo(px0, py0);
			x.quadraticCurveTo(
				px0 + Math.cos(a0 + 0.8) * len * 0.5,
				py0 + Math.sin(a0 + 0.8) * len * 0.5,
				px0 + Math.cos(a0) * len,
				py0 + Math.sin(a0) * len
			);
			x.stroke();
		}
		arena.x.drawImage(clipTo(veinsL.cv, lairM), LX, LY);
	}
	const arenaFlesh = clipTo(arena.cv, detailDeck);

	// no blood on the corridor floor: the corridors stay clean, the blood is on the walls (the owner, 2026-11-28)

	// blood on the walls
	const bw = layer();
	{
		const rbw = rng(41);
		for (let rr = 0; rr < rows; rr += 1) {
			for (let c = 0; c < cols; c += 1) {
				if (!isWall(c, rr)) {
					continue;
				}
				const X4 = tx(c);
				const Y4 = ty(rr);
				if (rbw() < 0.2) {
					bw.x.strokeStyle = PAL.bloodMid;
					bw.x.globalAlpha = 0.8;
					bw.x.lineCap = 'round';
					bw.x.lineWidth = 3 + rbw() * 6;
					bw.x.beginPath();
					const x0 = X4 + 4 + rbw() * 22;
					const y0 = Y4 + 4 + rbw() * 22;
					bw.x.moveTo(x0, y0);
					bw.x.lineTo(x0 + (rbw() - 0.5) * 22, y0 + (rbw() - 0.5) * 22);
					bw.x.stroke();
					bw.x.globalAlpha = 1;
				}
			}
		}
	}

	// The foundry face and its emissive vents are separate from the floor and its seam.
	const ventMask = erode(wallM, 5.5);
	const innerM = detailScale === 2 ? erode(detailWall, 5.5 * detailScale) : ventMask;
	const frameM = without(detailWall, innerM);
	const top = layer(detailScale);
	const emis = layer();
	paintFoundryWalls(top.x, emis.x, {
		rows,
		cols,
		T,
		LX,
		LY,
		LW,
		LH,
		innerM,
		frameM,
		ventMask,
		detailScale,
		isWall,
		tx,
		ty,
		layer,
		paintRust
	});
	const glowCv = blur(emis.cv, glowBlur, true);
	const walls = layer(detailScale);
	const w = walls.x;
	const ring = makeCanvas(LW * detailScale, LH * detailScale);
	const ringCtx = context(ring);
	const ringEdge = makeCanvas(ring.width, ring.height);
	const ringEdgeCtx = context(ringEdge);
	const pit = tint(wallM, PAL.pit);
	const offset = 2.5 * detailScale;
	for (let i = 0; i < 8; i++) {
		const a = (i * Math.PI) / 4;
		w.drawImage(pit, LX + Math.cos(a) * 2.2, LY + Math.sin(a) * 2.2);
		ringEdgeCtx.globalCompositeOperation = 'copy';
		ringEdgeCtx.drawImage(detailWall, 0, 0);
		ringEdgeCtx.globalCompositeOperation = 'destination-out';
		ringEdgeCtx.drawImage(detailWall, Math.cos(a) * offset, Math.sin(a) * offset);
		ringCtx.drawImage(ringEdge, 0, 0);
	}
	w.drawImage(clipTo(top.cv, detailWall), LX, LY, LW, LH);
	const bevel = (
		face: HTMLCanvasElement,
		dx: number,
		dy: number,
		color: string,
		mask: HTMLCanvasElement
	): void => {
		const edge = edgeOf(face, dx * detailScale, dy * detailScale);
		w.drawImage(clipTo(tint(edge, color), mask), LX, LY, LW, LH);
	};
	bevel(innerM, -1.7, -1.7, 'rgba(8,2,5,.72)', innerM);
	bevel(innerM, 1.7, 1.7, 'rgba(225,228,236,.28)', innerM);
	bevel(innerM, 0, -1.2, 'rgba(12,4,6,.6)', detailWall);
	bevel(detailWall, st.lip, st.lip, 'rgba(235,232,238,.36)', detailWall);
	bevel(detailWall, -2, -2, 'rgba(4,2,5,.78)', detailWall);
	w.drawImage(clipTo(tint(ring, st.outline), detailWall), LX, LY, LW, LH);
	w.globalAlpha = 0.42;
	w.drawImage(clipTo(bw.cv, wallM), LX, LY);
	w.globalAlpha = 1;

	const castMask = blur(dilate(moved(wallM, st.cast.dx / 2, st.cast.dy / 2), 3), 2, true);
	const hot = without(without(dilate(wallM, seam), wallM), castMask);
	const cordEmis = lairMask(tint(hot, 'rgba(' + st.cord + ',.78)'), cx0 - LX, cy0 - LY, 68, 250);
	const cordGlow = lairMask(
		without(blur(tint(dilate(wallM, 2.8), 'rgba(218,66,28,.62)'), 2, true), wallM),
		cx0 - LX,
		cy0 - LY,
		72,
		265
	);
	const floorGlow = lairMask(
		without(blur(tint(dilate(wallM, spread), '#c8401f'), 2, true), wallM),
		cx0 - LX,
		cy0 - LY,
		78,
		275
	);
	const nightRim = clipTo(tint(edgeOf(wallM, 1.8, 1.8), 'rgba(215,198,205,.18)'), wallM);
	const wallShadow = clipTo(blur(tint(wallM, '#000'), 2, true), deckM);
	const cast = floorShadow(wallM, st.cast.dx, st.cast.dy, 3);
	const crease = floorShadow(wallM, 0, 0, 2);
	const paintWalls = (target: CanvasRenderingContext2D, ao: number): void => {
		target.globalAlpha = ao;
		target.drawImage(wallShadow, LX, LY);
		target.globalAlpha = 1;
		target.drawImage(walls.cv, LX, LY, LW, LH);
		target.globalAlpha = st.cast.alpha;
		target.drawImage(cast, LX, LY);
		target.globalAlpha = st.crease;
		target.drawImage(crease, LX, LY);
		target.globalAlpha = 1;
	};

	const hasAbyss = Array.from({ length: ABYSS_ROOM.rows }, (_, r) => ABYSS_ROOM.row + r).every(
		(r) =>
			Array.from({ length: ABYSS_ROOM.cols }, (_, c) => ABYSS_ROOM.col + c).every(
				(c) => kindOf(S, c, r) === 'lair'
			)
	);
	let wallsOverlay: HTMLCanvasElement | null = null;
	if (hasAbyss) {
		const { x, y, w, h } = ABYSS_SURROUND;
		wallsOverlay = makeCanvas(w * detailScale, h * detailScale);
		const overlay = context(wallsOverlay);
		overlay.setTransform(detailScale, 0, 0, detailScale, -x * detailScale, -y * detailScale);
		paintWalls(overlay, st.ao * 0.7);
	}

	// ---- the tunnel pads (live gateways); the spawn and the fruit have no mark of their own ----
	const tunnels: Tunnel[] = [];
	for (let rr = 0; rr < rows; rr += 1) {
		for (let c = 0; c < cols; c += 1) {
			if (kindOf(S, c, rr) === 'tele') {
				tunnels.push({ cx: tx(c + 0.5), cy: ty(rr + 0.5), dir: c < cols / 2 ? 1 : -1 });
			}
		}
	}

	// ---- compose the maze layer in the scene's order ----
	const maze = layer(detailScale);
	{
		const m = maze.x;
		m.drawImage(arenaFlesh, LX, LY, LW, LH);
		paintWalls(m, st.ao);
	}

	// ---- cysts: swellings in the side pockets and the margins ----
	const cysts: Cyst[] = [];
	for (const p of sidePockets(S, cols, rows)) {
		const x = tx(0) + p[0] * T;
		const y = ty(0) + p[1] * T;
		cysts.push({ x, y, r: 30, sprite: cystSprite(30), ph: p[0] + p[1] });
	}
	const rc = rng(71);
	const margins: ReadonlyArray<readonly [number, number, number]> = [
		[110, 120, 38],
		[320, 300, 26],
		[90, 470, 44],
		[310, 540, 22],
		[220, 880, 36],
		[370, 770, 24],
		[1500, 120, 40],
		[1280, 250, 24],
		[1520, 500, 46],
		[1290, 590, 22],
		[1380, 900, 38],
		[1240, 800, 26],
		[800, 36, 18],
		[660, 962, 22],
		[980, 950, 16]
	];
	for (const p of margins) {
		cysts.push({ x: p[0], y: p[1], r: p[2], sprite: cystSprite(p[2]), ph: rc() * 6 });
	}

	return {
		ground,
		maze: maze.cv,
		detailScale,
		emis: emis.cv,
		glow: glowCv,
		cordEmis,
		cordGlow,
		floorGlow,
		nightRim,
		wallsOverlay,
		local: { x: LX, y: LY },
		veins,
		pools,
		cysts,
		tunnels,
		lair: { x: MX + (cols * T) / 2, y: MY + (rows * T) / 2 },
		gate: gateOf(S, MX, MY, T),
		cols,
		rows
	};
}

// ---- parts ----

function erode(src: HTMLCanvasElement, radius: number): HTMLCanvasElement {
	const canvas = makeCanvas(src.width, src.height);
	const c = context(canvas);
	c.drawImage(src, 0, 0);
	c.globalCompositeOperation = 'destination-in';
	for (let i = 0; i < 8; i++) {
		const a = (i * Math.PI) / 4;
		c.drawImage(src, Math.cos(a) * radius, Math.sin(a) * radius);
	}
	return canvas;
}

function lairMask(
	src: HTMLCanvasElement,
	x: number,
	y: number,
	inner: number,
	outer: number
): HTMLCanvasElement {
	const canvas = makeCanvas(src.width, src.height);
	const c = context(canvas);
	c.drawImage(src, 0, 0);
	c.globalCompositeOperation = 'destination-in';
	const g = c.createRadialGradient(x, y, inner, x, y, outer);
	g.addColorStop(0, '#fff');
	g.addColorStop(0.55, 'rgba(255,255,255,.52)');
	g.addColorStop(1, 'rgba(255,255,255,0)');
	c.fillStyle = g;
	c.fillRect(0, 0, canvas.width, canvas.height);
	return canvas;
}

/** A soft shadow offset from the wall, kept off the wall face. */
function floorShadow(
	mask: HTMLCanvasElement,
	dx: number,
	dy: number,
	steps: number
): HTMLCanvasElement {
	return without(blur(moved(tint(mask, '#06010a'), dx, dy), steps, true), mask);
}

/**
 * The empty pockets at the maze's sides (void tiles between the outer wall and the edge, two
 * rows or more tall): their centres in tiles, where a cyst fills them.
 */
function sidePockets(S: GridMatrix, cols: number, rows: number): Array<readonly [number, number]> {
	const out: Array<readonly [number, number]> = [];
	for (const side of [0, 1]) {
		const run = (rr: number): number => {
			let n = 0;
			while (n < cols && S[rr][side ? cols - 1 - n : n] === 'ES') {
				n += 1;
			}
			return n;
		};
		let r = 1;
		while (r < rows - 1) {
			const n = run(r);
			if (n < 3 || n >= cols - 2) {
				r += 1;
				continue;
			}
			let r1 = r;
			while (r1 + 1 < rows - 1 && run(r1 + 1) === n) {
				r1 += 1;
			}
			if (r1 > r) {
				out.push([side ? cols - n / 2 : n / 2, (r + r1 + 1) / 2]);
			}
			r = r1 + 1;
		}
	}
	return out;
}

/** Rust on one plate: a stain in a corner and a streak running down from a rivet or two. */
function paintRust(tp: CanvasRenderingContext2D, X: number, Y: number, rw: Rng): void {
	const T = SCENE_TILE;
	if (rw() < 0.42) {
		const cx = X + (rw() < 0.5 ? 3 : T - 3);
		const cy = Y + (rw() < 0.5 ? 3 : T - 3);
		const r = 9 + rw() * 9;
		const g = tp.createRadialGradient(cx, cy, 0, cx, cy, r);
		g.addColorStop(0, 'rgba(150,66,28,.42)');
		g.addColorStop(0.55, 'rgba(120,48,22,.2)');
		g.addColorStop(1, 'rgba(120,48,22,0)');
		tp.fillStyle = g;
		tp.fillRect(cx - r, cy - r, r * 2, r * 2);
	}
	for (const [dx, dy] of [
		[6, 6],
		[T - 6, 6],
		[6, T - 6],
		[T - 6, T - 6]
	]) {
		if (rw() > 0.22) {
			continue;
		}
		const len = 7 + rw() * 12;
		const g = tp.createLinearGradient(0, Y + dy, 0, Y + dy + len);
		g.addColorStop(0, 'rgba(140,60,24,.55)');
		g.addColorStop(1, 'rgba(140,60,24,0)');
		tp.fillStyle = g;
		tp.fillRect(X + dx - 1.2, Y + dy + 1, 2.4, len);
	}
}

/** A swelling: lumpy, dark rim, veined, with a wet gloss. */
function cystSprite(R: number): HTMLCanvasElement {
	const S = Math.ceil(R * 2 + 36);
	const c = makeCanvas(S, S);
	const x = context(c);
	const cx = S / 2;
	const cy = S / 2;
	const r = rng(Math.round(R * 31));
	const lumps: Array<readonly [number, number, number]> = [];
	for (let k = 0; k < 7; k += 1) {
		const la = r() * 6.2832;
		lumps.push([Math.cos(la) * R * 0.62, Math.sin(la) * R * 0.62, R * (0.42 + r() * 0.22)]);
	}
	const blob = (grow: number): void => {
		x.beginPath();
		x.arc(cx, cy, R + grow, 0, 7);
		for (const l of lumps) {
			x.moveTo(cx + l[0] + l[2] + grow, cy + l[1]);
			x.arc(cx + l[0], cy + l[1], l[2] + grow, 0, 7);
		}
	};
	x.fillStyle = 'rgba(0,0,0,.5)';
	x.save();
	x.translate(3, 6);
	blob(5);
	x.fill();
	x.restore();
	x.fillStyle = '#4a1c22';
	blob(7);
	x.fill();
	x.fillStyle = PAL.pit;
	blob(3);
	x.fill();
	const g = x.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 1.1);
	g.addColorStop(0, '#b8605a');
	g.addColorStop(0.5, '#7e2a2e');
	g.addColorStop(1, '#3a1015');
	x.fillStyle = g;
	blob(0);
	x.fill();
	x.save();
	blob(0);
	x.clip();
	for (let k = 0; k < 9; k += 1) {
		x.strokeStyle = rgbaOf(PAL.vein, 0.8);
		x.lineWidth = 1.2 + r() * 1.6;
		x.beginPath();
		const a = r() * 6.28;
		const rr = R * (0.1 + r() * 0.5);
		x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
		x.quadraticCurveTo(
			cx + Math.cos(a + 1) * R * 0.9,
			cy + Math.sin(a + 1) * R * 0.9,
			cx + Math.cos(a + 2.2) * R * 1.1,
			cy + Math.sin(a + 2.2) * R * 1.1
		);
		x.stroke();
	}
	for (const l of lumps) {
		x.fillStyle = 'rgba(0,0,0,.18)';
		x.beginPath();
		x.arc(cx + l[0] + 2, cy + l[1] + 3, l[2] * 0.9, 0, 7);
		x.fill();
		x.fillStyle = 'rgba(255,215,200,.12)';
		x.beginPath();
		x.arc(cx + l[0] - 2, cy + l[1] - 2, l[2] * 0.55, 0, 7);
		x.fill();
	}
	x.restore();
	x.fillStyle = 'rgba(255,235,225,.38)';
	x.beginPath();
	x.ellipse(cx - R * 0.36, cy - R * 0.4, R * 0.26, R * 0.13, -0.7, 0, 7);
	x.fill();
	return c;
}
