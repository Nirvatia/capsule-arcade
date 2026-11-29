// The squad of the lacquer-and-lime station (the owner's pick of ten sketches, 2026-11-29: the
// drop, the maw, the bell): a living light inside a black lacquer shell, its face cut into the
// shell so the light pours out of the holes. Alive by motion, not detail:
//   the light  sloshes with inertia: it lags behind the way and swings to the outside of a turn, so
//              the holes burn unevenly; it pulses with the creature's mood;
//   the shell  stretches along the way and squashes in a turn, never turns or flattens; the drop's
//              tip lags behind, the bell's hem ripples, the maw chews;
//   the face   blinks, looks along the way, each kind its own (BLINKY angry, PINKY sly with one
//              eye half shut, INKY wide-eyed and darting, CLYDE sleepy); the game's states change
//              its holes (the tell wide and gold, the fright small and blue with a wavy mouth, the
//              rage slits and teeth, the eaten only its eyes, the ambush a lacquer puddle);
//   the world  its light on the floor before it, glowing prints fading behind it; its colour in
//              the walls' lacquer is the page's (`lightPass.drawGlints`).
// Inside 0.9 of a tile.
import type { GhostKind } from '../../../src/games/pacman/logic/actors/GhostModel';

export type LampLook = 'drop' | 'maw' | 'bell';
export type LampState = 'hunt' | 'tell' | 'rage' | 'fright' | 'eyes' | 'mimic';
export interface LampOpts {
	readonly lookX: number;
	readonly lookY: number;
	readonly time: number;
	/** Past points relative to (x, y), px, newest first, about 30 ms apart (its motion). */
	readonly trail?: ReadonlyArray<{ x: number; y: number }>;
	/** Its prints on the floor, relative to (x, y), px, with their age 0 (new) .. 1 (gone). */
	readonly prints?: ReadonlyArray<{ x: number; y: number; age: number }>;
	readonly fold?: number;
	readonly white?: boolean;
	readonly eyeOpen?: number;
	/** The body alone, no light on the floor (for measuring its size). */
	readonly bare?: boolean;
}

type Ctx = CanvasRenderingContext2D;
type RGB = readonly [number, number, number];

const KIND: Readonly<Record<GhostKind, RGB>> = {
	BLINKY: [255, 68, 52],
	PINKY: [255, 108, 212],
	INKY: [64, 214, 255],
	CLYDE: [255, 168, 48]
};
const TELL: RGB = [255, 210, 64];
const SCARED: RGB = [76, 104, 255];
const WHITE: RGB = [236, 242, 255];
const RAGE: RGB = [255, 44, 24];
const EYES: RGB = [255, 214, 90];
const SCALE = 0.94;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (e0: number, e1: number, x: number) => {
	const k = clamp((x - e0) / (e1 - e0), 0, 1);
	return k * k * (3 - 2 * k);
};
const css = (c: RGB, k = 1, a = 1) => {
	const m = (v: number) => Math.round(k >= 1 ? v + (255 - v) * (k - 1) : v * k);
	return `rgba(${m(c[0])}, ${m(c[1])}, ${m(c[2])}, ${a})`;
};
const seedOf = (kind: GhostKind) => ['BLINKY', 'PINKY', 'INKY', 'CLYDE'].indexOf(kind);

/** The colour of its light in a state (the page lights the walls' lacquer with it too). */
export function lampLight(kind: GhostKind, st: LampState, white = false): RGB {
	if (st === 'fright') return white ? WHITE : SCARED;
	if (st === 'tell') return TELL;
	if (st === 'rage') return RAGE;
	if (st === 'eyes') return EYES;
	return KIND[kind];
}

/** Its motion read from the trail: how fast (0..1), the turn (0..1), where the light sloshes. */
function motion(S: number, o: LampOpts): { speed: number; turn: number; sx: number; sy: number } {
	const tr = o.trail ?? [];
	if (tr.length < 8) return { speed: 0, turn: 0, sx: 0, sy: 0 };
	const v1 = { x: -tr[0].x, y: -tr[0].y };
	const v2 = { x: tr[3].x - tr[4].x, y: tr[3].y - tr[4].y };
	const v3 = { x: tr[6].x - tr[7].x, y: tr[6].y - tr[7].y };
	const l1 = Math.hypot(v1.x, v1.y);
	const l3 = Math.hypot(v3.x, v3.y);
	const speed = clamp(l1 / (S * 0.15), 0, 1);
	const dot = l1 && l3 ? (v1.x * v3.x + v1.y * v3.y) / (l1 * l3) : 1;
	const turn = clamp((1 - dot) / 2, 0, 1);
	// the light lags behind the way and swings against the change of way
	const ax = v1.x - v2.x;
	const ay = v1.y - v2.y;
	const sx = clamp(-o.lookX * speed * 0.05 - ax / S, -0.12, 0.12);
	const sy = clamp(-o.lookY * speed * 0.05 - ay / S, -0.12, 0.12);
	return { speed, turn, sx, sy };
}

function shellPath(c: Ctx, S: number, look: LampLook, t: number, o: LampOpts, speed: number): void {
	const p = (x: number, y: number) => [x * S, y * S] as const;
	c.beginPath();
	if (look === 'drop') {
		// the tip sways and lags behind the way
		const tx = -o.lookX * 0.07 * speed + Math.sin(t * 2.4) * 0.025;
		c.moveTo(...p(tx, -0.43));
		c.bezierCurveTo(...p(0.1 + tx * 0.5, -0.25), ...p(0.33, -0.08), ...p(0.32, 0.12));
		c.arc(0, S * 0.12, S * 0.32, 0, Math.PI);
		c.bezierCurveTo(...p(-0.33, -0.08), ...p(-0.1 + tx * 0.5, -0.25), ...p(tx, -0.43));
	} else if (look === 'maw') {
		c.ellipse(0, S * 0.03, S * 0.36, S * 0.33, 0, 0, Math.PI * 2);
	} else {
		// the bell: a dome, its hem rippling (faster as it goes)
		c.moveTo(...p(-0.32, 0.28));
		c.lineTo(...p(-0.3, -0.05));
		c.arc(0, -S * 0.08, S * 0.3, Math.PI, 0);
		c.lineTo(...p(0.32, 0.28));
		for (let k = 0; k < 4; k++) {
			const x0 = 0.32 - k * 0.16;
			const dip = 0.4 + 0.035 * Math.sin(t * (5 + 7 * speed) - k * 1.6);
			c.quadraticCurveTo(...p(x0 - 0.08, dip), ...p(x0 - 0.16, 0.28 + 0.012 * Math.sin(t * 4 + k)));
		}
		c.closePath();
	}
}

interface Eye {
	x: number;
	y: number;
	rx: number;
	ry: number;
	/** The lid from above (0 open .. 1 shut) and its slant (angry > 0). */
	lid: number;
	slant: number;
	/** The bell's happy eyes are arches. */
	arch: boolean;
}

/** The face's holes: the eyes (their lids drawn after, in the shell's black) and the mouth. */
function faceHoles(S: number, kind: GhostKind, st: LampState, look: LampLook, o: LampOpts, t: number): { path: Path2D; eyes: Eye[] } {
	const path = new Path2D();
	const seed = seedOf(kind);
	const lx = o.lookX * 0.045;
	const ly = o.lookY * 0.03;
	const tell = st === 'tell';
	const fright = st === 'fright';
	const rage = st === 'rage';
	// a blink every few seconds, each kind on its own beat
	const bt = (t + seed * 0.83) % 3.7;
	const blink = bt < 0.13 ? Math.sin((bt / 0.13) * Math.PI) : 0;
	const dart = kind === 'INKY' && Math.sin(t * 6.1) > 0.7 ? Math.sin(t * 2.3) * 0.03 : 0;
	const base =
		look === 'drop'
			? { y: 0.03, gap: 0.12, rx: 0.08, ry: 0.09 }
			: look === 'maw'
				? { y: -0.17, gap: 0.1, rx: 0.05, ry: 0.045 }
				: { y: -0.06, gap: 0.12, rx: 0.08, ry: 0.07 };
	const k = (kind === 'INKY' ? 1.2 : 1) * (tell ? 1.18 : fright ? 0.62 : 1);
	const eyes: Eye[] = [-1, 1].map((side) => {
		let lid = kind === 'CLYDE' ? 0.45 : kind === 'BLINKY' ? 0.25 : kind === 'PINKY' && side > 0 ? 0.5 : 0;
		let slant = kind === 'BLINKY' ? 0.55 : kind === 'CLYDE' ? -0.15 : 0;
		if (tell || fright) {
			lid = 0;
			slant = 0;
		}
		if (rage) {
			lid = 0.45;
			slant = 0.8;
		}
		lid = Math.max(lid, blink);
		return {
			x: side * base.gap + lx + dart,
			y: base.y + ly,
			rx: base.rx * k,
			ry: base.ry * k,
			lid,
			slant: side * slant,
			arch: look === 'bell' && st === 'hunt'
		};
	});
	for (const e of eyes) {
		if (e.arch) {
			// happy arches: a crescent
			path.moveTo((e.x - e.rx) * S, e.y * S);
			path.quadraticCurveTo(e.x * S, (e.y - e.ry * 1.9) * S, (e.x + e.rx) * S, e.y * S);
			path.quadraticCurveTo(e.x * S, (e.y - e.ry * 0.9) * S, (e.x - e.rx) * S, e.y * S);
		} else {
			path.moveTo((e.x + e.rx) * S, e.y * S);
			path.ellipse(e.x * S, e.y * S, e.rx * S, e.ry * S, 0, 0, Math.PI * 2);
		}
	}
	// the mouth
	const mx = lx * 0.6;
	const wavy = (y: number, w: number) => {
		const n = 6;
		const top: Array<[number, number]> = [];
		for (let i = 0; i <= n; i++) top.push([mx - w + (i / n) * w * 2, y + (i % 2 ? -0.018 : 0.018)]);
		path.moveTo(top[0][0] * S, top[0][1] * S);
		for (const [x, yy] of top) path.lineTo(x * S, yy * S);
		for (let i = n; i >= 0; i--) path.lineTo(top[i][0] * S, (top[i][1] + 0.03) * S);
		path.closePath();
	};
	const toothy = (y: number, w: number, open: number, teeth: number) => {
		// an opening with teeth on both lips (the teeth are the shell, the gaps the light)
		path.moveTo((mx - w) * S, y * S);
		for (let i = 0; i <= teeth * 2; i++) path.lineTo((mx - w + (i / (teeth * 2)) * w * 2) * S, (y + (i % 2 ? 0.035 : 0)) * S);
		const by = y + open;
		for (let i = teeth * 2; i >= 0; i--) path.lineTo((mx - w + (i / (teeth * 2)) * w * 2) * S, (by - (i % 2 ? 0.03 : 0)) * S);
		path.closePath();
	};
	if (fright) wavy(look === 'maw' ? 0.06 : 0.2, 0.1);
	else if (look === 'maw') {
		// the maw chews all the time; the tell gapes, the rage snaps
		const speed = rage ? 15 : tell ? 0 : 6.5;
		const chomp = tell ? 1 : 0.5 + 0.5 * Math.sin(t * speed + seed);
		toothy(-0.05, 0.27, 0.1 + 0.16 * chomp, 5);
	} else if (rage) toothy(look === 'drop' ? 0.18 : 0.09, 0.17, 0.09 + 0.04 * Math.sin(t * 14), 3);
	else if (tell) {
		path.moveTo((mx + 0.06) * S, (look === 'drop' ? 0.24 : 0.14) * S);
		path.ellipse(mx * S, (look === 'drop' ? 0.24 : 0.14) * S, 0.06 * S, 0.075 * S, 0, 0, Math.PI * 2);
	} else if (look === 'drop') {
		// a crescent smile; the sly one's is crooked, the sleepy one's droops
		const tilt = kind === 'PINKY' ? 0.04 : 0;
		const droop = kind === 'CLYDE' ? -0.03 : 0;
		path.moveTo((mx - 0.12) * S, (0.2 + tilt) * S);
		path.quadraticCurveTo(mx * S, (0.33 + droop) * S, (mx + 0.12) * S, (0.2 - tilt) * S);
		path.quadraticCurveTo(mx * S, (0.27 + droop) * S, (mx - 0.12) * S, (0.2 + tilt) * S);
	} else {
		// the bell's O breathes
		const r = 0.065 + 0.012 * Math.sin(t * 3 + seed);
		path.moveTo((mx + r) * S, 0.13 * S);
		path.ellipse(mx * S, 0.13 * S, r * S, r * 1.15 * S, 0, 0, Math.PI * 2);
	}
	return { path, eyes };
}

function drawLids(c: Ctx, S: number, eyes: Eye[]): void {
	for (const e of eyes) {
		if (e.arch || (e.lid <= 0 && e.slant === 0)) continue;
		c.save();
		c.beginPath();
		c.ellipse(e.x * S, e.y * S, e.rx * S * 1.15, e.ry * S * 1.15, 0, 0, Math.PI * 2);
		c.clip();
		c.fillStyle = 'rgb(12, 12, 16)';
		const yl = (e.y - e.ry + e.ry * 2 * e.lid) * S;
		const tilt = e.slant * e.ry * S;
		c.beginPath();
		c.moveTo((e.x - e.rx * 1.3) * S, (e.y - e.ry * 1.4) * S);
		c.lineTo((e.x + e.rx * 1.3) * S, (e.y - e.ry * 1.4) * S);
		c.lineTo((e.x + e.rx * 1.3) * S, yl + tilt);
		c.lineTo((e.x - e.rx * 1.3) * S, yl - tilt);
		c.closePath();
		c.fill();
		c.restore();
	}
}

/** Light poured into a path: a soft bloom, then the holes, white-hot where the light sloshes. */
function pour(c: Ctx, S: number, path: Path2D, col: RGB, cx: number, cy: number, power: number): void {
	c.save();
	c.globalCompositeOperation = 'lighter';
	c.shadowColor = css(col, 1, 0.9 * power);
	c.shadowBlur = S * 0.2;
	c.fillStyle = css(col, 1, 0.85 * power);
	c.fill(path);
	c.restore();
	const g = c.createRadialGradient(cx, cy, 0, cx, cy, S * 0.42);
	g.addColorStop(0, css(col, lerp(1, 1.85, power)));
	g.addColorStop(0.5, css(col, lerp(0.8, 1.3, power)));
	g.addColorStop(1, css(col, lerp(0.5, 0.95, power)));
	c.fillStyle = g;
	c.fill(path);
}

export function drawLamp(c: Ctx, x: number, y: number, S0: number, kind: GhostKind, st: LampState, look: LampLook, o: LampOpts): void {
	const S = S0 * SCALE;
	const t = o.time;
	const col = lampLight(kind, st, o.white);
	const seed = seedOf(kind);
	c.save();
	c.translate(x, y);
	// its prints on the floor, fading
	if (o.prints)
		for (const pr of o.prints) {
			const a = 0.32 * (1 - pr.age);
			if (a <= 0.01) continue;
			c.save();
			c.globalCompositeOperation = 'lighter';
			const g = c.createRadialGradient(pr.x, pr.y + S * 0.3, 0, pr.x, pr.y + S * 0.3, S * 0.2);
			g.addColorStop(0, css(col, 1, a));
			g.addColorStop(1, css(col, 1, 0));
			c.fillStyle = g;
			c.fillRect(pr.x - S * 0.2, pr.y + S * 0.1, S * 0.4, S * 0.4);
			c.restore();
		}
	if (st === 'eyes') {
		// eaten: only its eyes, two holes of gold light, run home
		const { eyes } = faceHoles(S, kind, 'hunt', 'drop', o, t);
		const only = new Path2D();
		for (const e of eyes) {
			only.moveTo((e.x + e.rx) * S, e.y * S);
			only.ellipse(e.x * S, e.y * S, e.rx * S, e.ry * S, 0, 0, Math.PI * 2);
		}
		pour(c, S, only, EYES, 0, 0, 0.9);
		c.restore();
		return;
	}
	const fold = st === 'mimic' ? clamp(o.fold ?? 0, 0, 1) : 0;
	const s = st === 'mimic' ? 'hunt' : st;
	const m = motion(S, o);
	// its mood in its light: the rage pulses fast, the fright flickers, a calm slow breath
	const power =
		(1 - smooth(0.2, 0.8, fold)) *
		(s === 'rage'
			? 0.85 + 0.15 * Math.sin(t * 13)
			: s === 'fright'
				? 0.7 + 0.25 * (Math.sin(t * 23) > 0 ? 1 : 0.4)
				: s === 'tell'
					? 1
					: 0.82 + 0.12 * Math.sin(t * 2.2 + seed));
	// its light on the floor before it
	if (!o.bare) {
	c.save();
	c.globalCompositeOperation = 'lighter';
	const px = o.lookX * S * 0.22;
	const py = S * 0.28 + o.lookY * S * 0.18;
	const pool = c.createRadialGradient(px, py, 0, px, py, S * 0.62);
	pool.addColorStop(0, css(col, 1, 0.38 * power));
	pool.addColorStop(1, css(col, 1, 0));
	c.fillStyle = pool;
	c.fillRect(px - S * 0.62, py - S * 0.62, S * 1.24, S * 1.24);
	c.restore();
	}
	// the ambush's puddle
	if (fold > 0) {
		const k = smooth(0.35, 0.85, fold);
		c.fillStyle = 'rgb(9, 10, 13)';
		c.beginPath();
		c.ellipse(0, S * 0.2, S * 0.36 * k, S * 0.2 * k, 0, 0, Math.PI * 2);
		c.fill();
		c.strokeStyle = `rgba(214, 224, 240, ${0.35 * k})`;
		c.lineWidth = S * 0.025;
		c.beginPath();
		c.ellipse(0, S * 0.2, S * 0.27 * k, S * 0.13 * k, 0, Math.PI * 1.1, Math.PI * 1.55);
		c.stroke();
		const open = o.eyeOpen ?? 0;
		if (k > 0.9 && open > 0.02) {
			const slits = new Path2D();
			for (const side of [-1, 1]) {
				slits.moveTo((side * 0.09 + 0.05) * S, 0.18 * S);
				slits.ellipse(side * 0.09 * S, 0.18 * S, 0.05 * S, 0.018 * S * open, 0, 0, Math.PI * 2);
			}
			pour(c, S, slits, KIND[kind], 0, S * 0.18, 0.9);
		}
		if (fold > 0.97) {
			c.restore();
			return;
		}
	}
	c.fillStyle = 'rgba(0, 0, 0, 0.42)';
	c.beginPath();
	c.ellipse(0, S * 0.4, S * 0.27, S * 0.055, 0, 0, Math.PI * 2);
	c.fill();
	c.save();
	// the shell: stretched along its way, squashed in a turn, bobbing as it goes; it melts in the ambush
	const bob = Math.sin(t * (6 + 6 * m.speed) + seed) * S * (0.008 + 0.012 * m.speed);
	const along = 1 + 0.06 * m.speed - 0.08 * m.turn;
	const across = 1 - 0.035 * m.speed + 0.07 * m.turn;
	const sxk = Math.abs(o.lookX) > 0.5 ? along : across;
	const syk = Math.abs(o.lookX) > 0.5 ? across : along;
	c.translate(0, bob + fold * S * 0.25);
	c.scale(sxk * lerp(1, 1.25, fold), syk * lerp(1, 0.18, fold));
	c.globalAlpha *= 1 - smooth(0.6, 0.97, fold);
	shellPath(c, S, look, t, o, m.speed);
	const g = c.createRadialGradient(-S * 0.12, -S * 0.17, S * 0.02, 0, 0, S * 0.46);
	g.addColorStop(0, 'rgb(64, 68, 80)');
	g.addColorStop(0.45, 'rgb(22, 23, 30)');
	g.addColorStop(1, 'rgb(7, 7, 10)');
	c.fillStyle = g;
	c.fill();
	// the light seen through the thin lower shell, where it sloshes
	const lx = m.sx * S;
	const ly = m.sy * S;
	c.save();
	c.clip();
	const leak = c.createRadialGradient(lx, S * 0.3 + ly, S * 0.04, lx, S * 0.3 + ly, S * 0.42);
	leak.addColorStop(0, css(col, 0.95, 0.6 * power));
	leak.addColorStop(1, css(col, 0.95, 0));
	c.fillStyle = leak;
	c.fillRect(-S * 0.5, -S * 0.5, S, S);
	c.restore();
	shellPath(c, S, look, t, o, m.speed);
	c.strokeStyle = 'rgb(3, 3, 5)';
	c.lineWidth = S * 0.035;
	c.lineJoin = 'round';
	c.stroke();
	// the lacquer's highlight (the room's light, top left)
	c.strokeStyle = 'rgba(240, 244, 255, 0.78)';
	c.lineWidth = S * 0.03;
	c.lineCap = 'round';
	c.beginPath();
	c.arc(-S * 0.02, look === 'drop' ? S * 0.06 : -S * 0.02, S * 0.27, Math.PI * 1.13, Math.PI * 1.4);
	c.stroke();
	// the face: the light pouring out, hottest where it has sloshed
	const { path, eyes } = faceHoles(S, kind, s, look, o, t);
	pour(c, S, path, col, lx, ly, power);
	drawLids(c, S, eyes);
	c.restore();
	c.restore();
}
