// The Horned Tooth boss from the owner’s v5 character sheet.

import { clamp } from '../common/math';
import { TAU, VEC } from './fleshPaint';
import type { Ctx, Dir } from './fleshPaint';
import { actorGlow, INK, inkPath } from './hellActorPaint';
import { drawBossAura } from './bossVisibility';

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
	readonly echo?: boolean;
	readonly noShadow?: boolean;
	readonly k: number;
	readonly look: { readonly x: number; readonly y: number };
}

const BOSS_PAL = {
	1: {
		light: '#ff9c70',
		mid: '#f2613b',
		shade: '#a82414',
		hornLit: '#fff6e4',
		hornMid: '#dfc8a2',
		hornDark: '#8f704e',
		hornRidge: '#78583c',
		hornTip: null,
		eyeSclera: '#ffffff',
		eyePupil: '#140306',
		eyeIris: null,
		maskHalf: false,
		crest: 0
	},
	2: {
		light: '#ff7d54',
		mid: '#e33b22',
		shade: '#871212',
		hornLit: '#fff4dc',
		hornMid: '#d9be96',
		hornDark: '#856242',
		hornRidge: '#543424',
		hornTip: 'amber',
		eyeSclera: '#fff8e0',
		eyePupil: '#180206',
		eyeIris: '#ff9428',
		maskHalf: false,
		crest: 1
	},
	3: {
		light: '#e02622',
		mid: '#c81d1c',
		shade: '#961016',
		maskLit: '#fff8eb',
		maskMid: '#e6cda6',
		maskShade: '#a38460',
		hornLit: '#38303c',
		hornMid: '#1d1822',
		hornDark: '#0c0810',
		hornRidge: null,
		hornTip: null,
		eyeSclera: '#fff6cc',
		eyePupil: '#180206',
		eyeIris: '#e0221e',
		maskHalf: true,
		crest: 0
	}
} as const;

const ECHO_PAL = {
	1: {
		light: '#d4b8ff',
		mid: '#8e5ce6',
		shade: '#4a248a',
		hornLit: '#f6f0ff',
		hornMid: '#cbb4f5',
		hornDark: '#6a4ca8',
		hornRidge: '#56388f',
		hornTip: null,
		eyeSclera: '#f8f4ff',
		eyePupil: '#1a062e',
		eyeIris: '#c978ff',
		maskHalf: false,
		crest: 0
	},
	2: {
		light: '#cfaeff',
		mid: '#8048e0',
		shade: '#401c7a',
		hornLit: '#f6f0ff',
		hornMid: '#c5abf2',
		hornDark: '#63449e',
		hornRidge: '#4a2e82',
		hornTip: 'lilac',
		eyeSclera: '#f8f4ff',
		eyePupil: '#1a062e',
		eyeIris: '#d47eff',
		maskHalf: false,
		crest: 1
	},
	3: {
		light: '#c69eff',
		mid: '#783ed8',
		shade: '#3b1670',
		maskLit: '#faf6ff',
		maskMid: '#dfd0f8',
		maskShade: '#8d72ba',
		hornLit: '#4a3868',
		hornMid: '#281c42',
		hornDark: '#140c28',
		hornRidge: null,
		hornTip: null,
		eyeSclera: '#f8f4ff',
		eyePupil: '#1a062e',
		eyeIris: '#e088ff',
		maskHalf: true,
		crest: 0
	}
} as const;

function solveBossPose(st: BossState, t: number) {
	const [dx, dy] = VEC[st.dir];
	const m = st.mode;
	const k = clamp(st.k, 0, 1);
	const breath = Math.sin(t * 2.9) * 0.02;
	const p = {
		sx: 1 - breath,
		sy: 1 + breath,
		ox: 0,
		oy: Math.sin(t * 5.6) * 0.9,
		lean: dx * 0.055,
		faceX: dx * 3.8,
		faceY: dy * 2.4,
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
		p.sx = 1 + 0.075 * k;
		p.sy = 1 - 0.12 * k;
		p.ox = -dx * 2.2 * k + Math.sin(t * 62) * 0.9 * k;
		p.oy = 2.8 * k - dy * 1.2 * k;
		p.lean = -dx * 0.06 * k;
		p.browSlant = 0.56;
		p.browDrop = 3.2 * k;
		p.mouthMode = 'clench';
		p.eyeMode = 'glare';
	} else if (m === 'charge') {
		p.sx = 1 + 0.05 * k;
		p.sy = 1 + 0.05 * k;
		p.ox = Math.sin(t * 54) * 1.1 * k;
		p.oy = -1.2 * k;
		p.browSlant = 0.58;
		p.browDrop = 2.2 * k;
		p.mouthMode = 'clench';
		p.eyeMode = 'glare';
	} else if (m === 'cast') {
		const sh = (1 - k * 0.6) * 1.6;
		p.sx = 1.045 - 0.045 * k;
		p.sy = 1.05 - 0.05 * k;
		p.ox = Math.sin(t * 72) * sh;
		p.oy = -1.6 * (1 - k * 0.5);
		p.browSlant = 0.64;
		p.mouthMode = 'roar';
		p.mouthOpen = 1.0 - 0.28 * k;
		p.eyeMode = 'blaze';
	} else if (m === 'recover') {
		const pant = Math.sin(t * 8.2);
		p.sx = 1.03 - 0.02 * pant;
		p.sy = 0.94 + 0.03 * pant;
		p.oy = 2.2 - 0.7 * pant;
		p.browSlant = -0.14;
		p.mouthMode = 'pant';
		p.mouthOpen = 0.45 + 0.25 * pant;
		p.eyeMode = 'tired';
	} else if (m === 'hit') {
		const imp = Math.sin(Math.min(1, k * 1.85) * Math.PI);
		p.sx = 1 + 0.075 * imp;
		p.sy = 1 - 0.1 * imp;
		p.ox = -dx * 3.2 * imp;
		p.oy = 1.5 * imp;
		p.lean = -dx * 0.09 * imp;
		p.mouthMode = 'wince';
		p.eyeMode = 'wince';
		p.hitFlash = clamp((1 - k * 1.75) * 0.86, 0, 1);
		p.hornTwitch = imp * 0.12;
	} else if (m === 'stunned') {
		const wob = Math.sin(t * 2.5);
		p.sx = 1.04;
		p.sy = 0.91;
		p.oy = 3.0 + Math.abs(wob) * 0.9;
		p.lean = wob * 0.075;
		p.browSlant = -0.32 + Math.sin(t * 5.0) * 0.12;
		p.browAsym = Math.cos(t * 4.2) * 0.26;
		p.mouthMode = 'stunned';
		p.eyeMode = 'stunned';
	} else if (m === 'gloat') {
		const laugh = Math.abs(Math.sin(t * 9.0));
		p.sx = 1 - 0.022 * laugh;
		p.sy = 1 + 0.042 * laugh;
		p.oy = -2.0 * laugh;
		p.lean = -0.045 + 0.025 * Math.sin(t * 4.5);
		p.browSlant = 0.18;
		p.browAsym = 0.36;
		p.mouthMode = 'gloat';
		p.mouthOpen = 0.3 + 0.18 * laugh;
		p.eyeMode = 'glare';
	} else if (m === 'omen') {
		const amp = 1.0 + 2.0 * k;
		p.ox = Math.sin(t * 78) * amp;
		p.oy = Math.cos(t * 66) * amp * 0.65;
		p.sx = 1 + 0.045 * k;
		p.sy = 1 + 0.045 * k;
		p.browSlant = 0.58;
		p.mouthMode = 'roar';
		p.mouthOpen = 0.35 + 0.55 * k;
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
	p: ReturnType<typeof solveBossPose>
): void {
	const phase = st.phase;
	const pal = (st.echo ? ECHO_PAL : BOSS_PAL)[phase];
	const look = st.look;
	const bodyRx = 31.6;
	const bodyRy = 33.3;

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(S / 100, S / 100);
	// Keep the body inside the inner 94% of the tile.
	ctx.beginPath();
	ctx.rect(-47, -47, 94, 94);
	ctx.clip();

	if (!st.noShadow) {
		ctx.fillStyle = 'rgba(6,1,4,0.68)';
		ctx.beginPath();
		ctx.ellipse(p.ox * 0.4, 40.5, 31 * p.sx, 4.8, 0, 0, TAU);
		ctx.fill();
	}

	ctx.save();
	ctx.translate(p.ox, p.oy);
	ctx.translate(0, 38);
	ctx.scale(p.sx * 0.985, p.sy * 0.985);
	ctx.translate(0, -38);
	ctx.rotate(p.lean);

	// Three-pronged bone crest in phase two.
	if (pal.crest === 1) {
		const crestP = () => {
			ctx.beginPath();
			ctx.moveTo(-16, -24);
			ctx.lineTo(-13, -39.5);
			ctx.lineTo(-5.5, -30);
			ctx.lineTo(0, -43.5);
			ctx.lineTo(5.5, -30);
			ctx.lineTo(13, -39.5);
			ctx.lineTo(16, -24);
			ctx.closePath();
		};
		crestP();
		ctx.fillStyle = pal.hornLit;
		ctx.fill();
		ctx.save();
		crestP();
		ctx.clip();
		ctx.fillStyle = pal.hornDark;
		ctx.fillRect(2, -45, 15, 22);
		ctx.strokeStyle = st.echo ? 'rgba(248,240,255,0.75)' : 'rgba(255,246,204,0.78)';
		ctx.lineWidth = 2.6;
		crestP();
		ctx.stroke();
		ctx.restore();
		inkPath(ctx, crestP, 4.0);
	}

	// Curled ram horns.
	const hornShift = p.faceX * 0.24;
	for (const side of [-1, 1]) {
		ctx.save();
		ctx.translate(-side * 1.6, 0);
		if (p.hornTwitch > 0) {
			ctx.translate(side * 18, -18);
			ctx.rotate(side * p.hornTwitch);
			ctx.translate(-side * 18, 18);
		}
		const hornP = () => {
			ctx.beginPath();
			ctx.moveTo(side * 15 + hornShift, -23);
			ctx.bezierCurveTo(side * 43.2 + hornShift * 0.4, -32.2, side * 44.2, -1, side * 35.2, 16.5);
			ctx.bezierCurveTo(side * 27, 27.2, side * 16.5, 16.5, side * 21, 5);
			ctx.bezierCurveTo(side * 24, -1.5, side * 29.5, 3, side * 28, 8.5);
			ctx.bezierCurveTo(side * 32.5, 6.5, side * 33.8, -11.5, side * 18 + hornShift, -10.5);
			ctx.closePath();
		};
		hornP();
		ctx.fillStyle = pal.hornMid;
		ctx.fill();
		ctx.save();
		hornP();
		ctx.clip();

		if (phase === 3) {
			// Obsidian keeps its dark core, with a bright edge inside the horn.
			ctx.fillStyle = pal.hornDark;
			ctx.beginPath();
			ctx.ellipse(side * 29, 13, 18, 13, 0, 0, TAU);
			ctx.fill();
			ctx.fillStyle = pal.hornLit;
			ctx.beginPath();
			ctx.ellipse(side * 30, -15, 16, 11, side * 0.35, 0, TAU);
			ctx.fill();
			ctx.strokeStyle = st.echo ? 'rgba(232,208,255,0.85)' : 'rgba(216,220,238,0.72)';
			ctx.lineWidth = 3.4;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(side * 19 + hornShift, -21);
			ctx.bezierCurveTo(side * 37.5, -26.2, side * 41.2, -8, side * 36, 9);
			ctx.stroke();

			ctx.strokeStyle = st.echo ? 'rgba(218,162,255,0.782)' : 'rgba(255,154,54,0.782)';
			ctx.lineWidth = 4.8;
			ctx.beginPath();
			ctx.moveTo(side * 17 + hornShift, -22.5);
			ctx.bezierCurveTo(side * 42.5 + hornShift * 0.4, -31.5, side * 43.8, -1, side * 35, 16);
			ctx.stroke();
			ctx.strokeStyle = st.echo ? 'rgba(252,242,255,0.92)' : 'rgba(255,238,168,0.92)';
			ctx.lineWidth = 2.1;
			ctx.stroke();

			ctx.strokeStyle = st.echo ? 'rgba(232,190,255,0.644)' : 'rgba(255,186,74,0.662)';
			ctx.lineWidth = 1.9;
			ctx.beginPath();
			ctx.arc(
				side * 25.5,
				6.8,
				6.2,
				side > 0 ? -0.4 : Math.PI - 1.4,
				side > 0 ? 1.4 : Math.PI + 0.4
			);
			ctx.stroke();
		} else {
			ctx.fillStyle = pal.hornLit;
			ctx.beginPath();
			ctx.ellipse(side * 32, -14.5, 14.5, 11.5, side * 0.35, 0, TAU);
			ctx.fill();
			ctx.fillStyle = pal.hornDark;
			ctx.beginPath();
			ctx.ellipse(side * 29, 13.5, 14.5, 10.5, 0, 0, TAU);
			ctx.fill();

			// Ridges in the ivory horns.
			if (pal.hornRidge) {
				ctx.strokeStyle = pal.hornRidge;
				ctx.lineWidth = 2.6;
				ctx.lineCap = 'round';
				for (const [x0, y0, x1, y1] of [
					[28, -20, 25, -10],
					[38, -8, 30, -3]
				]) {
					ctx.beginPath();
					ctx.moveTo(side * x0, y0);
					ctx.lineTo(side * x1, y1);
					ctx.stroke();
				}
			}
			if (pal.hornTip) {
				ctx.fillStyle = '#221015';
				ctx.beginPath();
				ctx.arc(side * 24, 9, 9.0, 0, TAU);
				ctx.fill();
				ctx.strokeStyle = pal.hornTip === 'lilac' ? '#e2b6ff' : '#ffbc4a';
				ctx.lineWidth = 3.4;
				ctx.stroke();
			}
			ctx.strokeStyle = st.echo ? 'rgba(255,248,255,0.78)' : 'rgba(255,250,224,0.76)';
			ctx.lineWidth = 2.4;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(side * 18 + hornShift, -21.5);
			ctx.bezierCurveTo(side * 41.2, -29.2, side * 42.6, -2.5, side * 34.8, 13.5);
			ctx.stroke();
		}
		ctx.restore();
		ctx.fillStyle = '#160a10';
		ctx.beginPath();
		ctx.arc(side * 25.5, 6.2, 4.1, 0, TAU);
		ctx.fill();
		inkPath(ctx, hornP, 4.4);
		ctx.restore();
	}

	// Matte, cel-shaded head.
	const fx = p.faceX,
		fy = p.faceY;
	const bodyP = () => {
		ctx.beginPath();
		ctx.ellipse(0, 2, bodyRx, bodyRy, 0, 0, TAU);
	};
	bodyP();
	ctx.fillStyle = pal.mid;
	ctx.fill();
	ctx.save();
	bodyP();
	ctx.clip();

	// Coral skin in phases one and two, crimson jaw in phase three.
	ctx.fillStyle = pal.light;
	ctx.beginPath();
	ctx.ellipse(-4 + fx * 0.3, -13 + fy * 0.3, bodyRx * 0.82, bodyRy * 0.52, -0.1, 0, TAU);
	ctx.fill();
	ctx.fillStyle = pal.shade;
	ctx.fillRect(-38, 21, 76, 18);

	// The torn bone mask covers the upper face in phase three.
	if (pal.maskHalf) {
		const my = fy * 0.45;
		const maskP = () => {
			ctx.beginPath();
			ctx.moveTo(-38, -38);
			ctx.lineTo(38, -38);
			ctx.lineTo(38, 3.5 + my);
			// Torn edge across the cheeks and nose bridge.
			ctx.lineTo(23 + fx * 0.3, 0.5 + my);
			ctx.lineTo(13 + fx * 0.4, 5.2 + my);
			ctx.lineTo(0 + fx * 0.5, -2.0 + my);
			ctx.lineTo(-13 + fx * 0.4, 5.2 + my);
			ctx.lineTo(-23 + fx * 0.3, 0.5 + my);
			ctx.lineTo(-38, 3.5 + my);
			ctx.closePath();
		};
		maskP();
		ctx.fillStyle = pal.maskMid;
		ctx.fill();
		ctx.save();
		maskP();
		ctx.clip();
		// Bright matte ivory upper highlight
		ctx.fillStyle = pal.maskLit;
		ctx.beginPath();
		ctx.ellipse(-5 + fx * 0.3, -16 + my, 27, 16, -0.1, 0, TAU);
		ctx.fill();
		// Clean bone shade band on right side
		ctx.fillStyle = pal.maskShade;
		ctx.fillRect(16, -38, 24, 48);
		ctx.restore();
		ctx.strokeStyle = st.echo ? 'rgba(255,248,255,0.55)' : 'rgba(255,248,224,0.62)';
		ctx.lineWidth = 2;
		ctx.lineJoin = 'round';
		ctx.beginPath();
		ctx.moveTo(-34, 1.4 + my);
		ctx.lineTo(-23 + fx * 0.3, -1.3 + my);
		ctx.lineTo(-13 + fx * 0.4, 3.4 + my);
		ctx.lineTo(fx * 0.5, -3.8 + my);
		ctx.lineTo(13 + fx * 0.4, 3.4 + my);
		ctx.lineTo(23 + fx * 0.3, -1.3 + my);
		ctx.lineTo(34, 1.4 + my);
		ctx.stroke();
		// Bold ink edge separating torn ivory mask from crimson jaw
		ctx.strokeStyle = INK;
		ctx.lineWidth = 3.8;
		ctx.lineJoin = 'round';
		ctx.beginPath();
		ctx.moveTo(-34, 3.2 + my);
		ctx.lineTo(-23 + fx * 0.3, 0.5 + my);
		ctx.lineTo(-13 + fx * 0.4, 5.2 + my);
		ctx.lineTo(0 + fx * 0.5, -2.0 + my);
		ctx.lineTo(13 + fx * 0.4, 5.2 + my);
		ctx.lineTo(23 + fx * 0.3, 0.5 + my);
		ctx.lineTo(34, 3.2 + my);
		ctx.stroke();

		if (p.omenPulse > 0.05) {
			const flash = 0.55 + 0.45 * Math.sin(t * 24);
			ctx.strokeStyle = `rgba(255,212,92,${(p.omenPulse * flash).toFixed(3)})`;
			ctx.lineWidth = 2.8;
			ctx.stroke();
		}
	} else if (p.omenPulse > 0.05) {
		const flash = 0.55 + 0.45 * Math.sin(t * 24);
		ctx.strokeStyle = `rgba(255,212,92,${(p.omenPulse * flash).toFixed(3)})`;
		ctx.lineWidth = 3.0;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-26, 2);
		ctx.lineTo(0, -3);
		ctx.lineTo(26, 2);
		ctx.stroke();
	}

	// The bright edge sits inside the head's clip; the lower edge catches the floor light.
	ctx.strokeStyle = st.echo
		? 'rgba(244,224,255,0.754)'
		: phase === 3
			? 'rgba(255,244,198,0.779)'
			: 'rgba(255,228,162,0.697)';
	ctx.lineWidth = 3.6;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.ellipse(0, 2, bodyRx - 2.3, bodyRy - 2.3, 0, Math.PI * 1.06, Math.PI * 1.94);
	ctx.stroke();
	ctx.strokeStyle = st.echo
		? 'rgba(196,144,255,0.533)'
		: phase === 3
			? 'rgba(255,156,64,0.590)'
			: 'rgba(255,156,64,0.459)';
	ctx.lineWidth = 2.8;
	ctx.beginPath();
	ctx.ellipse(0, 2, bodyRx - 2.4, bodyRy - 2.4, 0, Math.PI * 0.14, Math.PI * 0.86);
	ctx.stroke();

	// Brief hit flash.
	if (p.hitFlash > 0.02) {
		ctx.fillStyle = `rgba(255,250,242,${p.hitFlash.toFixed(3)})`;
		ctx.fillRect(-40, -40, 80, 80);
	}
	ctx.restore();
	inkPath(ctx, bodyP, 4.8);

	// Mouth and snout.
	ctx.save();
	ctx.translate(fx * 0.45, fy * 0.35);
	if (p.mouthMode === 'roar') {
		const h = 10 + p.mouthOpen * 11.5;
		const mp = () => {
			ctx.beginPath();
			ctx.moveTo(-23.5, 4);
			ctx.quadraticCurveTo(0, 8, 23.5, 4);
			ctx.bezierCurveTo(24.5, 16 + h, 13.5, 21.5 + h * 0.6, 0, 21.5 + h * 0.6);
			ctx.bezierCurveTo(-13.5, 21.5 + h * 0.6, -24.5, 16 + h, -23.5, 4);
			ctx.closePath();
		};
		mp();
		ctx.fillStyle = '#26040a';
		ctx.fill();
		ctx.save();
		mp();
		ctx.clip();
		const emberY = 14 + h * 0.2;
		const ember = ctx.createRadialGradient(0, emberY, 1, 0, emberY, 22);
		ember.addColorStop(0, st.echo ? 'rgba(232,180,255,0.55)' : 'rgba(255,146,48,0.58)');
		ember.addColorStop(1, 'rgba(200,20,20,0)');
		ctx.fillStyle = ember;
		ctx.fillRect(-26, 2, 52, 36);
		ctx.fillStyle = '#c82636';
		ctx.beginPath();
		ctx.ellipse(0, 21.5 + h * 0.35, 13.5, 8, 0, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		const fLen = phase >= 2 ? 14.5 : 11.5;
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(side * 9, 4);
			ctx.lineTo(side * 14.2, 4 + fLen);
			ctx.lineTo(side * 19.5, 4);
			ctx.closePath();
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(side * 8.5, 21.5 + h * 0.6);
			ctx.lineTo(side * 12.8, 21.5 + h * 0.6 - fLen * 0.85);
			ctx.lineTo(side * 17.5, 21.5 + h * 0.6);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, mp, 4.0);
	} else if (p.mouthMode === 'stunned') {
		// The stunned jaw hangs to one side.
		const mp = () => {
			ctx.beginPath();
			ctx.moveTo(-18, 15);
			ctx.quadraticCurveTo(0, 12, 19, 10);
			ctx.quadraticCurveTo(16, 25, 2, 26);
			ctx.quadraticCurveTo(-12, 27, -18, 15);
			ctx.closePath();
		};
		mp();
		ctx.fillStyle = '#24040a';
		ctx.fill();
		ctx.save();
		mp();
		ctx.clip();
		ctx.fillStyle = '#d8485a';
		ctx.beginPath();
		ctx.ellipse(2, 25, 10, 5.5, 0, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.moveTo(8, 10);
		ctx.lineTo(11.5, 18);
		ctx.lineTo(15, 10);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
		inkPath(ctx, mp, 3.8);
	} else if (p.mouthMode === 'wince') {
		ctx.strokeStyle = INK;
		ctx.lineWidth = 4.2;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-17, 17);
		ctx.lineTo(-5, 12);
		ctx.lineTo(6, 18);
		ctx.lineTo(17, 13);
		ctx.stroke();
	} else if (p.mouthMode === 'pant') {
		const h = 8 + p.mouthOpen * 7;
		const mp = () => {
			ctx.beginPath();
			ctx.ellipse(0, 17, 14.5, h * 0.65, 0, 0, TAU);
		};
		mp();
		ctx.fillStyle = '#24040a';
		ctx.fill();
		ctx.save();
		mp();
		ctx.clip();
		ctx.fillStyle = '#e84a5e';
		ctx.beginPath();
		ctx.ellipse(0, 22, 9, 5, 0, 0, TAU);
		ctx.fill();
		ctx.restore();
		inkPath(ctx, mp, 3.8);
	} else {
		const chomp = p.mouthMode === 'sneer' ? Math.sin(t * 7.2) * 1.2 : 0;
		const tilt = p.mouthMode === 'gloat' ? -5.8 : 0;
		const grinP = () => {
			ctx.beginPath();
			ctx.moveTo(-24, 5);
			ctx.quadraticCurveTo(0, 12.2, 24, 5 + tilt);
			ctx.bezierCurveTo(25, 26.5 + chomp, 12.5, 31.5 + chomp, 0, 31.5 + chomp);
			ctx.bezierCurveTo(-12.5, 31.5 + chomp, -25, 26.5 + chomp, -24, 5);
			ctx.closePath();
		};
		grinP();
		ctx.fillStyle = '#24040a';
		ctx.fill();
		ctx.save();
		grinP();
		ctx.clip();
		ctx.fillStyle = '#ffffff';
		const teethX = [-21, -14, -7, 0, 7, 14, 21];
		for (let i = 0; i < teethX.length - 1; i += 1) {
			const x0 = teethX[i],
				x1 = teethX[i + 1],
				mid = (x0 + x1) * 0.5;
			const topY = 5 + (1 - Math.abs(mid) / 24) * 5.0 + (mid > 0 ? tilt * 0.45 : 0);
			const fang = phase >= 2 && (i === 0 || i === 5) ? 4.2 : 0;
			ctx.beginPath();
			ctx.roundRect(x0 + 0.4, topY - 1, x1 - x0 - 0.8, 10.2 + fang, 2.2);
			ctx.fill();
			ctx.strokeStyle = INK;
			ctx.lineWidth = 2.4;
			ctx.stroke();
		}
		for (let i = 0; i < teethX.length - 1; i += 1) {
			const x0 = teethX[i],
				x1 = teethX[i + 1],
				mid = (x0 + x1) * 0.5;
			const botY = 30.2 + chomp - (Math.abs(mid) / 24) * 3.4;
			ctx.beginPath();
			ctx.roundRect(x0 + 0.6, botY - 9.2, x1 - x0 - 1.2, 9.8, 2.2);
			ctx.fill();
			ctx.strokeStyle = INK;
			ctx.lineWidth = 2.4;
			ctx.stroke();
		}
		ctx.restore();
		inkPath(ctx, grinP, 4.2);
	}
	// Subtle upturned snout
	ctx.strokeStyle = INK;
	ctx.lineWidth = 2.8;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(-5.2, 2.5);
	ctx.quadraticCurveTo(0, -0.5, 5.2, 2.5);
	ctx.stroke();
	ctx.restore();

	// Eyes track the hero.
	for (const side of [-1, 1]) {
		const ex = side * 11.4 + fx * 0.62,
			ey = -10.2 + fy * 0.52;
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
			ctx.moveTo(-side * 7.2, -5.0);
			ctx.lineTo(side * 4.4, 0);
			ctx.lineTo(-side * 7.2, 5.0);
			ctx.stroke();
		} else {
			const eyeP = () => {
				ctx.beginPath();
				ctx.arc(0, 0, 8.6, 0, TAU);
			};
			eyeP();
			ctx.fillStyle = pal.eyeSclera;
			ctx.fill();
			ctx.save();
			eyeP();
			ctx.clip();

			let px = look.x * 3.8,
				py = look.y * 3.5;
			let pRad = p.eyeMode === 'blaze' ? 2.7 : 3.5;
			if (p.eyeMode === 'stunned') {
				// The pupils drift independently while stunned.
				px = Math.sin(t * (side === -1 ? 4.4 : 6.2) + side) * 4.1;
				py = Math.cos(t * (side === -1 ? 5.1 : 3.6)) * 3.2;
				pRad = side === -1 ? 2.5 : 4.1;
			}

			if (pal.eyeIris) {
				ctx.fillStyle = pal.eyeIris;
				ctx.beginPath();
				ctx.arc(px, py, pRad + 1.4, 0, TAU);
				ctx.fill();
			}
			ctx.fillStyle = pal.eyePupil;
			ctx.beginPath();
			ctx.arc(px, py, pRad * (phase === 3 ? 0.72 : 1), 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#ffffff';
			ctx.beginPath();
			ctx.arc(px - 1.2, py - 1.3, 1.25, 0, TAU);
			ctx.fill();

			// Match the eyelids to the upper face.
			const lidDrop = p.mouthMode === 'gloat' ? 2.6 : p.browDrop * 0.6;
			ctx.fillStyle = pal.maskHalf ? pal.maskMid : pal.mid;
			ctx.beginPath();
			ctx.moveTo(-12, -12);
			ctx.lineTo(12, -12);
			ctx.lineTo(12, -3.5 + lidDrop + (side === 1 ? -sl * 4.5 : sl * 5.2));
			ctx.lineTo(-12, -3.5 + lidDrop + (side === 1 ? sl * 5.2 : -sl * 4.5));
			ctx.closePath();
			ctx.fill();
			ctx.restore();
			inkPath(ctx, eyeP, 3.6);

			// Thick expressive brow ridge
			ctx.strokeStyle = INK;
			ctx.lineWidth = 4.6;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(-side * 8.6, -4.4 + p.browDrop * 0.5 + sl * 4.6);
			ctx.lineTo(side * 9.0, -9.0 + p.browDrop * 0.3 - sl * 3.8);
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
	const p = solveBossPose(st, t);
	drawBossAura(ctx, x, y, S, t, st, p.ox);
	drawBossBody(ctx, x, y, S, t, st, p);
	const k = clamp(st.k, 0, 1);
	const pulse = 0.86 + 0.14 * Math.sin(t * 6.5);
	const sc = S / 100;
	const hot = st.echo ? 'lilac' : 'fire';
	const light = st.echo ? 'lilac' : 'amber';

	if (st.mode === 'charge' || st.mode === 'cast') {
		actorGlow(ctx, hot, x, y + 6 * sc, S * 0.66, (st.mode === 'cast' ? 0.44 : 0.28 * k) * pulse);
	} else if (st.mode === 'omen') {
		actorGlow(ctx, hot, x, y + 12 * sc, S * (0.48 + 0.22 * k), (0.28 + 0.3 * k) * pulse);
		actorGlow(ctx, light, x, y - 6 * sc, S * 0.4, 0.3 * k * pulse);
	}
	if (p.eyeMode !== 'wince' && p.eyeMode !== 'stunned') {
		const eyeAlpha = [0.18, 0.3, 0.48][st.phase - 1];
		const eyeBoost = st.mode === 'cast' || st.mode === 'omen' ? 1.35 : 1;
		for (const side of [-1, 1]) {
			actorGlow(
				ctx,
				light,
				x + (side * 11.4 + p.faceX * 0.62) * sc,
				y + (-10.2 + p.faceY * 0.52) * sc,
				S * (st.phase === 3 ? 0.17 : 0.13),
				eyeAlpha * eyeBoost * pulse
			);
		}
	}
	if (st.phase === 2) {
		for (const side of [-1, 1]) {
			actorGlow(
				ctx,
				light,
				x + (side * 22.5 + p.ox) * sc,
				y + (9 + p.oy) * sc,
				S * 0.13,
				0.24 * pulse
			);
		}
	}
}
