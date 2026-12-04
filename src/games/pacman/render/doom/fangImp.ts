// The three Fanged Imps from the owner’s v3 character sheet.

import { clamp } from '../common/math';
import { TAU, VEC } from './fleshPaint';
import type { Ctx, Dir } from './fleshPaint';
import { actorGlow, INK, inkPath } from './hellActorPaint';

export type ImpMode = 'walk' | 'scared' | 'spawn' | 'die';
export interface ImpState {
	readonly dir: Dir;
	readonly mode: ImpMode;
	readonly k: number;
	/** Bonehead, Big-Ears, Rhinoceros, in the brood’s existing order. */
	readonly kind: 0 | 1 | 2;
	readonly seed: number;
}

const IMP_PAL = [
	{ light: '#fff8eb', mid: '#f4e2c6', shade: '#bda07a', face: '#e84a32', acc: '#f66a44' },
	{ light: '#ffc49e', mid: '#f88a56', shade: '#a83820', face: null, acc: '#fff5e0' },
	{ light: '#f2b880', mid: '#cc6c36', shade: '#732c16', face: null, acc: '#ffffff' }
] as const;

function drawImpBody(ctx: Ctx, x: number, y: number, S: number, t: number, st: ImpState) {
	const [dx, dy] = VEC[st.dir];
	const pal = IMP_PAL[st.kind];
	const beat = (t * 3.4 + st.seed) % 1;
	const k = clamp(st.k, 0, 1);

	let hop = st.mode === 'walk' ? Math.sin(beat * Math.PI) : 0;
	let sx = 1,
		sy = 1,
		ox = 0,
		scale = 1,
		alpha = 1;
	if (st.mode === 'walk') {
		const land = beat < 0.16 ? 1 - beat / 0.16 : 0;
		sx = 1 + 0.18 * land - 0.06 * hop;
		sy = 1 - 0.18 * land + 0.1 * hop;
	} else if (st.mode === 'scared') {
		ox = Math.sin(t * 54) * 2.5 - dx * 5;
		sy = 0.92;
		hop = 0.15 * Math.abs(Math.sin(t * 14));
	} else if (st.mode === 'spawn') {
		scale = k < 0.7 ? (k / 0.7) * 1.16 : 1.16 - 0.16 * ((k - 0.7) / 0.3);
		hop = Math.sin(Math.min(1, k / 0.7) * Math.PI) * 1.35;
	} else if (st.mode === 'die') {
		sx = 1 + 0.55 * k;
		sy = 1 - 0.5 * k;
		alpha = clamp(1 - k * 1.2, 0, 1);
	}

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(S / 100, S / 100);
	ctx.beginPath();
	ctx.rect(-50, -50, 100, 100);
	ctx.clip();

	// Spawn grate fire slit beneath imp
	if (st.mode === 'spawn' && k < 0.55) {
		ctx.strokeStyle = '#ff8a34';
		ctx.lineWidth = 4.0;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-22, 26);
		ctx.lineTo(-7, 22);
		ctx.lineTo(5, 28);
		ctx.lineTo(22, 23);
		ctx.stroke();
	}

	// Die bone sparks & fading smoke puffs
	if (st.mode === 'die' && k > 0.05) {
		for (let i = 0; i < 6; i += 1) {
			const a = (i / 6) * TAU + 0.3;
			const d = 8 + k * 34;
			const px = Math.cos(a) * d,
				py = Math.sin(a) * d - k * 8;
			const sz = (1 - k) * 5.5;
			ctx.fillStyle = i % 2 === 0 ? '#fff6e4' : '#ff9648';
			ctx.beginPath();
			ctx.arc(px, py, Math.max(0.5, sz), 0, TAU);
			ctx.fill();
		}
	}

	if (alpha <= 0.02) {
		ctx.restore();
		return;
	}

	// Contact shadow
	ctx.fillStyle = `rgba(6,1,4,${(0.55 * alpha).toFixed(3)})`;
	ctx.beginPath();
	ctx.ellipse(ox * 0.4, 29, 20 * (1 - 0.25 * hop) * scale, 5.5 * scale, 0, 0, TAU);
	ctx.fill();

	const cy = 6 - hop * 13;
	ctx.globalAlpha *= alpha;
	ctx.translate(ox, cy);
	ctx.scale(scale, scale);
	ctx.translate(0, 22);
	ctx.scale(sx, sy);
	ctx.translate(0, -22);

	// 1. Whip-arrow tail behind imp
	const tb = st.dir === 'LEFT' ? 1 : st.dir === 'RIGHT' ? -1 : 0.7;
	const whip = Math.sin(t * 9.5 + st.seed * 6) * 5.5;
	const tx0 = tb * 16,
		ty0 = 10,
		tx1 = tb * 33,
		ty1 = -6 + whip;
	ctx.strokeStyle = INK;
	ctx.lineWidth = 6.2;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(tx0, ty0);
	ctx.quadraticCurveTo(tb * 27, 13, tx1, ty1);
	ctx.stroke();
	ctx.strokeStyle = pal.shade;
	ctx.lineWidth = 2.8;
	ctx.stroke();
	const tipP = () => {
		ctx.beginPath();
		ctx.moveTo(tx1 - tb * 3, ty1 - 5);
		ctx.lineTo(tx1 + tb * 7, ty1 - 2);
		ctx.lineTo(tx1 - tb * 2, ty1 + 5);
		ctx.closePath();
	};
	tipP();
	ctx.fillStyle = pal.acc;
	ctx.fill();
	inkPath(ctx, tipP, 2.8);

	// 2. Two bouncy stubby legs
	const legSwing = st.mode === 'walk' ? Math.sin(beat * TAU) * 4.5 : 0;
	for (const side of [-1, 1]) {
		const lx = side * 10,
			ly = 19 + (side === -1 ? legSwing : -legSwing) * 0.4;
		const legP = () => {
			ctx.beginPath();
			ctx.ellipse(lx, ly, 6.2, 5.2, 0, 0, TAU);
		};
		legP();
		ctx.fillStyle = pal.shade;
		ctx.fill();
		inkPath(ctx, legP, 3.6);
	}

	// 3. Kind-specific horns / arrow ears
	const droop = st.mode === 'scared' ? 6 : 0;
	if (st.kind === 0) {
		for (const side of [-1, 1]) {
			const hp = () => {
				ctx.beginPath();
				ctx.moveTo(side * 8, -16);
				ctx.lineTo(side * 19, -31 + droop);
				ctx.lineTo(side * 20, -11);
				ctx.closePath();
			};
			hp();
			ctx.fillStyle = pal.acc;
			ctx.fill();
			inkPath(ctx, hp, 3.6);
		}
	} else if (st.kind === 1) {
		for (const side of [-1, 1]) {
			const ep = () => {
				ctx.beginPath();
				ctx.moveTo(side * 14, -14);
				ctx.lineTo(side * 37, -23 + droop * 1.4);
				ctx.lineTo(side * 22, 1 + droop * 0.5);
				ctx.closePath();
			};
			ep();
			ctx.fillStyle = pal.mid;
			ctx.fill();
			inkPath(ctx, ep, 3.8);
		}
	}

	// 4. Compact imp body
	const bodyP = () => {
		ctx.beginPath();
		ctx.ellipse(0, -1, st.kind === 2 ? 24 : 21.5, 20.5, 0, 0, TAU);
	};
	bodyP();
	ctx.fillStyle = pal.mid;
	ctx.fill();
	ctx.save();
	bodyP();
	ctx.clip();
	ctx.fillStyle = pal.light;
	ctx.beginPath();
	ctx.ellipse(-4, -9, 16, 11, -0.2, 0, TAU);
	ctx.fill();
	ctx.fillStyle = pal.shade;
	ctx.fillRect(-26, 10, 52, 14);
	// Kind 0 (Костяшка): crimson inner face mask on ivory body!
	if (pal.face) {
		ctx.fillStyle = pal.face;
		ctx.beginPath();
		ctx.ellipse(dx * 3.5, 1 + dy * 2, 15.5, 13.5, 0, 0, TAU);
		ctx.fill();
	}
	ctx.restore();
	inkPath(ctx, bodyP, 4.4);

	// 5. Eyes & Fanged Grin
	const fx = dx * 4.0,
		fy = dy * 2.5;
	const scared = st.mode === 'scared';
	for (const side of [-1, 1]) {
		const ex = side * 8.5 + fx,
			ey = -5 + fy,
			er = scared ? 7.2 : 6.0;
		const ep = () => {
			ctx.beginPath();
			ctx.arc(ex, ey, er, 0, TAU);
		};
		ep();
		ctx.fillStyle = '#ffffff';
		ctx.fill();
		ctx.save();
		ep();
		ctx.clip();
		ctx.fillStyle = INK;
		ctx.beginPath();
		ctx.arc(ex + dx * 2.2, ey + dy * 1.8, scared ? 2.1 : 3.0, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.arc(ex + dx * 2.2 - 1, ey + dy * 1.8 - 1, 1.0, 0, TAU);
		ctx.fill();
		if (!scared) {
			ctx.fillStyle = pal.face || pal.mid;
			ctx.beginPath();
			ctx.moveTo(ex - 9, ey - 9);
			ctx.lineTo(ex + 9, ey - 9);
			ctx.lineTo(ex + 9, ey - 3 - side * 2.5);
			ctx.lineTo(ex - 9, ey - 3 + side * 2.5);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, ep, 3.0);
	}

	if (st.kind === 2) {
		// Носорожек: thick white nose horn
		const nh = () => {
			ctx.beginPath();
			ctx.moveTo(-6 + fx, 2 + fy);
			ctx.quadraticCurveTo(fx, -14 + fy, 2 + fx, -22 + fy);
			ctx.quadraticCurveTo(8 + fx, -8 + fy, 6 + fx, 2 + fy);
			ctx.closePath();
		};
		nh();
		ctx.fillStyle = '#ffffff';
		ctx.fill();
		inkPath(ctx, nh, 3.4);
	}

	if (scared) {
		ctx.strokeStyle = INK;
		ctx.lineWidth = 3.2;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-9 + fx, 9 + fy);
		ctx.lineTo(-4 + fx, 6 + fy);
		ctx.lineTo(0 + fx, 10 + fy);
		ctx.lineTo(4 + fx, 6 + fy);
		ctx.lineTo(9 + fx, 9 + fy);
		ctx.stroke();
	} else {
		ctx.strokeStyle = INK;
		ctx.lineWidth = 3.4;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-10 + fx, 7 + fy);
		ctx.quadraticCurveTo(fx, 13 + fy, 11 + fx, 6 + fy);
		ctx.stroke();
		const fp = () => {
			ctx.beginPath();
			ctx.moveTo(4 + fx, 8 + fy);
			ctx.lineTo(7 + fx, 15.5 + fy);
			ctx.lineTo(10 + fx, 7 + fy);
			ctx.closePath();
		};
		fp();
		ctx.fillStyle = '#ffffff';
		ctx.fill();
		inkPath(ctx, fp, 2.2);
	}

	ctx.restore();
}

export function drawImp(ctx: Ctx, x: number, y: number, S: number, t: number, st: ImpState): void {
	drawImpBody(ctx, x, y, S, t, st);
	if (st.mode === 'spawn' && st.k < 0.55) {
		actorGlow(ctx, 'fire', x, y + S * 0.24, S * 0.38, 0.58 * (1 - st.k / 0.55));
	} else if (st.mode === 'die' && st.k < 0.45) {
		actorGlow(ctx, 'fire', x, y, S * 0.42, 0.45 * (1 - st.k / 0.45));
	}
	if (st.mode === 'die') {
		for (let i = 0; i < 6; i += 1) {
			const u = (st.k - i * 0.08) / 0.6;
			if (u <= 0 || u >= 1) continue;
			const seed = Math.sin(i * 127.1 + 7 * 311.7) * 43758.5453;
			const angle = (seed - Math.floor(seed)) * TAU;
			const d = S * (0.16 + 0.28 * Math.sqrt(u));
			actorGlow(
				ctx,
				'steam',
				x + Math.cos(angle) * d,
				y + Math.sin(angle) * d - S * 0.1 * u,
				S * (0.1 + 0.14 * u),
				Math.sin(u * Math.PI) * 0.52
			);
		}
	}
}
