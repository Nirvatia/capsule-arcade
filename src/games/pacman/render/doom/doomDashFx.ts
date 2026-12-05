// The lava ball and spectral echo share their live dash kinematics and tapered wake.
import type { RibbonPoint, Sample, TrailSpec } from '../common/trailRibbon';
import { hash, motes, ribbon, smoothstep } from '../common/trailRibbon';
import { INK, drawEyes, lightGlow } from './hellGhost';
import { inkDroplet } from './doomPhantomFx';

const TAU = Math.PI * 2;
/** The turn into the ball, s before the dash; the return into the body, s after the stop. */
export const MORPH_IN = 0.25;
export const MORPH_OUT = 0.28;
const ROLL_RADIUS = 0.32;
type RGB = readonly [number, number, number];

/** The colours of the ball and its track: the boss's lava, or the echo's violet. */
interface LavaLook {
	readonly ramp: ReadonlyArray<readonly [number, RGB]>;
	readonly glow: RGB;
	readonly core: readonly [string, string, string];
	readonly cracks: readonly [string, string, string];
	readonly seam: RGB;
	readonly embers: ReadonlyArray<readonly [number, RGB]>;
}

// white only at the very head, orange within a tile or two, then a long red and the dark crust
const LAVA: LavaLook = {
	ramp: [
		[0, [255, 250, 212]],
		[0.08, [255, 178, 60]],
		[0.24, [236, 76, 22]],
		[0.65, [146, 26, 16]],
		[1.2, [74, 18, 16]],
		[2.2, [34, 12, 14]]
	],
	glow: [255, 128, 38],
	core: ['#fffce0', '#ffba42', '#e43814'],
	seam: [255, 188, 72],
	cracks: ['rgba(255,112,26,0.78)', 'rgba(255,204,84,0.96)', 'rgba(255,254,226,1)'],
	embers: [
		[0, [255, 246, 189]],
		[0.35, [255, 140, 44]],
		[1, [80, 21, 12]]
	]
};
const ECHO: LavaLook = {
	ramp: [
		[0, [212, 252, 255]],
		[0.1, [148, 222, 255]],
		[0.28, [164, 108, 255]],
		[0.75, [94, 42, 182]],
		[1.4, [42, 18, 94]],
		[2.2, [22, 10, 52]]
	],
	glow: [148, 118, 255],
	core: ['#f0feff', '#84ecff', '#8446f0'],
	seam: [148, 244, 255],
	cracks: ['rgba(166,112,255,0.85)', 'rgba(126,246,255,0.96)', 'rgba(244,254,255,1)'],
	embers: [
		[0, [168, 248, 255]],
		[0.35, [198, 156, 255]],
		[1, [54, 25, 90]]
	]
};

const LAVA_TRACK: TrailSpec = {
	life: 2.7,
	width: 0.22,
	capHead: 0.35,
	capTail: 0.9,
	ageBias: 0.45
};

const rgba = (c: RGB, a: number): string =>
	`rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

function ramp(stops: ReadonlyArray<readonly [number, RGB]>, k: number): RGB {
	if (k <= stops[0][0]) {
		return stops[0][1];
	}
	for (let i = 1; i < stops.length; i += 1) {
		const [k1, c1] = stops[i];
		const [k0, c0] = stops[i - 1];
		if (k <= k1) {
			const f = (k - k0) / (k1 - k0);
			return [
				c0[0] + (c1[0] - c0[0]) * f,
				c0[1] + (c1[1] - c0[1]) * f,
				c0[2] + (c1[2] - c0[2]) * f
			];
		}
	}
	return stops[stops.length - 1][1];
}

/**
 * How far into the ball the body has turned during the telegraph, 0..1: the last `MORPH_IN` s of
 * it, eased. The telegraph's length is read from how fast its progress has run (`elapsed` s for
 * `progress`), so any attack that telegraphs as a dash (the dash, the split) gets it. Pure.
 */
export function telegraphMorph(progress: number, elapsed: number): number {
	if (progress <= 0.05 || elapsed <= 0) {
		return 0;
	}
	const left = (elapsed / progress) * (1 - Math.min(1, progress));
	return 1 - smoothstep(0, MORPH_IN, left);
}

/** The return into the body after the stop, from the turn's amount `from`, `since` s ago. Pure. */
export function stopMorph(from: number, since: number): number {
	return from * (1 - smoothstep(0, MORPH_OUT, since));
}

/** A molten edge: the width wobbles with the place on the floor, not with time. */
const melt = (p: RibbonPoint): number =>
	1 + 0.12 * Math.sin(p.x * 0.29 + p.y * 0.29) + 0.07 * Math.sin(p.x * 0.71 + p.y * 0.53 + 1.3);

/**
 * Fills a ribbon: the outline at ±w, the colour from `color` laid along it as a gradient (the
 * dash is a straight line, so a linear gradient follows it exactly).
 */
function fillRibbon(
	c: CanvasRenderingContext2D,
	pts: readonly RibbonPoint[],
	color: (p: RibbonPoint) => string,
	wk = 1,
	wob?: (p: RibbonPoint) => number
): void {
	if (pts.length < 2) {
		return;
	}
	const a = pts[0];
	const b = pts[pts.length - 1];
	if (Math.hypot(b.x - a.x, b.y - a.y) < 0.5) {
		return;
	}
	const w = (p: RibbonPoint) => p.w * wk * (wob ? wob(p) : 1);
	c.beginPath();
	c.moveTo(a.x + a.nx * w(a), a.y + a.ny * w(a));
	for (const p of pts) {
		c.lineTo(p.x + p.nx * w(p), p.y + p.ny * w(p));
	}
	for (let i = pts.length - 1; i >= 0; i -= 1) {
		const p = pts[i];
		c.lineTo(p.x - p.nx * w(p), p.y - p.ny * w(p));
	}
	c.closePath();
	const g = c.createLinearGradient(a.x, a.y, b.x, b.y);
	const step = Math.max(1, Math.floor(pts.length / 40));
	let last = -1;
	for (let i = 0; i < pts.length; i += step) {
		if (pts[i].u > last) {
			g.addColorStop(pts[i].u, color(pts[i]));
			last = pts[i].u;
		}
	}
	g.addColorStop(1, color(b));
	c.fillStyle = g;
	c.fill();
}

/** The crack net on the ball: points on a sphere, each tied to its two nearest, arcs of 6 steps. */
function crackNet(n: number, seed: number) {
	const pts: Array<[number, number, number]> = [];
	for (let i = 0; i < n; i += 1) {
		const z = 1 - (2 * (i + 0.5)) / n;
		const r = Math.sqrt(1 - z * z);
		const a = i * 2.39996 + hash(i, seed) * 0.9;
		pts.push([Math.cos(a) * r, Math.sin(a) * r, z]);
	}
	const seen = new Set<string>();
	const arcs: Array<Array<[number, number, number]>> = [];
	pts.forEach((p, i) => {
		const near = pts
			.map((q, j) => ({ j, d: (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 }))
			.filter((e) => e.j !== i)
			.sort((a, b) => a.d - b.d)
			.slice(0, 2);
		for (const { j } of near) {
			const key = i < j ? `${i}-${j}` : `${j}-${i}`;
			if (seen.has(key)) {
				continue;
			}
			seen.add(key);
			const q = pts[j];
			const arc: Array<[number, number, number]> = [];
			for (let s = 0; s <= 6; s += 1) {
				const f = s / 6;
				const jag = (hash(i * 31 + j, s) - 0.5) * 0.12 * Math.sin(Math.PI * f);
				const x = p[0] + (q[0] - p[0]) * f + jag;
				const y = p[1] + (q[1] - p[1]) * f - jag;
				const z2 = p[2] + (q[2] - p[2]) * f + jag * 0.5;
				const l = Math.hypot(x, y, z2);
				arc.push([x / l, y / l, z2 / l]);
			}
			arcs.push(arc);
		}
	});
	return { points: pts, arcs };
}
const NET = crackNet(30, 1);

/** Rolls a point of the ball about the ground axis across the heading by `roll` radians. */
function rollPt(
	p: readonly [number, number, number],
	heading: number,
	roll: number
): [number, number, number] {
	const kx = -Math.sin(heading);
	const ky = Math.cos(heading);
	const cs = Math.cos(roll);
	const sn = Math.sin(roll);
	const [x, y, z] = p;
	const kd = kx * x + ky * y;
	return [
		x * cs + ky * z * sn + kx * kd * (1 - cs),
		y * cs - kx * z * sn + ky * kd * (1 - cs),
		z * cs + (kx * y - ky * x) * sn
	];
}

/** The bone (phases 1-2) and the iron (phase 3) of the axle studs, lit. */
const STUD = ['#f1e4cc', '#f1e4cc', '#ffd88a'];

/**
 * One body's dash: where the turn into the ball is, the track it lays, the ball's roll. Call
 * `update` every frame with the body's centre in px, then draw its parts in order: the floor
 * (`drawFloor`, `drawCrouch`), the body or the ball, the air (`drawAir`, `drawSteam`).
 */
export class LavaDash {
	private tracks: Sample[][] = [];
	private teleT0 = -1;
	private dashing = false;
	private stopT = -1;
	private stopFrom = 0;
	private stopX = 0;
	private stopY = 0;
	private wakeX = Number.NaN;
	private wakeY = Number.NaN;
	private wakeTime = -1;
	private rollV = 0;
	private lastX = Number.NaN;
	private lastY = Number.NaN;
	/** 0 the body .. 1 the ball. */
	morph = 0;
	/** 0..1 while crouching (before the turn). */
	crouch = 0;

	/** `tele`: a dash's telegraph is on (its `progress`); `dash`: the dash runs. */
	update(
		x: number,
		y: number,
		tele: boolean,
		dash: boolean,
		progress: number,
		time: number,
		S: number
	): void {
		if (tele) {
			if (this.teleT0 < 0 || this.dashing) {
				this.teleT0 = time;
			}
			this.morph = telegraphMorph(progress, time - this.teleT0);
			this.crouch = progress;
			this.stopT = -1;
		} else if (dash) {
			this.morph = 1;
			this.crouch = 0;
			this.stopT = -1;
		} else {
			if (this.stopT < 0 && (this.dashing || this.teleT0 >= 0)) {
				this.stopT = time;
				this.stopFrom = this.morph;
				this.stopX = x;
				this.stopY = y;
			}
			this.teleT0 = -1;
			this.crouch = 0;
			this.morph = this.stopT >= 0 ? stopMorph(this.stopFrom, time - this.stopT) : 0;
		}
		if (dash && !Number.isNaN(this.lastX) && this.dashing) {
			this.rollV += Math.hypot(x - this.lastX, y - this.lastY) / (S * ROLL_RADIUS);
		}
		if (dash && !this.dashing) {
			this.tracks.push([{ x, y, t: time, emit: 1 }]);
			this.wakeX = x;
			this.wakeY = y;
			this.wakeTime = time;
		} else if (dash && time > this.wakeTime && (x !== this.wakeX || y !== this.wakeY)) {
			this.tracks.at(-1)?.push({ x, y, t: time, emit: 1 });
			this.wakeX = x;
			this.wakeY = y;
			this.wakeTime = time;
		}
		this.dashing = dash;
		this.lastX = x;
		this.lastY = y;
		while (this.tracks.length && time - (this.tracks[0].at(-1)?.t ?? 0) > LAVA_TRACK.life) {
			this.tracks.shift();
		}
	}

	/** The roll, radians (the turn's last moment winds it up a little before it rolls). */
	get roll(): number {
		return this.rollV + this.morph * 0.6;
	}

	/** The lava track on the floor: cooling colours, a soft glow while hot, crust seams. */
	drawFloor(c: CanvasRenderingContext2D, S: number, time: number, echo: boolean): void {
		const look = echo ? ECHO : LAVA;
		const spec = {
			...LAVA_TRACK,
			life: echo ? 1.55 : LAVA_TRACK.life,
			width: LAVA_TRACK.width * S,
			capHead: LAVA_TRACK.capHead * S,
			capTail: LAVA_TRACK.capTail * S
		};
		for (const samples of this.tracks) {
			const lava = ribbon(samples, time, spec);
			if (lava.length < 2) {
				continue;
			}
			c.save();
			const edge = (p: RibbonPoint) => melt(p) * (0.88 + 0.22 * smoothstep(0, 1.1, p.age));
			fillRibbon(
				c,
				lava,
				(p) => (echo ? rgba([22, 8, 52], 0.75 * p.a) : rgba([17, 2, 6], 0.92 * p.a)),
				1.22,
				edge
			);
			fillRibbon(c, lava, (p) => rgba(ramp(look.ramp, p.age), p.a), 1, edge);
			c.globalCompositeOperation = 'lighter';
			fillRibbon(
				c,
				lava,
				(p) => rgba(look.seam, 0.58 * p.a * (1 - smoothstep(0.05, 0.9, p.age))),
				0.52,
				edge
			);
			c.globalCompositeOperation = 'source-over';
			crustSeams(c, lava, S, look);
			c.restore();
		}
	}

	/** Embers thrown off the track and the smoke the cooling lava gives off, flat. */
	drawAir(c: CanvasRenderingContext2D, S: number, time: number, echo: boolean, heading = 0): void {
		const look = echo ? ECHO : LAVA;
		const step = 1 / 60;
		c.save();
		for (const samples of this.tracks) {
			for (const m of motes(samples, time, {
				life: echo ? 0.62 : 0.95,
				per: 1,
				speed: S * 1.6,
				drag: 2.2,
				spread: 0.95,
				seed: 13,
				step,
				every: 2,
				back: S * 0.3,
				across: S * 0.42
			})) {
				inkDroplet(
					c,
					m.x,
					m.y,
					heading + Math.PI + 0.42 * Math.sin(m.x + m.y),
					S * (0.105 - 0.044 * m.k),
					S * 0.036,
					rgba(ramp(look.embers, m.k), 1),
					echo ? '#180832' : INK,
					m.a * 0.85
				);
			}
			for (const m of echo
				? []
				: motes(samples, time, {
						life: 1.6,
						per: 1,
						speed: S * 0.5,
						drag: 1.5,
						spread: 1.4,
						seed: 23,
						step,
						every: 4,
						back: S * 0.35,
						across: S * 0.3
					})) {
				const r = S * (0.1 + 0.2 * m.k);
				const g = c.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
				g.addColorStop(0, `rgba(58,48,46,${(0.22 * m.a).toFixed(3)})`);
				g.addColorStop(1, 'rgba(58,48,46,0)');
				c.fillStyle = g;
				c.fillRect(m.x - r, m.y - r, r * 2, r * 2);
			}
		}
		c.restore();
	}

	/** The crouch: the floor under him glows and cracks as the heat gathers. */
	drawCrouch(
		c: CanvasRenderingContext2D,
		x: number,
		y: number,
		S: number,
		echo: boolean,
		heading = 0,
		time = 0,
		reach = 3
	): void {
		const p = this.crouch;
		if (p <= 0.01) return;
		const look = echo ? ECHO : LAVA;
		const pr = S * (0.28 + 0.16 * p);
		c.save();
		c.globalAlpha *= 1 - this.morph * 0.65;
		c.fillStyle = echo ? 'rgba(24,8,56,0.72)' : 'rgba(20,4,6,0.72)';
		c.beginPath();
		c.ellipse(x, y + S * 0.06, pr, pr * 0.72, 0, 0, TAU);
		c.fill();
		c.lineCap = 'round';
		for (let i = 0; i < 6; i++) {
			const a = (i * TAU) / 6 + hash(i, 5) * 0.4;
			const len = S * (0.18 + 0.22 * p);
			c.beginPath();
			c.moveTo(x, y);
			c.lineTo(x + Math.cos(a + 0.18) * len * 0.55, y + Math.sin(a + 0.18) * len * 0.55);
			c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
			c.strokeStyle = echo ? '#14062c' : INK;
			c.lineWidth = Math.max(1.8, S * 0.062);
			c.stroke();
			c.strokeStyle = rgba(look.seam, 0.9 * p);
			c.lineWidth = Math.max(1, S * 0.026);
			c.stroke();
		}
		c.translate(x, y);
		c.rotate(heading);
		c.globalCompositeOperation = 'lighter';
		c.lineWidth = Math.max(1.4, S * 0.042);
		c.lineJoin = 'round';
		for (let i = 0; i < 3; i++) {
			const flow = (time * 2.6 + i / 3) % 1;
			const span = Math.min(2.4, reach - 0.65);
			if (span <= 0) break;
			const offset = S * (0.55 + flow * span);
			c.strokeStyle = rgba(
				echo ? [138, 244, 255] : [255, 212, 110],
				Math.sin(flow * Math.PI) * (0.45 + 0.45 * p)
			);
			c.beginPath();
			c.moveTo(offset - S * 0.16, -S * 0.2);
			c.lineTo(offset + S * 0.06, 0);
			c.lineTo(offset - S * 0.16, S * 0.2);
			c.stroke();
		}
		c.restore();
	}

	drawBrake(c: CanvasRenderingContext2D, S: number, time: number, heading: number): void {
		if (this.stopT < 0 || this.stopFrom < 0.98) return;
		const u = (time - this.stopT) / 0.65;
		if (u < 0 || u >= 1) return;
		const x = this.stopX;
		const y = this.stopY;
		c.save();
		c.fillStyle = rgba([16, 2, 5], 0.58 * (1 - u));
		c.beginPath();
		c.ellipse(
			x + Math.cos(heading) * S * 0.24,
			y + Math.sin(heading) * S * 0.24,
			S * 0.34,
			S * 0.22,
			heading,
			0,
			TAU
		);
		c.fill();
		const out = 1 - (1 - u) ** 3;
		for (let i = 0; i < 10; i++) {
			const a = heading + (hash(i, 4) - 0.5) * 1.15;
			const d = S * (0.12 + (0.35 + hash(i, 8) * 0.35) * out);
			inkDroplet(
				c,
				x + Math.cos(a) * d,
				y + Math.sin(a) * d,
				a,
				S * 0.13 * (1 - u),
				S * 0.068 * (1 - u),
				i % 3 === 0 ? '#fff6bd' : '#ff7a26',
				INK,
				1 - u
			);
		}
		c.restore();
	}

	/** Roll the plates and incandescent seams over the core of each ball. */
	drawBall(
		c: CanvasRenderingContext2D,
		x: number,
		y: number,
		S: number,
		heading: number,
		phase: number,
		time: number,
		echo: boolean,
		hit: number,
		clip?: Path2D
	): void {
		const m = this.morph;
		if (m <= 0.005) return;
		const look = echo ? ECHO : LAVA;
		const r = S * (echo ? 0.35 : 0.37) * (0.62 + 0.38 * m);
		const hx = Math.cos(heading);
		const hy = Math.sin(heading);
		const roll = this.roll;
		const outline = echo ? '#180832' : '#110206';
		lightGlow(c, x, y, S * 0.88, look.glow.join(','), 0.52 * m);
		lightGlow(
			c,
			x + hx * r * 0.25,
			y + hy * r * 0.25,
			S * 0.52,
			echo ? '120,244,255' : '255,232,138',
			0.4 * m
		);
		c.save();
		if (clip) c.clip(clip);
		if (echo && this.dashing) {
			c.save();
			c.globalCompositeOperation = 'lighter';
			for (let i = 3; i >= 1; i--) {
				const gx = x - hx * S * 0.28 * i;
				const gy = y - hy * S * 0.28 * i;
				c.beginPath();
				c.arc(gx, gy, r * (1 - i * 0.12), 0, TAU);
				c.strokeStyle = rgba([130, 242, 255], 0.34 - i * 0.08);
				c.lineWidth = Math.max(1.2, S * 0.036);
				c.stroke();
				c.fillStyle = rgba([148, 92, 255], (0.34 - i * 0.08) * 0.55);
				c.fill();
			}
			c.restore();
		}
		c.globalAlpha *= smoothstep(0, 0.45, m);
		const base = c.globalAlpha;
		const core = c.createRadialGradient(x + hx * r * 0.22, y + hy * r * 0.22, r * 0.06, x, y, r);
		core.addColorStop(0, look.core[0]);
		core.addColorStop(0.52, look.core[1]);
		core.addColorStop(1, look.core[2]);
		c.fillStyle = core;
		c.beginPath();
		c.arc(x, y, r, 0, TAU);
		c.fill();

		c.save();
		c.beginPath();
		c.arc(x, y, r * 0.96, 0, TAU);
		c.clip();
		if (echo) {
			const veil = c.createRadialGradient(x, y, r * 0.18, x, y, r);
			veil.addColorStop(0, 'rgba(20,8,48,0.22)');
			veil.addColorStop(0.55, 'rgba(64,28,142,0.58)');
			veil.addColorStop(1, 'rgba(24,10,64,0.82)');
			c.fillStyle = veil;
			c.fillRect(x - r, y - r, r * 2, r * 2);
		} else {
			drawBasalt(c, x, y, S, r, heading, roll);
		}
		drawSphereSeams(c, x, y, S, r, heading, roll, look, echo);
		if (echo) {
			c.fillStyle = 'rgba(180,252,255,0.26)';
			for (let i = 0; i < 3; i++) {
				const lineY = y - r + ((time * 90 + i * r * 0.72) % (2 * r));
				c.fillRect(x - r, lineY, 2 * r, Math.max(1.2, S * 0.032));
			}
		}
		// from phase 2 an iron hoop runs round the ball along its roll, its rivets rolling on it
		if (phase >= 2 && !echo) {
			c.save();
			c.translate(x, y);
			c.rotate(heading);
			const hw = r * 0.19;
			const ig = c.createLinearGradient(0, -hw, 0, hw);
			ig.addColorStop(0, '#c0b2b8');
			ig.addColorStop(1, '#2e262c');
			c.fillStyle = ig;
			c.fillRect(-r, -hw, r * 2, hw * 2);
			c.strokeStyle = INK;
			c.lineWidth = Math.max(1, S * 0.03);
			c.strokeRect(-r * 1.2, -hw, r * 2.4, hw * 2);
			for (let k = 0; k < 6; k += 1) {
				const a = roll + (k / 6) * TAU;
				const z = Math.cos(a);
				if (z <= 0.05) {
					continue;
				}
				c.globalAlpha = base * smoothstep(0.05, 0.4, z);
				c.fillStyle = INK;
				c.beginPath();
				c.arc(Math.sin(a) * r, 0, S * 0.03, 0, TAU);
				c.fill();
			}
			c.restore();
			c.globalAlpha = base;
		}
		if (hit > 0) {
			c.fillStyle = rgba([255, 255, 255], 0.85 * hit);
			c.fillRect(x - r, y - r, 2 * r, 2 * r);
		}
		c.strokeStyle = echo ? 'rgba(176,252,255,0.92)' : 'rgba(255,224,122,0.88)';
		c.lineWidth = Math.max(1.6, S * 0.052);
		c.beginPath();
		c.arc(x, y, r * 0.9, 0, TAU);
		c.stroke();
		c.restore();
		c.strokeStyle = outline;
		c.lineWidth = Math.max(2, S * 0.062);
		c.beginPath();
		c.arc(x, y, r, 0, TAU);
		c.stroke();

		drawBallHorns(c, x, y, S, r, heading, phase, echo, outline);
		if (this.dashing) {
			c.save();
			c.globalCompositeOperation = 'lighter';
			c.strokeStyle = echo ? 'rgba(148,248,255,0.82)' : 'rgba(255,226,134,0.82)';
			c.lineWidth = Math.max(1.5, S * 0.044);
			c.lineCap = 'round';
			c.beginPath();
			c.arc(
				x - hx * r * 0.06,
				y - hy * r * 0.06,
				Math.min(S * 0.445, r * 1.16),
				heading - 0.85,
				heading + 0.85
			);
			c.stroke();
			c.restore();
		}
		drawEyes(
			c,
			x + hx * r * 0.2,
			y + hy * r * 0.2 - r * 0.02,
			r * 0.82,
			heading,
			{ sclera: echo ? '#e6feff' : '#fffce8', glow: echo ? '110,242,255' : '255,176,56' },
			0.92,
			false,
			time
		);
		c.restore();
	}

	/** Steam the spent body pants out after the stop, spreading flat round him and thinning. */
	drawSteam(c: CanvasRenderingContext2D, S: number, time: number, recover: number): void {
		if (this.stopT < 0 || this.stopFrom < 0.98) {
			return;
		}
		const since = time - this.stopT;
		c.save();
		const N = 16;
		for (let i = 0; i < N; i += 1) {
			const born = (i / N) * recover * 0.9;
			const age = since - born;
			const life = 0.9 + 0.3 * hash(i, 2);
			if (age < 0 || age > life) {
				continue;
			}
			const k = age / life;
			const ang = hash(i, 1) * TAU;
			const d = S * (0.18 + 0.28 * Math.sqrt(k));
			const px = this.stopX + Math.cos(ang) * d + S * 0.12 * k;
			const py = this.stopY + Math.sin(ang) * d - S * 0.06 * k;
			const r = S * (0.08 + 0.16 * k);
			const a = smoothstep(0, 0.15, k) * (1 - smoothstep(0.4, 1, k)) * 0.5;
			const g = c.createRadialGradient(px, py, 0, px, py, r);
			g.addColorStop(0, `rgba(236,226,216,${a.toFixed(3)})`);
			g.addColorStop(1, 'rgba(236,226,216,0)');
			c.fillStyle = g;
			c.fillRect(px - r, py - r, r * 2, r * 2);
		}
		c.restore();
	}
}

/**
 * Seams in the setting crust: an irregular net of plates (never even strokes: hatching is the
 * language of the boss's warnings). Knots sit at seeded places on the floor, two across the
 * track per step along it, tied to their neighbours and now and then to the rim. They glow
 * while the crust is young, then go dark; their reach follows the track's width.
 */
function crustSeams(
	c: CanvasRenderingContext2D,
	pts: readonly RibbonPoint[],
	S: number,
	look: LavaLook
): void {
	if (pts.length < 3) {
		return;
	}
	const n0 = pts[0];
	const along = (p: { x: number; y: number }) => -n0.ny * p.x + n0.nx * p.y;
	const sv = pts.map(along);
	const lo = Math.min(...sv);
	const hi = Math.max(...sv);
	const at = (s: number) => {
		for (let i = 1; i < pts.length; i += 1) {
			const a = sv[i - 1];
			const b = sv[i];
			if ((s - a) * (s - b) > 0) {
				continue;
			}
			const f = b === a ? 0 : (s - a) / (b - a);
			const p = pts[i - 1];
			const q = pts[i];
			const m = (u: number, v: number) => u + (v - u) * f;
			return {
				x: m(p.x, q.x),
				y: m(p.y, q.y),
				w: m(p.w, q.w),
				a: m(p.a, q.a),
				age: m(p.age, q.age),
				nx: q.nx,
				ny: q.ny
			};
		}
		return null;
	};
	const gap = S * 0.26;
	const knot = (k: number, j: number) => {
		const s = (k + 0.5 + (hash(k * 2 + j, 1) - 0.5) * 0.8) * gap;
		const t = at(s);
		if (!t) {
			return null;
		}
		const off = (j ? 1 : -1) * (0.15 + 0.4 * hash(k * 2 + j, 2));
		return { ...t, x: t.x + t.nx * off * t.w, y: t.y + t.ny * off * t.w, off };
	};
	c.save();
	c.lineCap = 'round';
	type Knot = NonNullable<ReturnType<typeof knot>>;
	const seam = (p: Knot, qx: number, qy: number, qa: number, qage: number) => {
		const age = (p.age + qage) / 2;
		const a = Math.min(p.a, qa) * smoothstep(0.35, 0.8, age);
		if (a < 0.02) {
			return;
		}
		const glow = 1 - smoothstep(0.7, 1.7, age);
		const col: RGB =
			glow > 0.02
				? ramp(
						[
							[0, look.seam],
							[1, [26, 8, 8]]
						],
						1 - glow
					)
				: [20, 8, 8];
		c.strokeStyle = rgba(col, a * (0.55 + 0.45 * glow));
		c.lineWidth = Math.max(0.7, S * (0.018 + 0.012 * glow));
		c.beginPath();
		c.moveTo(p.x, p.y);
		c.lineTo(qx, qy);
		c.stroke();
	};
	for (let k = Math.floor(lo / gap) - 1; k <= Math.ceil(hi / gap); k += 1) {
		const A = knot(k, 0);
		const B = knot(k, 1);
		const A2 = knot(k + 1, 0);
		const B2 = knot(k + 1, 1);
		if (A && B) {
			seam(A, B.x, B.y, B.a, B.age);
		}
		if (A && A2 && hash(k, 3) < 0.65) {
			seam(A, A2.x, A2.y, A2.a, A2.age);
		}
		if (B && B2 && hash(k, 4) < 0.65) {
			seam(B, B2.x, B2.y, B2.a, B2.age);
		}
		if (A && B2 && hash(k, 5) < 0.3) {
			seam(A, B2.x, B2.y, B2.a, B2.age);
		}
		for (const [P, j] of [
			[A, 0],
			[B, 1]
		] as const) {
			if (!P || hash(k * 2 + j, 6) > 0.5) {
				continue;
			}
			const sgn = P.off < 0 ? -1 : 1;
			seam(P, P.x + P.nx * sgn * P.w * 0.55, P.y + P.ny * sgn * P.w * 0.55, P.a, P.age);
		}
	}
	c.restore();
}

function drawBasalt(
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	S: number,
	r: number,
	heading: number,
	roll: number
): void {
	c.strokeStyle = '#120206';
	c.lineWidth = Math.max(1.1, S * 0.028);
	for (const [i, point] of NET.points.entries()) {
		const [u, v, z] = rollPt(point, heading, roll);
		if (z <= 0.16) continue;
		const radius = r * (0.23 + 0.07 * hash(i, 4)) * Math.sqrt(z);
		const px = x + u * r * 0.92;
		const py = y + v * r * 0.92;
		const rotation = hash(i, 8) * TAU + roll * 0.25;
		const cos = Math.cos(rotation);
		const sin = Math.sin(rotation);
		c.beginPath();
		for (let j = 0; j < 6; j++) {
			const a = (j * TAU) / 6;
			const size = radius * (0.82 + 0.26 * hash(i * 7 + j, 2));
			const lx = Math.cos(a) * size;
			const ly = Math.sin(a) * size * Math.max(0.55, z);
			const wx = px + lx * cos - ly * sin;
			const wy = py + lx * sin + ly * cos;
			if (j === 0) c.moveTo(wx, wy);
			else c.lineTo(wx, wy);
		}
		c.closePath();
		c.fillStyle = z > 0.62 ? '#6b2414' : '#380e0a';
		c.fill();
		c.stroke();
	}
}

function drawSphereSeams(
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	S: number,
	r: number,
	heading: number,
	roll: number,
	look: LavaLook,
	echo: boolean
): void {
	const edge = new Path2D();
	const face = new Path2D();
	for (const arc of NET.arcs) {
		let p = rollPt(arc[0], heading, roll);
		for (let i = 1; i < arc.length; i++) {
			const q = rollPt(arc[i], heading, roll);
			const z = (p[2] + q[2]) / 2;
			if (z > 0.025) {
				const path = z > 0.28 ? face : edge;
				path.moveTo(x + p[0] * r, y + p[1] * r);
				path.lineTo(x + q[0] * r, y + q[1] * r);
			}
			p = q;
		}
	}
	const widths = echo ? [0.095, 0.042, 0.018] : [0.115, 0.052, 0.022];
	const alpha = c.globalAlpha;
	c.lineCap = 'round';
	for (const [i, color] of look.cracks.entries()) {
		c.strokeStyle = color;
		c.lineWidth = Math.max(0.85, S * widths[i]);
		c.globalAlpha = alpha * 0.38;
		c.stroke(edge);
		c.globalAlpha = alpha;
		c.stroke(face);
	}
}

function drawBallHorns(
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	S: number,
	r: number,
	heading: number,
	phase: number,
	echo: boolean,
	outline: string
): void {
	const hx = Math.cos(heading);
	const hy = Math.sin(heading);
	const index = Math.min(3, Math.max(1, phase)) - 1;
	const len = Math.min(Math.max(S * 0.05, S * 0.455 - r * 0.88), S * [0.095, 0.11, 0.135][index]);
	const hw = S * (phase >= 3 ? 0.06 : 0.05);
	for (const side of [-1, 1]) {
		const nx = -hy * side;
		const ny = hx * side;
		const bx = x + nx * r * 0.86;
		const by = y + ny * r * 0.86;
		c.beginPath();
		c.moveTo(bx - hx * hw, by - hy * hw);
		c.quadraticCurveTo(
			bx + nx * len * 0.58 + hx * hw * 0.25,
			by + ny * len * 0.58 + hy * hw * 0.25,
			bx + nx * len - hx * len * 0.82,
			by + ny * len - hy * len * 0.82
		);
		c.quadraticCurveTo(
			bx + nx * len * 0.36 - hx * hw * 0.62,
			by + ny * len * 0.36 - hy * hw * 0.62,
			bx + hx * hw,
			by + hy * hw
		);
		c.closePath();
		c.fillStyle = echo ? '#d4f6ff' : STUD[index];
		c.fill();
		c.lineWidth = Math.max(1.2, S * 0.032);
		c.strokeStyle = outline;
		c.stroke();
	}
}
