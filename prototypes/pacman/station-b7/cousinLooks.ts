// Cousins of the stepper for the lacquer-and-lime station (the owner, 2026-11-29: the stepper beats
// every other candidate, and now we know why: its body is its colour, nothing on the floor round
// it, a real cartoon face, and it is alive because it walks on the floor). Built from the stepper's
// own toolkit (`render/station/stepper`: the cel bands, the ink, the eyes, the mouths, the kinds'
// crests, the maniac's face) so they share its manner and its states; what differs is the body and
// how it moves:
//   hopper       a round body on two frog legs, moving by hops: squashed as it lands, stretched in
//                the air, its shadow shrinking as it rises;
//   caterpillar  a head with the face and two segments behind it that follow its path exactly
//                (they bend round a corner), little feet rippling under them;
//   strider      a round body on two long bird legs, knees bending back, a long stride, the body
//                bobbing with each step.
// Drawn at 0.9 of a tile like the stepper.
import type { GhostKind } from '../../../src/games/pacman/logic/actors/GhostModel';
import {
	bodyShape,
	cel,
	crest,
	disc,
	drawStepperEyes,
	ell,
	eyeCalm,
	INK,
	lerpRGB,
	mouthCalm,
	mouthScared,
	palette,
	rgba,
	smooth,
	SOUL,
	sweat,
	GOLD,
	type Pal,
	type StepperOpts
} from '../../../src/games/pacman/render/station/stepper';
import { drawManicFace } from '../../../src/games/pacman/render/station/stepperRage';

export type CousinLook = 'hopper' | 'caterpillar' | 'strider';
export type CousinState = 'hunt' | 'tell' | 'rage' | 'fright' | 'eyes' | 'mimic';
export interface CousinOpts {
	readonly lookX: number;
	readonly lookY: number;
	readonly faceX: number;
	readonly faceY: number;
	readonly time: number;
	readonly step: number;
	readonly reveal?: number;
	readonly fold?: number;
	readonly white?: boolean;
	/** Past points relative to (x, y), px, newest first (the caterpillar's body follows them). */
	readonly trail?: ReadonlyArray<{ x: number; y: number }>;
}

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIZE = 0.9;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

interface Mood {
	p: Pal;
	kindPal: Pal;
	heat: number;
	tell: number;
	fright: number;
	o: StepperOpts;
}

function moodOf(kind: GhostKind, st: CousinState, o: CousinOpts): Mood {
	const reveal = clamp(o.reveal ?? 1, 0, 1);
	const heat = st === 'rage' ? reveal : 0;
	const tell = st === 'tell' ? 1 : st === 'rage' ? clamp(1 - reveal * 2.2, 0, 1) : 0;
	const fright = st === 'fright' ? 1 : 0;
	const so: StepperOpts = { ...o, heat, tell, fright, white: st === 'fright' && !!o.white };
	return { p: palette(kind, heat, fright, so.white), kindPal: palette(kind, 0.12 * heat, fright, so.white), heat, tell, fright, o: so };
}

/** The floor's contact shadow (`k` shrinks it as the body rises) and the glow of its colour. */
function ground(c: Ctx, m: Mood, k = 1): void {
	const sh = c.createRadialGradient(0.02, 0.29, 0.02, 0.02, 0.29, 0.42 * k);
	sh.addColorStop(0, `rgba(0, 0, 0, ${0.42 * k})`);
	sh.addColorStop(1, 'rgba(0, 0, 0, 0)');
	c.save();
	c.translate(0, 0.29);
	c.scale(1, 0.3);
	c.translate(0, -0.29);
	c.fillStyle = sh;
	c.beginPath();
	c.arc(0.02, 0.29, 0.42, 0, TAU);
	c.fill();
	c.restore();
	const halo = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.52);
	const rgb = lerpRGB(m.p.glow, GOLD, m.tell);
	halo.addColorStop(0, rgba(rgb, 0.18 + 0.08 * m.tell));
	halo.addColorStop(1, rgba(rgb, 0));
	c.fillStyle = halo;
	c.beginPath();
	c.arc(0, 0, 0.52, 0, TAU);
	c.fill();
}

/** The gel's inside light and gloss over a body shape (as the stepper's). */
function gel(c: Ctx, shape: (c: Ctx, ox: number, oy: number, k: number) => void, m: Mood, px: number): void {
	c.save();
	c.beginPath();
	shape(c, 0, 0, 1);
	c.clip();
	const heart = c.createRadialGradient(0.01, 0.03, 0.01, 0.01, 0.03, 0.32);
	heart.addColorStop(0, rgba(m.p.rim, 0.28 * (1 - m.heat)));
	heart.addColorStop(1, rgba(m.p.glow, 0));
	c.globalCompositeOperation = 'lighter';
	c.fillStyle = heart;
	c.fillRect(-0.4, -0.4, 0.8, 0.8);
	c.globalCompositeOperation = 'source-over';
	const gloss = 1 - 0.85 * m.heat;
	c.beginPath();
	c.arc(-0.02, -0.02, 0.24, Math.PI * 1.08, Math.PI * 1.38);
	c.strokeStyle = `rgba(255, 255, 255, ${0.62 * gloss})`;
	c.lineWidth = Math.max(px * 2.2, 0.034);
	c.lineCap = 'round';
	c.stroke();
	disc(c, -0.18, -0.075, 0.017, `rgba(255, 255, 255, ${0.7 * gloss})`);
	c.restore();
}

/** The stepper's face at (fx, fy), eyes `er` wide, `gap` apart. */
function face(c: Ctx, kind: GhostKind, m: Mood, fx: number, fy: number, er: number, gap: number, px: number, open: number): void {
	const calm = 1 - smooth(0.2, 0.48, m.heat);
	const fury = smooth(0.46, 0.74, m.heat);
	const t = m.o.time;
	for (const side of [-1, 1])
		eyeCalm(c, m.p, kind, fx + side * gap, fy - 0.025, er + 0.012 * m.fright, side, m.o, px, calm, { gold: m.tell, scared: m.fright });
	mouthCalm(c, m.p, kind, fx, fy + er * 1.43, px, calm * (1 - m.fright));
	mouthScared(c, fx, fy + er * 1.48, px, calm * m.fright, t);
	sweat(c, fx + 0.25, fy - 0.19 + ((t * 1.1) % 1) * 0.14, px, m.fright * (1 - ((t * 1.1) % 1) * 0.7));
	drawManicFace(c, { x: fx, y: fy, alpha: fury, open, px, faceX: m.o.faceX, faceY: m.o.faceY });
}

// ---------------------------------------------------------------------------------- the hopper
function drawHopper(c: Ctx, kind: GhostKind, m: Mood, px: number): void {
	const o = m.o;
	const soul = SOUL[kind];
	const dx = o.lookX || o.lookY ? o.lookX : 0;
	// a hop every two strides; the angry go far, the dozy barely leave the floor
	const ph = o.step * soul.speed * 0.5 * (1 + 0.6 * m.heat + 0.8 * m.fright);
	const u = (((ph / Math.PI) % 1) + 1) % 1;
	const air = Math.sin(Math.PI * u);
	const high = (kind === 'CLYDE' ? 0.05 : kind === 'BLINKY' ? 0.09 : 0.07) * air;
	const land = Math.pow(1 - air, 6);
	ground(c, m, 1 - 0.45 * air);
	const sy = 1 + 0.1 * air - 0.2 * land - 0.05 * m.tell;
	const sx = 1 - 0.05 * air + 0.16 * land;
	const open = (0.5 + 0.5 * Math.sin(o.time * 8)) * m.heat;
	c.save();
	c.translate(dx * 0.03, -high);
	// the legs: folded at the sides on the ground, thrown out behind in the air
	for (const side of [-1, 1]) {
		const ext = air;
		const kx = side * (0.27 - 0.03 * ext) - dx * 0.06 * ext;
		const ky = 0.12 + 0.06 * ext;
		cel(c, ell(kx, ky, 0.1, 0.07, side * (0.5 + 0.5 * ext)), m.kindPal, px, { ink: 0.03, sh: 0.022, lightK: 0.58, lightOff: 0.016 });
		cel(c, ell(kx + side * 0.03 - dx * 0.08 * ext, 0.23 + 0.1 * ext, 0.1, 0.05, 0), m.kindPal, px, { ink: 0.03, sh: 0.02, lightK: 0.58, lightOff: 0.014 });
	}
	c.save();
	c.scale(sx, sy);
	crest(c, m.kindPal, kind, o, 0, -0.275, dx * 0.08 * (1 + air), px);
	const body = bodyShape(1.02, 0.95);
	cel(c, body, m.p, px, { ink: 0.042, sh: 0.062, lightK: 0.66, lightOff: 0.058 });
	gel(c, body, m, px);
	face(c, kind, m, dx * 0.09, -0.02 + 0.045 * m.heat, 0.105, 0.145, px, open);
	c.restore();
	c.restore();
}

// ----------------------------------------------------------------------------- the caterpillar
/** The point `d` (tiles) back along the trail (in tiles), or straight behind it. */
function back(tr: ReadonlyArray<{ x: number; y: number }>, d: number, dx: number, dy: number): [number, number] {
	let left = d;
	let px = 0;
	let py = 0;
	for (const q of tr) {
		const l = Math.hypot(q.x - px, q.y - py);
		if (l >= left && l > 0) return [px + ((q.x - px) * left) / l, py + ((q.y - py) * left) / l];
		left -= l;
		px = q.x;
		py = q.y;
	}
	return [px - dx * left, py - dy * left];
}

function drawCaterpillar(c: Ctx, kind: GhostKind, m: Mood, px: number, S: number, trail: ReadonlyArray<{ x: number; y: number }>): void {
	const o = m.o;
	const soul = SOUL[kind];
	const dx = o.lookX || o.lookY ? o.lookX : 0;
	const dy = o.lookX || o.lookY ? o.lookY : 1;
	const ph = o.step * soul.speed * (1 + 0.75 * m.heat + 0.9 * m.fright);
	const tr = trail.map((q) => ({ x: q.x / S, y: q.y / S }));
	const segs = [
		{ d: 0.21, r: 0.15 },
		{ d: 0.36, r: 0.11 }
	].map((s, i) => {
		const [x, y] = back(tr, s.d, dx, dy);
		const bob = Math.max(0, Math.sin(ph - (i + 1) * 1.2)) * 0.03;
		return { x: x * 0.95, y: y * 0.62 + 0.13 - bob, r: s.r, i };
	});
	ground(c, m, 0.9);
	// the segments behind (far first), each on two little feet that ripple
	const order = [...segs].sort((a, b) => a.y - b.y);
	const paintSeg = (s: (typeof segs)[number]) => {
		for (const side of [-1, 1]) {
			const lift = Math.max(0, Math.sin(ph - (s.i + 1) * 1.2 + (side > 0 ? Math.PI : 0)));
			cel(c, ell(s.x + side * s.r * 0.6, s.y + s.r * 0.85 - lift * 0.035, 0.045, 0.032), m.kindPal, px, { ink: 0.024, sh: 0.012, lightK: 0.55, lightOff: 0.01 });
		}
		cel(c, ell(s.x, s.y, s.r, s.r * 0.88), m.kindPal, px, { ink: 0.034, sh: 0.034, lightK: 0.62, lightOff: 0.03 });
		disc(c, s.x - s.r * 0.35, s.y - s.r * 0.4, s.r * 0.14, 'rgba(255, 255, 255, 0.6)');
	};
	const behind = order.filter((s) => s.y <= 0.13 || dy > 0);
	const front = order.filter((s) => !behind.includes(s));
	for (const s of behind) paintSeg(s);
	// the head: the face, its feet under it, the crest
	const hb = Math.max(0, Math.sin(ph)) * 0.03;
	const open = (0.5 + 0.5 * Math.sin(o.time * 8)) * m.heat;
	for (const side of [-1, 1]) {
		const lift = Math.max(0, Math.sin(ph + (side > 0 ? Math.PI : 0)));
		cel(c, ell(side * 0.13, 0.25 - lift * 0.04, 0.07, 0.05), m.kindPal, px, { ink: 0.026, sh: 0.016, lightK: 0.55, lightOff: 0.012 });
	}
	c.save();
	c.translate(dx * 0.04, -hb);
	c.scale(0.83, 0.83);
	crest(c, m.kindPal, kind, o, 0, -0.275, dx * 0.08, px);
	const body = bodyShape(1, 0.98);
	cel(c, body, m.p, px, { ink: 0.046, sh: 0.062, lightK: 0.66, lightOff: 0.058 });
	gel(c, body, m, px);
	face(c, kind, m, dx * 0.09, -0.02 + 0.045 * m.heat, 0.11, 0.15, px, open);
	c.restore();
	for (const s of front) paintSeg(s);
}

// --------------------------------------------------------------------------------- the strider
function drawStrider(c: Ctx, kind: GhostKind, m: Mood, px: number): void {
	const o = m.o;
	const soul = SOUL[kind];
	const dx = o.lookX || o.lookY ? o.lookX : 0;
	const dy = o.lookX || o.lookY ? o.lookY : 1;
	const ph = o.step * soul.speed * 0.8 * (1 + 0.75 * m.heat + 0.9 * m.fright);
	const bob = Math.abs(Math.cos(ph)) * 0.035;
	const hipY = -0.02 - bob;
	ground(c, m, 0.85);
	const feet = [-1, 1].map((side) => {
		const sw = Math.sin(ph + (side > 0 ? Math.PI : 0));
		const lift = Math.max(0, sw);
		const u = 0.14 * sw;
		return { side, x: dx * u + side * 0.1 * (dy !== 0 ? 1 : 0.6), y: 0.3 + dy * u * 0.4 - lift * 0.07, lift };
	});
	const leg = (f: (typeof feet)[number]) => {
		const hx = f.side * 0.08;
		const hy = hipY + 0.12;
		// the knee bends back from the way, like a bird's
		const kx = (hx + f.x) / 2 - dx * 0.07 + f.side * 0.03;
		const ky = (hy + f.y) / 2 - 0.02 - dy * 0.04;
		c.beginPath();
		c.moveTo(hx, hy);
		c.lineTo(kx, ky);
		c.lineTo(f.x, f.y);
		c.lineCap = 'round';
		c.lineJoin = 'round';
		c.strokeStyle = INK;
		c.lineWidth = Math.max(px * 3.4, 0.062);
		c.stroke();
		c.strokeStyle = m.kindPal.base;
		c.lineWidth = Math.max(px * 1.8, 0.032);
		c.stroke();
		cel(c, ell(f.x + dx * 0.03, f.y + 0.01, 0.075, 0.04), m.kindPal, px, { ink: 0.026, sh: 0.016, lightK: 0.55, lightOff: 0.012 });
	};
	const far = feet.filter((f) => f.y < 0.3);
	for (const f of far) leg(f);
	const open = (0.5 + 0.5 * Math.sin(o.time * 8)) * m.heat;
	c.save();
	c.translate(dx * 0.03, hipY - 0.09);
	c.scale(0.8, 0.8);
	crest(c, m.kindPal, kind, o, 0, -0.275, dx * 0.08 * (1 + bob * 10), px);
	const body = bodyShape(1, 1);
	cel(c, body, m.p, px, { ink: 0.048, sh: 0.062, lightK: 0.66, lightOff: 0.058 });
	gel(c, body, m, px);
	face(c, kind, m, dx * 0.09, -0.02 + 0.045 * m.heat, 0.115, 0.15, px, open);
	c.restore();
	for (const f of feet) if (!far.includes(f)) leg(f);
}

export function drawCousin(c: Ctx, x: number, y: number, tile: number, kind: GhostKind, st: CousinState, look: CousinLook, o: CousinOpts): void {
	const S = tile * SIZE;
	if (st === 'eyes') {
		drawStepperEyes(c, x, y, S, o);
		return;
	}
	const fold = st === 'mimic' ? clamp(o.fold ?? 0, 0, 1) : 0;
	const m = moodOf(kind, st === 'mimic' ? 'hunt' : st, o);
	c.save();
	c.translate(x, y + fold * tile * 0.06);
	c.globalAlpha *= 1 - smooth(0.6, 0.97, fold);
	c.scale(S * (1 - 0.6 * fold), S * (1 - 0.6 * fold));
	const px = 1 / S;
	if (look === 'hopper') drawHopper(c, kind, m, px);
	else if (look === 'caterpillar') drawCaterpillar(c, kind, m, px, S, o.trail ?? []);
	else drawStrider(c, kind, m, px);
	c.restore();
}
