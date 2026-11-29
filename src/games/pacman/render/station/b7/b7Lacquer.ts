// The station's v4 walls (DESIGN.md §7a, the first block; the owner's pick, 2026-11-29): the hive
// takes each wall whole as a smooth black lacquer, in place of the veins and the flesh (`B7Hive`,
// whose lair it keeps). The walls read by their shape, so nothing small is drawn inside them: a
// rounded edge (a height field baked once, lit from the top left), an ink line round the mass, one
// soft sheen from the lamps over it and a spot under each (`b7Lamps`); the organics only in its
// outline, which wobbles by 2 px at most. It takes the walls tile by tile from the lair out on a
// ragged front (every wall by 98%), its lime only on that front, swelling with the heartbeat over
// the light. Measured on the prototype: the walls' noise (L* minus its 7 px blur) 2.5 at 50%,
// against 7.1 for the veins.
// Cost: the mass lit at full is baked once (`full`) and copied into the standing canvas tile by
// tile as the front reaches each wall tile (as the hive did: one drawImage per tile that changed);
// a lamp failing re-lights the box it reaches.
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
const FRONT = 0.035;
const FADE = 0.015;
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

interface WallTile {
	/** Its rect in the mass canvas, px. */
	x: number;
	y: number;
	w: number;
	h: number;
	/** When the front reaches it (0..1 of the infection), its noise included. */
	arrival: number;
	/** What is shown of it: the mass's and the front's alpha, quantised. */
	shownA: number;
	shownG: number;
}

export class B7Lacquer {
	private readonly W: number;
	private readonly H: number;
	private readonly ox: number;
	private readonly oy: number;
	/** The mass at full: its colour (no lamps) and alpha, its normals. */
	private readonly rgba: Uint8ClampedArray;
	private readonly norm: Float32Array;
	/** The mass lit at full, and its lime; the standing canvases the tiles are copied into. */
	private readonly fullImg: ImageData;
	private readonly full: HTMLCanvasElement;
	private readonly lime: HTMLCanvasElement;
	private readonly mass: HTMLCanvasElement;
	private readonly glow: HTMLCanvasElement;
	private readonly tiles: WallTile[] = [];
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
		// the wall tiles and when the front reaches each, a little noise so it is ragged
		for (let y = 0; y < ROWS; y++)
			for (let x = 0; x < COLS; x++) {
				if (!wall(x, y)) continue;
				const raw = dist(x, y);
				const d = Number.isFinite(raw) ? raw : maxD;
				const x0 = Math.floor(x * TILE * Z);
				const y0 = Math.floor(y * TILE * Z);
				this.tiles.push({
					x: x0,
					y: y0,
					w: Math.ceil((x + 1) * TILE * Z) - x0,
					h: Math.ceil((y + 1) * TILE * Z) - y0,
					arrival: Math.max(
						0,
						Math.min(
							0.98,
							(d / Math.max(1, maxD)) * 0.9 + (vnoise(x * 0.77, y * 0.77) - 0.5) * 0.14 + 0.02
						)
					),
					shownA: -1,
					shownG: -1
				});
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
		this.fullImg = new ImageData(W, H);
		this.full = canvas(W, H);
		this.lime = canvas(W, H);
		ctx2d(this.lime).putImageData(limeImg, 0, 0);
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

	/** The infection: the tiles the front reached copied in (and their lime), the lamps' changes. */
	update(infection: number): void {
		this.inf = infection;
		const lv = this.light?.version ?? -1;
		let redo: { u0: number; v0: number; u1: number; v1: number } | null = null;
		if (lv !== this.lightShown) {
			const box = this.lightShown < 0 ? null : (this.light?.dirty ?? null);
			this.lightShown = lv;
			redo = this.relight(box);
		}
		const mg = ctx2d(this.mass);
		const gg = ctx2d(this.glow);
		for (const t of this.tiles) {
			const a = Math.round(Math.max(0, Math.min(1, (infection - t.arrival) / FADE)) * 16) / 16;
			const front =
				a > 0 && infection < 0.985
					? Math.round(Math.max(0, 1 - (infection - t.arrival) / FRONT) * 16) / 16
					: 0;
			const relit =
				!!redo &&
				a > 0 &&
				t.x < redo.u1 &&
				t.x + t.w > redo.u0 &&
				t.y < redo.v1 &&
				t.y + t.h > redo.v0;
			if (a !== t.shownA || relit) {
				t.shownA = a;
				mg.clearRect(t.x, t.y, t.w, t.h);
				if (a > 0) {
					mg.globalAlpha = a;
					mg.drawImage(this.full, t.x, t.y, t.w, t.h, t.x, t.y, t.w, t.h);
					mg.globalAlpha = 1;
				}
			}
			if (front !== t.shownG) {
				t.shownG = front;
				gg.clearRect(t.x, t.y, t.w, t.h);
				if (front > 0) {
					gg.globalAlpha = front;
					gg.drawImage(this.lime, t.x, t.y, t.w, t.h, t.x, t.y, t.w, t.h);
					gg.globalAlpha = 1;
				}
			}
		}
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
