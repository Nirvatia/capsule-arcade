// The three Fanged Imps from the owner’s v5 character sheet.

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
	{ light: '#fff4e0', mid: '#dfc8a4', shade: '#8f704e', horn: '#f2613b', tailTip: '#f2613b' },

	{ light: '#ffbc8e', mid: '#e87a4a', shade: '#8c321c', horn: '#fff4e0', tailTip: '#fff4e0' },

	{ light: '#ffb2a6', mid: '#d85a56', shade: '#781c22', horn: '#fff6e4', tailTip: '#fff6e4' }
] as const;

function drawImpBody(
	ctx: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	st: ImpState,
	k: number
): void {
	const [dx, dy] = VEC[st.dir];
	const pal = IMP_PAL[st.kind];
	const beat = (t * 3.4 + st.seed) % 1;

	let hop = st.mode === 'walk' ? Math.sin(beat * Math.PI) : 0;
	let sx = 1,
		sy = 1,
		ox = 0,
		scale = 1,
		alpha = 1;
	if (st.mode === 'walk') {
		const land = beat < 0.16 ? 1 - beat / 0.16 : 0;
		sx = 1 + 0.17 * land - 0.06 * hop;
		sy = 1 - 0.17 * land + 0.09 * hop;
	} else if (st.mode === 'scared') {
		ox = Math.sin(t * 54) * 2.2 - dx * 4.5;
		sy = 0.91;
		hop = 0.14 * Math.abs(Math.sin(t * 14));
	} else if (st.mode === 'spawn') {
		scale = k < 0.7 ? (k / 0.7) * 1.14 : 1.14 - 0.14 * ((k - 0.7) / 0.3);
		hop = Math.sin(Math.min(1, k / 0.7) * Math.PI) * 1.3;
	} else if (st.mode === 'die') {
		sx = 1 + 0.5 * k;
		sy = 1 - 0.48 * k;
		alpha = Math.max(0, 1 - k * 1.25);
	}

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(S / 100, S / 100);
	ctx.beginPath();
	ctx.rect(-47, -47, 94, 94);
	ctx.clip();

	// Spawn glowing crack between grate slats
	if (st.mode === 'spawn' && k < 0.58) {
		ctx.strokeStyle = '#ff8c38';
		ctx.lineWidth = 4.2;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-22, 26);
		ctx.lineTo(-7, 22);
		ctx.lineTo(5, 28);
		ctx.lineTo(22, 23);
		ctx.stroke();
		ctx.strokeStyle = '#fff4bd';
		ctx.lineWidth = 1.8;
		ctx.stroke();
	}

	// Die bone sparks
	if (st.mode === 'die' && k > 0.05) {
		for (let i = 0; i < 6; i += 1) {
			const a = (i / 6) * TAU + 0.3,
				d = 8 + k * 32;
			const px = Math.cos(a) * d,
				py = Math.sin(a) * d - k * 7,
				sz = (1 - k) * 5.2;
			ctx.fillStyle = i % 2 === 0 ? pal.light : '#ff9648';
			ctx.beginPath();
			ctx.arc(px, py, Math.max(0.5, sz), 0, TAU);
			ctx.fill();
		}
	}
	if (alpha <= 0.02) {
		ctx.restore();
		return;
	}

	// Ground contact shadow
	ctx.fillStyle = `rgba(6,1,4,${(0.55 * alpha).toFixed(3)})`;
	ctx.beginPath();
	ctx.ellipse(ox * 0.4, 29, 19 * (1 - 0.25 * hop) * scale, 5.2 * scale, 0, 0, TAU);
	ctx.fill();

	const cy = 6 - hop * 12;
	ctx.globalAlpha *= alpha;
	ctx.translate(ox, cy);
	ctx.scale(scale, scale);
	ctx.translate(0, 22);
	ctx.scale(sx, sy);
	ctx.translate(0, -22);

	// The arrow-tip tail tucks when scared.
	const scared = st.mode === 'scared';
	const tb = st.dir === 'LEFT' ? 1 : st.dir === 'RIGHT' ? -1 : 0.7;
	const whip = Math.sin(t * 9.5 + st.seed * 6) * (scared ? 2.0 : 5.5);
	const tx0 = tb * 15,
		ty0 = 10;
	const tx1 = scared ? tb * 21 : tb * 31;
	const ty1 = scared ? 14 + whip : -6 + whip;
	ctx.strokeStyle = INK;
	ctx.lineWidth = 6.0;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(tx0, ty0);
	ctx.quadraticCurveTo(tb * (scared ? 22 : 26), scared ? 18 : 13, tx1, ty1);
	ctx.stroke();
	ctx.strokeStyle = pal.shade;
	ctx.lineWidth = 2.6;
	ctx.stroke();
	const tipP = () => {
		ctx.beginPath();
		ctx.moveTo(tx1 - tb * 3, ty1 - 4.5);
		ctx.lineTo(tx1 + tb * 6.5, ty1 - 1.5);
		ctx.lineTo(tx1 - tb * 2, ty1 + 4.5);
		ctx.closePath();
	};
	tipP();
	ctx.fillStyle = pal.tailTip;
	ctx.fill();
	inkPath(ctx, tipP, 2.6);

	// Stubby legs.
	const legSwing = st.mode === 'walk' ? Math.sin(beat * TAU) * 4.2 : 0;
	for (const side of [-1, 1]) {
		const lx = side * 9.5,
			ly = 18.5 + (side === -1 ? legSwing : -legSwing) * 0.4;
		const legP = () => {
			ctx.beginPath();
			ctx.ellipse(lx, ly, 5.8, 4.8, 0, 0, TAU);
		};
		legP();
		ctx.fillStyle = pal.shade;
		ctx.fill();
		inkPath(ctx, legP, 3.5);
	}

	// Horns or bat ears by kind.
	const droop = scared ? 7 : 0;
	if (st.kind === 0) {
		// Bonehead has stubby coral horns.
		for (const side of [-1, 1]) {
			const hp = () => {
				ctx.beginPath();
				ctx.moveTo(side * 7.5, -15);
				ctx.lineTo(side * 18, -29 + droop);
				ctx.lineTo(side * 19, -10);
				ctx.closePath();
			};
			hp();
			ctx.fillStyle = pal.horn;
			ctx.fill();
			inkPath(ctx, hp, 3.5);
		}
	} else if (st.kind === 1) {
		// Big-Ears has pointed bat ears.
		for (const side of [-1, 1]) {
			const ep = () => {
				ctx.beginPath();
				ctx.moveTo(side * 13, -13);
				ctx.lineTo(side * (scared ? 30 : 36), -21 + droop * 1.6);
				ctx.lineTo(side * 20, 2 + droop * 0.5);
				ctx.closePath();
			};
			ep();
			ctx.fillStyle = pal.mid;
			ctx.fill();
			ctx.save();
			ep();
			ctx.clip();
			ctx.fillStyle = pal.light;
			ctx.beginPath();
			ctx.arc(side * 22, -12, 9, 0, TAU);
			ctx.fill();
			ctx.restore();
			inkPath(ctx, ep, 3.6);
		}
	}

	// Compact body.
	const bodyP = () => {
		ctx.beginPath();
		ctx.ellipse(0, -1, st.kind === 2 ? 22.5 : 20.5, 19.5, 0, 0, TAU);
	};
	bodyP();
	ctx.fillStyle = pal.mid;
	ctx.fill();
	ctx.save();
	bodyP();
	ctx.clip();
	ctx.fillStyle = pal.light;
	ctx.beginPath();
	ctx.ellipse(-4, -9, 15.5, 10.5, -0.2, 0, TAU);
	ctx.fill();
	ctx.fillStyle = pal.shade;
	ctx.fillRect(-25, 9.5, 50, 14);
	ctx.restore();
	inkPath(ctx, bodyP, 4.2);

	// Eyes and single-fang grin.
	const fx = dx * 3.8,
		fy = dy * 2.4;
	for (const side of [-1, 1]) {
		const ex = side * 8.2 + fx,
			ey = -5 + fy,
			er = scared ? 7.0 : 5.8;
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
		ctx.arc(ex + dx * 2.0, ey + dy * 1.6, scared ? 2.0 : 2.9, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.arc(ex + dx * 2.0 - 0.9, ey + dy * 1.6 - 0.9, 0.95, 0, TAU);
		ctx.fill();
		if (!scared) {
			ctx.fillStyle = pal.mid;
			ctx.beginPath();
			ctx.moveTo(ex - 9, ey - 9);
			ctx.lineTo(ex + 9, ey - 9);
			ctx.lineTo(ex + 9, ey - 2.8 - side * 2.4);
			ctx.lineTo(ex - 9, ey - 2.8 + side * 2.4);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, ep, 2.9);
	}

	// Rhinoceros has one bone horn.
	if (st.kind === 2) {
		const nh = () => {
			ctx.beginPath();
			ctx.moveTo(-5.8 + fx, 2.5 + fy);
			ctx.quadraticCurveTo(fx, -13 + fy, 2 + fx, -21 + fy);
			ctx.quadraticCurveTo(7.8 + fx, -7.5 + fy, 5.8 + fx, 2.5 + fy);
			ctx.closePath();
		};
		nh();
		ctx.fillStyle = pal.horn;
		ctx.fill();
		inkPath(ctx, nh, 3.2);
	}

	if (scared) {
		// Small open mouth when scared.
		const om = () => {
			ctx.beginPath();
			ctx.ellipse(fx, 8.5 + fy, 4.2, 5.2, 0, 0, TAU);
		};
		om();
		ctx.fillStyle = '#26060c';
		ctx.fill();
		inkPath(ctx, om, 2.8);
	} else {
		ctx.strokeStyle = INK;
		ctx.lineWidth = 3.2;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-9.5 + fx, 7 + fy);
		ctx.quadraticCurveTo(fx, 12.5 + fy, 10.5 + fx, 6 + fy);
		ctx.stroke();
		// Cheeky single white fang
		const fp = () => {
			ctx.beginPath();
			ctx.moveTo(3.5 + fx, 8 + fy);
			ctx.lineTo(6.5 + fx, 15.0 + fy);
			ctx.lineTo(9.5 + fx, 7 + fy);
			ctx.closePath();
		};
		fp();
		ctx.fillStyle = '#ffffff';
		ctx.fill();
		inkPath(ctx, fp, 2.1);
	}

	ctx.restore();
}

export function drawImp(ctx: Ctx, x: number, y: number, S: number, t: number, st: ImpState): void {
	const k = clamp(st.k, 0, 1);
	drawImpBody(ctx, x, y, S, t, st, k);
	if (st.mode === 'spawn' && k < 0.55) {
		actorGlow(ctx, 'fire', x, y + S * 0.24, S * 0.36, 0.56 * (1 - k / 0.55));
	} else if (st.mode === 'die' && k < 0.45) {
		actorGlow(ctx, 'fire', x, y, S * 0.4, 0.42 * (1 - k / 0.45));
	}
	if (st.mode === 'die') {
		for (let i = 0; i < 6; i += 1) {
			const u = (k - i * 0.08) / 0.6;
			if (u <= 0 || u >= 1) continue;
			const seed = Math.sin(i * 127.1 + 7 * 311.7) * 43758.5453;
			const angle = (seed - Math.floor(seed)) * TAU;
			const d = S * (0.15 + 0.25 * Math.sqrt(u));
			actorGlow(
				ctx,
				'steam',
				x + Math.cos(angle) * d,
				y + Math.sin(angle) * d - S * 0.1 * u,
				S * (0.09 + 0.12 * u),
				Math.sin(u * Math.PI) * 0.52
			);
		}
	}
}
