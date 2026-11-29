// Candidates for the station's squad on the lacquer maze (the owner, 2026-11-29: the shades are
// gone; the hooded one read as a warped sticker turning on its axis). Rules for all: the body never
// flips or flattens (the eyes show the way, as the classic ghosts' do; the tick alone turns, as a
// beetle seen from above, its light staying put); the key light from the top left, a contact
// shadow, a lacquer highlight; brighter and more saturated than the black walls; inside 0.9 of a
// tile, no tail: the motion is in the secondary parts.
//   drop     the hive's lacquer in its kind's colour: a dome whose drips lag and stretch as it goes
//            and fall off as droplets that melt on the floor;
//   lantern  a black lacquer egg like the walls with a big window lit from inside in its kind's
//            colour, its eyes dark against the light, two feelers swaying behind, stubby feet;
//   tick     seen from above: a glossy carapace in its kind's colour, six legs scuttling, a head
//            with big eyes and snapping mandibles;
//   octo     the owner's: a round mantle with 8-10 arms always moving (a wave down each, a jet's
//            pulse, the arms streaming back from its way), its eyes on the mantle (as in "Life").
// The faces are the kinds' (BLINKY angry, PINKY sly, INKY nervous, CLYDE dozy); the states are the
// game's: the tell gold, the fright blue (white blinks), the rage red with a maw, the eyes running
// home, the ambush melting into a black stain.
import type { GhostKind } from '../../../src/games/pacman/logic/actors/GhostModel';

export type AlienLook = 'drop' | 'lantern' | 'tick' | 'octo';
export type AlienState = 'hunt' | 'tell' | 'rage' | 'fright' | 'eyes' | 'mimic';
export interface AlienOpts {
	readonly lookX: number;
	readonly lookY: number;
	readonly time: number;
	/** Past points relative to (x, y), px, newest first. */
	readonly trail?: ReadonlyArray<{ x: number; y: number }>;
	/** The ambush: 0 the creature .. 1 a stain. */
	readonly fold?: number;
	readonly white?: boolean;
	readonly flashing?: boolean;
	/** The stain's eyes: 0 shut .. 1 open. */
	readonly eyeOpen?: number;
}

type Ctx = CanvasRenderingContext2D;
type RGB = readonly [number, number, number];

const KIND: Readonly<Record<GhostKind, RGB>> = {
	BLINKY: [240, 62, 52],
	PINKY: [250, 112, 206],
	INKY: [60, 206, 245],
	CLYDE: [252, 160, 48]
};
const TELL: RGB = [255, 206, 60];
const SCARED: RGB = [56, 86, 232];
const RAGE: RGB = [236, 40, 28];
const EYES: RGB = [255, 214, 90];
/** The time of the creature being drawn (for the maw). */
let NOW = 0;

/** Each kind's face: the eyes' size, slant (angry > 0), lids (left, right), pupil, a darting gaze. */
const FACE: Readonly<Record<GhostKind, { eye: number; slant: number; lidL: number; lidR: number; pupil: number; dart: number }>> = {
	BLINKY: { eye: 1, slant: 0.7, lidL: 0.3, lidR: 0.3, pupil: 0.5, dart: 0 },
	PINKY: { eye: 1, slant: -0.1, lidL: 0.05, lidR: 0.5, pupil: 0.5, dart: 0 },
	INKY: { eye: 1.18, slant: -0.25, lidL: 0, lidR: 0, pupil: 0.34, dart: 1 },
	CLYDE: { eye: 0.95, slant: -0.2, lidL: 0.5, lidR: 0.5, pupil: 0.55, dart: 0 }
};
const ARMS: Readonly<Record<GhostKind, number>> = { BLINKY: 8, PINKY: 9, INKY: 10, CLYDE: 8 };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (e0: number, e1: number, x: number) => {
	const k = clamp((x - e0) / (e1 - e0), 0, 1);
	return k * k * (3 - 2 * k);
};
const css = (c: RGB, k = 1, a = 1) => {
	const m = (v: number) => Math.round(k >= 1 ? v + (255 - v) * (k - 1) : v * k);
	return a >= 1 ? `rgb(${m(c[0])}, ${m(c[1])}, ${m(c[2])})` : `rgba(${m(c[0])}, ${m(c[1])}, ${m(c[2])}, ${a})`;
};
const kindSeed = (kind: GhostKind) => ['BLINKY', 'PINKY', 'INKY', 'CLYDE'].indexOf(kind);

function bodyColour(kind: GhostKind, st: AlienState, o: AlienOpts): RGB {
	if (st === 'fright') return o.white ? [232, 236, 252] : SCARED;
	if (st === 'rage') return RAGE;
	return KIND[kind];
}

function glow(c: Ctx, x: number, y: number, r: number, col: RGB, a: number): void {
	const g = c.createRadialGradient(x, y, 0, x, y, r);
	g.addColorStop(0, css(col, 1, a));
	g.addColorStop(1, css(col, 1, 0));
	c.fillStyle = g;
	c.fillRect(x - r, y - r, r * 2, r * 2);
}

function shadow(c: Ctx, S: number, w: number, y = 0.37): void {
	c.fillStyle = 'rgba(0, 0, 0, 0.34)';
	c.beginPath();
	c.ellipse(0, S * y, S * w, S * 0.06, 0, 0, Math.PI * 2);
	c.fill();
}

/** Two eyes centred on (cx, cy): `white` lit whites with a pupil on the heading; `dark` black
 *  shapes against a light (the lantern's window). Lids and slant by the kind; the states' looks. */
function eyes(
	c: Ctx,
	S: number,
	kind: GhostKind,
	st: AlienState,
	o: AlienOpts,
	cx: number,
	cy: number,
	size: number,
	style: 'white' | 'dark',
	lidCol: string
): void {
	const f = FACE[kind];
	const rage = st === 'rage';
	const fright = st === 'fright';
	const tell = st === 'tell';
	const gap = S * 0.09 * size;
	const rx = S * 0.068 * f.eye * size * (fright ? 0.6 : tell ? 1.1 : 1);
	const ry = S * 0.075 * f.eye * size * (fright ? 0.6 : tell ? 1.1 : 1);
	const slant = rage ? 0.85 : fright ? 0 : f.slant;
	for (const side of [-1, 1]) {
		c.save();
		c.translate(cx + side * gap, cy);
		c.beginPath();
		c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
		c.clip();
		if (style === 'white') {
			c.fillStyle = fright ? 'rgb(245, 248, 255)' : tell ? css(TELL, 1.25) : rage ? 'rgb(255, 244, 222)' : 'rgb(250, 250, 246)';
			c.fillRect(-rx, -ry, rx * 2, ry * 2);
			if (!fright) {
				const dart = f.dart * (Math.sin(o.time * 7.3) > 0.6 ? 1 : 0) * Math.sin(o.time * 2.1 + side);
				const pr = rx * (rage ? 0.3 : tell ? f.pupil * 0.6 : f.pupil);
				c.fillStyle = rage ? css(RAGE) : 'rgb(16, 10, 20)';
				c.beginPath();
				c.arc((o.lookX * 0.42 + dart * 0.35) * rx, o.lookY * 0.42 * ry, pr, 0, Math.PI * 2);
				c.fill();
			}
		} else {
			// dark against the window's light, a small catch of light on the heading
			c.fillStyle = 'rgb(12, 8, 14)';
			c.fillRect(-rx, -ry, rx * 2, ry * 2);
			c.fillStyle = 'rgba(255, 255, 255, 0.85)';
			c.beginPath();
			c.arc((o.lookX * 0.35 - 0.25) * rx, (o.lookY * 0.35 - 0.3) * ry, rx * 0.22, 0, Math.PI * 2);
			c.fill();
		}
		const lid = rage ? 0.42 : fright || tell ? 0 : side < 0 ? f.lidL : f.lidR;
		if (lid > 0 || slant !== 0) {
			c.fillStyle = lidCol;
			c.beginPath();
			const yl = -ry + ry * 2 * lid;
			const tilt = side * slant * ry * 0.9;
			c.moveTo(-rx * 1.3, -ry * 1.3);
			c.lineTo(rx * 1.3, -ry * 1.3);
			c.lineTo(rx * 1.3, yl - tilt);
			c.lineTo(-rx * 1.3, yl + tilt);
			c.closePath();
			c.fill();
		}
		c.restore();
	}
}

/** The fright's wavy mouth, the rage's chomping maw. */
function mouth(c: Ctx, S: number, st: AlienState, x: number, y: number, size: number, col: string): void {
	if (st === 'fright') {
		c.strokeStyle = col;
		c.lineWidth = S * 0.022 * size;
		c.lineCap = 'round';
		c.beginPath();
		for (let i = 0; i <= 6; i++) {
			const xx = x - S * 0.09 * size + (i / 6) * S * 0.18 * size;
			const yy = y + (i % 2 ? -1 : 1) * S * 0.016 * size;
			if (i) c.lineTo(xx, yy);
			else c.moveTo(xx, yy);
		}
		c.stroke();
	} else if (st === 'rage') {
		const mw = S * 0.1 * size;
		const chomp = 0.5 + 0.5 * Math.sin(NOW * 14);
		c.fillStyle = 'rgb(24, 6, 8)';
		c.beginPath();
		c.ellipse(x, y + S * 0.01, mw * 1.1, S * (0.035 + 0.025 * chomp) * size, 0, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = 'rgb(255, 240, 220)';
		c.beginPath();
		c.moveTo(x - mw, y - S * 0.01);
		for (let i = 0; i <= 6; i++) c.lineTo(x - mw + (i / 6) * mw * 2, y - S * 0.01 + (i % 2 ? S * 0.025 * size : 0));
		c.lineTo(x + mw, y - S * 0.02);
		c.closePath();
		c.fill();
	}
}

/** The ambush's stain: a black lacquer puddle with a sheen, its eyes opening now and then. */
function stain(c: Ctx, S: number, kind: GhostKind, o: AlienOpts, k: number): void {
	if (k <= 0) return;
	const r = S * 0.34 * k;
	c.fillStyle = 'rgb(10, 11, 14)';
	c.beginPath();
	c.ellipse(0, S * 0.12, r, r * 0.62, 0, 0, Math.PI * 2);
	c.fill();
	c.strokeStyle = `rgba(210, 222, 236, ${0.35 * k})`;
	c.lineWidth = S * 0.025;
	c.beginPath();
	c.ellipse(0, S * 0.12, r * 0.75, r * 0.4, 0, Math.PI * 1.1, Math.PI * 1.55);
	c.stroke();
	const open = o.eyeOpen ?? 0;
	if (k > 0.9 && open > 0.02) {
		glow(c, 0, S * 0.1, S * 0.2, KIND[kind], 0.3 * open);
		c.fillStyle = css(KIND[kind], 1.3);
		for (const side of [-1, 1]) {
			c.beginPath();
			c.ellipse(side * S * 0.07, S * 0.1, S * 0.04, S * 0.03 * open, 0, 0, Math.PI * 2);
			c.fill();
		}
	}
}

// ------------------------------------------------------------------------------------- the drop
function drawDrop(c: Ctx, S: number, kind: GhostKind, st: AlienState, o: AlienOpts): void {
	const t = o.time;
	const col = bodyColour(kind, st, o);
	const moving = (o.trail?.length ?? 0) > 0;
	// droplets left on the floor along its way, melting
	const tr = o.trail ?? [];
	for (const j of [3, 6]) {
		const p = tr[j];
		if (!p) continue;
		const k = j / 8;
		const r = S * 0.05 * (1 - k);
		c.fillStyle = css(col, 0.8, 0.9 * (1 - k));
		c.beginPath();
		c.ellipse(p.x, p.y + S * 0.3, r * 1.3, r * 0.8, 0, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = `rgba(255, 255, 255, ${0.6 * (1 - k)})`;
		c.beginPath();
		c.arc(p.x - r * 0.4, p.y + S * 0.3 - r * 0.3, r * 0.3, 0, Math.PI * 2);
		c.fill();
	}
	shadow(c, S, 0.27);
	glow(c, 0, 0, S * 0.48, col, 0.14);
	const b = moving ? Math.sin(t * 10 + kindSeed(kind)) : Math.sin(t * 3) * 0.5;
	c.save();
	c.translate(0, -b * S * 0.012);
	c.scale(1 - 0.03 * b, 1 + 0.04 * b);
	// the dome, the sides, the drips hanging (longer on the trailing side as it moves)
	const W = 0.29;
	const path = () => {
		c.beginPath();
		c.moveTo(-W * S, S * 0.12);
		c.arc(0, -S * 0.06, W * S, Math.PI, 0);
		c.lineTo(W * S, S * 0.12);
		const n = 4;
		for (let i = 0; i < n; i++) {
			const x0 = W - (i * 2 * W) / n;
			const x1 = W - ((i + 1) * 2 * W) / n;
			const mid = (x0 + x1) / 2;
			const lag = moving ? -o.lookX * (mid / W) * 0.05 : 0;
			const len = 0.1 + 0.05 * Math.sin(t * 3.4 + i * 1.7 + kindSeed(kind)) + lag + (moving ? 0.03 : 0);
			c.quadraticCurveTo(x0 * S, (0.2 + len) * S, mid * S, (0.2 + len) * S);
			c.quadraticCurveTo(x1 * S, (0.2 + len) * S, x1 * S, 0.17 * S);
		}
		c.closePath();
	};
	path();
	const g = c.createRadialGradient(-S * 0.12, -S * 0.18, S * 0.03, 0, 0, S * 0.42);
	g.addColorStop(0, css(col, 1.35));
	g.addColorStop(0.45, css(col));
	g.addColorStop(1, css(col, 0.5));
	c.fillStyle = g;
	c.fill();
	c.strokeStyle = css(col, 0.3);
	c.lineWidth = S * 0.04;
	c.lineJoin = 'round';
	c.stroke();
	// the lacquer's highlight
	c.fillStyle = 'rgba(255, 255, 255, 0.85)';
	c.beginPath();
	c.ellipse(-S * 0.13, -S * 0.21, S * 0.075, S * 0.04, -0.7, 0, Math.PI * 2);
	c.fill();
	c.fillStyle = 'rgba(255, 255, 255, 0.5)';
	c.beginPath();
	c.arc(-S * 0.03, -S * 0.27, S * 0.018, 0, Math.PI * 2);
	c.fill();
	const fx = o.lookX * S * 0.06;
	const fy = -S * 0.06 + o.lookY * S * 0.04;
	eyes(c, S, kind, st, o, fx, fy, 1, 'white', css(col, 0.75));
	mouth(c, S, st, fx, fy + S * 0.13, 1, 'rgb(245, 248, 255)');
	c.restore();
}

// ----------------------------------------------------------------------------------- the lantern
function drawLantern(c: Ctx, S: number, kind: GhostKind, st: AlienState, o: AlienOpts): void {
	const t = o.time;
	const col = bodyColour(kind, st, o);
	const win: RGB = st === 'tell' ? TELL : col;
	const moving = (o.trail?.length ?? 0) > 0;
	shadow(c, S, 0.25, 0.38);
	glow(c, 0, S * 0.05, S * 0.5, win, 0.18);
	const step = moving ? t * 12 + kindSeed(kind) : 0;
	const hop = moving ? Math.abs(Math.sin(step)) * S * 0.02 : 0;
	// two stubby feet stepping
	for (const side of [-1, 1]) {
		const lift = moving ? Math.max(0, Math.sin(step + (side > 0 ? Math.PI : 0))) * S * 0.035 : 0;
		c.fillStyle = 'rgb(14, 15, 20)';
		c.beginPath();
		c.ellipse(side * S * 0.12 + o.lookX * S * 0.02, S * 0.33 - lift, S * 0.065, S * 0.04, 0, 0, Math.PI * 2);
		c.fill();
	}
	c.save();
	c.translate(0, -hop);
	// the feelers: thin, curving up and back from the way, bulbs of light at the tips
	for (const side of [-1, 1]) {
		const sway = Math.sin(t * 3 + side) * 0.03 - o.lookX * 0.07;
		const bx = side * S * 0.08;
		const by = -S * 0.3;
		const tx = bx + (side * 0.07 + sway) * S;
		const ty = -S * 0.42;
		c.strokeStyle = 'rgb(14, 15, 20)';
		c.lineWidth = S * 0.022;
		c.lineCap = 'round';
		c.beginPath();
		c.moveTo(bx, by);
		c.quadraticCurveTo(bx + side * S * 0.02, -S * 0.4, tx, ty);
		c.stroke();
		glow(c, tx, ty, S * 0.06, win, 0.6);
		c.fillStyle = css(win, 1.3);
		c.beginPath();
		c.arc(tx, ty, S * 0.022, 0, Math.PI * 2);
		c.fill();
	}
	// the black lacquer shell
	c.beginPath();
	c.ellipse(0, -S * 0.02, S * 0.28, S * 0.33, 0, 0, Math.PI * 2);
	const g = c.createRadialGradient(-S * 0.1, -S * 0.16, S * 0.02, 0, 0, S * 0.38);
	g.addColorStop(0, 'rgb(58, 62, 74)');
	g.addColorStop(0.5, 'rgb(22, 23, 30)');
	g.addColorStop(1, 'rgb(8, 8, 11)');
	c.fillStyle = g;
	c.fill();
	c.strokeStyle = 'rgb(4, 4, 6)';
	c.lineWidth = S * 0.035;
	c.stroke();
	// the window, lit from inside, its light catching the shell's lower rim
	const wx = o.lookX * S * 0.04;
	const wy = -S * 0.04 + o.lookY * S * 0.025;
	const flick = 0.92 + 0.08 * Math.sin(t * 17 + kindSeed(kind));
	c.save();
	c.globalCompositeOperation = 'lighter';
	glow(c, wx, wy, S * 0.3, win, 0.35 * flick);
	c.restore();
	c.beginPath();
	c.ellipse(wx, wy, S * 0.205, S * 0.165, 0, 0, Math.PI * 2);
	const wg = c.createRadialGradient(wx, wy - S * 0.02, 0, wx, wy, S * 0.2);
	wg.addColorStop(0, css(win, 1.6));
	wg.addColorStop(0.55, css(win, 1.1 * flick));
	wg.addColorStop(1, css(win, 0.62));
	c.fillStyle = wg;
	c.fill();
	c.strokeStyle = 'rgb(6, 6, 8)';
	c.lineWidth = S * 0.03;
	c.stroke();
	// the shell's lacquer highlight
	c.strokeStyle = 'rgba(235, 240, 255, 0.7)';
	c.lineWidth = S * 0.03;
	c.beginPath();
	c.ellipse(0, -S * 0.02, S * 0.22, S * 0.27, 0, Math.PI * 1.12, Math.PI * 1.42);
	c.stroke();
	eyes(c, S, kind, st, o, wx + o.lookX * S * 0.02, wy - S * 0.01, 0.95, 'dark', css(win, 0.95));
	mouth(c, S, st, wx, wy + S * 0.1, 0.8, 'rgb(12, 8, 14)');
	c.restore();
}

// -------------------------------------------------------------------------------------- the tick
function drawTick(c: Ctx, S: number, kind: GhostKind, st: AlienState, o: AlienOpts): void {
	const t = o.time;
	const col = bodyColour(kind, st, o);
	const moving = (o.trail?.length ?? 0) > 0;
	const ang = Math.atan2(o.lookY, o.lookX);
	const fright = st === 'fright';
	const rage = st === 'rage';
	shadow(c, S, 0.26, 0.3);
	glow(c, 0, 0, S * 0.48, col, 0.12);
	const shiver = st === 'tell' ? Math.sin(t * 50) * S * 0.012 : 0;
	c.save();
	c.translate(shiver, 0);
	c.rotate(ang);
	// six legs, an alternating tripod; faster when frightened or enraged
	const speed = moving ? (fright || rage ? 22 : 15) : 2;
	c.lineCap = 'round';
	c.lineJoin = 'round';
	for (let p = 0; p < 3; p++) {
		const ax = S * (0.08 - p * 0.12);
		for (const side of [-1, 1]) {
			const ph = (p + (side > 0 ? 1 : 0)) % 2 ? Math.PI : 0;
			const sw = Math.sin(t * speed + ph) * S * (st === 'tell' ? 0.005 : 0.05);
			const kx = ax + S * (0.04 - p * 0.03) + sw * 0.6;
			const ky = side * S * 0.27;
			const fx = ax + S * (0.07 - p * 0.07) + sw;
			const fy = side * S * 0.38;
			c.strokeStyle = css(col, 0.32);
			c.lineWidth = S * 0.04;
			c.beginPath();
			c.moveTo(ax, side * S * 0.12);
			c.lineTo(kx, ky);
			c.lineTo(fx, fy);
			c.stroke();
		}
	}
	// the abdomen and the head, the carapace's colour, its light kept to the top left of the room
	const wide = kind === 'CLYDE' ? 1.12 : 1;
	const body = () => {
		c.beginPath();
		c.ellipse(-S * 0.07, 0, S * 0.22 * wide, S * 0.18 * wide, 0, 0, Math.PI * 2);
		c.moveTo(S * 0.27, 0);
		c.ellipse(S * 0.16, 0, S * 0.11, S * 0.115, 0, 0, Math.PI * 2);
	};
	body();
	c.fillStyle = css(col);
	c.fill();
	c.save();
	body();
	c.clip();
	const toLocal = (x: number, y: number) => [x * Math.cos(-ang) - y * Math.sin(-ang), x * Math.sin(-ang) + y * Math.cos(-ang)];
	const [dx, dy] = toLocal(S * 0.12, S * 0.12);
	c.fillStyle = css(col, 0.55);
	c.beginPath();
	c.ellipse(dx, dy, S * 0.3, S * 0.3, 0, 0, Math.PI * 2);
	c.fill();
	const [hx, hy] = toLocal(-S * 0.1, -S * 0.1);
	c.fillStyle = css(col, 1.3);
	c.beginPath();
	c.ellipse(hx, hy, S * 0.13, S * 0.11, 0, 0, Math.PI * 2);
	c.fill();
	// the kind's mark on the back
	c.fillStyle = css(col, 0.4, 0.8);
	if (kind === 'BLINKY') for (let i = 0; i < 3; i++) c.fillRect(-S * (0.16 - i * 0.07), -S * 0.015, S * 0.04, S * 0.03);
	else if (kind === 'PINKY')
		for (const sd of [-1, 1]) {
			c.beginPath();
			c.arc(-S * 0.09, sd * S * 0.08, S * 0.035, 0, Math.PI * 2);
			c.fill();
		}
	else if (kind === 'INKY') c.fillRect(-S * 0.27, -S * 0.02, S * 0.36, S * 0.04);
	c.restore();
	body();
	c.strokeStyle = css(col, 0.28);
	c.lineWidth = S * 0.035;
	c.stroke();
	// the gloss: a highlight placed by the room's light, not the body's turn
	const [gx, gy] = toLocal(-S * 0.09, -S * 0.1);
	c.fillStyle = 'rgba(255, 255, 255, 0.75)';
	c.beginPath();
	c.ellipse(gx, gy, S * 0.06, S * 0.035, -Math.PI / 4 - ang, 0, Math.PI * 2);
	c.fill();
	// the mandibles snapping
	const snap = rage ? 0.5 + 0.5 * Math.sin(t * 16) : 0.3 + 0.2 * Math.sin(t * 3);
	c.strokeStyle = css(col, 0.3);
	c.lineWidth = S * 0.03;
	for (const side of [-1, 1]) {
		c.beginPath();
		c.moveTo(S * 0.25, side * S * 0.04);
		c.quadraticCurveTo(S * 0.33, side * S * (0.06 + 0.04 * snap), S * 0.32, side * S * 0.005 * (1 - snap));
		c.stroke();
	}
	// the eyes on the head, looking ahead
	c.save();
	c.translate(S * 0.17, 0);
	c.rotate(Math.PI / 2);
	eyes(c, S, kind, st, { ...o, lookX: 0, lookY: -1 }, 0, 0, 0.85, 'white', css(col, 0.8));
	c.restore();
	c.restore();
}

// ------------------------------------------------------------------------------------ the octopus
function drawOcto(c: Ctx, S: number, kind: GhostKind, st: AlienState, o: AlienOpts): void {
	const t = o.time;
	const col = bodyColour(kind, st, o);
	const moving = (o.trail?.length ?? 0) > 0;
	const fright = st === 'fright';
	const rage = st === 'rage';
	const tell = st === 'tell';
	const n = ARMS[kind];
	const seed = kindSeed(kind);
	shadow(c, S, 0.3, 0.33);
	glow(c, 0, 0, S * 0.5, col, 0.14);
	// the jet's pulse: the mantle swells, the arms draw in and push out
	const pulse = Math.sin(t * (rage ? 9 : 5.5) + seed);
	const reach = (fright ? 0.62 : tell ? 1.05 : 1) * (0.9 + 0.1 * pulse);
	const amp = rage ? 0.7 : tell ? 0.12 : fright ? 0.5 : 0.38;
	const speed = rage ? 9 : fright ? 7 : 4.2;
	const R0 = 0.11;
	const LEN = 0.34;
	const SEG = 9;
	for (let a = 0; a < n; a++) {
		const base = (a / n) * Math.PI * 2 + seed * 0.4;
		const pts: Array<[number, number]> = [];
		let ang = base;
		let x = Math.cos(base) * R0 * S;
		let y = Math.sin(base) * R0 * S;
		pts.push([x, y]);
		for (let s = 1; s <= SEG; s++) {
			const u = s / SEG;
			// a wave down the arm, a curl at the tip; the arms stream back from its way
			ang += Math.sin(t * speed - u * 5 + a * 1.9) * amp * 0.35 + (fright ? 0.18 : 0) * Math.sign(Math.sin(base));
			const step = (LEN * reach * S) / SEG;
			x += Math.cos(ang) * step - (moving ? o.lookX * u * u * S * 0.03 : 0);
			y += Math.sin(ang) * step - (moving ? o.lookY * u * u * S * 0.03 : 0);
			const r = Math.hypot(x, y);
			const lim = 0.43 * S;
			if (r > lim) {
				x *= lim / r;
				y *= lim / r;
			}
			pts.push([x, y]);
		}
		// tapered: thick at the mantle, a thread at the tip; a lit edge along it
		c.lineCap = 'round';
		for (let s = 0; s < SEG; s++) {
			const u = s / SEG;
			c.strokeStyle = css(col, lerp(0.55, 0.8, u));
			c.lineWidth = S * lerp(0.07, 0.012, u);
			c.beginPath();
			c.moveTo(pts[s][0], pts[s][1]);
			c.lineTo(pts[s + 1][0], pts[s + 1][1]);
			c.stroke();
		}
		c.strokeStyle = css(col, 1.35, 0.6);
		c.lineWidth = S * 0.014;
		c.beginPath();
		c.moveTo(pts[1][0] - S * 0.008, pts[1][1] - S * 0.008);
		for (let s = 2; s < SEG - 2; s++) c.lineTo(pts[s][0] - S * 0.008, pts[s][1] - S * 0.008);
		c.stroke();
	}
	// the mantle: translucent-looking, a brighter core, the lacquer highlight
	const mr = S * 0.15 * (1 + 0.05 * pulse);
	c.beginPath();
	c.arc(0, 0, mr, 0, Math.PI * 2);
	const g = c.createRadialGradient(-S * 0.06, -S * 0.07, S * 0.01, 0, 0, mr);
	g.addColorStop(0, css(col, 1.45));
	g.addColorStop(0.55, css(col, 1.05));
	g.addColorStop(1, css(col, 0.6));
	c.fillStyle = g;
	c.fill();
	c.strokeStyle = css(col, 0.32);
	c.lineWidth = S * 0.032;
	c.stroke();
	c.fillStyle = 'rgba(255, 255, 255, 0.75)';
	c.beginPath();
	c.ellipse(-S * 0.08, -S * 0.1, S * 0.05, S * 0.028, -0.7, 0, Math.PI * 2);
	c.fill();
	const fx = o.lookX * S * 0.045;
	const fy = -S * 0.025 + o.lookY * S * 0.035;
	eyes(c, S, kind, st, o, fx, fy, 0.72, 'white', css(col, 0.8));
	mouth(c, S, st, fx, fy + S * 0.085, 0.65, 'rgb(245, 248, 255)');
}

export function drawAlien(c: Ctx, x: number, y: number, S: number, kind: GhostKind, st: AlienState, look: AlienLook, o: AlienOpts): void {
	NOW = o.time;
	c.save();
	c.translate(x, y);
	if (st === 'eyes') {
		// eaten: only its eyes run home
		glow(c, 0, 0, S * 0.25, EYES, 0.3);
		eyes(c, S, kind, 'hunt', o, 0, 0, 0.9, 'white', 'rgba(0, 0, 0, 0)');
		c.restore();
		return;
	}
	const fold = st === 'mimic' ? clamp(o.fold ?? 0, 0, 1) : 0;
	if (fold > 0) stain(c, S, kind, o, smooth(0.35, 0.85, fold));
	if (fold < 0.97) {
		c.save();
		c.globalAlpha *= 1 - smooth(0.6, 0.97, fold);
		c.translate(0, fold * S * 0.2);
		c.scale(lerp(1, 1.2, fold), lerp(1, 0.2, fold));
		const s = st === 'mimic' ? 'hunt' : st;
		if (look === 'drop') drawDrop(c, S, kind, s, o);
		else if (look === 'lantern') drawLantern(c, S, kind, s, o);
		else if (look === 'tick') drawTick(c, S, kind, s, o);
		else drawOcto(c, S, kind, s, o);
		c.restore();
	}
	c.restore();
}
