// The four Core Shards from the owner’s v5 character sheet.

import { clamp } from '../common/math';
import { mixHex, mixN as lerp } from './fleshNoise';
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
	readonly drain?: number;
	readonly dieScale?: number;
}

function hash(i: number, k: number): number {
	const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
	return v - Math.floor(v);
}
const SHARD_CORAL = { light: '#ff9c70', mid: '#f2613b', shade: '#a82414', spikeLit: '#fff6e4' };
export const SHARD_DRAIN = {
	light: '#f6eeff',
	mid: '#dcc2fa',
	shade: '#956ec4',
	spikeLit: '#f6eeff'
};

function drawShardBody(
	ctx: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	st: GhostState,
	blinkBeat: boolean
): void {
	const [dx, dy] = VEC[st.dir];
	const kind = st.kind;
	const mode = st.mode;

	const drain =
		mode === 'blink' ? (blinkBeat ? 0.14 : 1) : clamp(st.drain ?? Number(mode === 'fright'), 0, 1);
	const spikeScale = mode === 'blink' ? (blinkBeat ? 0.44 : 0) : 1 - drain;

	const bodyLight = mixHex(SHARD_CORAL.light, SHARD_DRAIN.light, drain);
	const bodyMid = mixHex(SHARD_CORAL.mid, SHARD_DRAIN.mid, drain);
	const bodyShade = mixHex(SHARD_CORAL.shade, SHARD_DRAIN.shade, drain);
	const spikeFill = mixHex(SHARD_CORAL.spikeLit, SHARD_DRAIN.spikeLit, drain);

	const isDrainedLook = mode === 'fright' || mode === 'blink' || drain > 0.55;
	const isVulnerable = mode === 'fright' || mode === 'blink';

	// Lowered hover + subtle nervous shiver when vulnerable
	const hoverAmp = lerp(2.8, 1.1, drain);
	const lowerY = lerp(0, 5.2, drain);
	const hover = Math.sin(t * 4.2 + kind * 1.6) * hoverAmp + lowerY;
	const breath =
		Math.sin(t * (isVulnerable ? 6.4 : 3.2) + kind * 1.2) * (isVulnerable ? 0.032 : 0.022);
	const vibX = isVulnerable ? Math.sin(t * 52 + kind * 2.1) * (blinkBeat ? 2.2 : 1.5) : 0;
	const vibY = isVulnerable ? Math.cos(t * 46 + kind) * 0.9 : 0;
	const sphereScale = lerp(1.0, 0.88, drain) * (st.dieScale ?? 1.0);

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(S / 100, S / 100);
	ctx.beginPath();
	ctx.rect(-47, -47, 94, 94);
	ctx.clip();

	// Hovering contact shadow on grate
	ctx.fillStyle = 'rgba(6,1,4,0.58)';
	ctx.beginPath();
	ctx.ellipse(0, 39.5, (21.5 - hover * 0.4) * sphereScale, 4.4, 0, 0, TAU);
	ctx.fill();

	if (mode === 'merge') {
		const progress = clamp(st.k, 0, 1);
		const angle = st.mergeAngle ?? ANGLE[st.dir];
		const size = 1 - 0.3 * progress;
		ctx.globalAlpha *= 1 - 0.65 * progress;
		ctx.rotate(angle);
		ctx.scale(size * (1 + 0.52 * progress), size * (1 - 0.34 * progress));
		ctx.rotate(-angle);
	}

	ctx.translate(vibX, hover + vibY);
	ctx.scale((1 - breath) * sphereScale, (1 + breath) * sphereScale);
	ctx.rotate(dx * (isVulnerable ? 0.04 : 0.08));

	const fx = dx * 6.2;
	const fy = dy * 4.0;
	const spX = -dx * 2.8;
	const R = 30.5; // ~0.78 tile with spikes, ~0.54 tile when drained & shrunk

	// Bone spikes retract as the color drains.
	if (spikeScale > 0.04) {
		const kS = spikeScale;
		const lerpTip = (bx: number, by: number, tx: number, ty: number) => [
			lerp(bx, tx, kS),
			lerp(by, ty, kS)
		];
		if (kind === 0) {
			// Циклоп: 3 fierce dorsal bone spikes
			const spikes = [
				[-20 + spX, -20, -30 + spX, -39, -7 + spX, -26],
				[-8 + spX, -26, 0 + spX, -43.5, 8 + spX, -26],
				[7 + spX, -26, 30 + spX, -39, 20 + spX, -20]
			];
			for (const [x0, y0, tx, ty, x2, y2] of spikes) {
				const mx = (x0 + x2) * 0.5,
					my = (y0 + y2) * 0.5;
				const [px, py] = lerpTip(mx, my, tx, ty);
				const sp = () => {
					ctx.beginPath();
					ctx.moveTo(x0, y0);
					ctx.lineTo(px, py);
					ctx.lineTo(x2, y2);
					ctx.closePath();
				};
				sp();
				ctx.fillStyle = spikeFill;
				ctx.fill();
				inkPath(ctx, sp, 3.8);
			}
		} else if (kind === 1) {
			// Щель: pair of curved side horn-hooks
			for (const side of [-1, 1]) {
				const [cx1, cy1] = lerpTip(side * 22, -14, side * 42, -26);
				const [cx2, cy2] = lerpTip(side * 24, -4, side * 43.5, -7);
				const [tx, ty] = lerpTip(side * 24, -2, side * 36, 7);
				const hk = () => {
					ctx.beginPath();
					ctx.moveTo(side * 20 + spX, -17);
					ctx.bezierCurveTo(cx1, cy1, cx2, cy2, tx, ty);
					ctx.bezierCurveTo(
						side * lerp(24, 34, kS),
						lerp(-4, -5, kS),
						side * lerp(24, 30, kS),
						-11,
						side * 22 + spX,
						-4
					);
					ctx.closePath();
				};
				hk();
				ctx.fillStyle = spikeFill;
				ctx.fill();
				inkPath(ctx, hk, 3.8);
			}
		} else if (kind === 2) {
			// Три-око: 5 asymmetrical sharp bone needles
			const needles = [
				[-22, -16, -42, -28, -26, -5],
				[-25, 4, -41, 13, -22, 15],
				[20, -20, 41, -33, 26, -9],
				[25, -4, 43, 2, 24, 9],
				[-6, -26, 3, -43, 11, -24]
			];
			for (const [x0, y0, tx, ty, x2, y2] of needles) {
				const mx = (x0 + x2) * 0.5 + spX * 0.4,
					my = (y0 + y2) * 0.5;
				const [px, py] = lerpTip(mx, my, tx + spX * 0.4, ty);
				const sp = () => {
					ctx.beginPath();
					ctx.moveTo(x0 + spX * 0.4, y0);
					ctx.lineTo(px, py);
					ctx.lineTo(x2 + spX * 0.4, y2);
					ctx.closePath();
				};
				sp();
				ctx.fillStyle = spikeFill;
				ctx.fill();
				inkPath(ctx, sp, 3.5);
			}
		} else {
			// Пасть: compact dorsal crest on top
			const crest = () => {
				ctx.beginPath();
				ctx.moveTo(-16 + spX, -23);
				ctx.lineTo(-11 + spX, lerp(-25, -39, kS));
				ctx.lineTo(-4 + spX, -28);
				ctx.lineTo(0 + spX, lerp(-27, -43, kS));
				ctx.lineTo(4 + spX, -28);
				ctx.lineTo(11 + spX, lerp(-25, -39, kS));
				ctx.lineTo(16 + spX, -23);
				ctx.closePath();
			};
			crest();
			ctx.fillStyle = spikeFill;
			ctx.fill();
			inkPath(ctx, crest, 3.6);
		}
	}

	// Cel-shaded sphere.
	const sphere = () => {
		ctx.beginPath();
		ctx.arc(0, 1.5, R, 0, TAU);
	};
	sphere();
	ctx.fillStyle = bodyMid;
	ctx.fill();

	ctx.save();
	sphere();
	ctx.clip();
	// Upper-left bright highlight band
	ctx.fillStyle = bodyLight;
	ctx.beginPath();
	ctx.ellipse(-7 + fx * 0.28, -12 + fy * 0.28, 23, 15, -0.35, 0, TAU);
	ctx.fill();
	// Bottom-right cel shadow crescent
	ctx.fillStyle = bodyShade;
	ctx.beginPath();
	ctx.rect(-40, -40, 80, 80);
	ctx.arc(-6, -4.5, R * 0.95, 0, TAU);
	ctx.fill('evenodd');
	// Crisp small glossy highlight pill
	ctx.fillStyle = 'rgba(255,255,255,0.52)';
	ctx.beginPath();
	ctx.ellipse(-14, -17, 6.2, 3.0, -0.6, 0, TAU);
	ctx.fill();
	ctx.restore();
	inkPath(ctx, sphere, 4.6);

	// Drained expression.

	if (isDrainedLook) {
		// Worried eyes with darting pupils.
		const drawWorriedEye = (ex: number, ey: number, er: number, sideTilt: number) => {
			const angrySurge = blinkBeat;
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
			// Subtle upper sclera shadow for organic depth inside socket
			ctx.fillStyle = 'rgba(120,86,164,0.22)';
			ctx.fillRect(ex - er - 2, ey - er - 2, er * 2 + 4, er * 0.65);

			// Nervous trembling / darting tiny pupil looking away or twitching
			const jStep = Math.floor(t * 3.8 + kind);
			const dartX = (hash(jStep, 4) - 0.5) * er * 0.55 + Math.sin(t * 38 + ex) * 0.9;
			const dartY = (hash(jStep, 7) - 0.5) * er * 0.45 + Math.cos(t * 34 + ey) * 0.7;
			const px = ex + dartX,
				py = ey + dartY;
			const pr = Math.max(2.0, er * (angrySurge ? 0.34 : 0.28));
			ctx.fillStyle = '#220c36';
			ctx.beginPath();
			ctx.arc(px, py, pr, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#ffffff';
			ctx.beginPath();
			ctx.arc(px - pr * 0.35, py - pr * 0.35, Math.max(0.8, pr * 0.35), 0, TAU);
			ctx.fill();

			// The eyelid angle flips as the shard recovers.
			ctx.fillStyle = bodyMid;
			const sl = angrySurge ? -sideTilt * 0.38 : sideTilt * 0.42;
			const drop = angrySurge ? er * 0.25 : er * 0.14;
			ctx.save();
			ctx.translate(ex, ey - er + drop);
			ctx.rotate(sl);
			ctx.fillRect(-er * 1.6, -er * 1.4, er * 3.2, er * 1.4);
			ctx.restore();
			ctx.restore();

			// Crisp eye ink outline
			inkPath(ctx, ep, 3.0);

			// The brow narrows during the coral pulse.
			ctx.save();
			ctx.translate(ex, ey - er * 0.92 + (angrySurge ? er * 0.22 : -0.6));
			ctx.rotate(angrySurge ? -sideTilt * 0.42 : sideTilt * 0.42);
			ctx.strokeStyle = INK;
			ctx.lineWidth = Math.max(2.8, er * 0.34);
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(-er * 0.9, 0);
			ctx.quadraticCurveTo(0, angrySurge ? 1.2 : -2.2, er * 0.9, 0);
			ctx.stroke();
			ctx.restore();
		};

		// Each shard keeps its own eye layout.
		const ox = fx * 0.55,
			oy = fy * 0.45;
		if (kind === 0) {
			// Циклоп: 1 huge worried eye with pitiful arched brow
			drawWorriedEye(ox, -5 + oy, 13.5, 0);
			ctx.strokeStyle = INK;
			ctx.lineWidth = 3.8;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(ox - 12, -20 + oy);
			ctx.quadraticCurveTo(ox, -25 + oy, ox + 12, -20 + oy);
			ctx.stroke();
		} else if (kind === 1) {
			// Щель: 2 wide worried eyes
			drawWorriedEye(-11.5 + ox, -5 + oy, 8.6, -1);
			drawWorriedEye(11.5 + ox, -5 + oy, 8.6, 1);
		} else if (kind === 2) {
			// Три-око: 3 worried eyes in triangle
			drawWorriedEye(ox, -14.5 + oy, 7.6, 0);
			drawWorriedEye(-12.5 + ox, 1.5 + oy, 6.8, -1);
			drawWorriedEye(12.5 + ox, 1.5 + oy, 6.8, 1);
		} else {
			// Пасть: 2 wide panicked eyes near top — making the tiny "o" mouth below extra comical!
			drawWorriedEye(-10.5 + ox, -14 + oy, 7.4, -1);
			drawWorriedEye(10.5 + ox, -14 + oy, 7.4, 1);
		}

		// Tiny toothless trembling round "o" mouth (zero teeth, zero zigzag!)
		const my = kind === 3 ? 8 + oy : kind === 2 ? 17.5 + oy : 15 + oy;
		const wobO = 1 + Math.sin(t * 28 + kind) * 0.14;
		const rxO = (kind === 3 ? 5.6 : 4.6) * wobO;
		const ryO = (kind === 3 ? 6.8 : 5.4) / wobO;
		const oMouth = () => {
			ctx.beginPath();
			ctx.ellipse(ox, my, rxO, ryO, 0, 0, TAU);
		};
		oMouth();
		ctx.fillStyle = blinkBeat ? '#3b0a12' : '#3a1b5c';
		ctx.fill();
		inkPath(ctx, oMouth, 3.0);

		ctx.restore();
		return;
	}

	// 3B. NORMAL AGGRESSIVE STATE: 4 DISTINCT ANATOMICAL MINI-CACO FACES

	const chomp = Math.max(0, Math.sin(t * 5.8 + kind * 1.9)) * 4.2;

	if (kind === 0) {
		// Kind 0 «Циклоп»: 1 large fierce central eye + wide toothy bite below
		const ex = fx * 0.85,
			ey = -7 + fy * 0.65;
		const eyeP = () => {
			ctx.beginPath();
			ctx.ellipse(ex, ey, 14, 13, 0, 0, TAU);
		};
		eyeP();
		ctx.fillStyle = '#fff4a8';
		ctx.fill();
		ctx.save();
		eyeP();
		ctx.clip();
		ctx.fillStyle = '#ffbe3b';
		ctx.fillRect(ex - 16, ey + 3, 32, 12);
		const px = ex + dx * 4.2,
			py = ey + dy * 2.8;
		ctx.fillStyle = INK;
		ctx.beginPath();
		ctx.ellipse(px, py, 3.1, 9.0, 0, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.arc(px - 2.2, py - 3.0, 2.0, 0, TAU);
		ctx.fill();
		// Angry sculpted upper brow lid
		ctx.fillStyle = bodyMid;
		ctx.beginPath();
		ctx.moveTo(ex - 17, ey - 16);
		ctx.lineTo(ex + 17, ey - 16);
		ctx.lineTo(ex + 17, ey - 8);
		ctx.quadraticCurveTo(ex, ey - 4, ex - 17, ey - 8);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
		inkPath(ctx, eyeP, 3.6);
		ctx.strokeStyle = INK;
		ctx.lineWidth = 4.0;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(ex - 13, ey - 9);
		ctx.quadraticCurveTo(ex, ey - 5, ex + 13, ey - 9);
		ctx.stroke();

		const jawP = () => {
			ctx.beginPath();
			ctx.moveTo(-19 + fx * 0.6, 11 + fy * 0.6);
			ctx.quadraticCurveTo(fx * 0.6, 16 + fy * 0.6, 19 + fx * 0.6, 11 + fy * 0.6);
			ctx.quadraticCurveTo(
				13 + fx * 0.6,
				26.5 + chomp + fy * 0.6,
				fx * 0.6,
				27.5 + chomp + fy * 0.6
			);
			ctx.quadraticCurveTo(-13 + fx * 0.6, 26.5 + chomp + fy * 0.6, -19 + fx * 0.6, 11 + fy * 0.6);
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
			const tx = fx * 0.6 + i * 6.8;
			ctx.beginPath();
			ctx.moveTo(tx - 3.4, 10 + fy * 0.6);
			ctx.lineTo(tx, 19.5 + fy * 0.6);
			ctx.lineTo(tx + 3.4, 10 + fy * 0.6);
			ctx.closePath();
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(tx - 3.0, 28.5 + chomp + fy * 0.6);
			ctx.lineTo(tx, 20.5 + chomp * 0.4 + fy * 0.6);
			ctx.lineTo(tx + 3.0, 28.5 + chomp + fy * 0.6);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, jawP, 3.6);
	} else if (kind === 1) {
		// Kind 1 «Щель»: 2 narrow sly half-lidded eyes + crooked sneering fangs
		for (const side of [-1, 1]) {
			const ex = side * 11.5 + fx * 0.8,
				ey = -5.5 + fy * 0.6;
			const slitP = () => {
				ctx.beginPath();
				ctx.moveTo(ex - side * 7.8, ey - 1);
				ctx.lineTo(ex + side * 8.6, ey - 5.8);
				ctx.lineTo(ex + side * 6.8, ey + 4.4);
				ctx.lineTo(ex - side * 6.6, ey + 4.8);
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
			ctx.arc(ex + dx * 3.0, ey + dy * 1.6, 2.7, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#ffffff';
			ctx.beginPath();
			ctx.arc(ex + dx * 3.0 - 0.9, ey + dy * 1.6 - 0.9, 0.9, 0, TAU);
			ctx.fill();
			ctx.restore();
			inkPath(ctx, slitP, 3.0);
		}
		const ridgeP = () => {
			ctx.beginPath();
			ctx.moveTo(-22 + fx * 0.75, -13 + fy * 0.55);
			ctx.quadraticCurveTo(fx * 0.75, -5.5 + fy * 0.55, 22 + fx * 0.75, -13 + fy * 0.55);
			ctx.lineTo(20 + fx * 0.75, -6 + fy * 0.55);
			ctx.quadraticCurveTo(fx * 0.75, 0.5 + fy * 0.55, -20 + fx * 0.75, -6 + fy * 0.55);
			ctx.closePath();
		};
		ridgeP();
		ctx.fillStyle = spikeFill;
		ctx.fill();
		inkPath(ctx, ridgeP, 3.2);

		const grinP = () => {
			ctx.beginPath();
			ctx.moveTo(-21 + fx * 0.6, 10 + fy * 0.6);
			ctx.quadraticCurveTo(fx * 0.6, 16.5 + fy * 0.6, 22 + fx * 0.6, 5 + fy * 0.6);
			ctx.quadraticCurveTo(
				15 + fx * 0.6,
				24 + chomp + fy * 0.6,
				-2 + fx * 0.6,
				25 + chomp + fy * 0.6
			);
			ctx.quadraticCurveTo(-17 + fx * 0.6, 24 + chomp + fy * 0.6, -21 + fx * 0.6, 10 + fy * 0.6);
			ctx.closePath();
		};
		grinP();
		ctx.fillStyle = '#200308';
		ctx.fill();
		ctx.save();
		grinP();
		ctx.clip();
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(-23 + fx * 0.6, 4 + fy * 0.6, 46, 8);
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(side * 9.5 + fx * 0.6, 9 + fy * 0.6);
			ctx.lineTo(side * 13.5 + fx * 0.6, 21 + fy * 0.6);
			ctx.lineTo(side * 17.5 + fx * 0.6, 6.5 + fy * 0.6);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, grinP, 3.6);
	} else if (kind === 2) {
		// Kind 2 «Три-око»: 3 manic eyes in a triangle + jagged grinning teeth
		const j = Math.floor(t * 2.5);
		const dartAng = hash(j, 11) * TAU;
		const lookX = dx * 0.55 + Math.cos(dartAng) * 0.45;
		const lookY = dy * 0.55 + Math.sin(dartAng) * 0.45;
		for (const e of [
			{ x: fx * 0.85, y: -13.5 + fy * 0.65, r: 8.0 },
			{ x: -12.5 + fx * 0.75, y: -1.5 + fy * 0.6, r: 6.5 },
			{ x: 12.5 + fx * 0.75, y: -1.5 + fy * 0.6, r: 6.5 }
		]) {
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

		const mp = () => {
			ctx.beginPath();
			ctx.ellipse(fx * 0.6, 16.5 + fy * 0.6, 18.5, 7.2 + chomp * 0.5, 0, 0, TAU);
		};
		mp();
		ctx.fillStyle = '#200308';
		ctx.fill();
		ctx.save();
		mp();
		ctx.clip();
		ctx.fillStyle = '#ffffff';
		for (let i = -3; i <= 3; i += 1) {
			const tx = fx * 0.6 + i * 5.0;
			ctx.beginPath();
			ctx.moveTo(tx - 2.4, 9 + fy * 0.6);
			ctx.lineTo(tx, 16.5 + fy * 0.6);
			ctx.lineTo(tx + 2.4, 9 + fy * 0.6);
			ctx.closePath();
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(tx - 2.4, 24.5 + chomp + fy * 0.6);
			ctx.lineTo(tx, 17.5 + fy * 0.6);
			ctx.lineTo(tx + 2.4, 24.5 + chomp + fy * 0.6);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, mp, 3.4);
	} else {
		// Kind 3 «Пасть»: gigantic toothy jaw covering bottom 2/3 + 2 tiny furious eyes right on top
		for (const side of [-1, 1]) {
			const ex = side * 9.2 + fx * 0.72,
				ey = -19 + fy * 0.52;
			const ep = () => {
				ctx.beginPath();
				ctx.moveTo(ex - side * 5.2, ey - 1);
				ctx.lineTo(ex + side * 5.8, ey - 4.4);
				ctx.lineTo(ex + side * 4.8, ey + 3.0);
				ctx.lineTo(ex - side * 4.4, ey + 3.4);
				ctx.closePath();
			};
			ep();
			ctx.fillStyle = '#fff4a8';
			ctx.fill();
			ctx.fillStyle = INK;
			ctx.beginPath();
			ctx.arc(ex + dx * 1.6, ey + dy * 1.1, 1.9, 0, TAU);
			ctx.fill();
			inkPath(ctx, ep, 2.4);
		}

		const mawP = () => {
			ctx.beginPath();
			ctx.ellipse(fx * 0.62, 8 + fy * 0.52, 22, 17 + chomp * 0.6, 0, 0, TAU);
		};
		mawP();
		ctx.fillStyle = '#1c0207';
		ctx.fill();
		ctx.save();
		mawP();
		ctx.clip();
		ctx.fillStyle = '#a81e2c';
		ctx.beginPath();
		ctx.ellipse(fx * 0.62, 15.5 + fy * 0.52, 13.5, 8.5, 0, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		for (let i = -2; i <= 2; i += 1) {
			const tx = fx * 0.62 + i * 7.8;
			ctx.beginPath();
			ctx.moveTo(tx - 3.8, -10 + fy * 0.52);
			ctx.lineTo(tx, 3 + fy * 0.52);
			ctx.lineTo(tx + 3.8, -10 + fy * 0.52);
			ctx.closePath();
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(tx - 3.6, 26 + chomp + fy * 0.52);
			ctx.lineTo(tx, 13.5 + fy * 0.52);
			ctx.lineTo(tx + 3.6, 26 + chomp + fy * 0.52);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		inkPath(ctx, mawP, 4.0);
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
	const blinkBeat = st.mode === 'blink' && (t * 4.6) % 1 < 0.45;
	drawShardBody(ctx, x, y, S, t, st, blinkBeat);
	if (st.mode !== 'fright' && st.mode !== 'blink') return;
	const pulse = 0.8 + 0.2 * Math.sin(t * 7.2 + st.kind);
	const strength = blinkBeat ? 0.32 : 0.28 * clamp(st.drain ?? 1, 0, 1);
	actorGlow(ctx, blinkBeat ? 'fire' : 'lilac', x, y, S * 0.54, strength * pulse);
}
