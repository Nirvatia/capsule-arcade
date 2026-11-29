// The station's v4 walls (DESIGN.md §7a, the first block; the owner's pick, 2026-11-29): the hive
// takes each wall whole as a smooth black lacquer, in place of the veins and the flesh (`B7Hive`,
// whose lair it keeps). The walls read by their shape, so nothing small is drawn inside them: a
// rounded edge (a height field baked once, lit from the top left), an ink line round the mass, one
// soft sheen from the lamps over it and a spot under each (`b7Lamps`); the organics only in its
// outline, which wobbles by 2 px at most. It takes the walls tile by tile from the lair out on a
// ragged front (every wall by 98%), its lime only on that front, swelling with the heartbeat over
// the light. Measured on the prototype: the walls' noise (L* minus its 7 px blur) 2.5 at 50%,
// against 7.1 for the veins.
// The front (2026-11-29, the owner: cut at the tiles' edges it looked clumsy) is per pixel: each
// lacquer pixel has its own arrival, from the lair's distance smoothed across the tiles and an
// organic noise, so the coat spreads on a ragged, soft edge with the lime on it.
// Cost: the mass lit at full is baked once (`full`); the pixels are sorted by arrival once, and
// each frame only those the front crossed are written (a handful), then put back tile by tile; a
// lamp failing re-lights the box it reaches.
import type { createB7Scene } from './b7Scene';
import { bakeLair, drawLairAt, heartbeat } from './b7Hive';
import { chamfer, type LampField } from './b7Lamps';

type Scene = ReturnType<typeof createB7Scene>;
type Ctx = CanvasRenderingContext2D;
type Rows = readonly (readonly string[])[];

/** Bake pixels per stage pixel. */
const Z = 1.25;
/** The wall plate's inset from a corridor, stage px (as the hive's). */
const PLATE_INSET = 2.6;
/** The front's lime and its width on the infection; a tile fades in over this much infection. */
const SICK: readonly [number, number, number] = [176, 236, 112];
/** How the coat takes the walls (the owner, 2026-11-29: the soft front looked smeared and
 *  pixelated where it met the steel):
 *    'edge'     a crisp front through the walls, a thin lime lip on it;
 *    'islands'  a wall piece at a time from the lair out, flooded whole in a second or three with
 *               the lime on its running front: at rest every wall is all steel or all lacquer. */
export type LacquerFront = 'edge' | 'islands';
/** The islands' flood: infection per tile of the piece (about 0.3 s a tile over a 3-minute level). */
const FLOW = 0.0015;
/** A pixel's steps on the infection, after its arrival: the coat in (3: its anti-aliasing, a
 *  pixel or two), the lime out (3). */
function stepsFor(front: LacquerFront, perPx: number): number[] {
	const e = front === 'edge' ? 0.0011 : perPx * 0.8;
	const lip = front === 'edge' ? 0.0022 : 0.006;
	return [-2 * e, -e, 0, lip, 2 * lip, 3 * lip];
}
/** The arrival's sort: bins over 0..1. */
const BINS = 4096;
/** The highlight: the sheen's sharpness and strength, the lamp spot's strength. */
const SPEC = [14, 0.45, 0.38] as const;

const PERM = (() => {
	const p = new Uint8Array(512);
	const a = Array.from({ length: 256 }, (_, i) => i);
	let s = 1234567;
	for (let i = 255; i > 0; i--) {
		s = (s * 16807) % 2147483647;
		const j = s % (i + 1);
		[a[i], a[j]] = [a[j], a[i]];
	}
	for (let i = 0; i < 512; i++) p[i] = a[i & 255];
	return p;
})();
function vnoise(x: number, y: number): number {
	const xi = Math.floor(x);
	const yi = Math.floor(y);
	const xf = x - xi;
	const yf = y - yi;
	const u = xf * xf * (3 - 2 * xf);
	const v = yf * yf * (3 - 2 * yf);
	const h = (i: number, j: number) => PERM[(PERM[(xi + i) & 255] + yi + j) & 255] / 255;
	const a = h(0, 0) + (h(1, 0) - h(0, 0)) * u;
	const b = h(0, 1) + (h(1, 1) - h(0, 1)) * u;
	return a + (b - a) * v;
}
const smooth = (e0: number, e1: number, x: number) => {
	const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
	return k * k * (3 - 2 * k);
};
function norm3(x: number, y: number, z: number): [number, number, number] {
	const l = Math.hypot(x, y, z) || 1;
	return [x / l, y / l, z / l];
}

export class B7Lacquer {
	private readonly W: number;
	private readonly H: number;
	private readonly ox: number;
	private readonly oy: number;
	/** The mass at full: its colour (no lamps) and alpha, its normals. */
	private readonly rgba: Uint8ClampedArray;
	private readonly norm: Float32Array;
	/** The mass lit at full; the standing canvases the shown pixels are put into. */
	private readonly fullImg: ImageData;
	private readonly full: HTMLCanvasElement;
	private readonly mass: HTMLCanvasElement;
	private readonly glow: HTMLCanvasElement;
	/** The shown mass and lime, written a pixel at a time and put back by tile. */
	private readonly massImg: ImageData;
	private readonly glowImg: ImageData;
	private readonly limeImg: ImageData;
	/** Each pixel's arrival (Infinity off the lacquer), its step reached, the pixels by arrival. */
	private arrival: Float32Array;
	private readonly step: Uint8Array;
	private order: Uint32Array = new Uint32Array(0);
	private front: LacquerFront = 'edge';
	private steps: number[] = stepsFor('edge', 0);
	/** How far each step's sweep has got through `order`. */
	private readonly at = new Uint32Array(6);
	/** The maze, for the arrivals: each tile's distance from the lair, the wall tiles. */
	private readonly td: Float32Array;
	private readonly walls: Uint8Array;
	private readonly cols: number;
	private readonly rows: number;
	private readonly tile: number;
	private readonly span: number;
	/** The put-back tiles: their size in px, the grid's width, the dirty ones. */
	private readonly tz: number;
	private readonly tw: number;
	private readonly dirty = new Set<number>();
	private shown = 0;
	private readonly lair: HTMLCanvasElement;
	private light: LampField | null = null;
	private lightShown = -1;
	private inf = 0;

	constructor(
		private readonly scene: Scene,
		rows: Rows
	) {
		const { TILE, tx, ty } = scene;
		const ROWS = rows.length;
		const COLS = rows[0].length;
		this.ox = tx(0);
		this.oy = ty(0);
		const W = (this.W = Math.ceil(COLS * TILE * Z));
		const H = (this.H = Math.ceil(ROWS * TILE * Z));
		const at = (x: number, y: number) => rows[y]?.[x] ?? 'ES';
		const wall = (x: number, y: number) => at(x, y) === 'WL';
		const open = (x: number, y: number) => !['WL', 'ES'].includes(at(x, y));
		const inside = new Uint8Array(W * H);
		// how far each wall lies from the lair; the hull's own walls (the scene's distance leaves the
		// perimeter out) take their inner neighbour's and a step, so the lacquer reaches them last
		const dist = (x: number, y: number): number => {
			const d = scene.infectionDistance(x, y);
			if (Number.isFinite(d)) return d;
			let best = Infinity;
			for (let j = -1; j <= 1; j++)
				for (let i = -1; i <= 1; i++) {
					const n = scene.infectionDistance(x + i, y + j);
					if (Number.isFinite(n)) best = Math.min(best, n + 1.2);
				}
			return best;
		};
		let maxD = 0;
		for (let y = 0; y < ROWS; y++)
			for (let x = 0; x < COLS; x++) {
				if (!wall(x, y)) continue;
				const d = dist(x, y);
				if (Number.isFinite(d)) maxD = Math.max(maxD, d);
				const x0 = Math.round((x * TILE + (open(x - 1, y) ? PLATE_INSET : 0)) * Z);
				const x1 = Math.round(((x + 1) * TILE - (open(x + 1, y) ? PLATE_INSET : 0)) * Z);
				const y0 = Math.round((y * TILE + (open(x, y - 1) ? PLATE_INSET : 0)) * Z);
				const y1 = Math.round(((y + 1) * TILE - (open(x, y + 1) ? PLATE_INSET : 0)) * Z);
				for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) inside[v * W + u] = 1;
			}
		// every tile's distance (the floor's too), for a smooth field across them
		const TD = new Float32Array(COLS * ROWS);
		for (let y = 0; y < ROWS; y++)
			for (let x = 0; x < COLS; x++) {
				const d = wall(x, y) ? dist(x, y) : scene.infectionDistance(x, y);
				TD[y * COLS + x] = Number.isFinite(d) ? d : maxD;
			}
		const dIn = chamfer(inside, W, H, 1);
		const dOut = chamfer(inside, W, H, 0);
		// the height field: a rounded edge, a slow swell; the edge's wobble
		const Hf = new Float32Array(W * H);
		const dm = new Float32Array(W * H).fill(-9);
		for (let v = 0; v < H; v++)
			for (let u = 0; u < W; u++) {
				const i = v * W + u;
				const D = (inside[i] ? dIn[i] : -dOut[i]) / Z;
				if (D < -3) continue;
				const sx = u / Z;
				const sy = v / Z;
				const m = D + (vnoise(sx * 0.09, sy * 0.09) - 0.5) * 4;
				dm[i] = m;
				if (m >= -1.5) Hf[i] = smooth(0, 11, m) * (6 + (vnoise(sx / 70, sy / 70) - 0.5) * 1.4);
			}
		// the shade: normals, the key light from the top left, the ink line round the mass
		this.rgba = new Uint8ClampedArray(W * H * 4);
		this.norm = new Float32Array(W * H * 3);
		const L = norm3(-0.55, -0.65, 0.55);
		const limeImg = new ImageData(W, H);
		for (let v = 1; v < H - 1; v++)
			for (let u = 1; u < W - 1; u++) {
				const i = v * W + u;
				const m = dm[i];
				if (m < -1.5) continue;
				const N = norm3((-(Hf[i + 1] - Hf[i - 1]) * Z) / 2, (-(Hf[i + W] - Hf[i - W]) * Z) / 2, 1);
				const diff = Math.max(0, N[0] * L[0] + N[1] * L[1] + N[2] * L[2]);
				this.norm[i * 3] = N[0];
				this.norm[i * 3 + 1] = N[1];
				this.norm[i * 3 + 2] = N[2];
				const shade = (0.42 + 1.05 * diff) * (1 - 0.7 * (1 - smooth(0.2, 1.8, m)));
				const a = smooth(-1.5, 0.6, m) * 255;
				this.rgba[i * 4] = 13 * shade;
				this.rgba[i * 4 + 1] = 15 * shade;
				this.rgba[i * 4 + 2] = 19 * shade;
				this.rgba[i * 4 + 3] = a;
				limeImg.data[i * 4] = SICK[0];
				limeImg.data[i * 4 + 1] = SICK[1];
				limeImg.data[i * 4 + 2] = SICK[2];
				limeImg.data[i * 4 + 3] = a * 0.8;
			}
		this.td = TD;
		this.cols = COLS;
		this.rows = ROWS;
		this.tile = TILE;
		this.span = Math.max(1, maxD);
		this.walls = new Uint8Array(COLS * ROWS);
		for (let y = 0; y < ROWS; y++)
			for (let x = 0; x < COLS; x++) this.walls[y * COLS + x] = wall(x, y) ? 1 : 0;
		this.arrival = new Float32Array(W * H);
		this.step = new Uint8Array(W * H);
		this.massImg = new ImageData(W, H);
		this.glowImg = new ImageData(W, H);
		this.limeImg = limeImg;
		this.tz = Math.ceil(TILE * Z);
		this.tw = Math.ceil(W / this.tz);
		this.fullImg = new ImageData(W, H);
		this.build();
		this.full = canvas(W, H);
		this.mass = canvas(W, H);
		this.glow = canvas(W, H);
		this.lair = bakeLair(scene);
	}

	/** The lamps the lacquer reflects. */
	setLight(light: LampField | null): void {
		this.light = light;
		this.lightShown = -1;
	}

	/** Re-light the mass at full (all of it, or the box a lamp's change touched, stage px). */
	private relight(box: { x0: number; y0: number; x1: number; y1: number } | null): {
		u0: number;
		v0: number;
		u1: number;
		v1: number;
	} {
		const u0 = box ? Math.max(0, Math.floor(box.x0 * Z)) : 0;
		const u1 = box ? Math.min(this.W, Math.ceil(box.x1 * Z)) : this.W;
		const v0 = box ? Math.max(0, Math.floor(box.y0 * Z)) : 0;
		const v1 = box ? Math.min(this.H, Math.ceil(box.y1 * Z)) : this.H;
		const out = this.fullImg.data;
		for (let v = v0; v < v1; v++)
			for (let u = u0; u < u1; u++) {
				const i = v * this.W + u;
				const a = this.rgba[i * 4 + 3];
				if (!a) continue;
				let r = this.rgba[i * 4];
				let g = this.rgba[i * 4 + 1];
				let b = this.rgba[i * 4 + 2];
				if (this.light) {
					const [I, dx, dy, spot] = this.light.at(u / Z, v / Z);
					if (I > 0.02) {
						const Lv = norm3(dx * 0.8, dy * 0.8, 0.6);
						const Hh = norm3(Lv[0], Lv[1], Lv[2] + 1);
						const nh = Math.max(
							0,
							this.norm[i * 3] * Hh[0] + this.norm[i * 3 + 1] * Hh[1] + this.norm[i * 3 + 2] * Hh[2]
						);
						const sp =
							(Math.pow(nh, SPEC[0]) * SPEC[1] + Math.pow(nh, 3) * 0.05) * I + SPEC[2] * spot;
						r += 230 * sp;
						g += 238 * sp;
						b += 244 * sp;
					}
				}
				out[i * 4] = r;
				out[i * 4 + 1] = g;
				out[i * 4 + 2] = b;
				out[i * 4 + 3] = a;
			}
		if (u1 > u0 && v1 > v0)
			ctx2d(this.full).putImageData(this.fullImg, 0, 0, u0, v0, u1 - u0, v1 - v0);
		return { u0, v0, u1, v1 };
	}

	/** How the coat takes the walls (a mock-up's button; the game keeps the default). */
	setFront(front: LacquerFront): void {
		if (front === this.front) return;
		this.front = front;
		this.build();
		this.shown = Infinity; // the next update starts over
	}

	/** Each lacquer pixel's arrival, then the pixels sorted by it (by bins). */
	private build(): void {
		const { W, H, cols: C, rows: R, tile: T, td: TD, walls } = this;
		const span = this.span;
		const A = this.arrival;
		A.fill(Infinity);
		// the islands: each wall piece's entry (its tile nearest the lair) and every tile's steps
		// from it inside the piece
		const isl = new Int32Array(C * R).fill(-1);
		const stepIn = new Float32Array(C * R);
		const islA: number[] = [];
		if (this.front === 'islands') {
			let n = 0;
			for (let k0 = 0; k0 < C * R; k0++) {
				if (!walls[k0] || isl[k0] >= 0) continue;
				const comp: number[] = [k0];
				isl[k0] = n;
				for (let q = 0; q < comp.length; q++) {
					const k = comp[q];
					const x = k % C;
					for (const nk of [k - 1, k + 1, k - C, k + C]) {
						if (nk < 0 || nk >= C * R || !walls[nk] || isl[nk] >= 0) continue;
						if ((nk === k - 1 && x === 0) || (nk === k + 1 && x === C - 1)) continue;
						isl[nk] = n;
						comp.push(nk);
					}
				}
				let entry = comp[0];
				for (const k of comp) if (TD[k] < TD[entry]) entry = k;
				const ex = entry % C;
				const ey = (entry - ex) / C;
				islA.push(
					Math.max(
						0,
						Math.min(
							0.9,
							(TD[entry] / span) * 0.85 + (vnoise(ex * 0.9, ey * 0.9) - 0.5) * 0.08 + 0.02
						)
					)
				);
				// the flood's steps inside the piece
				const d = new Map<number, number>([[entry, 0]]);
				const q2 = [entry];
				for (let q = 0; q < q2.length; q++) {
					const k = q2[q];
					const x = k % C;
					for (const nk of [k - 1, k + 1, k - C, k + C]) {
						if (nk < 0 || nk >= C * R || isl[nk] !== n || d.has(nk)) continue;
						if ((nk === k - 1 && x === 0) || (nk === k + 1 && x === C - 1)) continue;
						d.set(nk, (d.get(k) as number) + 1);
						q2.push(nk);
					}
				}
				for (const [k, v] of d) stepIn[k] = v;
				n++;
			}
		}
		const bins = new Uint32Array(BINS + 1);
		for (let v = 0; v < H; v++)
			for (let u = 0; u < W; u++) {
				const i = v * W + u;
				if (!this.rgba[i * 4 + 3]) continue;
				const sx = u / Z;
				const sy = v / Z;
				const fx = Math.max(0, Math.min(C - 1.001, sx / T - 0.5));
				const fy = Math.max(0, Math.min(R - 1.001, sy / T - 0.5));
				const x0 = Math.floor(fx);
				const y0 = Math.floor(fy);
				const ax = fx - x0;
				const ay = fy - y0;
				let a: number;
				if (this.front === 'islands') {
					// the piece's time, then the flood through it: its steps blended between the
					// piece's own tiles (others take the pixel's own tile's)
					const own = Math.min(R - 1, Math.floor(sy / T)) * C + Math.min(C - 1, Math.floor(sx / T));
					const id = isl[own];
					if (id < 0) continue;
					const sv = (k: number) => (isl[k] === id ? stepIn[k] : stepIn[own]);
					const st =
						(sv(y0 * C + x0) * (1 - ax) + sv(y0 * C + x0 + 1) * ax) * (1 - ay) +
						(sv((y0 + 1) * C + x0) * (1 - ax) + sv((y0 + 1) * C + x0 + 1) * ax) * ay;
					a = Math.min(0.98, islA[id] + st * FLOW);
				} else {
					const d =
						(TD[y0 * C + x0] * (1 - ax) + TD[y0 * C + x0 + 1] * ax) * (1 - ay) +
						(TD[(y0 + 1) * C + x0] * (1 - ax) + TD[(y0 + 1) * C + x0 + 1] * ax) * ay;
					// broad lobes only: a fine noise made the edge lacy and blurred
					a = Math.max(
						0,
						Math.min(0.98, (d / span) * 0.9 + (vnoise(sx * 0.03, sy * 0.03) - 0.5) * 0.12 + 0.02)
					);
				}
				A[i] = a;
				// binned by the stored (32-bit) value, as the fill below reads it
				bins[Math.min(BINS - 1, Math.floor(A[i] * BINS)) + 1]++;
			}
		for (let b = 1; b <= BINS; b++) bins[b] += bins[b - 1];
		this.order = new Uint32Array(bins[BINS]);
		const fill = bins.slice(0, BINS);
		for (let i = 0; i < W * H; i++) {
			const a = A[i];
			if (a !== Infinity) this.order[fill[Math.min(BINS - 1, Math.floor(a * BINS))]++] = i;
		}
		this.steps = stepsFor(this.front, FLOW / (T * Z));
	}

	/** Writes a pixel's shown mass and lime for its step. */
	private paint(i: number): void {
		const k = this.step[i];
		const m = Math.min(k, 3) / 3;
		const g = k <= 3 ? m : (this.steps.length - k) / 3;
		const f = this.fullImg.data;
		const o = this.massImg.data;
		o[i * 4] = f[i * 4];
		o[i * 4 + 1] = f[i * 4 + 1];
		o[i * 4 + 2] = f[i * 4 + 2];
		o[i * 4 + 3] = f[i * 4 + 3] * m;
		const l = this.limeImg.data;
		const q = this.glowImg.data;
		q[i * 4] = l[i * 4];
		q[i * 4 + 1] = l[i * 4 + 1];
		q[i * 4 + 2] = l[i * 4 + 2];
		q[i * 4 + 3] = l[i * 4 + 3] * g;
		const u = i % this.W;
		const v = (i - u) / this.W;
		this.dirty.add(Math.floor(v / this.tz) * this.tw + Math.floor(u / this.tz));
	}

	/** The infection: the pixels the front crossed written in (and their lime), the lamps' changes. */
	update(infection: number): void {
		this.inf = infection;
		const lv = this.light?.version ?? -1;
		if (lv !== this.lightShown) {
			const box = this.lightShown < 0 ? null : (this.light?.dirty ?? null);
			this.lightShown = lv;
			const r = this.relight(box);
			// the shown pixels in the box take the new light
			for (let v = r.v0; v < r.v1; v++)
				for (let u = r.u0; u < r.u1; u++) {
					const i = v * this.W + u;
					if (this.step[i]) this.paint(i);
				}
		}
		if (infection < this.shown) {
			// back (the mock-up's buttons): start over
			this.step.fill(0);
			this.at.fill(0);
			this.massImg.data.fill(0);
			this.glowImg.data.fill(0);
			for (let k = 0; k < this.tw * Math.ceil(this.H / this.tz); k++) this.dirty.add(k);
		}
		this.shown = infection;
		const N = this.order.length;
		for (let j = 0; j < this.steps.length; j++) {
			let p = this.at[j];
			while (p < N) {
				const i = this.order[p];
				if (this.arrival[i] + this.steps[j] > infection) break;
				if (this.step[i] < j + 1) {
					this.step[i] = j + 1;
					this.paint(i);
				}
				p++;
			}
			this.at[j] = p;
		}
		if (!this.dirty.size) return;
		const mg = ctx2d(this.mass);
		const gg = ctx2d(this.glow);
		for (const k of this.dirty) {
			const u0 = (k % this.tw) * this.tz;
			const v0 = Math.floor(k / this.tw) * this.tz;
			const w = Math.min(this.tz, this.W - u0);
			const h = Math.min(this.tz, this.H - v0);
			if (w <= 0 || h <= 0) continue;
			mg.putImageData(this.massImg, 0, 0, u0, v0, w, h);
			gg.putImageData(this.glowImg, 0, 0, u0, v0, w, h);
		}
		this.dirty.clear();
	}

	/** In place of the hive's veins and flesh: the lacquer, then the lair (stage space, under the light). */
	draw(ctx: Ctx): void {
		ctx.drawImage(this.mass, this.ox, this.oy, this.W / Z, this.H / Z);
		drawLairAt(ctx, this.scene, this.lair);
	}

	/** Over the light: the front's lime swelling with the heartbeat. */
	drawPulse(ctx: Ctx, _infection: number, time: number): void {
		if (this.inf <= 0 || this.inf >= 0.985) return;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		ctx.globalAlpha = 0.28 + 0.6 * heartbeat(time, 0);
		ctx.drawImage(this.glow, this.ox, this.oy, this.W / Z, this.H / Z);
		ctx.restore();
	}
}

function canvas(w: number, h: number): HTMLCanvasElement {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return c;
}

function ctx2d(c: HTMLCanvasElement): Ctx {
	return c.getContext('2d') as Ctx;
}
