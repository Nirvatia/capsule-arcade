// The four Core Shards from the owner’s v3 character sheet.

import { clamp } from '../common/math';
import { ANGLE, TAU, VEC } from './fleshPaint';
import type { Ctx, Dir } from './fleshPaint';
import { actorGlow, INK, inkPath } from './hellActorPaint';

export type GhostMode = 'walk' | 'fright' | 'blink' | 'merge';
export interface GhostState {
	readonly dir: Dir;
	readonly mode: GhostMode;
	/** Cyclops, Slit, Three-Eye, Maw, in the split’s existing order. */
	readonly kind: 0 | 1 | 2 | 3;
	readonly k: number;
	readonly mergeAngle?: number;
}

function hash(i: number): number {
	const value = Math.sin(i * 127.1 + 11 * 311.7) * 43758.5453;
	return value - Math.floor(value);
}

const SHARD_PALETTE = {
	normal: {
		light: '#ff9d78',
		mid: '#e84a30',
		shade: '#7c161b',
		spikeLit: '#fff8eb',
		spikeMid: '#e6d2b4'
	},
	overload: {
		light: '#4a3052',
		mid: '#281a30',
		shade: '#140b1a',
		spikeLit: '#fff2ff',
		spikeMid: '#d838e8'
	},
	blink: {
		light: '#ffb899',
		mid: '#e8543c',
		shade: '#6e1a26',
		spikeLit: '#ffffff',
		spikeMid: '#ff78f0'
	}
};

function drawShardBody(ctx: Ctx, x: number, y: number, S: number, t: number, st: GhostState) {
	const [dx, dy] = VEC[st.dir];
	const kind = st.kind;
	const mode = st.mode;
	const overload = mode === 'fright' || mode === 'blink';
	const blinkHot = mode === 'blink' && Math.floor(t * 10) % 2 === 0;
	const pal = overload
		? blinkHot
			? SHARD_PALETTE.blink
			: SHARD_PALETTE.overload
		: SHARD_PALETTE.normal;

	const hover = Math.sin(t * 4.2 + kind * 1.6) * 2.8;
	const breath = Math.sin(t * 3.1 + kind * 1.2) * 0.025;
	const vibX = overload ? Math.sin(t * 58 + kind * 2) * 2.1 : 0;
	const vibY = overload ? Math.cos(t * 52 + kind) * 1.4 : 0;
	const scOver = overload ? 0.94 : 1.0;

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(S / 100, S / 100);
	ctx.beginPath();
	ctx.rect(-50, -50, 100, 100);
	ctx.clip();

	// Soft hovering ground shadow on grate
	ctx.fillStyle = 'rgba(6,1,4,0.58)';
	ctx.beginPath();
	ctx.ellipse(0, 40.5, (23 - hover * 0.6) * scOver, 4.8, 0, 0, TAU);
	ctx.fill();

	if (mode === 'merge') {
		const progress = clamp(st.k, 0, 1);
		const angle = st.mergeAngle ?? ANGLE[st.dir];
		const size = 1 - 0.3 * progress;
		ctx.globalAlpha *= 1 - 0.65 * progress;
		ctx.rotate(angle);
		ctx.scale(size * (1 + 0.55 * progress), size * (1 - 0.35 * progress));
		ctx.rotate(-angle);
	}

	ctx.translate(vibX, hover + vibY);
	ctx.scale((1 - breath) * scOver, (1 + breath) * scOver);
	ctx.rotate(dx * 0.08);

	// 3D-sphere face & spike projection offsets along heading `dir`
	const fx = dx * 7.0;
	const fy = dy * 4.5;
	const spX = -dx * 3.2; // back spikes shift slightly opposite to heading

	// 1. KIND-SPECIFIC BONE SPIKES / HORNS AROUND SPHERE (all <= 46.5!)
	if (kind === 0) {
		// Циклоп: crown of 3 massive bone spikes on top + 2 small cheek spikes
		const crown = [
			[-22 + spX, -22, -32 + spX, -42, -8 + spX, -28],
			[-9 + spX, -28, 0 + spX, -46.5, 9 + spX, -28],
			[8 + spX, -28, 32 + spX, -42, 22 + spX, -22]
		];
		for (const [x0, y0, x1, y1, x2, y2] of crown) {
			const sp = () => {
				ctx.beginPath();
				ctx.moveTo(x0, y0);
				ctx.lineTo(x1, y1);
				ctx.lineTo(x2, y2);
				ctx.closePath();
			};
			sp();
			ctx.fillStyle = pal.spikeLit;
			ctx.fill();
			inkPath(ctx, sp, 4.0);
		}
	} else if (kind === 1) {
		// Щель: pair of curved side horn-hooks hugging the sphere
		for (const side of [-1, 1]) {
			const hk = () => {
				ctx.beginPath();
				ctx.moveTo(side * 22 + spX, -18);
				ctx.bezierCurveTo(side * 44, -28, side * 46, -8, side * 38, 8);
				ctx.bezierCurveTo(side * 37, -6, side * 32, -12, side * 24 + spX, -4);
				ctx.closePath();
			};
			hk();
			ctx.fillStyle = pal.spikeLit;
			ctx.fill();
			inkPath(ctx, hk, 4.0);
		}
	} else if (kind === 2) {
		// Три-око: asymmetrical thin sharp bone needles jutting from sides & top
		const needles = [
			[-24, -18, -45, -30, -28, -6],
			[-27, 4, -44, 14, -24, 16],
			[22, -22, 44, -36, 28, -10],
			[27, -4, 46, 2, 26, 10],
			[-6, -28, 4, -46, 12, -26]
		];
		for (const [x0, y0, x1, y1, x2, y2] of needles) {
			const sp = () => {
				ctx.beginPath();
				ctx.moveTo(x0 + spX * 0.5, y0);
				ctx.lineTo(x1 + spX * 0.5, y1);
				ctx.lineTo(x2 + spX * 0.5, y2);
				ctx.closePath();
			};
			sp();
			ctx.fillStyle = pal.spikeLit;
			ctx.fill();
			inkPath(ctx, sp, 3.6);
		}
	} else {
		// Пасть: compact dorsal bone crest on the very top + 2 lower jaw spikes
		const crest = () => {
			ctx.beginPath();
			ctx.moveTo(-18 + spX, -24);
			ctx.lineTo(-12 + spX, -42);
			ctx.lineTo(-4 + spX, -30);
			ctx.lineTo(0 + spX, -46);
			ctx.lineTo(4 + spX, -30);
			ctx.lineTo(12 + spX, -42);
			ctx.lineTo(18 + spX, -24);
			ctx.closePath();
		};
		crest();
		ctx.fillStyle = pal.spikeLit;
		ctx.fill();
		inkPath(ctx, crest, 3.8);
	}

	// 2. MAIN FLOATING SPHERE BODY (bold cel-shading)
	const R = 32;
	const sphere = () => {
		ctx.beginPath();
		ctx.arc(0, 2, R, 0, TAU);
	};
	sphere();
	ctx.fillStyle = pal.mid;
	ctx.fill();

	ctx.save();
	sphere();
	ctx.clip();
	// Upper-left lit crescent
	ctx.fillStyle = pal.light;
	ctx.beginPath();
	ctx.ellipse(-7 + fx * 0.3, -12 + fy * 0.3, 24, 16, -0.35, 0, TAU);
	ctx.fill();
	// Lower-right deep shadow crescent
	ctx.fillStyle = pal.shade;
	ctx.beginPath();
	ctx.rect(-40, -40, 80, 80);
	ctx.arc(-6, -4, R * 0.96, 0, TAU);
	ctx.fill('evenodd');

	// Crystal Overload cracks running across darkened sphere
	if (overload) {
		ctx.strokeStyle = blinkHot ? '#ffffff' : '#ff78f0';
		ctx.lineWidth = 2.6;
		ctx.beginPath();
		ctx.moveTo(-28, -14);
		ctx.lineTo(-10, -4);
		ctx.lineTo(-18, 18);
		ctx.moveTo(26, -16);
		ctx.lineTo(12, -2);
		ctx.lineTo(22, 16);
		ctx.stroke();
	}
	ctx.restore();
	inkPath(ctx, sphere, 4.8);

	// Crystal Overload sprouting sharp magenta crystal facets on sphere edges!
	if (overload) {
		const facets = [
			[-28, -16, -45, -24, -26, -2],
			[28, -16, 45, -24, 26, -2],
			[-20, 22, -36, 36, -8, 28],
			[20, 22, 36, 36, 8, 28]
		];
		for (const [x0, y0, x1, y1, x2, y2] of facets) {
			const fp = () => {
				ctx.beginPath();
				ctx.moveTo(x0, y0);
				ctx.lineTo(x1, y1);
				ctx.lineTo(x2, y2);
				ctx.closePath();
			};
			fp();
			ctx.fillStyle = blinkHot ? '#ffffff' : '#ff78f0';
			ctx.fill();
			inkPath(ctx, fp, 3.0);
		}
	}

	// 3. ANATOMICAL FACE PER KIND (0: Циклоп, 1: Щель, 2: Три-око, 3: Пасть)
	const chomp = overload ? 0 : Math.max(0, Math.sin(t * 5.8 + kind * 1.9)) * 4.5;

	if (kind === 0) {
		// --- ЦИКЛОП: 1 huge predatory yellow eye + vertical slit pupil + dense arched fanged jaw ---
		const ex = fx * 0.9,
			ey = -7 + fy * 0.7;
		const eyeP = () => {
			ctx.beginPath();
			ctx.ellipse(ex, ey, 14.5, overload ? 8.5 : 13.5, 0, 0, TAU);
		};
		eyeP();
		ctx.fillStyle = '#fff4a8';
		ctx.fill();
		ctx.save();
		eyeP();
		ctx.clip();
		ctx.fillStyle = '#ffbe3b';
		ctx.fillRect(ex - 16, ey + 3, 32, 12);
		// Narrow vertical predatory slit pupil
		const px = ex + dx * 4.5,
			py = ey + dy * 3.0;
		ctx.fillStyle = INK;
		ctx.beginPath();
		ctx.ellipse(px, py, overload ? 1.8 : 3.2, overload ? 5.5 : 9.5, 0, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.arc(px - 2.2, py - 3.2, 2.0, 0, TAU);
		ctx.fill();
		ctx.restore();
		inkPath(ctx, eyeP, 3.8);

		// Dense arched fanged jaw below
		const jawP = () => {
			ctx.beginPath();
			ctx.moveTo(-20 + fx * 0.6, 12 + fy * 0.6);
			ctx.quadraticCurveTo(fx * 0.6, 17 + fy * 0.6, 20 + fx * 0.6, 12 + fy * 0.6);
			ctx.quadraticCurveTo(14 + fx * 0.6, 28 + chomp + fy * 0.6, fx * 0.6, 29 + chomp + fy * 0.6);
			ctx.quadraticCurveTo(-14 + fx * 0.6, 28 + chomp + fy * 0.6, -20 + fx * 0.6, 12 + fy * 0.6);
			ctx.closePath();
		};
		jawP();
		ctx.fillStyle = '#200308';
		ctx.fill();
		ctx.save();
		jawP();
		ctx.clip();
		ctx.fillStyle = '#ffffff';
		for (let i = -2; i <= 2; i += 1) {
			const tx = fx * 0.6 + i * 7.2;
			ctx.beginPath();
			ctx.moveTo(tx - 3.6, 11 + fy * 0.6);
			ctx.lineTo(tx, 21 + fy * 0.6);
			ctx.lineTo(tx + 3.6, 11 + fy * 0.6);
			ctx.closePath();
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(tx - 3.2, 30 + chomp + fy * 0.6);
			ctx.lineTo(tx, 22 + chomp * 0.4 + fy * 0.6);
			ctx.lineTo(tx + 3.2, 30 + chomp + fy * 0.6);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, jawP, 3.6);
	} else if (kind === 1) {
		// --- ЩЕЛЬ: narrow wicked squinted eyes under heavy bone ridge + wide crooked grin ---
		const ridgeP = () => {
			ctx.beginPath();
			ctx.moveTo(-24 + fx * 0.8, -14 + fy * 0.6);
			ctx.quadraticCurveTo(fx * 0.8, -6 + fy * 0.6, 24 + fx * 0.8, -14 + fy * 0.6);
			ctx.lineTo(22 + fx * 0.8, -6 + fy * 0.6);
			ctx.quadraticCurveTo(fx * 0.8, 1 + fy * 0.6, -22 + fx * 0.8, -6 + fy * 0.6);
			ctx.closePath();
		};
		for (const side of [-1, 1]) {
			const ex = side * 12 + fx * 0.85,
				ey = -6 + fy * 0.65;
			const slitP = () => {
				ctx.beginPath();
				ctx.moveTo(ex - side * 8, ey - 1);
				ctx.lineTo(ex + side * 9, ey - 6);
				ctx.lineTo(ex + side * 7, ey + (overload ? 2.5 : 4.5));
				ctx.lineTo(ex - side * 7, ey + (overload ? 3.0 : 5.0));
				ctx.closePath();
			};
			slitP();
			ctx.fillStyle = '#fff5b8';
			ctx.fill();
			ctx.save();
			slitP();
			ctx.clip();
			ctx.fillStyle = INK;
			ctx.beginPath();
			ctx.arc(ex + dx * 3.2, ey + dy * 1.8, 2.8, 0, TAU);
			ctx.fill();
			ctx.restore();
			inkPath(ctx, slitP, 3.0);
		}
		ridgeP();
		ctx.fillStyle = pal.spikeLit;
		ctx.fill();
		inkPath(ctx, ridgeP, 3.4);

		// Wide crooked predatory grin
		const grinP = () => {
			ctx.beginPath();
			ctx.moveTo(-22 + fx * 0.6, 10 + fy * 0.6);
			ctx.quadraticCurveTo(fx * 0.6, 17 + fy * 0.6, 23 + fx * 0.6, 5 + fy * 0.6);
			ctx.quadraticCurveTo(
				16 + fx * 0.6,
				25 + chomp + fy * 0.6,
				-2 + fx * 0.6,
				26 + chomp + fy * 0.6
			);
			ctx.quadraticCurveTo(-18 + fx * 0.6, 25 + chomp + fy * 0.6, -22 + fx * 0.6, 10 + fy * 0.6);
			ctx.closePath();
		};
		grinP();
		ctx.fillStyle = '#200308';
		ctx.fill();
		ctx.save();
		grinP();
		ctx.clip();
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(-24 + fx * 0.6, 4 + fy * 0.6, 48, 8.5);
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(side * 10 + fx * 0.6, 10 + fy * 0.6);
			ctx.lineTo(side * 14 + fx * 0.6, 22 + fy * 0.6);
			ctx.lineTo(side * 18 + fx * 0.6, 7 + fy * 0.6);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, grinP, 3.6);
	} else if (kind === 2) {
		// --- ТРИ-ОКО: 3 restless eyes in triangle (darting) + picket fence of sharp small fangs ---
		const j = Math.floor(t * 2.4);
		const dartAng = hash(j) * TAU;
		const lookX = overload ? 0 : dx * 0.55 + Math.cos(dartAng) * 0.45;
		const lookY = overload ? 0 : dy * 0.55 + Math.sin(dartAng) * 0.45;
		const triEyes = [
			{ x: fx * 0.9, y: -14 + fy * 0.7, r: overload ? 6.5 : 8.5 },
			{ x: -13 + fx * 0.8, y: -2 + fy * 0.65, r: overload ? 5.2 : 6.8 },
			{ x: 13 + fx * 0.8, y: -2 + fy * 0.65, r: overload ? 5.2 : 6.8 }
		];
		for (const e of triEyes) {
			const ep = () => {
				ctx.beginPath();
				ctx.arc(e.x, e.y, e.r, 0, TAU);
			};
			ep();
			ctx.fillStyle = '#ffffff';
			ctx.fill();
			ctx.save();
			ep();
			ctx.clip();
			const px = e.x + lookX * (e.r * 0.42),
				py = e.y + lookY * (e.r * 0.42);
			ctx.fillStyle = INK;
			ctx.beginPath();
			ctx.arc(px, py, e.r * 0.34, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#ffffff';
			ctx.beginPath();
			ctx.arc(px - 1, py - 1, 1.0, 0, TAU);
			ctx.fill();
			ctx.restore();
			inkPath(ctx, ep, 3.0);
		}

		// Picket fence of sharp small fangs
		const mp = () => {
			ctx.beginPath();
			ctx.ellipse(fx * 0.6, 17 + fy * 0.6, 19, 7.5 + chomp * 0.5, 0, 0, TAU);
		};
		mp();
		ctx.fillStyle = '#200308';
		ctx.fill();
		ctx.save();
		mp();
		ctx.clip();
		ctx.fillStyle = '#ffffff';
		for (let i = -3; i <= 3; i += 1) {
			const tx = fx * 0.6 + i * 5.2;
			ctx.beginPath();
			ctx.moveTo(tx - 2.5, 9 + fy * 0.6);
			ctx.lineTo(tx, 17 + fy * 0.6);
			ctx.lineTo(tx + 2.5, 9 + fy * 0.6);
			ctx.closePath();
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(tx - 2.5, 25 + chomp + fy * 0.6);
			ctx.lineTo(tx, 18 + fy * 0.6);
			ctx.lineTo(tx + 2.5, 25 + chomp + fy * 0.6);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, mp, 3.4);
	} else {
		// --- ПАСТЬ: giant open fanged mouth covering 2/3 of sphere + tiny angry eyes at very top ---
		for (const side of [-1, 1]) {
			const ex = side * 9.5 + fx * 0.75,
				ey = -20 + fy * 0.55;
			const ep = () => {
				ctx.beginPath();
				ctx.moveTo(ex - side * 5.5, ey - 1);
				ctx.lineTo(ex + side * 6, ey - 4.5);
				ctx.lineTo(ex + side * 5, ey + 3.2);
				ctx.lineTo(ex - side * 4.5, ey + 3.5);
				ctx.closePath();
			};
			ep();
			ctx.fillStyle = '#fff4a8';
			ctx.fill();
			ctx.fillStyle = INK;
			ctx.beginPath();
			ctx.arc(ex + dx * 1.8, ey + dy * 1.2, 1.9, 0, TAU);
			ctx.fill();
			inkPath(ctx, ep, 2.4);
		}

		// Colossal open maw!
		const mawP = () => {
			ctx.beginPath();
			ctx.ellipse(fx * 0.65, 8 + fy * 0.55, 23, 18 + chomp * 0.6, 0, 0, TAU);
		};
		mawP();
		ctx.fillStyle = '#1c0207';
		ctx.fill();
		ctx.save();
		mawP();
		ctx.clip();
		ctx.fillStyle = '#a81e2c';
		ctx.beginPath();
		ctx.ellipse(fx * 0.65, 16 + fy * 0.55, 14, 9, 0, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		for (let i = -2; i <= 2; i += 1) {
			const tx = fx * 0.65 + i * 8.2;
			ctx.beginPath();
			ctx.moveTo(tx - 4.0, -11 + fy * 0.55);
			ctx.lineTo(tx, 3 + fy * 0.55);
			ctx.lineTo(tx + 4.0, -11 + fy * 0.55);
			ctx.closePath();
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(tx - 3.8, 27 + chomp + fy * 0.55);
			ctx.lineTo(tx, 14 + fy * 0.55);
			ctx.lineTo(tx + 3.8, 27 + chomp + fy * 0.55);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, mawP, 4.0);
	}

	// 4. CRYSTAL OVERLOAD MOUTH SEAL (BRIGHT MAGENTA CRYSTAL LATTICE LOCK OVER MOUTH!)
	if (overload) {
		const my = kind === 3 ? 8 + fy * 0.55 : 17 + fy * 0.6;
		const mh = kind === 3 ? 28 : 16;
		const mw = kind === 3 ? 44 : 38;
		ctx.save();
		ctx.translate(fx * 0.6, my);
		// Crisp bright magenta-white diamond crystal lock bars sealing the jaws shut!
		ctx.strokeStyle = INK;
		ctx.lineWidth = 5.4;
		ctx.lineCap = 'round';
		const drawLock = () => {
			ctx.beginPath();
			ctx.moveTo(-mw * 0.5, -mh * 0.4);
			ctx.lineTo(mw * 0.5, mh * 0.4);
			ctx.moveTo(mw * 0.5, -mh * 0.4);
			ctx.lineTo(-mw * 0.5, mh * 0.4);
			ctx.moveTo(-mw * 0.52, 0);
			ctx.lineTo(mw * 0.52, 0);
			ctx.stroke();
		};
		drawLock();
		ctx.strokeStyle = blinkHot ? '#ffffff' : '#ff96f6';
		ctx.lineWidth = 2.6;
		drawLock();
		// Central crystal lock gem
		const gem = () => {
			ctx.beginPath();
			ctx.moveTo(0, -7);
			ctx.lineTo(6, 0);
			ctx.lineTo(0, 7);
			ctx.lineTo(-6, 0);
			ctx.closePath();
		};
		gem();
		ctx.fillStyle = blinkHot ? '#ffffff' : '#fff2ff';
		ctx.fill();
		inkPath(ctx, gem, 2.4);
		ctx.restore();
	}

	ctx.restore();
}

export function drawGhost(
	ctx: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	st: GhostState
): void {
	drawShardBody(ctx, x, y, S, t, st);
	if (st.mode !== 'fright' && st.mode !== 'blink') return;
	const blinkHot = st.mode === 'blink' && Math.floor(t * 10) % 2 === 0;
	const pulse = 0.8 + 0.2 * Math.sin(t * 8 + st.kind);
	actorGlow(ctx, blinkHot ? 'fire' : 'magenta', x, y, S * 0.62, 0.42 * pulse);
}
