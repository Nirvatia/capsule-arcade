// The station's v4 light on the maze (DESIGN.md §7a, the first block; the owner's pick of the
// `station-b7` prototype, 2026-11-29): one value plan held by the lamps, not paint. The corridors
// carry the light, the walls are the dark masses that catch it; the hull round the maze is the
// scene's. Drawn in stage space over the scene's base, under the walls' lacquer and the light map:
//   pools   the scene's corridor lamps (`CORRIDOR_LAMPS`, failing where `lampFails` says) and a few
//           more where a corridor stays dark; a failed lamp turns a sick lime and keeps 65% of its
//           light; the floor lifted by the pools (screen keeps its texture), dark at the walls'
//           feet (contact shadow) and in the walls' cast shadow (bottom right); the steel under
//           the floor's value;
//   air     over the light: spores hanging in the pools, a heartbeat wave of light over the floor;
//   escape  `soft` (the owner's «Мягко»): the sick light 42% less saturated, the floor's value
//           kept, the contact shadows a little deeper, so the enraged squad stands out.
// Measured on the prototype (median L*, background / floor / wall foot / walls): 4 / 23 / 18 / 14
// at 0%, 2 / 16 / 11 / 5 at 100%, 2 / 9 / 6 / 4 in the soft escape. The fields are rebuilt only
// when a lamp fails (about 16 times a level); the infection's slow rise of the lift is an alpha.
import type { createB7Scene } from './b7Scene';

type Scene = ReturnType<typeof createB7Scene>;
type Ctx = CanvasRenderingContext2D;
type Rows = readonly (readonly string[])[];
type RGB = readonly [number, number, number];

/** Bake pixels per stage pixel (the light is smooth; the contact shadow wants ~2 px). */
const HS = 0.5;
/** A pool's radius (tiles), the floor's lift at the first and the last infection, the colours. */
const POOL_R = 3.3;
const LIFT_0 = 0.36;
const LIFT_1 = 0.7;
const LAMP: RGB = [228, 236, 242];
const SICK: RGB = [176, 236, 112];
/** A lamp's reflection spot in the lacquer, tiles. */
const SPOT_R = 1.5;
/** The lair's centre, tiles (the heartbeat's wave starts there). */
const LAIR_C: readonly [number, number] = [12.5, 13.5];
const WALLS = new Set(['WL', 'EX', '0C']);
const NOT_FLOOR = new Set(['WL', 'ES', 'EX', '0C', 'LE', 'LT', 'BY', 'IY', 'PY', 'CE']);

const smooth = (e0: number, e1: number, x: number) => {
	const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
	return k * k * (3 - 2 * k);
};

/** What the walls' lacquer reads of the light: at a point (stage px from the maze's origin) the
 *  lamps' strength, the direction to them, a lamp's spot; `version` changes when the light does. */
export interface LampField {
	readonly version: number;
	/** What the last change touched (stage px from the maze's origin), or null for all of it. */
	readonly dirty: { x0: number; y0: number; x1: number; y1: number } | null;
	at(sx: number, sy: number): readonly [number, number, number, number];
}

interface Lamp {
	x: number;
	y: number;
	fail: number;
	extra: boolean;
	failed: boolean;
}

export type EscapeLight = 'off' | 'soft';

export class B7Lamps implements LampField {
	version = 0;
	dirty: { x0: number; y0: number; x1: number; y1: number } | null = null;
	private readonly W: number;
	private readonly H: number;
	private readonly kind: Uint8Array;
	private readonly dOut: Float32Array;
	private readonly I: Float32Array;
	private readonly DX: Float32Array;
	private readonly DY: Float32Array;
	private readonly SP: Float32Array;
	private readonly lamps: Lamp[];
	private readonly shade: HTMLCanvasElement;
	private readonly lift: HTMLCanvasElement;
	private readonly floorMask: HTMLCanvasElement;
	private readonly wave: HTMLCanvasElement;
	private readonly spores: Array<{ x: number; y: number; ph: number; r: number }> = [];
	private k = 0;
	private mute: EscapeLight = 'off';
	private built = false;

	constructor(
		private readonly scene: Scene,
		private readonly rows: Rows
	) {
		const { TILE } = scene;
		const ROWS = rows.length;
		const COLS = rows[0].length;
		const W = (this.W = Math.ceil(COLS * TILE * HS));
		const H = (this.H = Math.ceil(ROWS * TILE * HS));
		const at = (x: number, y: number) => rows[y]?.[x] ?? 'ES';
		const open = (x: number, y: number) => !NOT_FLOOR.has(at(x, y));
		// 1 floor, 2 wall (its plate, inset from the corridors), 0 the rest
		this.kind = new Uint8Array(W * H);
		const inset = 2.6;
		for (let y = 0; y < ROWS; y++)
			for (let x = 0; x < COLS; x++) {
				const isWall = WALLS.has(at(x, y));
				if (!isWall && !open(x, y)) continue;
				const x0 = Math.round((x * TILE + (isWall && open(x - 1, y) ? inset : 0)) * HS);
				const x1 = Math.round(((x + 1) * TILE - (isWall && open(x + 1, y) ? inset : 0)) * HS);
				const y0 = Math.round((y * TILE + (isWall && open(x, y - 1) ? inset : 0)) * HS);
				const y1 = Math.round(((y + 1) * TILE - (isWall && open(x, y + 1) ? inset : 0)) * HS);
				for (let v = y0; v < y1; v++)
					for (let u = x0; u < x1; u++) this.kind[v * W + u] = isWall ? 2 : 1;
			}
		const wallMask = new Uint8Array(W * H);
		for (let i = 0; i < W * H; i++) wallMask[i] = this.kind[i] === 2 ? 1 : 0;
		this.dOut = chamfer(wallMask, W, H, 0);
		// the lamps: the scene's, then more where a corridor is farther than 5 tiles from any
		this.lamps = scene.CORRIDOR_LAMPS.map((l, i) => ({
			x: l.x,
			y: l.y,
			fail: scene.lampFails(i),
			extra: false,
			failed: false
		}));
		const floorTiles: Array<[number, number]> = [];
		for (let y = 0; y < ROWS; y++)
			for (let x = 0; x < COLS; x++) if (open(x, y)) floorTiles.push([x + 0.5, y + 0.5]);
		for (;;) {
			let best: [number, number] | null = null;
			let far = 5.2;
			for (const [x, y] of floorTiles) {
				let d = Infinity;
				for (const l of this.lamps) d = Math.min(d, Math.hypot(l.x - x, l.y - y));
				if (d > far) {
					far = d;
					best = [x, y];
				}
			}
			if (!best) break;
			this.lamps.push({
				x: best[0],
				y: best[1],
				fail: scene.lampFails(this.lamps.length),
				extra: true,
				failed: false
			});
		}
		this.I = new Float32Array(W * H);
		this.DX = new Float32Array(W * H);
		this.DY = new Float32Array(W * H);
		this.SP = new Float32Array(W * H);
		this.shade = canvas(W, H);
		this.lift = canvas(W, H);
		this.floorMask = canvas(W, H);
		this.wave = canvas(W, H);
		const fm = new ImageData(W, H);
		for (let i = 0; i < W * H; i++) if (this.kind[i] === 1) fm.data[i * 4 + 3] = 255;
		ctx2d(this.floorMask).putImageData(fm, 0, 0);
		let seed = 99;
		const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
		for (let n = 0; n < 4000 && this.spores.length < 220; n++) {
			const fx = rnd() * COLS;
			const fy = rnd() * ROWS;
			if (!open(Math.floor(fx), Math.floor(fy))) continue;
			this.spores.push({ x: fx, y: fy, ph: rnd() * 100, r: 1.1 + rnd() * 1.3 });
		}
	}

	/** The escape's light: `soft` in the alarm. */
	setEscape(m: EscapeLight): void {
		if (m === this.mute) return;
		this.mute = m;
		this.built = false;
	}

	/** The infection: the lamps fail where the scene's do; the fields are rebuilt only then. */
	setInfection(k: number): void {
		this.k = k;
		if (!this.built) {
			for (const l of this.lamps) l.failed = k >= l.fail;
			this.build(null);
			return;
		}
		// a lamp failing (or coming back) touches only its own reach: rebuild that box alone
		const T = this.scene.TILE;
		let box: { x0: number; y0: number; x1: number; y1: number } | null = null;
		for (const l of this.lamps) {
			const failed = k >= l.fail;
			if (failed === l.failed) continue;
			l.failed = failed;
			const b = { x0: (l.x - 5) * T, y0: (l.y - 5) * T, x1: (l.x + 5) * T, y1: (l.y + 5) * T };
			box = box
				? {
						x0: Math.min(box.x0, b.x0),
						y0: Math.min(box.y0, b.y0),
						x1: Math.max(box.x1, b.x1),
						y1: Math.max(box.y1, b.y1)
					}
				: b;
		}
		if (box) this.build(box);
	}

	private build(box: { x0: number; y0: number; x1: number; y1: number } | null): void {
		this.built = true;
		this.version++;
		this.dirty = box;
		const { W, H, scene } = this;
		const u0 = box ? Math.max(0, Math.floor(box.x0 * HS)) : 0;
		const u1 = box ? Math.min(W, Math.ceil(box.x1 * HS)) : W;
		const v0 = box ? Math.max(0, Math.floor(box.y0 * HS)) : 0;
		const v1 = box ? Math.min(H, Math.ceil(box.y1 * HS)) : H;
		if (u1 <= u0 || v1 <= v0) return;
		const T = scene.TILE;
		const soft = this.mute === 'soft';
		const grey = (SICK[0] * 0.3 + SICK[1] * 0.59 + SICK[2] * 0.11) * 0.8;
		const sickRgb = soft ? SICK.map((v) => v + (grey - v) * 0.42) : SICK;
		const bw = u1 - u0;
		const shade = new ImageData(bw, v1 - v0);
		const lift = new ImageData(bw, v1 - v0);
		const amb = 0.22;
		for (let v = v0; v < v1; v++)
			for (let u = u0; u < u1; u++) {
				const i = v * W + u;
				const o = ((v - v0) * bw + (u - u0)) * 4;
				const px = u / HS / T;
				const py = v / HS / T;
				let I = 0;
				let dx = 0;
				let dy = 0;
				let spot = 0;
				let sick = 0;
				for (const l of this.lamps) {
					const ex = l.x - px;
					const ey = l.y - py;
					const d2 = ex * ex + ey * ey;
					if (d2 > 25) continue;
					const power = l.failed ? 0.65 : 1;
					const w = power * Math.exp(-d2 / (POOL_R * POOL_R));
					const d = Math.sqrt(d2) || 1;
					I += w;
					sick += l.failed ? w : 0;
					spot += power * Math.exp(-d2 / (SPOT_R * SPOT_R));
					dx += (w * ex) / d;
					dy += (w * ey) / d;
				}
				this.I[i] = I;
				this.DX[i] = I > 0 ? dx / I : 0;
				this.DY[i] = I > 0 ? dy / I : 0;
				this.SP[i] = spot;
				const sk = I > 0 ? sick / I : 0;
				const kind = this.kind[i];
				let sh = 1;
				let li = 0;
				if (kind === 1) {
					const ao = soft
						? 0.42 + 0.58 * smooth(0, 11 * HS, this.dOut[i])
						: 0.48 + 0.52 * smooth(0, 9 * HS, this.dOut[i]);
					const us = u - Math.round(5 * HS);
					const vs = v - Math.round(7 * HS);
					const ds = us >= 0 && vs >= 0 ? this.dOut[vs * W + us] : 99;
					const cast = 1 - 0.3 * (1 - smooth(0, 3, ds));
					sh = ao * cast;
					li = LIFT_1 * Math.min(1.15, amb + I) * sh;
				} else if (kind === 2) {
					sh = 0.56 + 0.26 * Math.min(1, I);
				}
				shade.data[o] = shade.data[o + 1] = shade.data[o + 2] = 255 * sh;
				shade.data[o + 3] = 255;
				lift.data[o] = (LAMP[0] + (sickRgb[0] - LAMP[0]) * sk) * li;
				lift.data[o + 1] = (LAMP[1] + (sickRgb[1] - LAMP[1]) * sk) * li;
				lift.data[o + 2] = (LAMP[2] + (sickRgb[2] - LAMP[2]) * sk) * li;
				lift.data[o + 3] = 255;
			}
		ctx2d(this.shade).putImageData(shade, u0, v0);
		ctx2d(this.lift).putImageData(lift, u0, v0);
	}

	/** The lamps' strength and the direction to them at a point, stage px from the maze's origin. */
	at(sx: number, sy: number): readonly [number, number, number, number] {
		const u = Math.min(this.W - 1, Math.max(0, Math.round(sx * HS)));
		const v = Math.min(this.H - 1, Math.max(0, Math.round(sy * HS)));
		const i = v * this.W + u;
		return [Math.min(1.2, this.I[i]), this.DX[i], this.DY[i], Math.min(1, this.SP[i])];
	}

	/** The added lamps for the scene's light map (stage space), so its pools match the floor's. */
	lampLights(): Array<{ x: number; y: number; r: number; rgb: string; alpha: number }> {
		const s = this.scene;
		return this.lamps
			.filter((l) => l.extra)
			.map((l) => ({
				x: s.tx(0) + l.x * s.TILE,
				y: s.ty(0) + l.y * s.TILE,
				r: s.TILE * POOL_R * 1.3,
				rgb: l.failed ? SICK.join(', ') : '226, 236, 242',
				alpha: 0.55 * (l.failed ? 0.65 : 1)
			}));
	}

	/** Over the scene's base, in stage space: the shade (multiply), then the floor's light (screen),
	 *  its strength rising with the infection. */
	drawFloor(ctx: Ctx): void {
		const s = this.scene;
		const w = this.rows[0].length * s.TILE;
		const h = this.rows.length * s.TILE;
		ctx.save();
		ctx.imageSmoothingEnabled = true;
		ctx.globalCompositeOperation = 'multiply';
		ctx.drawImage(this.shade, s.tx(0), s.ty(0), w, h);
		ctx.globalCompositeOperation = 'screen';
		ctx.globalAlpha = (LIFT_0 + (LIFT_1 - LIFT_0) * Math.min(1, this.k)) / LIFT_1;
		ctx.drawImage(this.lift, s.tx(0), s.ty(0), w, h);
		ctx.restore();
	}

	/** Over the light, in stage space: the spores in the pools and the heartbeat's wave of light
	 *  over the floor out of the lair; both grow with the infection. */
	drawAir(ctx: Ctx, time: number): void {
		const k = this.k;
		if (k <= 0.02) return;
		const s = this.scene;
		const T = s.TILE;
		const ox = s.tx(0);
		const oy = s.ty(0);
		const soft = this.mute === 'soft';
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		const n = Math.floor(this.spores.length * Math.min(1, k * 1.2));
		const sporeRgb = SICK.map((v) => Math.round(v + (255 - v) * 0.4)).join(', ');
		for (let j = 0; j < n; j++) {
			const p = this.spores[j];
			const x = p.x + Math.sin(time * 0.23 + p.ph) * 0.45;
			const y = p.y + Math.cos(time * 0.19 + p.ph * 1.3) * 0.35 - ((time * 0.05 + p.ph) % 1) * 0.3;
			const [I] = this.at(x * T, y * T);
			const a = Math.min(1, I) * (0.25 + 0.2 * Math.sin(time * 1.7 + p.ph)) * Math.min(1, k * 1.5);
			if (a < 0.03) continue;
			ctx.fillStyle = `rgba(${sporeRgb}, ${a})`;
			ctx.beginPath();
			ctx.arc(ox + x * T, oy + y * T, p.r, 0, Math.PI * 2);
			ctx.fill();
		}
		const u = (time % 6) / 2.6;
		if (u < 1) {
			const wg = ctx2d(this.wave);
			const W = this.wave.width;
			const H = this.wave.height;
			wg.globalCompositeOperation = 'source-over';
			wg.clearRect(0, 0, W, H);
			const cx = LAIR_C[0] * T * HS;
			const cy = LAIR_C[1] * T * HS;
			const R = (2 + u * 13) * T * HS;
			const band = 1.5 * T * HS;
			const g = wg.createRadialGradient(cx, cy, Math.max(0, R - band), cx, cy, R + band);
			const a = 0.26 * k * (1 - u) * (soft ? 0.75 : 1);
			const c = SICK.join(', ');
			g.addColorStop(0, `rgba(${c}, 0)`);
			g.addColorStop(0.5, `rgba(${c}, ${a})`);
			g.addColorStop(1, `rgba(${c}, 0)`);
			wg.fillStyle = g;
			wg.fillRect(0, 0, W, H);
			wg.globalCompositeOperation = 'destination-in';
			wg.drawImage(this.floorMask, 0, 0);
			ctx.imageSmoothingEnabled = true;
			ctx.drawImage(this.wave, ox, oy, this.rows[0].length * T, this.rows.length * T);
		}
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

/** Chamfer distance (px) to the nearest pixel whose mask differs from `want`, for pixels = want. */
export function chamfer(mask: Uint8Array, W: number, H: number, want: number): Float32Array {
	const d = new Float32Array(W * H);
	for (let i = 0; i < W * H; i++) d[i] = mask[i] === want ? 1e9 : 0;
	const B = Math.SQRT2;
	for (let v = 0; v < H; v++)
		for (let u = 0; u < W; u++) {
			const i = v * W + u;
			if (!d[i]) continue;
			let m = d[i];
			if (u > 0) m = Math.min(m, d[i - 1] + 1);
			if (v > 0) {
				m = Math.min(m, d[i - W] + 1);
				if (u > 0) m = Math.min(m, d[i - W - 1] + B);
				if (u < W - 1) m = Math.min(m, d[i - W + 1] + B);
			}
			d[i] = m;
		}
	for (let v = H - 1; v >= 0; v--)
		for (let u = W - 1; u >= 0; u--) {
			const i = v * W + u;
			if (!d[i]) continue;
			let m = d[i];
			if (u < W - 1) m = Math.min(m, d[i + 1] + 1);
			if (v < H - 1) {
				m = Math.min(m, d[i + W] + 1);
				if (u < W - 1) m = Math.min(m, d[i + W + 1] + B);
				if (u > 0) m = Math.min(m, d[i + W - 1] + B);
			}
			d[i] = m;
		}
	return d;
}
