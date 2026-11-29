// Cousins of the stepper for the lacquer-and-lime station (the owner, 2026-11-29: the stepper beats
// every other candidate, and we know why: its body is its colour, nothing on the floor round it, a
// real cartoon face, alive because it walks). Built from the stepper's own toolkit
// (`render/station/stepper`) so they share its manner and its states. Round 2 (the owner: the
// hopper is nearly the stepper, the strider clumsy, the caterpillar small but promising): bodies
// that follow the head along the rails, so a corner bends them and the rails stop being a problem:
//   caterpillar  a stepper-sized head (no feet) and three segments following its path on rippling
//                feet; the body talks: it rears up like a cobra in the tell, bunches up like an
//                accordion and shakes in the fright, its segments swell and pound in the rage,
//                stretch out as it runs; each kind's segments its own (BLINKY spines, PINKY
//                stripes and a bulb on the tail, INKY a little lamp on each, CLYDE fat and
//                dragging);
//   centipede    the same body with as many segments as the infection gives (here by kind:
//                BLINKY 1, PINKY 2, INKY 3, CLYDE 4, to see the lengths);
//   brood        a stepper with two little ones following in file; they copy her a moment late,
//                scatter in the fright and gather again;
//   diver        a head swimming through the floor: its body arches out of the floor and back in
//                behind it like a dolphin's, a ripple where it goes under; in the ambush it sinks.
import type { GhostKind } from '../../../src/games/pacman/logic/actors/GhostModel';
import {
	bodyShape,
	cel,
	crest,
	disc,
	drawStepper,
	drawStepperEyes,
	ell,
	eyeCalm,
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

export type CousinLook = 'caterpillar' | 'centipede' | 'brood' | 'diver';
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
const INK_LINE = '#1b0f15';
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
	// the rage in the hive's palette (the owner: the red reads on the lime but is not the
	// infection's): the hive takes the body, acid lime; the kind's parts keep the kind's colour
	const calmPal = palette(kind, 0, fright, so.white);
	return { p: heat > 0 ? limePal(calmPal, heat) : calmPal, kindPal: calmPal, heat, tell, fright, o: so };
}

// brighter and yellower than the sick light on the floor, so it stands out of it by its value
const LIME_PAL = { shade: [86, 150, 24], base: [196, 242, 66], light: [244, 255, 176], rim: [250, 255, 210], glow: [214, 250, 120] } as const;
const rgbIn = (css: string): [number, number, number] => {
	const m = css.match(/[\d.]+/g) ?? ['0', '0', '0'];
	return [Number(m[0]), Number(m[1]), Number(m[2])];
};
function limePal(from: Pal, k: number): Pal {
	const h = smooth(0, 1, k);
	const mix = (a: readonly number[], b: readonly number[]) => lerpRGB(a as [number, number, number], b as [number, number, number], h);
	return {
		shade: rgba(mix(rgbIn(from.shade), LIME_PAL.shade), 1),
		base: rgba(mix(rgbIn(from.base), LIME_PAL.base), 1),
		light: rgba(mix(rgbIn(from.light), LIME_PAL.light), 1),
		rim: mix(from.rim, LIME_PAL.rim),
		edge: mix(from.edge, LIME_PAL.light),
		glow: mix(from.glow, LIME_PAL.glow)
	};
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
	// its glow; in the rage a dark aura instead, parting it from the lit floor
	const halo = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.52);
	const rgb = m.heat > 0 ? ([0, 0, 0] as const) : lerpRGB(m.p.glow, GOLD, m.tell);
	halo.addColorStop(0, rgba(rgb, m.heat > 0 ? 0.5 * m.heat : 0.18 + 0.08 * m.tell));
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

/** The point `d` back along the trail (both in the same units), or straight behind it. */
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

/** How fast it goes, 0..1, from the trail (in S units). */
function speedOf(tr: ReadonlyArray<{ x: number; y: number }>): number {
	if (!tr.length) return 0;
	return clamp(Math.hypot(tr[0].x, tr[0].y) / 0.16, 0, 1);
}

/** The head without feet: the crest, the gel body, the face (stepper-sized at `k` 1). */
function head(c: Ctx, kind: GhostKind, m: Mood, px: number, k: number, lift: number): void {
	const o = m.o;
	const dx = o.lookX || o.lookY ? o.lookX : 0;
	const open = (0.5 + 0.5 * Math.sin(o.time * 8)) * m.heat;
	c.save();
	c.translate(dx * 0.03, -lift);
	c.scale(k, k);
	crest(c, m.kindPal, kind, o, 0, -0.275, dx * 0.08, px / k);
	const body = bodyShape(1.02 + 0.05 * m.heat, 0.98 - 0.05 * m.heat);
	cel(c, body, m.p, px / k, { ink: 0.044, sh: 0.062, lightK: 0.66, lightOff: 0.058 });
	gel(c, body, m, px / k);
	face(c, kind, m, dx * 0.09, -0.02 + 0.045 * m.heat, 0.105, 0.145, px / k, open);
	c.restore();
}

interface Seg {
	x: number;
	y: number;
	r: number;
	i: number;
	tail: boolean;
	lift: number;
}

/** One segment of the body on its two feet, its kind's mark on it. */
function segment(c: Ctx, kind: GhostKind, m: Mood, s: Seg, ph: number, px: number): void {
	const t = m.o.time;
	for (const side of [-1, 1]) {
		const f = Math.max(0, Math.sin(ph - (s.i + 1) * 1.1 + (side > 0 ? Math.PI : 0)));
		cel(c, ell(s.x + side * s.r * 0.62, s.y + s.r * 0.82 - f * 0.04, 0.05, 0.035), m.kindPal, px, { ink: 0.024, sh: 0.012, lightK: 0.55, lightOff: 0.01 });
	}
	const y = s.y - s.lift;
	if (kind === 'BLINKY')
		cel(
			c,
			(cc, ox, oy, kk) => {
				cc.save();
				cc.translate(ox, oy);
				cc.scale(kk, kk);
				cc.moveTo(s.x - s.r * 0.45, y - s.r * 0.6);
				cc.lineTo(s.x + s.r * 0.05, y - s.r * 1.45);
				cc.lineTo(s.x + s.r * 0.45, y - s.r * 0.6);
				cc.closePath();
				cc.restore();
			},
			m.kindPal,
			px,
			{ ink: 0.024, sh: 0.016, lightK: 0.55, lightOff: 0.012 }
		);
	cel(c, ell(s.x, y, s.r, s.r * 0.9), m.p, px, { ink: 0.036, sh: s.r * 0.22, lightK: 0.62, lightOff: s.r * 0.18 });
	if (m.heat > 0.05) {
		// the hive's black lacquer grown over its back as a plate, a cold glint on it
		c.save();
		c.globalAlpha *= smooth(0.05, 0.6, m.heat);
		c.beginPath();
		c.ellipse(s.x, y, s.r, s.r * 0.9, 0, 0, TAU);
		c.clip();
		const g = c.createRadialGradient(s.x - s.r * 0.3, y - s.r * 0.6, 0, s.x, y - s.r * 0.3, s.r);
		g.addColorStop(0, 'rgb(70, 74, 86)');
		g.addColorStop(0.5, 'rgb(20, 21, 28)');
		g.addColorStop(1, 'rgb(8, 8, 11)');
		c.fillStyle = g;
		c.beginPath();
		c.ellipse(s.x, y - s.r * 0.6, s.r * 0.6, s.r * 0.34, 0, 0, TAU);
		c.fill();
		c.strokeStyle = 'rgba(235, 240, 255, 0.7)';
		c.lineWidth = Math.max(px * 1.4, 0.016);
		c.beginPath();
		c.ellipse(s.x, y - s.r * 0.6, s.r * 0.44, s.r * 0.2, 0, Math.PI * 1.15, Math.PI * 1.5);
		c.stroke();
		c.restore();
	}
	if (kind === 'PINKY') {
		c.save();
		c.beginPath();
		c.ellipse(s.x, y, s.r, s.r * 0.9, 0, 0, TAU);
		c.clip();
		c.fillStyle = m.kindPal.shade;
		c.fillRect(s.x - s.r, y - s.r * 0.12, s.r * 2, s.r * 0.24);
		c.restore();
		if (s.tail) {
			cel(c, ell(s.x, y - s.r * 1.25, 0.05, 0.05), m.kindPal, px, { ink: 0.026, sh: 0.014, lightK: 0.55, lightOff: 0.01 });
			disc(c, s.x - 0.015, y - s.r * 1.3, 0.012, 'rgba(255, 255, 255, 0.85)');
		}
	} else if (kind === 'INKY') {
		const g = c.createRadialGradient(s.x, y - s.r * 0.95, 0, s.x, y - s.r * 0.95, 0.08);
		g.addColorStop(0, `rgba(180, 248, 255, ${0.85 + 0.15 * Math.sin(t * 6 + s.i)})`);
		g.addColorStop(1, 'rgba(128, 240, 255, 0)');
		c.fillStyle = g;
		c.fillRect(s.x - 0.08, y - s.r * 0.95 - 0.08, 0.16, 0.16);
		disc(c, s.x, y - s.r * 0.95, 0.02, '#ffffff');
	}
	disc(c, s.x - s.r * 0.35, y - s.r * 0.4, s.r * 0.13, 'rgba(255, 255, 255, 0.55)');
}

/** The caterpillar's body: `n` segments after a stepper-sized head; the body language. */
function drawCrawler(c: Ctx, kind: GhostKind, m: Mood, px: number, tr: ReadonlyArray<{ x: number; y: number }>, n: number): void {
	const o = m.o;
	const soul = SOUL[kind];
	const t = o.time;
	const dx = o.lookX || o.lookY ? o.lookX : 0;
	const dy = o.lookX || o.lookY ? o.lookY : 1;
	const speed = speedOf(tr);
	const ph = o.step * soul.speed * (1 + 0.75 * m.heat + 0.9 * m.fright);
	const fat = kind === 'CLYDE' ? 1.15 : 1;
	// the spacing: stretched as it runs, bunched up in the fright, dragging for the dozy one
	const gap = (0.155 + 0.025 * speed) * (1 - 0.42 * m.fright) * (kind === 'CLYDE' ? 1.1 : 1);
	const segs: Seg[] = [];
	for (let i = 0; i < n; i++) {
		const [bx, by] = back(tr, 0.16 + gap * i, dx, dy);
		// the rage: a wave of swelling runs from the tail to the head, the body gallops
		const wave = Math.sin(t * 14 + i * 1.1);
		const r = (0.17 - 0.012 * i) * fat * (1 + m.heat * (0.16 + 0.1 * wave));
		const jit = m.fright * 0.02;
		segs.push({
			x: bx * 0.95 + Math.sin(t * 43 + i * 2) * jit,
			y: by * 0.62 + 0.12 + Math.cos(t * 39 + i) * jit + (kind === 'CLYDE' ? 0.02 : 0),
			r,
			i,
			tail: i === n - 1,
			// the tell: it rears up, the front segments rising after the head
			lift: m.tell * Math.max(0, 0.06 - i * 0.03) + m.heat * Math.max(0, wave) * 0.05
		});
	}
	ground(c, m, 0.95);
	// one body: a tube from under the head through every segment, so they read as one creature
	const chain: Array<[number, number]> = [[dx * 0.03, 0.08], ...segs.map((q) => [q.x, q.y - q.lift] as [number, number])];
	const tube = (w: number, col: string, oy = 0) => {
		c.beginPath();
		c.moveTo(chain[0][0], chain[0][1] + oy);
		for (let j = 1; j < chain.length; j++) c.lineTo(chain[j][0], chain[j][1] + oy);
		c.lineCap = 'round';
		c.lineJoin = 'round';
		c.strokeStyle = col;
		c.lineWidth = w;
		c.stroke();
	};
	if (segs.length && m.heat > 0) {
		// the rage's dark aura along the whole body
		for (const [w, a] of [
			[0.62, 0.1],
			[0.5, 0.14],
			[0.4, 0.18]
		] as const)
			tube(w, `rgba(0, 0, 0, ${a * m.heat})`, 0.02);
	}
	if (segs.length) {
		tube(0.27, INK_LINE, 0.012);
		tube(0.21, m.p.shade);
		tube(0.15, m.p.base, -0.01);
		tube(0.05, m.p.light, -0.045);
	}
	const order = [...segs].sort((a, b) => a.y - b.y);
	const before = order.filter((s) => s.y <= 0.12);
	const after = order.filter((s) => s.y > 0.12);
	for (const s of before) segment(c, kind, m, s, ph, px);
	const hb = Math.max(0, Math.sin(ph)) * 0.025;
	head(c, kind, m, px, 0.94, hb + m.tell * 0.09 + m.heat * Math.abs(Math.sin(t * 14)) * 0.04);
	for (const s of after) segment(c, kind, m, s, ph, px);
}

/** The brood: the stepper and two little ones following in file. */
function drawBrood(c: Ctx, x: number, y: number, S: number, kind: GhostKind, m: Mood, trPx: ReadonlyArray<{ x: number; y: number }>): void {
	const o = m.o;
	const dx = o.lookX || o.lookY ? o.lookX : 0;
	const dy = o.lookX || o.lookY ? o.lookY : 1;
	const kids = [0.62, 0.95].map((d, i) => {
		const [bx, by] = back(trPx, d * S, dx * S, dy * S);
		// in the fright they scatter to the sides and come back
		const sc = m.fright * Math.sin(o.time * 7 + i * 2.5) * 0.25 * S;
		return { x: x + bx - dy * sc, y: y + by * 0.8 + dx * sc, i };
	});
	const all = [...kids.map((k) => ({ ...k, kid: true })), { x, y, i: -1, kid: false }].sort((a, b) => a.y - b.y);
	for (const a of all) {
		if (!a.kid) drawStepper(c, x, y, S, kind, o);
		else
			// a moment late: its stride and its face lag behind hers
			drawStepper(c, a.x, a.y, S * 0.46, kind, { ...o, time: o.time - 0.35 * (a.i + 1), step: o.step * 1.6 - (a.i + 1) });
	}
}

/** The diver: the head swims through the floor, its body arching out behind it and back in. */
function drawDiver(c: Ctx, kind: GhostKind, m: Mood, px: number, tr: ReadonlyArray<{ x: number; y: number }>, fold: number): void {
	const o = m.o;
	const dx = o.lookX || o.lookY ? o.lookX : 0;
	const dy = o.lookX || o.lookY ? o.lookY : 1;
	const ph = o.step * 0.6;
	const FLOOR = 0.2;
	// where the body goes under and comes out: a ripple of the black floor, a wet glint
	const ripple = (x: number, y: number, k: number) => {
		c.fillStyle = `rgba(6, 7, 10, ${0.75 * k})`;
		c.beginPath();
		c.ellipse(x, y, 0.13 * k, 0.045 * k, 0, 0, TAU);
		c.fill();
		c.strokeStyle = `rgba(214, 226, 240, ${0.4 * k})`;
		c.lineWidth = Math.max(px * 1.4, 0.018);
		c.beginPath();
		c.ellipse(x, y, 0.15 * k, 0.055 * k, 0, Math.PI * 1.05, Math.PI * 1.95);
		c.stroke();
	};
	const parts: Array<{ x: number; y: number; h: number; d: number }> = [];
	for (let d = 0.24; d <= 0.84; d += 0.075) {
		const [bx, by] = back(tr, d, dx, dy);
		parts.push({ x: bx * 0.95, y: by * 0.62 + FLOOR, h: Math.sin(ph * (2 + 1.5 * m.heat) - d * 9), d });
	}
	// the ripples where the arch crosses the floor
	for (let j = 1; j < parts.length; j++)
		if (Math.sign(parts[j].h) !== Math.sign(parts[j - 1].h)) ripple(parts[j].x, parts[j].y, 1 - parts[j].d * 0.5);
	ripple(0, FLOOR + 0.02, 1);
	const back2 = parts.filter((p) => p.h > 0 && p.y <= FLOOR);
	const front = parts.filter((p) => p.h > 0 && p.y > FLOOR);
	const arch = (p: (typeof parts)[number]) =>
		cel(
			c,
			ell(p.x, p.y - p.h * (0.16 + 0.16 * m.heat) - 0.04, 0.1 * (1 - p.d * 0.45) * (1 + 0.15 * m.heat), 0.09 * (1 - p.d * 0.45) * (1 + 0.15 * m.heat)),
			m.p,
			px,
			{ ink: 0.032, sh: 0.018, lightK: 0.6, lightOff: 0.014 }
		);
	for (const p of back2) arch(p);
	// the head out of the floor up to its chin, bobbing; in the ambush it sinks
	c.save();
	c.beginPath();
	c.rect(-0.6, -0.8, 1.2, 0.8 + FLOOR + 0.02);
	c.clip();
	const bob = Math.sin(ph * 2) * 0.02;
	// the rage: the dives become leaps, the head jumping out of the floor
	const leap = m.heat * (0.05 + 0.07 * Math.abs(Math.sin(o.time * 6)));
	head(c, kind, m, px, 0.9, -0.06 + bob + leap - fold * 0.55);
	c.restore();
	for (const p of front) arch(p);
}

export function drawCousin(c: Ctx, x: number, y: number, tile: number, kind: GhostKind, st: CousinState, look: CousinLook, o: CousinOpts): void {
	const S = tile * SIZE;
	if (st === 'eyes') {
		drawStepperEyes(c, x, y, S, o);
		return;
	}
	const fold = st === 'mimic' ? clamp(o.fold ?? 0, 0, 1) : 0;
	const m = moodOf(kind, st === 'mimic' ? 'hunt' : st, o);
	const trPx = o.trail ?? [];
	if (look === 'brood') {
		c.save();
		c.globalAlpha *= 1 - smooth(0.6, 0.97, fold);
		drawBrood(c, x, y, S * (1 - 0.6 * fold), kind, m, trPx);
		c.restore();
		return;
	}
	// the diver 20% larger; the centipede 10%, 15% more, then 5% less (the owner)
	const Sk = S * (look === 'diver' ? 1.2 : look === 'centipede' ? 1.1 * 1.15 * 0.95 : 1);
	const tr = trPx.map((q) => ({ x: q.x / Sk, y: q.y / Sk }));
	const px = 1 / Sk;
	c.save();
	c.translate(x, y);
	if (look === 'diver') {
		c.scale(Sk, Sk);
		drawDiver(c, kind, m, px, tr, fold);
		c.restore();
		return;
	}
	c.translate(0, fold * tile * 0.06);
	c.globalAlpha *= 1 - smooth(0.6, 0.97, fold);
	c.scale(Sk * (1 - 0.6 * fold), Sk * (1 - 0.6 * fold));
	// the centipede at its longest in the rage (the owner); otherwise by kind, to see the lengths
	const n = look === 'caterpillar' ? 3 : st === 'rage' ? 4 : { BLINKY: 1, PINKY: 2, INKY: 3, CLYDE: 4 }[kind];
	drawCrawler(c, kind, m, px, tr, n);
	c.restore();
}
