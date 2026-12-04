// The Horned Tooth boss from the owner’s v3 character sheet.

import { clamp } from '../common/math';
import { TAU, VEC } from './fleshPaint';
import type { Ctx, Dir } from './fleshPaint';
import { actorGlow, INK, inkPath } from './hellActorPaint';

export type BossMode =
	| 'chase'
	| 'windup'
	| 'dash'
	| 'charge'
	| 'cast'
	| 'recover'
	| 'hit'
	| 'stunned'
	| 'gloat'
	| 'omen';

export interface BossState {
	readonly dir: Dir;
	readonly phase: 1 | 2 | 3;
	readonly mode: BossMode;
	readonly noShadow?: boolean;
	readonly k: number;
	readonly look: { readonly x: number; readonly y: number };
}

const BOSS_PAL = {
	1: {
		light: '#ff9c76',
		mid: '#ea4c32',
		shade: '#7d161a',
		hornLit: '#fff8e8',
		hornMid: '#e3caa2',
		hornDark: '#8f6f4d',
		hornGroove: '#6e4e34',
		hornTip: null,
		eyeSclera: '#ffffff',
		eyePupil: '#140306',
		eyeIris: null,
		socketDark: false,
		scars: false,
		crest: 0
	},
	2: {
		light: '#ffb06e',
		mid: '#e43d22',
		shade: '#6b0e12',
		hornLit: '#fff4dc',
		hornMid: '#d9be96',
		hornDark: '#856242',
		hornGroove: '#4a2a1e',
		hornTip: 'amber',
		eyeSclera: '#fff8e0',
		eyePupil: '#180206',
		eyeIris: '#ff6622',
		socketDark: false,
		scars: true,
		crest: 1
	},
	3: {
		// «Белокостный Тиран» — calcified matte ivory hide + charcoal sockets + crimson cheek scars!
		light: '#fffaf0',
		mid: '#e8cfa8',
		shade: '#9c7854',
		hornLit: '#544c58',
		hornMid: '#302a34',
		hornDark: '#18141c',
		hornGroove: '#fff3d6',
		hornTip: 'coral',
		eyeSclera: '#16040a',
		eyePupil: '#ff4824',
		eyeIris: '#ffd84a',
		socketDark: true,
		scars: true,
		crest: 2
	}
} as const;

function solveBossPose(st: BossState, t: number) {
	const [dx, dy] = VEC[st.dir];
	const m = st.mode;
	const k = clamp(st.k, 0, 1);
	const breath = Math.sin(t * 2.9) * 0.024;
	const p = {
		sx: 1 - breath,
		sy: 1 + breath,
		ox: 0,
		oy: Math.sin(t * 5.6) * 1.0,
		lean: dx * 0.065,
		faceX: dx * 4.2,
		faceY: dy * 2.6,
		browSlant: 0.28,
		browDrop: 0,
		browAsym: 0,
		mouthMode: 'sneer',
		mouthOpen: 0,
		eyeMode: 'normal',
		hitFlash: 0,
		hornTwitch: 0,
		omenPulse: 0
	};
	if (m === 'windup') {
		p.sx = 1 + 0.1 * k;
		p.sy = 1 - 0.14 * k;
		p.ox = -dx * 2.8 * k + Math.sin(t * 62) * 1.1 * k;
		p.oy = 3.2 * k - dy * 1.5 * k;
		p.lean = -dx * 0.08 * k;
		p.browSlant = 0.56;
		p.browDrop = 3.4 * k;
		p.mouthMode = 'clench';
		p.eyeMode = 'glare';
	} else if (m === 'charge') {
		p.sx = 1 + 0.07 * k;
		p.sy = 1 + 0.07 * k;
		p.ox = Math.sin(t * 54) * 1.3 * k;
		p.oy = -1.6 * k;
		p.browSlant = 0.58;
		p.browDrop = 2.4 * k;
		p.mouthMode = 'clench';
		p.eyeMode = 'glare';
	} else if (m === 'cast') {
		const sh = (1 - k * 0.6) * 2.0;
		p.sx = 1.06 - 0.06 * k;
		p.sy = 1.07 - 0.07 * k;
		p.ox = Math.sin(t * 72) * sh;
		p.oy = -2.0 * (1 - k * 0.5);
		p.browSlant = 0.64;
		p.mouthMode = 'roar';
		p.mouthOpen = 1.0 - 0.3 * k;
		p.eyeMode = 'blaze';
	} else if (m === 'recover') {
		const pant = Math.sin(t * 8.2);
		p.sx = 1.04 - 0.02 * pant;
		p.sy = 0.94 + 0.03 * pant;
		p.oy = 2.4 - 0.8 * pant;
		p.browSlant = -0.14;
		p.mouthMode = 'pant';
		p.mouthOpen = 0.45 + 0.25 * pant;
		p.eyeMode = 'tired';
	} else if (m === 'hit') {
		const imp = Math.sin(Math.min(1, k * 1.85) * Math.PI);
		p.sx = 1 + 0.1 * imp;
		p.sy = 1 - 0.12 * imp;
		p.ox = -dx * 4.4 * imp;
		p.oy = 1.8 * imp;
		p.lean = -dx * 0.11 * imp;
		p.mouthMode = 'wince';
		p.eyeMode = 'wince';
		p.hitFlash = clamp((1 - k * 1.75) * 0.85, 0, 1);
		p.hornTwitch = imp * 0.14;
	} else if (m === 'stunned') {
		const wob = Math.sin(t * 2.5);
		p.sx = 1.05;
		p.sy = 0.91;
		p.oy = 3.2 + Math.abs(wob);
		p.lean = wob * 0.085;
		p.browSlant = -0.32 + Math.sin(t * 5.0) * 0.14;
		p.browAsym = Math.cos(t * 4.2) * 0.28;
		p.mouthMode = 'stunned';
		p.eyeMode = 'stunned';
	} else if (m === 'gloat') {
		const laugh = Math.abs(Math.sin(t * 9.0));
		p.sx = 1 - 0.025 * laugh;
		p.sy = 1 + 0.05 * laugh;
		p.oy = -2.4 * laugh;
		p.lean = -0.05 + 0.03 * Math.sin(t * 4.5);
		p.browSlant = 0.18;
		p.browAsym = 0.38;
		p.mouthMode = 'gloat';
		p.mouthOpen = 0.3 + 0.2 * laugh;
		p.eyeMode = 'glare';
	} else if (m === 'omen') {
		const amp = 1.2 + 2.6 * k;
		p.ox = Math.sin(t * 78) * amp;
		p.oy = Math.cos(t * 66) * amp * 0.65;
		p.sx = 1 + 0.06 * k;
		p.sy = 1 + 0.06 * k;
		p.browSlant = 0.58;
		p.mouthMode = 'roar';
		p.mouthOpen = 0.35 + 0.6 * k;
		p.eyeMode = 'blaze';
		p.omenPulse = k;
	}
	return p;
}

function drawBossBody(
	ctx: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	st: BossState,
	pose: ReturnType<typeof solveBossPose>
) {
	const phase = st.phase;
	const pal = BOSS_PAL[phase];
	const p = pose;
	const look = st.look;

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(S / 100, S / 100);
	ctx.beginPath();
	ctx.rect(-50, -50, 100, 100);
	ctx.clip();

	// Contact shadow
	if (!st.noShadow) {
		ctx.fillStyle = 'rgba(6,1,4,0.68)';
		ctx.beginPath();
		ctx.ellipse(p.ox * 0.4, 42.5, 31 * p.sx, 5.4, 0, 0, TAU);
		ctx.fill();
	}

	ctx.save();
	ctx.translate(p.ox, p.oy);
	ctx.translate(0, 41);
	ctx.scale(p.sx, p.sy);
	ctx.translate(0, -41);
	ctx.rotate(p.lean);

	// 1. Crown Bone Crest (Phase 2: 3-spike crest; Phase 3: taller double bone crown)
	if (pal.crest > 0) {
		const crestP = () => {
			ctx.beginPath();
			if (pal.crest === 1) {
				ctx.moveTo(-17, -25);
				ctx.lineTo(-14, -41.5);
				ctx.lineTo(-6, -31);
				ctx.lineTo(0, -46.2);
				ctx.lineTo(6, -31);
				ctx.lineTo(14, -41.5);
				ctx.lineTo(17, -25);
			} else {
				ctx.moveTo(-19, -24);
				ctx.lineTo(-17, -43.5);
				ctx.lineTo(-9, -32);
				ctx.lineTo(-4, -46.5);
				ctx.lineTo(0, -35);
				ctx.lineTo(4, -46.5);
				ctx.lineTo(9, -32);
				ctx.lineTo(17, -43.5);
				ctx.lineTo(19, -24);
			}
			ctx.closePath();
		};
		crestP();
		ctx.fillStyle = phase === 3 ? '#fffaf0' : pal.hornLit;
		ctx.fill();
		ctx.save();
		crestP();
		ctx.clip();
		ctx.fillStyle = phase === 3 ? '#ea4c32' : pal.hornDark;
		ctx.fillRect(phase === 3 ? -20 : 2, -47, phase === 3 ? 40 : 16, phase === 3 ? 7 : 22);
		ctx.restore();
		inkPath(ctx, crestP, 4.0);
	}

	// 2. Massive Curled Ram Horns strictly within [-46.8..46.8]
	const hornShift = p.faceX * 0.25;
	for (const side of [-1, 1]) {
		ctx.save();
		if (p.hornTwitch > 0) {
			ctx.translate(side * 18, -18);
			ctx.rotate(side * p.hornTwitch);
			ctx.translate(-side * 18, 18);
		}
		const hornP = () => {
			ctx.beginPath();
			ctx.moveTo(side * 16 + hornShift, -24);
			ctx.bezierCurveTo(side * 45.5 + hornShift * 0.5, -33.5, side * 46.8, -1, side * 37, 17.5);
			ctx.bezierCurveTo(side * 28, 28.5, side * 17, 17, side * 22, 5);
			ctx.bezierCurveTo(side * 25, -2, side * 31, 3, side * 29, 9);
			ctx.bezierCurveTo(side * 34, 7, side * 35.5, -12, side * 19 + hornShift, -11);
			ctx.closePath();
		};
		hornP();
		ctx.fillStyle = pal.hornMid;
		ctx.fill();
		ctx.save();
		hornP();
		ctx.clip();
		ctx.fillStyle = pal.hornLit;
		ctx.beginPath();
		ctx.ellipse(side * 33.5, -15, 15, 12, side * 0.35, 0, TAU);
		ctx.fill();
		ctx.fillStyle = pal.hornDark;
		ctx.beginPath();
		ctx.ellipse(side * 30.5, 14, 15, 11, 0, 0, TAU);
		ctx.fill();

		ctx.strokeStyle = pal.hornGroove;
		ctx.lineWidth = phase === 3 ? 3.8 : 2.6;
		ctx.lineCap = 'round';
		for (const [x0, y0, x1, y1] of [
			[25, -23, 23, -12],
			[34, -18, 28, -9],
			[40.5, -9, 32, -4],
			[41, 2, 33, 2],
			[37.5, 12, 30, 8]
		]) {
			ctx.beginPath();
			ctx.moveTo(side * x0, y0);
			ctx.lineTo(side * x1, y1);
			ctx.stroke();
		}

		if (pal.hornTip === 'amber') {
			ctx.fillStyle = '#241216';
			ctx.beginPath();
			ctx.arc(side * 25, 9, 9.5, 0, TAU);
			ctx.fill();
			ctx.strokeStyle = '#ff9c36';
			ctx.lineWidth = 3.0;
			ctx.stroke();
		} else if (pal.hornTip === 'coral') {
			ctx.fillStyle = '#ff683b';
			ctx.beginPath();
			ctx.arc(side * 25, 9, 9.2, 0, TAU);
			ctx.fill();
		}
		ctx.restore();
		ctx.fillStyle = '#220c10';
		ctx.beginPath();
		ctx.arc(side * 26.5, 6.5, 4.3, 0, TAU);
		ctx.fill();
		inkPath(ctx, hornP, 4.4);
		ctx.restore();
	}

	// 3. Wide Muscular Demon Head (matte cel-shaded)
	const fx = p.faceX,
		fy = p.faceY;
	const bodyP = () => {
		ctx.beginPath();
		ctx.ellipse(0, 2, 30, 32.5, 0, 0, TAU);
	};
	bodyP();
	ctx.fillStyle = pal.mid;
	ctx.fill();
	ctx.save();
	bodyP();
	ctx.clip();
	ctx.fillStyle = pal.light;
	ctx.beginPath();
	ctx.ellipse(-4 + fx * 0.3, -14 + fy * 0.3, 24, 16, -0.1, 0, TAU);
	ctx.fill();
	ctx.fillStyle = pal.shade;
	ctx.fillRect(-34, 21, 68, 18);

	// Phase 3: Bold crimson cheek battle scars + forehead notch
	if (phase === 3) {
		ctx.fillStyle = '#c81e24';
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(side * 27, -20);
			ctx.lineTo(side * 16, -12);
			ctx.lineTo(side * 20, -6);
			ctx.lineTo(side * 30, -13);
			ctx.closePath();
			ctx.fill();
		}
		ctx.beginPath();
		ctx.moveTo(-4 + fx * 0.4, -31);
		ctx.lineTo(4 + fx * 0.4, -31);
		ctx.lineTo(fx * 0.4, -18);
		ctx.closePath();
		ctx.fill();
	} else if (pal.scars) {
		ctx.strokeStyle = INK;
		ctx.lineWidth = 2.8;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(7 + fx * 0.5, -24);
		ctx.lineTo(16 + fx * 0.5, -14);
		ctx.stroke();
	}

	// Omen split seams pulsing across face before splitting into 4 Core Shards!
	if (p.omenPulse > 0.05) {
		const flash = 0.55 + 0.45 * Math.sin(t * 24);
		ctx.strokeStyle = `rgba(255,212,92,${(p.omenPulse * flash).toFixed(3)})`;
		ctx.lineWidth = 3.2;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(0, -32);
		ctx.lineTo(-3, -12);
		ctx.lineTo(3, 8);
		ctx.lineTo(0, 34);
		ctx.moveTo(-30, 0);
		ctx.lineTo(-10, -4);
		ctx.lineTo(12, 4);
		ctx.lineTo(30, 0);
		ctx.stroke();
	}

	if (p.hitFlash > 0.02) {
		ctx.fillStyle = `rgba(255,250,242,${p.hitFlash.toFixed(3)})`;
		ctx.fillRect(-40, -40, 80, 80);
	}
	ctx.restore();
	inkPath(ctx, bodyP, 4.8);

	// 4. Cheek-to-Cheek Toothy Grin / Roar / Grimace
	ctx.save();
	ctx.translate(fx * 0.45, fy * 0.35);
	if (p.mouthMode === 'roar') {
		const h = 10 + p.mouthOpen * 12;
		const mp = () => {
			ctx.beginPath();
			ctx.moveTo(-24, 4);
			ctx.quadraticCurveTo(0, 8, 24, 4);
			ctx.bezierCurveTo(25, 16 + h, 14, 22 + h * 0.6, 0, 22 + h * 0.6);
			ctx.bezierCurveTo(-14, 22 + h * 0.6, -25, 16 + h, -24, 4);
			ctx.closePath();
		};
		mp();
		ctx.fillStyle = '#24040a';
		ctx.fill();
		ctx.save();
		mp();
		ctx.clip();
		ctx.fillStyle = phase === 3 ? '#e03a24' : '#d82c3e';
		ctx.beginPath();
		ctx.ellipse(0, 22 + h * 0.35, 14, 8, 0, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		const fLen = phase >= 2 ? 15 : 11.5;
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(side * 9, 4);
			ctx.lineTo(side * 14.5, 4 + fLen);
			ctx.lineTo(side * 20, 4);
			ctx.closePath();
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(side * 8.5, 22 + h * 0.6);
			ctx.lineTo(side * 13, 22 + h * 0.6 - fLen * 0.85);
			ctx.lineTo(side * 18, 22 + h * 0.6);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, mp, 4.0);
	} else if (p.mouthMode === 'stunned') {
		// Crooked resentful grimace (tough style, no goofy cartoon tongue)
		ctx.strokeStyle = INK;
		ctx.lineWidth = 4.4;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.beginPath();
		ctx.moveTo(-19, 19);
		ctx.quadraticCurveTo(-5, 11, 10, 17);
		ctx.lineTo(19, 12);
		ctx.stroke();
		const fp = () => {
			ctx.beginPath();
			ctx.moveTo(9, 16);
			ctx.lineTo(13, 8);
			ctx.lineTo(17, 13);
			ctx.closePath();
		};
		fp();
		ctx.fillStyle = '#ffffff';
		ctx.fill();
		inkPath(ctx, fp, 2.4);
	} else if (p.mouthMode === 'wince') {
		ctx.strokeStyle = INK;
		ctx.lineWidth = 4.2;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-18, 17);
		ctx.lineTo(-6, 12);
		ctx.lineTo(6, 18);
		ctx.lineTo(18, 13);
		ctx.stroke();
	} else if (p.mouthMode === 'pant') {
		const h = 8 + p.mouthOpen * 7;
		const mp = () => {
			ctx.beginPath();
			ctx.ellipse(0, 17, 15, h * 0.65, 0, 0, TAU);
		};
		mp();
		ctx.fillStyle = '#24040a';
		ctx.fill();
		ctx.save();
		mp();
		ctx.clip();
		ctx.fillStyle = '#ff5c74';
		ctx.beginPath();
		ctx.ellipse(0, 22, 9, 5, 0, 0, TAU);
		ctx.fill();
		ctx.restore();
		inkPath(ctx, mp, 3.8);
	} else {
		const chomp = p.mouthMode === 'sneer' ? Math.sin(t * 7.2) * 1.3 : 0;
		const tilt = p.mouthMode === 'gloat' ? -5.6 : 0;
		const grinP = () => {
			ctx.beginPath();
			ctx.moveTo(-24.5, 5);
			ctx.quadraticCurveTo(0, 12.5, 24.5, 5 + tilt);
			ctx.bezierCurveTo(25.5, 27 + chomp, 13, 32 + chomp, 0, 32 + chomp);
			ctx.bezierCurveTo(-13, 32 + chomp, -25.5, 27 + chomp, -24.5, 5);
			ctx.closePath();
		};
		grinP();
		ctx.fillStyle = '#24040a';
		ctx.fill();
		ctx.save();
		grinP();
		ctx.clip();
		ctx.fillStyle = '#ffffff';
		const teethX = [-21.5, -14.2, -7.1, 0, 7.1, 14.2, 21.5];
		for (let i = 0; i < teethX.length - 1; i += 1) {
			const x0 = teethX[i],
				x1 = teethX[i + 1],
				mid = (x0 + x1) * 0.5;
			const topY = 5 + (1 - Math.abs(mid) / 24) * 5.2 + (mid > 0 ? tilt * 0.45 : 0);
			const fang = phase >= 2 && (i === 0 || i === 5) ? 4.0 : 0;
			const chip = phase >= 2 && i === 4 ? -3.0 : 0;
			ctx.beginPath();
			ctx.roundRect(x0 + 0.4, topY - 1, x1 - x0 - 0.8, 10.5 + fang + chip, 2.2);
			ctx.fill();
			ctx.strokeStyle = INK;
			ctx.lineWidth = 2.4;
			ctx.stroke();
		}
		for (let i = 0; i < teethX.length - 1; i += 1) {
			const x0 = teethX[i],
				x1 = teethX[i + 1],
				mid = (x0 + x1) * 0.5;
			const botY = 30.5 + chomp - (Math.abs(mid) / 24) * 3.5;
			ctx.beginPath();
			ctx.roundRect(x0 + 0.6, botY - 9.5, x1 - x0 - 1.2, 10.0, 2.2);
			ctx.fill();
			ctx.strokeStyle = INK;
			ctx.lineWidth = 2.4;
			ctx.stroke();
		}
		ctx.restore();
		inkPath(ctx, grinP, 4.2);
	}
	ctx.strokeStyle = INK;
	ctx.lineWidth = 3.0;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(-5.5, 2.5);
	ctx.quadraticCurveTo(0, -0.5, 5.5, 2.5);
	ctx.stroke();
	ctx.restore();

	// 5. Expressive Tracking Eyes (Stunned = desynchronized twitchy pupils, NO cartoon spirals!)
	for (const side of [-1, 1]) {
		const ex = side * 11.6 + fx * 0.65,
			ey = -10.5 + fy * 0.55;
		const asym = side === 1 ? -p.browAsym : p.browAsym * 0.35;
		const sl = p.browSlant + asym;

		ctx.save();
		ctx.translate(ex, ey);
		if (p.eyeMode === 'wince') {
			ctx.strokeStyle = INK;
			ctx.lineWidth = 4.8;
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo(-side * 7.5, -5.2);
			ctx.lineTo(side * 4.5, 0);
			ctx.lineTo(-side * 7.5, 5.2);
			ctx.stroke();
		} else {
			const eyeP = () => {
				ctx.beginPath();
				ctx.arc(0, 0, 8.8, 0, TAU);
			};
			eyeP();
			ctx.fillStyle = pal.eyeSclera;
			ctx.fill();
			ctx.save();
			eyeP();
			ctx.clip();

			let px = look.x * 3.9,
				py = look.y * 3.6;
			let pRad = p.eyeMode === 'blaze' ? 2.8 : 3.6;
			if (p.eyeMode === 'stunned') {
				// Desynchronized dazed pupils drifting independently (tough style, no spirals!)
				px = Math.sin(t * (side === -1 ? 4.3 : 6.1) + side) * 4.2;
				py = Math.cos(t * (side === -1 ? 5.2 : 3.7)) * 3.2;
				pRad = side === -1 ? 2.6 : 4.1;
			}

			if (pal.socketDark) {
				ctx.fillStyle = pal.eyePupil;
				ctx.beginPath();
				ctx.arc(px, py, pRad + 1.0, 0, TAU);
				ctx.fill();
				ctx.fillStyle = pal.eyeIris;
				ctx.beginPath();
				ctx.arc(px, py, Math.max(1.6, pRad * 0.62), 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#ffffff';
				ctx.beginPath();
				ctx.arc(px - 1.1, py - 1.2, 1.1, 0, TAU);
				ctx.fill();
			} else {
				ctx.fillStyle = pal.eyePupil;
				ctx.beginPath();
				ctx.arc(px, py, pRad, 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#ffffff';
				ctx.beginPath();
				ctx.arc(px - 1.2, py - 1.3, 1.25, 0, TAU);
				ctx.fill();
			}

			// Heavy angled brow lid
			ctx.fillStyle = pal.mid;
			ctx.beginPath();
			ctx.moveTo(-12, -12);
			ctx.lineTo(12, -12);
			ctx.lineTo(12, -3.5 + p.browDrop * 0.6 + (side === 1 ? -sl * 4.5 : sl * 5.2));
			ctx.lineTo(-12, -3.5 + p.browDrop * 0.6 + (side === 1 ? sl * 5.2 : -sl * 4.5));
			ctx.closePath();
			ctx.fill();
			ctx.restore();
			inkPath(ctx, eyeP, 3.6);

			// Thick expressive brow ridge
			ctx.strokeStyle = INK;
			ctx.lineWidth = 4.6;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(-side * 8.8, -4.5 + p.browDrop * 0.5 + sl * 4.8);
			ctx.lineTo(side * 9.2, -9.2 + p.browDrop * 0.3 - sl * 3.8);
			ctx.stroke();
		}
		ctx.restore();
	}

	ctx.restore(); // end pose
	ctx.restore();
}

export function drawBoss(
	ctx: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	st: BossState
): void {
	const pose = solveBossPose(st, t);
	drawBossBody(ctx, x, y, S, t, st, pose);
	const pulse = 0.86 + 0.14 * Math.sin(t * 6.5);
	if (st.mode === 'charge' || st.mode === 'cast' || st.mode === 'omen') {
		actorGlow(ctx, 'fire', x, y + S * 0.12, S * 0.56, 0.32 * pulse);
	}
	if (st.phase === 3 && pose.eyeMode !== 'wince') {
		for (const side of [-1, 1]) {
			actorGlow(
				ctx,
				'crimson',
				x + ((side * 11.6 + pose.faceX * 0.65) * S) / 100,
				y + ((-10.5 + pose.faceY * 0.55) * S) / 100,
				S * 0.14,
				0.46 * pulse
			);
		}
	}
}
