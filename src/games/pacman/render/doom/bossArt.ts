// The hell's boss and split art (the owner's picks of the `hell-weapons` prototype, 2026-11-28):
// the stunned boss's skulls and timer ring, the split's window as gold brackets, flesh chips by a
// hit's strength, the omen's cracks, the core (a heart in a cage of ribs), his forming on it, a
// flayed ghost eaten. In the «Плоть» language (`fleshPaint`). (x, y) is a centre in px, S the tile.
import { TAU, bloom, cel, ink, linear, radial, shadow } from './fleshPaint';
import type { Ctx, Tones } from './fleshPaint';

const BONE: Tones = { light: '#fff4dc', mid: '#e2cba2', shade: '#9a7c58' };
const BLOOD: Tones = { light: '#ff8a70', mid: '#d0281e', shade: '#6a0810' };

/** A tiny bone skull, `r` its radius. */
function skull(c: Ctx, x: number, y: number, r: number, S: number): void {
	cel(
		c,
		() => {
			c.beginPath();
			c.arc(x, y - r * 0.1, r, 0, TAU);
			c.rect(x - r * 0.55, y + r * 0.5, r * 1.1, r * 0.5);
		},
		BONE,
		x,
		y,
		r,
		S,
		0.5
	);
	c.fillStyle = '#2a0a08';
	for (const s of [-1, 1]) {
		c.beginPath();
		c.arc(x + s * r * 0.38, y - r * 0.1, r * 0.26, 0, TAU);
		c.fill();
	}
}

/** The stunned boss: three little skulls orbit over his horns, a timer ring under him runs down. */
export function stunOverlay(
	c: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	left: number
): void {
	// the timer: a thin bone-white arc on the floor under him, what is left of the stun
	c.save();
	c.strokeStyle = 'rgba(255,240,220,.75)';
	c.lineWidth = Math.max(1.5, S * 0.05);
	c.lineCap = 'round';
	c.beginPath();
	c.ellipse(x, y + S * 0.42, S * 0.5, S * 0.16, 0, -Math.PI / 2, -Math.PI / 2 + TAU * left);
	c.stroke();
	c.restore();
	// the skulls, behind him on the far half of the orbit, in front on the near half
	for (let k = 0; k < 3; k += 1) {
		const a = t * 4 + (k * TAU) / 3;
		const ox = Math.cos(a) * S * 0.42;
		const oy = Math.sin(a) * S * 0.12;
		skull(c, x + ox, y - S * 0.62 + oy, S * (0.085 + 0.02 * Math.sin(a)), S);
	}
}

/**
 * The split's window (all four eaten: he formed stunned, the rush and the Sting ×3, the Maw full):
 * warm light on the floor, along the corridor where he re-forms.
 */
export function splitLight(
	c: Ctx,
	x: number,
	y: number,
	S: number,
	elapsed: number,
	left: number,
	lane = { vertical: false, before: 2.42, after: 2.42 }
): void {
	c.save();
	c.translate(x, y);
	if (lane.vertical) c.rotate(Math.PI / 2);
	c.scale(S, S);
	c.globalAlpha *= Math.min(1, elapsed / 0.12, left / 0.18);
	c.globalCompositeOperation = 'screen';
	for (const [side, reach] of [
		[-1, lane.before],
		[1, lane.after]
	]) {
		c.save();
		c.scale(side * Math.min(2.42, reach), 0.43);
		const light = c.createRadialGradient(0, 0, 0.08, 0, 0, 1);
		light.addColorStop(0, 'rgba(255,195,99,0.82)');
		light.addColorStop(0.56, 'rgba(221,117,43,0.59)');
		light.addColorStop(0.84, 'rgba(158,76,23,0.35)');
		light.addColorStop(1, 'rgba(158,76,23,0)');
		c.fillStyle = light;
		c.fillRect(0, -1, 1, 2);
		c.restore();
	}
	c.restore();
}

/** Flesh chips thrown off the boss by a hit: `strength` 1 the Sting, 2 a rush or a glance, 3 the full hit. */
export function hitChips(
	c: Ctx,
	x: number,
	y: number,
	S: number,
	f: number,
	strength: number
): void {
	const n = strength * 4;
	const a = 1 - f;
	for (let k = 0; k < n; k += 1) {
		const ang = (k * TAU) / n + strength;
		const d = S * (0.2 + (0.25 + 0.2 * strength) * f);
		c.save();
		c.translate(x + Math.cos(ang) * d, y + Math.sin(ang) * d + S * 0.3 * f * f);
		c.rotate(ang + f * 4);
		c.globalAlpha *= a;
		cel(
			c,
			() => {
				c.beginPath();
				c.ellipse(0, 0, S * 0.035 * strength * 0.7 + 1, S * 0.025 * strength * 0.7 + 1, 0, 0, TAU);
			},
			BLOOD,
			0,
			0,
			S * 0.05,
			S,
			0.35
		);
		c.restore();
	}
}

/** The split's omen: cracks glowing through him as he shakes, a red pulse, drops falling. */
export function omen(c: Ctx, x: number, y: number, S: number, t: number, k: number): void {
	bloom(c, x, y, S * (0.8 + 0.3 * k), '255,70,40', 0.3 + 0.35 * k * (0.5 + 0.5 * Math.sin(t * 18)));
	c.save();
	c.strokeStyle = `rgba(255,200,120,${0.4 + 0.6 * k})`;
	c.lineWidth = Math.max(1, S * 0.03);
	c.lineCap = 'round';
	for (let i = 0; i < 6; i += 1) {
		const a = (i * TAU) / 6 + 0.3;
		const len = S * (0.12 + 0.3 * k);
		c.beginPath();
		c.moveTo(x, y);
		c.lineTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + S * 0.02);
		c.lineTo(x + Math.cos(a + 0.2) * len, y + Math.sin(a + 0.2) * len);
		c.stroke();
	}
	c.restore();
	for (let i = 0; i < 3; i += 1) {
		const u = (t * 1.5 + i / 3) % 1;
		c.fillStyle = BLOOD.mid;
		c.beginPath();
		c.ellipse(x + (i - 1) * S * 0.2, y + S * (0.3 + 0.3 * u), S * 0.03, S * 0.045, 0, 0, TAU);
		c.fill();
	}
}

function corePart(c: Ctx, fill: string | CanvasGradient, ink = '#220d14', width = 0.046) {
	c.fillStyle = fill;
	c.fill();
	coreStroke(c, ink, width);
}

function coreStroke(c: Ctx, color: string, width: number) {
	c.strokeStyle = color;
	c.lineWidth = width;
	c.lineCap = 'round';
	c.lineJoin = 'round';
	c.stroke();
}

/** The core at the split: a beating heart cradled by two pale ribs. */
export function core(c: Ctx, x: number, y: number, tile: number, time: number): void {
	const beat = Math.max(0, Math.sin(time * 5)) ** 4;
	shadow(c, x, y + tile * 0.19, tile * 0.35, tile * 0.12, 0.66);
	bloom(c, x, y, tile * 0.68, '236,63,29', 0.15 + beat * 0.06);
	c.save();
	c.translate(x, y);
	c.scale(tile, tile);
	// One large rib per side. The base is continuous under the heart.
	c.beginPath();
	c.moveTo(-0.32, 0.2);
	c.quadraticCurveTo(0, 0.39, 0.32, 0.2);
	c.lineTo(0.24, 0.345);
	c.quadraticCurveTo(0, 0.45, -0.25, 0.345);
	c.closePath();
	corePart(c, '#582932');
	c.save();
	c.scale(1 + beat * 0.065, 1 + beat * 0.095);
	c.beginPath();
	c.moveTo(-0.046, -0.17);
	c.bezierCurveTo(-0.17, -0.37, -0.34, -0.245, -0.318, -0.075);
	c.bezierCurveTo(-0.294, 0.099, -0.12, 0.156, 0.011, 0.318);
	c.bezierCurveTo(0.109, 0.268, 0.322, 0.081, 0.308, -0.119);
	c.bezierCurveTo(0.295, -0.363, 0.079, -0.379, -0.046, -0.17);
	c.closePath();
	corePart(c, radial(c, -0.135, -0.198, 0, 0.61, ['#ff9781', '#dc3946', '#6f1635']));
	c.beginPath();
	c.moveTo(-0.242, -0.143);
	c.quadraticCurveTo(-0.205, -0.241, -0.117, -0.191);
	coreStroke(c, '#ffca9e', 0.048);
	c.beginPath();
	c.moveTo(0.035, -0.163);
	c.bezierCurveTo(-0.018, -0.102, 0.071, 0.008, 0.042, 0.095);
	coreStroke(c, '#a4283c', 0.028);
	c.restore();

	for (const side of [-1, 1]) {
		c.save();
		c.scale(side, 1);
		c.rotate(side * 0.07);
		c.beginPath();
		c.moveTo(0.1, 0.325);
		c.bezierCurveTo(0.371, 0.385, 0.494, 0.14, 0.406, -0.081);
		c.quadraticCurveTo(0.357, -0.192, 0.24, -0.247);
		c.bezierCurveTo(0.361, -0.047, 0.343, 0.101, 0.238, 0.174);
		c.quadraticCurveTo(0.158, 0.229, 0.059, 0.239);
		c.closePath();
		corePart(c, linear(c, 0.33, -0.18, 0.2, 0.38, ['#f9ebce', '#e5c7a2', '#a16e58']));
		c.beginPath();
		c.moveTo(0.398, 0.049);
		c.quadraticCurveTo(0.389, 0.192, 0.281, 0.25);
		coreStroke(c, '#fff0d4', 0.036);
		c.restore();
	}
	c.restore();
}

/** The four running back into the core, then his forming on it: a flash and a ring, `f` 0..1. */
export function formFlash(c: Ctx, x: number, y: number, S: number, f: number): void {
	const a = 1 - f;
	bloom(c, x, y, S * 1.4, '255,120,70', 0.7 * a);
	c.save();
	c.strokeStyle = `rgba(255,200,160,${a})`;
	c.lineWidth = S * 0.06 * a + 1;
	c.beginPath();
	c.arc(x, y, S * (0.3 + 0.8 * f), 0, TAU);
	c.stroke();
	c.restore();
}

/**
 * A flayed ghost eaten in the split: it bursts into flesh, its two eyes fly, and the score rises in
 * bone-white with a dark edge, `f` 0..1.
 */
export function ghostEaten(
	c: Ctx,
	x: number,
	y: number,
	S: number,
	f: number,
	points: number
): void {
	const a = 1 - f;
	if (f < 0.25) bloom(c, x, y, S * 0.9, '255,230,210', 0.6 * (1 - f / 0.25));
	for (let k = 0; k < 9; k += 1) {
		const ang = (k * TAU) / 9 + 0.2;
		const d = S * (0.1 + 0.6 * f);
		c.save();
		c.translate(x + Math.cos(ang) * d, y + Math.sin(ang) * d + S * 0.35 * f * f);
		c.rotate(ang + f * 5);
		c.globalAlpha *= a;
		cel(
			c,
			() => {
				c.beginPath();
				c.ellipse(0, 0, S * 0.07, S * 0.045, 0, 0, TAU);
			},
			BLOOD,
			0,
			0,
			S * 0.07,
			S,
			0.4
		);
		c.restore();
	}
	// the two eyes
	for (const s of [-1, 1]) {
		const ex = x + s * S * (0.1 + 0.4 * f);
		const ey = y - S * (0.1 + 0.5 * f - 0.6 * f * f);
		c.save();
		c.globalAlpha *= a;
		c.fillStyle = radial(c, ex, ey, 0, S * 0.08, ['#ffffff', '#e8e0d8']);
		c.beginPath();
		c.arc(ex, ey, S * 0.08, 0, TAU);
		c.fill();
		ink(c, S, 0.4);
		c.fillStyle = '#1a0a08';
		c.beginPath();
		c.arc(ex + s * S * 0.02, ey, S * 0.035, 0, TAU);
		c.fill();
		c.restore();
	}
	// the score
	const ty = y - S * (0.3 + 0.6 * f);
	c.save();
	c.globalAlpha *= Math.min(1, a * 2);
	c.font = `700 ${Math.round(S * 0.42)}px "PT Sans Narrow","Arial Narrow",sans-serif`;
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	c.lineWidth = Math.max(2, S * 0.08);
	c.strokeStyle = '#1a0406';
	c.strokeText(`${points}`, x, ty);
	c.fillStyle = '#fff0d8';
	c.fillText(`${points}`, x, ty);
	c.restore();
}
