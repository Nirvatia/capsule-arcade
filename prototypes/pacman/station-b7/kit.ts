// Candidates (2026-11-29) for the station's props in the v4 look (the lamps' light, the black
// lacquer, the hive's lime), the owner's list:
//   the food and the power cell  gold energy (the food charges the hatch), a dark socket round a
//                                bright core so it reads on the light act-I floor and on the lime;
//   the quarantine beacons       real fixtures on the containment's four corners: off in the
//                                routine, a dim amber with the infection, a slow red breath in the
//                                alarm; no turning, no beams (the owner: they drove him mad);
//   the hatch and the console    a blast door in the hull (shut, charged, open with light spilling
//                                out) and a floor terminal (idle, waiting, done);
//   the goal                     a cascade of chevrons over the goal and a ring on the floor, the
//                                goal's name on a small pill (in place of the four corner brackets);
//   the vent shafts              an open duct mouth you can see into (depth, ribs, a light at its
//                                far end, green lights), its letter; shut in the escape by a
//                                hazard-striped shutter with red lights;
//   the zone                     the hive's own: lacquer membranes across the doors (grown from the
//                                walls in the tell, a cracked thin one, torn flaps), a lime outline.
// Screen space: (x, y) a tile's centre, S the tile in px. `body` is drawn under the scene's light,
// `glow` over it (what shines).

import type { QuarantineRing, RingSeal } from '../../../src/games/pacman/logic/station/StationSquad';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export type Pass = 'body' | 'glow';
/** Energy gold (the food, the cells), the guide's white, the station's signal colours. */
const GOLD = '255, 206, 92';
const GOLD_HOT = '255, 236, 168';
const GUIDE = '246, 250, 255';
const AMBER = '255, 168, 46';
const RED = '255, 64, 48';
const OK = '96, 236, 150';
const LIME = '176, 236, 112';
const STEEL = ['#8b9895', '#5d6a67', '#343d3b', '#1b2120'] as const;
const INK = '#050707';

const rgba = (rgb: string, a: number) => `rgba(${rgb}, ${Math.max(0, Math.min(1, a))})`;
function glowDot(c: Ctx, x: number, y: number, r: number, rgb: string, a: number): void {
	const g = c.createRadialGradient(x, y, 0, x, y, r);
	g.addColorStop(0, rgba(rgb, a));
	g.addColorStop(0.35, rgba(rgb, a * 0.45));
	g.addColorStop(1, rgba(rgb, 0));
	c.fillStyle = g;
	c.beginPath();
	c.arc(x, y, r, 0, TAU);
	c.fill();
}
function bolt(c: Ctx, x: number, y: number, r: number): void {
	c.fillStyle = INK;
	c.beginPath();
	c.arc(x, y, r * 1.25, 0, TAU);
	c.fill();
	c.fillStyle = STEEL[0];
	c.beginPath();
	c.arc(x - r * 0.15, y - r * 0.15, r * 0.8, 0, TAU);
	c.fill();
}
/** Diagonal hazard stripes over a rect. */
function hazard(c: Ctx, x: number, y: number, w: number, h: number, step: number, a = 1): void {
	c.save();
	c.beginPath();
	c.rect(x, y, w, h);
	c.clip();
	c.fillStyle = `rgba(20, 20, 16, ${a})`;
	c.fillRect(x, y, w, h);
	c.fillStyle = `rgba(242, 190, 46, ${a})`;
	for (let k = -h - step; k < w + h; k += step * 2) {
		c.beginPath();
		c.moveTo(x + k, y + h);
		c.lineTo(x + k + step, y + h);
		c.lineTo(x + k + step + h, y);
		c.lineTo(x + k + h, y);
		c.fill();
	}
	c.restore();
}

// ------------------------------------------------------------------------- the food and the cell

/** A food pellet: a small gold core in a faint dark socket, a faint glow (the owner: the first
 *  one, larger and brighter, was noise). */
export function drawFood(c: Ctx, x: number, y: number, S: number, t: number, pass: Pass): void {
	const u = S / 34;
	if (pass === 'body') {
		c.fillStyle = 'rgba(4, 6, 6, 0.45)';
		c.beginPath();
		c.arc(x, y + 0.4 * u, 3.2 * u, 0, TAU);
		c.fill();
		return;
	}
	glowDot(c, x, y, 5.2 * u, GOLD, 0.16);
	const g = c.createRadialGradient(x - 0.7 * u, y - 0.7 * u, 0.2 * u, x, y, 2.3 * u);
	g.addColorStop(0, '#fff1c8');
	g.addColorStop(0.6, '#e8b850');
	g.addColorStop(1, '#a8700f');
	c.fillStyle = g;
	c.beginPath();
	c.arc(x, y, 2.3 * u, 0, TAU);
	c.fill();
}

/** A power cell: a steel collar with three clamps round a glass dome of hot gold plasma; it
 *  pulses, and a spark runs round it now and then. */
export function drawCell(c: Ctx, x: number, y: number, S: number, t: number, pass: Pass, seed = 0): void {
	const u = S / 34;
	const p = 0.5 + 0.5 * Math.sin(t * 3.1 + seed);
	const R = 11.5 * u;
	if (pass === 'body') {
		c.fillStyle = 'rgba(0, 0, 0, 0.55)';
		c.beginPath();
		c.arc(x + 1.5 * u, y + 2.5 * u, R + 2 * u, 0, TAU);
		c.fill();
		// the collar
		const col = c.createLinearGradient(x - R, y - R, x + R, y + R);
		col.addColorStop(0, STEEL[0]);
		col.addColorStop(0.5, STEEL[1]);
		col.addColorStop(1, STEEL[3]);
		c.fillStyle = col;
		c.beginPath();
		c.arc(x, y, R + 1.5 * u, 0, TAU);
		c.fill();
		c.strokeStyle = INK;
		c.lineWidth = 1.3 * u;
		c.stroke();
		for (let k = 0; k < 3; k++) {
			const a = (k / 3) * TAU - Math.PI / 2;
			c.save();
			c.translate(x + Math.cos(a) * (R + 0.6 * u), y + Math.sin(a) * (R + 0.6 * u));
			c.rotate(a);
			c.fillStyle = STEEL[2];
			c.fillRect(-2.2 * u, -3.4 * u, 4.4 * u, 6.8 * u);
			c.fillStyle = STEEL[0];
			c.fillRect(-2.2 * u, -3.4 * u, 1.2 * u, 6.8 * u);
			c.restore();
		}
		c.fillStyle = '#0b0e0d';
		c.beginPath();
		c.arc(x, y, R - 2.2 * u, 0, TAU);
		c.fill();
		return;
	}
	glowDot(c, x, y, R * (2.6 + 0.5 * p), GOLD, 0.42 + 0.2 * p);
	const r = R - 2.6 * u;
	const g = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
	g.addColorStop(0, '#fffdf0');
	g.addColorStop(0.35, rgba(GOLD_HOT, 1));
	g.addColorStop(0.8, '#f0a62a');
	g.addColorStop(1, '#9a5a0c');
	c.fillStyle = g;
	c.beginPath();
	c.arc(x, y, r * (0.94 + 0.06 * p), 0, TAU);
	c.fill();
	// the plasma's swirl
	c.save();
	c.beginPath();
	c.arc(x, y, r, 0, TAU);
	c.clip();
	c.strokeStyle = 'rgba(255, 255, 240, 0.55)';
	c.lineWidth = 1.2 * u;
	for (let k = 0; k < 2; k++) {
		const a = t * 1.7 + k * Math.PI + seed;
		c.beginPath();
		c.arc(x, y, r * 0.55, a, a + 1.6);
		c.stroke();
	}
	c.restore();
	// the glass's glint
	c.fillStyle = 'rgba(255, 255, 255, 0.75)';
	c.beginPath();
	c.ellipse(x - r * 0.38, y - r * 0.42, r * 0.28, r * 0.15, -0.7, 0, TAU);
	c.fill();
	// a spark round the collar, now and then
	const sp = (t * 0.9 + seed * 0.37) % 1;
	if (sp < 0.22) {
		const a = sp * 18 + seed;
		const sx = x + Math.cos(a) * (R + 1 * u);
		const sy = y + Math.sin(a) * (R + 1 * u);
		glowDot(c, sx, sy, 4.5 * u, GOLD_HOT, 0.9);
		c.strokeStyle = 'rgba(255, 250, 220, 0.9)';
		c.lineWidth = 0.9 * u;
		c.beginPath();
		c.moveTo(sx, sy);
		c.lineTo(sx + Math.cos(a + 1.9) * 3.5 * u, sy + Math.sin(a + 1.9) * 3.5 * u);
		c.lineTo(sx + Math.cos(a + 0.6) * 5.5 * u, sy + Math.sin(a + 0.6) * 5.5 * u);
		c.stroke();
	}
}

// ------------------------------------------------------------------- the hull's openings

export type Side = 'top' | 'bottom' | 'left' | 'right';
/** Turns the canonical drawing (an opening in the top wall, facing down into the maze). */
function facing(c: Ctx, x: number, y: number, side: Side): void {
	c.translate(x, y);
	c.rotate(side === 'top' ? 0 : side === 'bottom' ? Math.PI : side === 'left' ? -Math.PI / 2 : Math.PI / 2);
}
function letterPlate(c: Ctx, x: number, y: number, S: number, side: Side, letter: string, lit: string): void {
	// the plate sits on the hull beside the mouth, away from the maze
	const o = 0.36 * S;
	const px = side === 'left' ? x - o * 0.15 : side === 'right' ? x + o * 0.15 : x;
	const py = side === 'top' ? y - o : side === 'bottom' ? y + o : y - o;
	const w = 0.36 * S;
	const h = 0.26 * S;
	c.fillStyle = 'rgba(6, 9, 9, 0.92)';
	c.beginPath();
	c.roundRect(px - w / 2, py - h / 2, w, h, 0.05 * S);
	c.fill();
	c.font = `900 ${Math.round(0.22 * S)}px ui-monospace, "Roboto Mono", monospace`;
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	c.fillStyle = lit;
	c.fillText(letter, px, py + 0.01 * S);
}

/** A vent shaft's or a side tunnel's mouth in the hull: open (you see into it) or shut. */
export function drawPort(
	c: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	side: Side,
	letter: string,
	shut: boolean,
	pass: Pass
): void {
	const w = 0.4 * S;
	const top = -0.42 * S;
	const bot = 0.5 * S;
	c.save();
	facing(c, x, y, side);
	if (pass === 'body') {
		// the recess, darker toward its far end
		const d = c.createLinearGradient(0, bot, 0, top);
		d.addColorStop(0, '#273130');
		d.addColorStop(0.45, '#0c1111');
		d.addColorStop(1, '#020303');
		c.fillStyle = d;
		c.fillRect(-w, top, w * 2, bot - top);
		// the duct's walls in perspective: lit on one side, shaded on the other
		c.fillStyle = 'rgba(150, 170, 166, 0.22)';
		c.beginPath();
		c.moveTo(-w, bot);
		c.lineTo(-w * 0.55, top + 0.12 * S);
		c.lineTo(-w * 0.55, top);
		c.lineTo(-w, top);
		c.fill();
		c.fillStyle = 'rgba(0, 0, 0, 0.45)';
		c.beginPath();
		c.moveTo(w, bot);
		c.lineTo(w * 0.55, top + 0.12 * S);
		c.lineTo(w * 0.55, top);
		c.lineTo(w, top);
		c.fill();
		// the ribs, closer together deeper in
		c.strokeStyle = 'rgba(130, 150, 146, 0.4)';
		c.lineWidth = Math.max(1, 0.035 * S);
		for (const k of [0.18, 0.5, 0.72, 0.86]) {
			const yy = bot - (bot - top) * k;
			const ww = w * (1 - 0.45 * k);
			c.beginPath();
			c.moveTo(-ww, yy);
			c.lineTo(ww, yy);
			c.stroke();
		}
		// the steel lip round the mouth
		c.strokeStyle = STEEL[1];
		c.lineWidth = 0.08 * S;
		c.beginPath();
		c.moveTo(-w - 0.02 * S, bot);
		c.lineTo(-w - 0.02 * S, top - 0.02 * S);
		c.lineTo(w + 0.02 * S, top - 0.02 * S);
		c.lineTo(w + 0.02 * S, bot);
		c.stroke();
		c.strokeStyle = 'rgba(200, 215, 210, 0.5)';
		c.lineWidth = 0.025 * S;
		c.beginPath();
		c.moveTo(-w - 0.055 * S, bot);
		c.lineTo(-w - 0.055 * S, top - 0.055 * S);
		c.lineTo(w + 0.055 * S, top - 0.055 * S);
		c.stroke();
		if (shut) {
			// the shutter: a slab with hazard stripes along its lower edge and a seam
			const g = c.createLinearGradient(0, top, 0, bot);
			g.addColorStop(0, '#59656a');
			g.addColorStop(1, '#353e41');
			c.fillStyle = g;
			c.fillRect(-w, top, w * 2, bot - top);
			for (let k = 1; k < 4; k++) {
				c.fillStyle = 'rgba(0, 0, 0, 0.35)';
				c.fillRect(-w, top + (bot - top) * (k / 4.6), w * 2, 0.025 * S);
			}
			hazard(c, -w, bot - 0.2 * S, w * 2, 0.2 * S, 0.08 * S);
			c.strokeStyle = INK;
			c.lineWidth = 0.04 * S;
			c.strokeRect(-w, top, w * 2, bot - top);
			bolt(c, -w * 0.7, top + 0.1 * S, 0.035 * S);
			bolt(c, w * 0.7, top + 0.1 * S, 0.035 * S);
		} else {
			// a thin threshold plate, hazard-edged: the floor goes on in
			hazard(c, -w, bot - 0.06 * S, w * 2, 0.06 * S, 0.06 * S, 0.85);
		}
		c.restore();
		letterPlate(c, x, y, S, side, letter, shut ? '#ff8a7a' : '#e8f4ee');
		return;
	}
	// the glow: a light at the far end (the way goes on), the mouth's two lamps
	if (!shut) {
		const f = 0.75 + 0.25 * Math.sin(t * 1.3 + x);
		glowDot(c, 0, top + 0.06 * S, 0.42 * S, '210, 236, 255', 0.42 * f);
		c.fillStyle = rgba('230, 244, 255', 0.6 * f);
		c.fillRect(-w * 0.5, top, w, 0.05 * S);
	}
	const lamp = shut ? RED : OK;
	const blink = shut ? 0.55 + 0.45 * (Math.sin(t * 6) > 0 ? 1 : 0.25) : 0.9;
	for (const sx of [-1, 1]) {
		const lx = sx * (w + 0.11 * S);
		const ly = bot - 0.12 * S;
		glowDot(c, lx, ly, 0.2 * S, lamp, 0.7 * blink);
		c.fillStyle = rgba(lamp, blink);
		c.beginPath();
		c.arc(lx, ly, 0.045 * S, 0, TAU);
		c.fill();
	}
	c.restore();
}

export type HatchState = 'shut' | 'armed' | 'open';
/** The exit hatch: a blast door in the hull, two leaves meeting in the middle. */
export function drawHatch(c: Ctx, x: number, y: number, S: number, t: number, side: Side, state: HatchState, pass: Pass): void {
	const w = 0.46 * S;
	const top = -0.46 * S;
	const bot = 0.5 * S;
	const open = state === 'open' ? Math.min(1, 0.85 + 0.15 * Math.sin(t)) : 0;
	c.save();
	facing(c, x, y, side);
	if (pass === 'body') {
		// the frame: heavy steel, hazard stripes on its jambs
		c.fillStyle = 'rgba(0, 0, 0, 0.6)';
		c.fillRect(-w - 0.06 * S, top - 0.02 * S, (w + 0.06 * S) * 2, bot - top + 0.06 * S);
		c.fillStyle = STEEL[2];
		c.fillRect(-w - 0.04 * S, top - 0.04 * S, (w + 0.04 * S) * 2, bot - top + 0.04 * S);
		hazard(c, -w - 0.04 * S, top, 0.12 * S, bot - top, 0.07 * S);
		hazard(c, w - 0.08 * S, top, 0.12 * S, bot - top, 0.07 * S);
		const inner = w - 0.08 * S;
		// behind the leaves: the outside's light
		const L = c.createLinearGradient(0, top, 0, bot);
		L.addColorStop(0, '#fff6dc');
		L.addColorStop(1, '#ffe2a0');
		c.fillStyle = state === 'open' ? L : '#050707';
		c.fillRect(-inner, top + 0.04 * S, inner * 2, bot - top - 0.04 * S);
		// the leaves, slid apart when open
		for (const sx of [-1, 1]) {
			const lw = inner * (1 - open * 0.82);
			const x0 = sx < 0 ? -inner : inner - lw;
			const g = c.createLinearGradient(x0, 0, x0 + lw, 0);
			g.addColorStop(0, '#6b787b');
			g.addColorStop(1, '#3a4447');
			c.fillStyle = g;
			c.fillRect(x0, top + 0.04 * S, lw, bot - top - 0.04 * S);
			c.fillStyle = 'rgba(0, 0, 0, 0.3)';
			for (let k = 1; k < 4; k++) c.fillRect(x0, top + (bot - top) * (k / 4), lw, 0.02 * S);
			// the leaf's meeting edge: chevrons pointing at the seam
			const ex = sx < 0 ? x0 + lw : x0;
			c.fillStyle = '#f2be2e';
			for (let k = 0; k < 3; k++) {
				const yy = top + 0.16 * S + k * 0.24 * S;
				c.beginPath();
				c.moveTo(ex, yy);
				c.lineTo(ex - sx * 0.12 * S, yy - 0.07 * S);
				c.lineTo(ex - sx * 0.12 * S, yy + 0.07 * S);
				c.fill();
			}
			c.strokeStyle = INK;
			c.lineWidth = 0.03 * S;
			c.strokeRect(x0, top + 0.04 * S, lw, bot - top - 0.04 * S);
		}
		c.restore();
		return;
	}
	// the status lamps on the frame; the light spilling in when it is open; the charged chase
	const lamp = state === 'open' ? OK : state === 'armed' ? AMBER : RED;
	const on = state === 'armed' ? (Math.sin(t * 7) > 0 ? 1 : 0.3) : state === 'open' ? 1 : 0.55;
	for (const sx of [-1, 1]) {
		const lx = sx * (w + 0.02 * S);
		const ly = top + 0.06 * S;
		glowDot(c, lx, ly, 0.24 * S, lamp, 0.75 * on);
		c.fillStyle = rgba(lamp, on);
		c.beginPath();
		c.arc(lx, ly, 0.05 * S, 0, TAU);
		c.fill();
	}
	if (state === 'armed') {
		// chase lights running down both jambs
		for (let k = 0; k < 6; k++) {
			const f = (t * 1.6 + k / 6) % 1;
			for (const sx of [-1, 1]) glowDot(c, sx * (w - 0.02 * S), top + f * (bot - top), 0.09 * S, AMBER, 0.85 * (1 - f));
		}
	}
	if (state === 'open') {
		const g = c.createLinearGradient(0, bot - 0.1 * S, 0, bot + 2.2 * S);
		g.addColorStop(0, 'rgba(255, 240, 200, 0.55)');
		g.addColorStop(1, 'rgba(255, 240, 200, 0)');
		c.fillStyle = g;
		c.beginPath();
		c.moveTo(-w * 0.7, bot - 0.1 * S);
		c.lineTo(w * 0.7, bot - 0.1 * S);
		c.lineTo(w * 1.8, bot + 2.2 * S);
		c.lineTo(-w * 1.8, bot + 2.2 * S);
		c.fill();
		glowDot(c, 0, 0, 0.9 * S, '255, 236, 190', 0.7);
	}
	c.restore();
}

export type ConsoleState = 'idle' | 'armed' | 'done';
/** The console: a terminal standing on the floor, its screen tilted to the player. */
export function drawConsole(c: Ctx, x: number, y: number, S: number, t: number, state: ConsoleState, pass: Pass): void {
	const w = 0.74 * S;
	const h = 0.56 * S;
	const sw = 0.54 * S;
	const sh = 0.24 * S;
	const sy = y - 0.12 * S;
	if (pass === 'body') {
		if (state === 'armed') {
			// a ring on the floor round it, waiting
			const k = (t * 0.9) % 1;
			c.strokeStyle = rgba(GUIDE, 0.5 * (1 - k));
			c.lineWidth = 0.05 * S;
			c.beginPath();
			c.ellipse(x, y + 0.08 * S, (0.5 + 0.35 * k) * S, (0.36 + 0.25 * k) * S, 0, 0, TAU);
			c.stroke();
		}
		c.fillStyle = 'rgba(0, 0, 0, 0.6)';
		c.beginPath();
		c.roundRect(x - w / 2 + 0.05 * S, y - h / 2 + 0.09 * S, w, h, 0.08 * S);
		c.fill();
		const g = c.createLinearGradient(x, y - h / 2, x, y + h / 2);
		g.addColorStop(0, STEEL[0]);
		g.addColorStop(0.3, STEEL[1]);
		g.addColorStop(1, STEEL[2]);
		c.fillStyle = g;
		c.beginPath();
		c.roundRect(x - w / 2, y - h / 2, w, h, 0.08 * S);
		c.fill();
		c.strokeStyle = INK;
		c.lineWidth = 0.035 * S;
		c.stroke();
		// the keys
		for (let k = 0; k < 4; k++) {
			c.fillStyle = k === 3 ? '#e2a43a' : '#26302e';
			c.fillRect(x - 0.24 * S + k * 0.13 * S, y + 0.15 * S, 0.09 * S, 0.06 * S);
		}
		c.fillStyle = '#060909';
		c.beginPath();
		c.roundRect(x - sw / 2, sy - sh / 2, sw, sh, 0.03 * S);
		c.fill();
		return;
	}
	const col = state === 'armed' ? GUIDE : state === 'done' ? OK : '120, 190, 200';
	const p = state === 'armed' ? 0.75 + 0.25 * Math.sin(t * 5) : 0.8 + 0.2 * Math.sin(t * 1.5);
	const a = state === 'idle' ? 0.35 : 0.95;
	glowDot(c, x, sy, (state === 'armed' ? 1.0 : 0.55) * S, col, (state === 'idle' ? 0.12 : 0.45) * p);
	c.fillStyle = rgba(col, a * 0.85 * p);
	c.beginPath();
	c.roundRect(x - sw / 2 + 0.03 * S, sy - sh / 2 + 0.03 * S, sw - 0.06 * S, sh - 0.06 * S, 0.02 * S);
	c.fill();
	// what the screen shows: lines (idle), a pulse bar (waiting), a tick (done)
	c.fillStyle = 'rgba(4, 10, 10, 0.75)';
	if (state === 'done') {
		c.strokeStyle = 'rgba(4, 30, 14, 0.9)';
		c.lineWidth = 0.05 * S;
		c.beginPath();
		c.moveTo(x - 0.09 * S, sy);
		c.lineTo(x - 0.02 * S, sy + 0.06 * S);
		c.lineTo(x + 0.11 * S, sy - 0.07 * S);
		c.stroke();
	} else if (state === 'armed') {
		const k = (t * 1.2) % 1;
		c.fillRect(x - sw / 2 + 0.06 * S, sy - 0.02 * S, (sw - 0.12 * S) * k, 0.04 * S);
	} else {
		c.fillRect(x - sw / 2 + 0.06 * S, sy - 0.05 * S, sw * 0.5, 0.025 * S);
		c.fillRect(x - sw / 2 + 0.06 * S, sy + 0.02 * S, sw * 0.35, 0.025 * S);
	}
}

/** The goal: chevrons cascading down onto it (up when it is at the top of the maze), a ring
 *  spreading on the floor under it, the goal's name on a small pill. */
export function drawGoal(c: Ctx, x: number, y: number, S: number, t: number, label: string, fromBelow: boolean): void {
	const dir = fromBelow ? -1 : 1;
	// the floor's ring
	for (let i = 0; i < 2; i++) {
		const k = (t * 0.7 + i * 0.5) % 1;
		c.strokeStyle = rgba(GUIDE, 0.55 * (1 - k));
		c.lineWidth = 0.05 * S;
		c.beginPath();
		c.arc(x, y, (0.35 + 0.55 * k) * S, 0, TAU);
		c.stroke();
	}
	const bob = Math.sin(t * 3) * 0.06 * S;
	const base = y - dir * (0.95 * S) + bob;
	for (let i = 0; i < 3; i++) {
		// the one nearest the goal lit last: a cascade toward it
		const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * 4 - i * 0.9));
		const cy = base - dir * i * 0.24 * S;
		const hw = 0.26 * S * (1 - i * 0.12);
		const tip = cy + dir * 0.17 * S;
		c.beginPath();
		c.moveTo(x - hw, cy);
		c.lineTo(x, tip);
		c.lineTo(x + hw, cy);
		c.lineTo(x + hw, cy - dir * 0.09 * S);
		c.lineTo(x, tip - dir * 0.09 * S);
		c.lineTo(x - hw, cy - dir * 0.09 * S);
		c.closePath();
		c.fillStyle = 'rgba(4, 8, 10, 0.55)';
		c.save();
		c.translate(0, 0.03 * S);
		c.fill();
		c.restore();
		c.fillStyle = rgba(GUIDE, a);
		c.fill();
	}
	// the name
	c.font = `800 ${Math.round(0.3 * S)}px ui-sans-serif, system-ui, sans-serif`;
	const tw = c.measureText(label).width + 0.36 * S;
	const ly = base - dir * 0.95 * S;
	c.fillStyle = 'rgba(6, 10, 12, 0.82)';
	c.beginPath();
	c.roundRect(x - tw / 2, ly - 0.2 * S, tw, 0.4 * S, 0.2 * S);
	c.fill();
	c.strokeStyle = rgba(GUIDE, 0.6);
	c.lineWidth = 0.025 * S;
	c.stroke();
	c.fillStyle = rgba(GUIDE, 1);
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	c.fillText(label, x, ly + 0.01 * S);
}

// --------------------------------------------------------------------------- the beacons

export type BeaconMode = 'off' | 'amber' | 'red';
/** A quarantine beacon on a wall tile: a bolted housing and a glass dome that glows. */
export function drawBeacon(c: Ctx, x: number, y: number, S: number, t: number, mode: BeaconMode, pass: Pass, seed = 0): void {
	const R = 0.26 * S;
	const rgb = mode === 'red' ? RED : AMBER;
	if (pass === 'body') {
		c.fillStyle = 'rgba(0, 0, 0, 0.5)';
		c.beginPath();
		c.arc(x + 0.04 * S, y + 0.07 * S, R + 0.07 * S, 0, TAU);
		c.fill();
		c.fillStyle = STEEL[2];
		c.beginPath();
		c.arc(x, y, R + 0.06 * S, 0, TAU);
		c.fill();
		c.strokeStyle = INK;
		c.lineWidth = 0.03 * S;
		c.stroke();
		for (let k = 0; k < 4; k++) {
			const b = (k / 4) * TAU + Math.PI / 4;
			bolt(c, x + Math.cos(b) * (R + 0.01 * S), y + Math.sin(b) * (R + 0.01 * S), 0.025 * S);
		}
		const g = c.createRadialGradient(x - R * 0.3, y - R * 0.3, R * 0.1, x, y, R * 0.85);
		g.addColorStop(0, mode === 'off' ? '#6a4a22' : mode === 'red' ? '#7a2018' : '#7a5018');
		g.addColorStop(1, mode === 'off' ? '#2a1e10' : '#2a0e08');
		c.fillStyle = g;
		c.beginPath();
		c.arc(x, y, R * 0.85, 0, TAU);
		c.fill();
		return;
	}
	if (mode === 'off') {
		// a tiny green ready light: the station is calm
		c.fillStyle = rgba(OK, 0.8);
		c.beginPath();
		c.arc(x + R * 0.55, y + R * 0.55, 0.03 * S, 0, TAU);
		c.fill();
		c.fillStyle = 'rgba(255, 255, 255, 0.25)';
		c.beginPath();
		c.ellipse(x - R * 0.3, y - R * 0.35, R * 0.28, R * 0.14, -0.7, 0, TAU);
		c.fill();
		return;
	}
	// no turning, no beams (the owner: they drove him mad): the dome breathes, slowly, and lights a
	// small pool round its wall
	const br = 0.5 + 0.5 * Math.sin(t * (mode === 'red' ? 4.5 : 2) + seed);
	const k = mode === 'red' ? 0.55 + 0.45 * br : 0.6 + 0.25 * br;
	glowDot(c, x, y, R * (mode === 'red' ? 4.2 : 3.2), rgb, (mode === 'red' ? 0.32 : 0.2) * k);
	const g = c.createRadialGradient(x - R * 0.2, y - R * 0.25, 0, x, y, R * 0.85);
	g.addColorStop(0, rgba('255, 236, 210', 0.9 * k));
	g.addColorStop(0.45, rgba(rgb, 0.95 * k));
	g.addColorStop(1, rgba(rgb, 0.45 * k));
	c.fillStyle = g;
	c.beginPath();
	c.arc(x, y, R * 0.85, 0, TAU);
	c.fill();
	c.fillStyle = 'rgba(255, 255, 255, 0.35)';
	c.beginPath();
	c.ellipse(x - R * 0.3, y - R * 0.35, R * 0.26, R * 0.13, -0.7, 0, TAU);
	c.fill();
}

// ------------------------------------------------------------------------------ the zone

export interface ZoneLook {
	readonly guide: number;
	readonly charge: number;
	readonly lit: number;
	readonly pressed: RingSeal | null;
	readonly press: number;
}
export interface ZoneLayout {
	readonly tileSize: number;
	readonly offsetX: number;
	readonly offsetY: number;
}

/** A membrane across a door: a thick skin of black lacquer grown from both walls (half each,
 *  `grow` 0..1), bulging outward, lime veins running in from the walls and a lime rim; the thin one
 *  cracked with light leaking, flickering; torn: two ragged flaps curled back to the walls. */
function membrane(c: Ctx, S: number, t: number, grow: number, weak: boolean, push: number, torn: boolean): void {
	// canonical: the door's edge along x (-S/2..S/2) at y = 0, the outside toward +y
	const half = S * 0.54;
	const th = 0.16 * S;
	if (torn) {
		for (const sx of [-1, 1]) {
			c.beginPath();
			c.moveTo(sx * half, -th);
			c.quadraticCurveTo(sx * half * 0.5, -th * 0.2, sx * half * 0.28, th * 1.6);
			c.lineTo(sx * half * 0.42, th * 0.6);
			c.lineTo(sx * half * 0.2, th * 0.2);
			c.lineTo(sx * half * 0.5, -th * 0.1);
			c.lineTo(sx * half, th);
			c.closePath();
			c.fillStyle = '#07090a';
			c.fill();
			c.strokeStyle = rgba(LIME, 0.8);
			c.lineWidth = 0.035 * S;
			c.stroke();
		}
		return;
	}
	const bulge = (0.12 + 0.2 * push) * S + Math.sin(t * 2.4) * 0.015 * S;
	const reach = half * Math.min(1, grow);
	for (const sx of [-1, 1]) {
		const x0 = sx * half;
		const x1 = sx * (half - reach);
		const full = grow >= 0.99;
		// the skin: from the wall to its reach (the middle when whole), bulging outward
		c.beginPath();
		c.moveTo(x0, -th);
		if (full) {
			c.quadraticCurveTo(x0 * 0.5, -th + bulge * 0.5, 0, -th * 0.6 + bulge);
			c.lineTo(0, th + bulge);
			c.quadraticCurveTo(x0 * 0.5, th + bulge * 0.6, x0, th);
		} else {
			// a growing tip, ragged, dripping lime
			c.quadraticCurveTo((x0 + x1) / 2, -th + bulge * 0.3, x1, bulge * 0.3);
			c.quadraticCurveTo((x0 + x1) / 2, th + bulge * 0.3, x0, th);
		}
		c.closePath();
		const g = c.createLinearGradient(0, -th, 0, th + bulge);
		g.addColorStop(0, '#39424a');
		g.addColorStop(0.3, '#0d1013');
		g.addColorStop(1, '#020304');
		c.fillStyle = g;
		c.fill();
		c.strokeStyle = rgba(LIME, 0.9);
		c.lineWidth = 0.035 * S;
		c.stroke();
		// veins from the wall into the skin
		c.strokeStyle = rgba(LIME, 0.5 + 0.3 * Math.sin(t * 3 + sx * 1.3));
		c.lineWidth = 0.022 * S;
		for (const k of [-0.45, 0.1, 0.6]) {
			c.beginPath();
			c.moveTo(x0, k * th);
			c.quadraticCurveTo((x0 + x1) / 2, k * th + bulge * 0.4, x1 * 0.6 + x0 * 0.4 - sx * 0.04 * S, k * th * 0.5 + bulge * 0.5);
			c.stroke();
		}
		if (!full) glowDot(c, x1, bulge * 0.3, 0.16 * S, LIME, 0.7);
	}
	if (grow >= 0.99) {
		// the seam where the two halves met, and the sheen
		c.strokeStyle = rgba(LIME, 0.55);
		c.lineWidth = 0.02 * S;
		c.beginPath();
		c.moveTo(0, -th * 0.6 + bulge);
		c.lineTo(0, th + bulge);
		c.stroke();
		c.strokeStyle = 'rgba(225, 240, 235, 0.4)';
		c.lineWidth = 0.025 * S;
		c.beginPath();
		c.moveTo(-half * 0.75, -th * 0.55);
		c.quadraticCurveTo(0, -th * 0.4 + bulge * 0.6, half * 0.75, -th * 0.55);
		c.stroke();
	}
	if (weak && grow >= 0.99) {
		// cracks with the lime light leaking through, flickering
		const f = Math.sin(t * 17) > -0.3 ? 1 : 0.35;
		glowDot(c, 0, bulge * 0.5, 0.45 * S, LIME, 0.45 * f);
		c.strokeStyle = rgba(LIME, 0.95 * f);
		c.lineWidth = 0.035 * S;
		c.beginPath();
		c.moveTo(-0.14 * S, -th * 0.5);
		c.lineTo(-0.02 * S, bulge * 0.4);
		c.lineTo(-0.1 * S, th + bulge * 0.7);
		c.moveTo(-0.02 * S, bulge * 0.4);
		c.lineTo(0.16 * S, bulge * 0.2);
		c.lineTo(0.24 * S, th);
		c.stroke();
	}
}

/** The zone in the hive's look: the tiles a little sick, a lime outline (dashed and faint while it
 *  is told), a membrane across every door. */
export function drawHiveZone(c: Ctx, L: ZoneLayout, ring: QuarantineRing, look: ZoneLook, t: number): void {
	const S = L.tileSize;
	const px = (x: number) => L.offsetX + x * S;
	const py = (y: number) => L.offsetY + y * S;
	const lit = look.lit > 0;
	const grow = lit ? 1 : look.charge;
	// the tiles
	c.fillStyle = rgba(LIME, lit ? 0.07 : 0.04 * look.guide);
	for (const k of ring.zone) {
		const x = k % ring.width;
		const y = Math.floor(k / ring.width);
		c.fillRect(px(x), py(y), S, S);
	}
	// the outline
	const path = new Path2D();
	for (const [x, y, dx, dy] of ring.edges) {
		if (dx === 1) {
			path.moveTo(px(x + 1), py(y));
			path.lineTo(px(x + 1), py(y + 1));
		} else if (dx === -1) {
			path.moveTo(px(x), py(y));
			path.lineTo(px(x), py(y + 1));
		} else if (dy === 1) {
			path.moveTo(px(x), py(y + 1));
			path.lineTo(px(x + 1), py(y + 1));
		} else {
			path.moveTo(px(x), py(y));
			path.lineTo(px(x + 1), py(y));
		}
	}
	c.save();
	c.lineCap = 'round';
	if (!lit) {
		c.setLineDash([0.22 * S, 0.18 * S]);
		c.lineDashOffset = -t * S * 0.8;
	}
	c.strokeStyle = 'rgba(4, 8, 4, 0.7)';
	c.lineWidth = 0.12 * S;
	c.globalAlpha = lit ? 1 : look.guide;
	c.stroke(path);
	c.strokeStyle = rgba(LIME, lit ? 0.9 : 0.75);
	c.lineWidth = 0.045 * S;
	c.stroke(path);
	if (lit) {
		c.strokeStyle = rgba(LIME, 0.22 + 0.1 * Math.sin(t * 4));
		c.lineWidth = 0.22 * S;
		c.stroke(path);
	}
	c.restore();
	// the membranes
	if (grow <= 0 && !lit) return;
	for (const s of ring.seals) {
		const ex = L.offsetX + (s.x - s.dx * 0.5 + 0.5) * S;
		const ey = L.offsetY + (s.y - s.dy * 0.5 + 0.5) * S;
		c.save();
		c.translate(ex, ey);
		// canonical outside is +y: turn (0, 1) onto (dx, dy)
		c.rotate(Math.atan2(s.dy, s.dx) - Math.PI / 2);
		const pressed = look.pressed && look.pressed.x === s.x && look.pressed.y === s.y ? look.press : 0;
		membrane(c, S, t, grow, s.weak, pressed, s.weak && ring.broken);
		c.restore();
	}
}

// -------------------------------------------------------------------------- the vibration

/** The vibration (a candidate in place of the lure, 2026-11-29): the hero sends a wave along the
 *  corridors (not a circle through the walls); a thin pale violet line across each corridor and two
 *  ripples after it, fading toward its reach; whoever it reaches is stunned, shorter the farther.
 *  Violet: the lime's opposite, clear on it and on the alarm's red. */
export const WAVE = { speed: 15, reach: 30, rgb: '214, 196, 255', stun: 2.4, stunMin: 0.7 } as const;

/** Steps from (x0, y0) along the open tiles (Infinity elsewhere). */
export function stepField(open: (x: number, y: number) => boolean, W: number, H: number, x0: number, y0: number): Float32Array {
	const d = new Float32Array(W * H).fill(Infinity);
	if (!open(x0, y0)) return d;
	d[y0 * W + x0] = 0;
	const q = [y0 * W + x0];
	for (let i = 0; i < q.length; i++) {
		const k = q[i];
		const x = k % W;
		const y = (k - x) / W;
		for (const [dx, dy] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1]
		]) {
			const nx = x + dx;
			const ny = y + dy;
			if (nx < 0 || ny < 0 || nx >= W || ny >= H || !open(nx, ny) || d[ny * W + nx] !== Infinity) continue;
			d[ny * W + nx] = d[k] + 1;
			q.push(ny * W + nx);
		}
	}
	return d;
}

export interface Wave {
	readonly field: Float32Array;
	readonly W: number;
	readonly H: number;
	readonly t0: number;
	readonly x: number;
	readonly y: number;
}

/** How far the wave has run, tiles. */
export const waveRadius = (w: Wave, t: number) => (t - w.t0) * WAVE.speed;
/** How long the wave stuns one it reaches at `d` steps. */
export const stunFor = (d: number) => Math.max(WAVE.stunMin, WAVE.stun * (1 - d / WAVE.reach));

export function drawVibration(c: Ctx, L: ZoneLayout, w: Wave, t: number): void {
	const r = waveRadius(w, t);
	if (r > WAVE.reach + 2) return;
	const S = L.tileSize;
	const { field: d, W, H } = w;
	c.save();
	c.globalCompositeOperation = 'lighter';
	c.lineCap = 'round';
	// the burst at the hero
	if (r < 1.5) glowDot(c, L.offsetX + (w.x + 0.5) * S, L.offsetY + (w.y + 0.5) * S, (0.6 + r) * S, WAVE.rgb, 0.35 * (1 - r / 1.5));
	for (let y = 0; y < H; y++)
		for (let x = 0; x < W; x++) {
			const dv = d[y * W + x];
			if (dv === Infinity || dv === 0 || dv < r - 2.4 || dv > r + 0.6) continue;
			// outward: from the neighbour one step nearer the hero
			let ox = 0;
			let oy = 0;
			for (const [dx, dy] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			])
				if (d[(y - dy) * W + (x - dx)] === dv - 1 && x - dx >= 0 && x - dx < W) {
					ox = dx;
					oy = dy;
					break;
				}
			const cx = L.offsetX + (x + 0.5) * S;
			const cy = L.offsetY + (y + 0.5) * S;
			for (let k = 0; k < 3; k++) {
				const rk = r - k * 0.8;
				const local = rk - dv;
				if (local < -0.5 || local > 0.5) continue;
				const fade = Math.max(0, 1 - rk / WAVE.reach) * (1 - k * 0.38);
				if (fade <= 0) continue;
				const px = cx + ox * local * S;
				const py = cy + oy * local * S;
				const hx = -oy * 0.4 * S;
				const hy = ox * 0.4 * S;
				c.strokeStyle = rgba('180, 150, 255', 0.26 * fade);
				c.lineWidth = 0.24 * S;
				c.beginPath();
				c.moveTo(px - hx, py - hy);
				c.lineTo(px + hx, py + hy);
				c.stroke();
				c.strokeStyle = rgba(k === 0 ? '236, 226, 255' : WAVE.rgb, 0.85 * fade);
				c.lineWidth = (k === 0 ? 0.055 : 0.035) * S;
				c.beginPath();
				c.moveTo(px - hx, py - hy);
				c.lineTo(px + hx, py + hy);
				c.stroke();
			}
		}
	c.restore();
}

/** A stunned one: three small violet sparks circling over its head. */
export function drawStun(c: Ctx, x: number, y: number, S: number, t: number, left: number): void {
	const a = Math.min(1, left / 0.4);
	c.save();
	c.globalCompositeOperation = 'lighter';
	for (let k = 0; k < 3; k++) {
		const ang = t * 6 + (k / 3) * TAU;
		const sx = x + Math.cos(ang) * 0.32 * S;
		const sy = y - 0.55 * S + Math.sin(ang) * 0.1 * S;
		glowDot(c, sx, sy, 0.12 * S, WAVE.rgb, 0.8 * a);
		c.fillStyle = rgba('250, 246, 255', a);
		c.beginPath();
		c.arc(sx, sy, 0.03 * S, 0, TAU);
		c.fill();
	}
	c.restore();
}
