// Seasonal squirrels and kitsune from the owner's base and buff sheets.
import { clamp } from '../../common/math';
import { clamp01 } from './Hero';
import type { RebelPose } from './rebelArt';
import { stampRebelGlow } from './rebelFx';

type Ctx = CanvasRenderingContext2D;
type Vector = { readonly x: number; readonly y: number };
const TAU = Math.PI * 2;
const INK = '#110206';
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeRange = (a: number, b: number, u: number) => clamp01((u - a) / (b - a));
const smoothstep = (a: number, b: number, t: number) => {
	const u = easeRange(a, b, t);
	return u * u * (3 - 2 * u);
};

export interface SeasonRebelPose extends Omit<RebelPose, 'faceMode'> {
	readonly faceMode?: RebelPose['faceMode'] | 'snap' | 'touchWink';
	readonly stance?: number;
	readonly stride?: number;
	readonly tailAngle?: number;
	readonly whip?: number;
	readonly buffAmt?: number;
	readonly ghostCol?: string;
}

const PAL = {
	blitz: {
		isBlitz: true,
		isKira: false,
		ink: '#0f1e34',
		bodyMid: '#14bce8',
		bodyLit: '#82f2ff',
		bodyShade: '#0a6aa8',
		cream: '#e8fcff',
		pawCol: '#0c5694',
		handCol: '#4ad8fa',
		spark: '#ffaa24',
		sparkHot: '#fff9cc',
		chrono: '#4ef4ff',
		blush: 'rgba(255,140,86,0.40)',
		eyeIris: '#0c62cc',
		glow: 'azure'
	},
	kira: {
		isBlitz: false,
		isKira: true,
		ink: '#280b1c',
		bodyMid: '#ee2e74',
		bodyLit: '#ff88b6',
		bodyShade: '#961046',
		cream: '#ffebd4',
		pawCol: '#7a0c3a',
		handCol: '#ff669e',
		gold: '#ffd644',
		goldHot: '#fff9cc',
		gem: '#e268ff',
		hypnoPink: '#ff54b8',
		blush: 'rgba(255,158,96,0.46)',
		eyeIris: '#d4185e',
		glow: 'goldHypno'
	}
} as const;
const KIRA = PAL.kira;

type Palette = (typeof PAL)[keyof typeof PAL];

function ink(c: Ctx, pathFn: (ctx: Ctx) => void, col = INK, lw = 3.8): void {
	pathFn(c);
	c.lineWidth = lw;
	c.strokeStyle = col;
	c.lineJoin = 'round';
	c.lineCap = 'round';
	c.stroke();
}

export function drawComicStar(
	c: Ctx,
	x: number,
	y: number,
	rOuter: number,
	rInner: number,
	rot: number,
	fill: string,
	strokeCol: string | null = INK,
	lw = 2.4
): void {
	c.save();
	c.translate(x, y);
	c.rotate(rot);
	const p = (g: Ctx) => {
		g.beginPath();
		for (let i = 0; i < 8; i += 1) {
			const a = (i * Math.PI) / 4;
			const r = i % 2 === 0 ? rOuter : rInner;
			if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
			else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
		}
		g.closePath();
	};
	p(c);
	c.fillStyle = fill;
	c.fill();
	if (strokeCol && lw > 0) ink(c, p, strokeCol, lw);
	c.restore();
}
function drawFilledBoltPoly(
	c: Ctx,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	w: number,
	fill: string,
	strokeCol = INK
): void {
	const dx = x1 - x0,
		dy = y1 - y0;
	const len = Math.hypot(dx, dy) || 1;
	const ux = dx / len,
		uy = dy / len;
	const nx = -uy,
		ny = ux;
	const p = (g: Ctx) => {
		g.beginPath();
		g.moveTo(x0, y0);
		g.lineTo(x0 + ux * len * 0.42 + nx * w * 1.1, y0 + uy * len * 0.42 + ny * w * 1.1);
		g.lineTo(x0 + ux * len * 0.38 + nx * w * 0.15, y0 + uy * len * 0.38 + ny * w * 0.15);
		g.lineTo(x1, y1);
		g.lineTo(x0 + ux * len * 0.58 - nx * w * 1.1, y0 + uy * len * 0.58 - ny * w * 1.1);
		g.lineTo(x0 + ux * len * 0.62 - nx * w * 0.15, y0 + uy * len * 0.62 - ny * w * 0.15);
		g.closePath();
	};
	p(c);
	c.fillStyle = fill;
	c.fill();
	ink(c, p, strokeCol, 2.2);
}
function drawGoldPendulum(
	c: Ctx,
	px: number,
	py: number,
	swing: number,
	powerAmt: number,
	inkCol: string,
	t: number
): void {
	c.save();
	c.translate(px, py);
	c.rotate(swing);
	c.strokeStyle = inkCol;
	c.lineWidth = 4.2;
	c.beginPath();
	c.arc(0, 0, 4.4, 0, TAU);
	c.stroke();
	c.strokeStyle = powerAmt > 0.2 ? '#fff8b8' : KIRA.gold;
	c.lineWidth = 2.1;
	c.beginPath();
	c.arc(0, 0, 4.4, 0, TAU);
	c.stroke();

	const gem = (g: Ctx) => {
		g.beginPath();
		g.moveTo(0, 2.8);
		g.lineTo(4.2, 8.8);
		g.lineTo(0, 14.5);
		g.lineTo(-4.2, 8.8);
		g.closePath();
	};
	gem(c);
	c.fillStyle = powerAmt > 0.2 ? '#ffffff' : KIRA.gem;
	c.fill();
	ink(c, gem, inkCol, 1.9);

	if (powerAmt > 0.2) {
		const sr = (6.8 + Math.sin(t * 14) * 1.6) * powerAmt;
		drawComicStar(c, 0, 8.8, sr, sr * 0.32, t * 3.5, '#ffd644', inkCol, 1.5);
	}
	c.restore();
}

/* =========================================================================
 * 5. CLEAN HERO RENDERER (БЛИТЦ × КИРА) — ZERO OVERLAYS ON FACE!
 *    - Blitz: crisp clean face in sprint (NO Mach cone/glitch line across face!),
 *      surging electric tuft, blazing amber eyes, plasma-lit tail + clean flat echoes!
 *    - Kira: ZERO floor circles! Bold ink-outlined magenta-gold charm flames flaring
 *      along her fanned twin-tails + brightly glowing paws & pendulum ("touch ready!")!
 * ========================================================================= */
function drawTurboBall(c: Ctx, pal: Palette, t: number, rollPhase: number): void {
	const R = 28.0;
	const spin = rollPhase * 1.5 + t * 14.5 * (pal.isBlitz ? 1 : -1);
	const inkCol = pal.ink;

	const ballP = (g: Ctx) => {
		g.beginPath();
		g.arc(0, 0, R, 0, TAU);
	};
	ballP(c);
	c.fillStyle = pal.bodyMid;
	c.fill();

	c.save();
	ballP(c);
	c.clip();
	c.fillStyle = pal.bodyShade;
	c.beginPath();
	c.arc(4, 5, R * 0.96, 0, TAU);
	c.fill();

	c.save();
	c.rotate(spin);
	for (let i = 0; i < 3; i += 1) {
		c.rotate(TAU / 3);
		c.beginPath();
		c.moveTo(0, 0);
		c.bezierCurveTo(10, -14, 24, -12, 30, 3);
		c.quadraticCurveTo(18, 12, 0, 5);
		c.closePath();
		c.fillStyle = pal.isBlitz ? '#ffbc38' : '#ffe26a';
		c.fill();
		c.strokeStyle = inkCol;
		c.lineWidth = 2.6;
		c.stroke();
	}
	c.beginPath();
	c.arc(0, 0, 8.5, 0, TAU);
	c.fillStyle = pal.isBlitz ? '#e8feff' : '#ff5ea0';
	c.fill();
	c.beginPath();
	c.arc(-2, -2, 4.2, 0, TAU);
	c.fillStyle = '#ffffff';
	c.fill();
	c.restore();

	c.fillStyle = 'rgba(255,255,255,0.62)';
	c.beginPath();
	c.ellipse(-10, -13, 9.5, 4.5, -0.5, 0, TAU);
	c.fill();
	c.restore();
	ink(c, ballP, inkCol, 4.6);
}
function drawCritterFace(
	c: Ctx,
	pal: Palette,
	look: Vector,
	t: number,
	st: SeasonRebelPose,
	showBuff: boolean
): void {
	const isH1 = pal.isBlitz;
	const inkCol = pal.ink;
	const faceMode = st.faceMode || 'normal';
	const eatOpen = st.eatOpen ?? 0;
	const isBlinking = faceMode === 'normal' && !showBuff && (st.blink ?? 0) > 0.5;

	// Cheek blush (puffed extra rosy on `puff` bump grimace!)
	if (faceMode === 'puff') {
		c.fillStyle = isH1 ? 'rgba(255,134,168,0.62)' : 'rgba(255,198,128,0.68)';
		for (const side of [-1, 1]) {
			c.beginPath();
			c.ellipse(side * 16.5, 7.0, 6.0, 3.6, 0, 0, TAU);
			c.fill();
		}
	} else if (!showBuff && faceMode !== 'ko') {
		c.fillStyle = pal.blush;
		for (const side of [-1, 1]) {
			c.beginPath();
			c.ellipse(side * 16.5, 6.2, 4.4, 2.4, 0, 0, TAU);
			c.fill();
		}
	}

	// --- EYES & BROWS ---
	for (const side of [-1, 1]) {
		const ex = side * 9.8,
			ey = 0.2;

		if (faceMode === 'ko') {
			c.strokeStyle = inkCol;
			c.lineWidth = 4.2;
			c.lineCap = 'round';
			c.beginPath();
			c.moveTo(ex - 5.0, ey - 5.0);
			c.lineTo(ex + 5.0, ey + 5.0);
			c.moveTo(ex + 5.0, ey - 5.0);
			c.lineTo(ex - 5.0, ey + 5.0);
			c.stroke();
		} else if (faceMode === 'winceIn') {
			// Tight inward squeeze ><
			c.strokeStyle = inkCol;
			c.lineWidth = 4.2;
			c.lineCap = 'round';
			c.lineJoin = 'round';
			c.beginPath();
			c.moveTo(ex + side * 5.6, ey - 4.6);
			c.lineTo(ex - side * 3.8, ey);
			c.lineTo(ex + side * 5.6, ey + 4.6);
			c.stroke();
		} else if (faceMode === 'wince') {
			// Outward chevron <>
			c.strokeStyle = inkCol;
			c.lineWidth = 4.2;
			c.lineCap = 'round';
			c.lineJoin = 'round';
			c.beginPath();
			c.moveTo(ex - side * 5.6, ey - 4.6);
			c.lineTo(ex + side * 3.8, ey);
			c.lineTo(ex - side * 5.6, ey + 4.6);
			c.stroke();
		} else if (faceMode === 'puff') {
			const er = side === -1 ? 7.8 : 6.0;
			const ep = (g: Ctx) => {
				g.beginPath();
				g.arc(ex, ey + (side === 1 ? 0.8 : 0), er, 0, TAU);
			};
			ep(c);
			c.fillStyle = '#ffffff';
			c.fill();
			ink(c, ep, inkCol, 2.8);
			c.fillStyle = inkCol;
			c.beginPath();
			c.arc(ex - side * 1.4, ey + 0.5, er * 0.44, 0, TAU);
			c.fill();
			c.fillStyle = '#ffffff';
			c.beginPath();
			c.arc(ex - side * 1.4 - 1.3, ey - 1.2, er * 0.24, 0, TAU);
			c.fill();
		} else if (faceMode === 'happy' || isBlinking) {
			c.strokeStyle = inkCol;
			c.lineWidth = 3.8;
			c.lineCap = 'round';
			c.beginPath();
			if (faceMode === 'happy') {
				c.moveTo(ex - 6.0, ey + 2.0);
				c.quadraticCurveTo(ex, ey - 6.5, ex + 6.0, ey + 2.0);
			} else {
				c.moveTo(ex - 6.2, ey + 0.5);
				c.quadraticCurveTo(ex, ey + 3.2, ex + 6.2, ey + 0.5);
			}
			c.stroke();
		} else if ((faceMode === 'snap' || faceMode === 'touchWink') && side === 1) {
			// Stylish cocky wink during Blitz-Time SNAP!
			c.strokeStyle = inkCol;
			c.lineWidth = 4.0;
			c.lineCap = 'round';
			c.beginPath();
			c.moveTo(ex - 6.2, ey + 1.0);
			c.quadraticCurveTo(ex, ey - 5.2, ex + 6.4, ey + 1.2);
			c.stroke();
		} else if (showBuff && isH1) {
			// POLISHED BLITZ-TIME EYES: razor-sharp speed-slit blazing amber-white irises!
			const ep = (g: Ctx) => {
				g.beginPath();
				g.moveTo(ex - side * 7.5, ey - 0.8);
				g.lineTo(ex + side * 8.4, ey - 7.6);
				g.quadraticCurveTo(ex + side * 7.6, ey + 6.8, ex, ey + 6.5);
				g.quadraticCurveTo(ex - side * 6.8, ey + 5.6, ex - side * 7.5, ey - 0.8);
				g.closePath();
			};
			ep(c);
			c.fillStyle = '#fffde4';
			c.fill();
			c.save();
			ep(c);
			c.clip();
			const px = ex + look.x * 2.8,
				py = ey + look.y * 2.0;
			c.fillStyle = '#ffaa24';
			c.beginPath();
			c.arc(px, py, 4.8, 0, TAU);
			c.fill();
			c.fillStyle = '#ffffff';
			c.beginPath();
			c.arc(px, py, 2.3, 0, TAU);
			c.fill();
			c.restore();
			ink(c, ep, inkCol, 2.8);

			// Intense lightning-charged brow!
			c.strokeStyle = inkCol;
			c.lineWidth = 4.0;
			c.lineCap = 'round';
			c.beginPath();
			c.moveTo(ex - side * 6.2, ey - 3.6);
			c.lineTo(ex + side * 8.2, ey - 10.2);
			c.stroke();
		} else if (showBuff && !isH1) {
			// POLISHED KIRA HYPNOSIS EYES: glowing multi-ring hypnotic spirals + sly half-lid!
			const ep = (g: Ctx) => {
				g.beginPath();
				g.ellipse(ex, ey, 6.8, 7.8, 0, 0, TAU);
			};
			ep(c);
			c.fillStyle = KIRA.gold;
			c.fill();
			c.save();
			ep(c);
			c.clip();
			const pulse = (t * 2.8) % 1;
			c.strokeStyle = KIRA.hypnoPink;
			c.lineWidth = 2.0;
			for (let ri = 0; ri < 2; ri += 1) {
				c.beginPath();
				c.arc(ex, ey, ((pulse + ri * 0.5) % 1) * 7.6, 0, TAU);
				c.stroke();
			}
			c.strokeStyle = '#ffffff';
			c.lineWidth = 1.4;
			c.beginPath();
			c.arc(ex, ey, ((pulse + 0.25) % 1) * 7.4, 0, TAU);
			c.stroke();
			c.fillStyle = '#ffffff';
			c.beginPath();
			c.arc(ex, ey, 2.0, 0, TAU);
			c.fill();
			// Confident half-lidded charm cut
			c.fillStyle = pal.bodyMid;
			c.fillRect(ex - 9, ey - 9.5, 18, 4.4);
			c.restore();
			ink(c, ep, inkCol, 2.6);

			// Arched hypnotic brow + extended lash
			c.strokeStyle = inkCol;
			c.lineWidth = 3.2;
			c.lineCap = 'round';
			c.beginPath();
			c.moveTo(ex - side * 5.8, ey - 5.2);
			c.quadraticCurveTo(ex + side * 1.2, ey - 10.0, ex + side * 7.8, ey - 6.8);
			c.stroke();
			c.lineWidth = 2.6;
			c.beginPath();
			c.moveTo(ex + side * 5.2, ey - 3.6);
			c.lineTo(ex + side * 9.5, ey - 7.0);
			c.stroke();
		} else {
			// Crisp WHITE sclera + vibrant iris + dark pupil + bold brow!
			const ep = (g: Ctx) => {
				g.beginPath();
				g.ellipse(ex, ey, 6.4, 7.5, 0, 0, TAU);
			};
			ep(c);
			c.fillStyle = '#ffffff';
			c.fill();
			c.save();
			ep(c);
			c.clip();
			const px = ex + look.x * 2.6,
				py = ey + look.y * 2.2;
			c.fillStyle = pal.eyeIris;
			c.beginPath();
			c.arc(px, py, 4.4, 0, TAU);
			c.fill();
			c.fillStyle = inkCol;
			c.beginPath();
			c.arc(px, py, 2.5, 0, TAU);
			c.fill();
			c.fillStyle = '#ffffff';
			c.beginPath();
			c.arc(px - 1.5, py - 1.7, 1.7, 0, TAU);
			c.fill();
			c.restore();
			ink(c, ep, inkCol, 2.6);

			c.strokeStyle = inkCol;
			c.lineCap = 'round';
			if (isH1) {
				const focusDrop = faceMode === 'focus' ? 2.2 : 0.7;
				const cock = side === 1 ? -1.4 : 0.4;
				c.lineWidth = 3.8;
				c.beginPath();
				c.moveTo(ex - side * 5.8, ey - 6.6 + focusDrop);
				c.lineTo(ex + side * 7.2, ey - 10.6 + cock);
				c.stroke();
			} else {
				c.lineWidth = 3.0;
				c.beginPath();
				c.moveTo(ex - side * 5.6, ey - 6.8 + (faceMode === 'focus' ? 1.8 : 0));
				c.quadraticCurveTo(
					ex + side * 1.0,
					ey - 11.4 + (faceMode === 'focus' ? 2.0 : 0),
					ex + side * 7.2,
					ey - 7.8
				);
				c.stroke();
				c.lineWidth = 2.4;
				c.beginPath();
				c.moveTo(ex + side * 5.0, ey - 3.6);
				c.lineTo(ex + side * 8.6, ey - 6.2);
				c.stroke();
			}
		}
	}

	// Cute glossy critter button nose
	if (faceMode !== 'ko') {
		c.fillStyle = inkCol;
		c.beginPath();
		c.ellipse(0, 5.2, 2.8, 2.0, 0, 0, TAU);
		c.fill();
		c.fillStyle = 'rgba(255,255,255,0.82)';
		c.beginPath();
		c.arc(-0.9, 4.6, 0.85, 0, TAU);
		c.fill();
	}

	// --- MOUTH ---
	if (faceMode === 'ko') {
		const om = (g: Ctx) => {
			g.beginPath();
			g.ellipse(0, 12.2, 4.6, 5.6, 0, 0, TAU);
		};
		om(c);
		c.fillStyle = '#260814';
		c.fill();
		ink(c, om, inkCol, 2.6);
	} else if (faceMode === 'wince' || faceMode === 'winceIn') {
		c.strokeStyle = inkCol;
		c.lineWidth = 3.2;
		c.lineCap = 'round';
		c.lineJoin = 'round';
		c.beginPath();
		c.moveTo(-8.5, 13.0);
		c.lineTo(-3, 10.5);
		c.lineTo(3, 13.5);
		c.lineTo(8.5, 10.5);
		c.stroke();
	} else if (faceMode === 'puff') {
		const tg = (g: Ctx) => {
			g.beginPath();
			g.arc(0, 13.8, 3.5, 0, Math.PI);
			g.closePath();
		};
		tg(c);
		c.fillStyle = '#ff688c';
		c.fill();
		ink(c, tg, inkCol, 2.0);
		c.strokeStyle = inkCol;
		c.lineWidth = 3.1;
		c.lineCap = 'round';
		c.beginPath();
		c.moveTo(-7.2, 11.2);
		c.quadraticCurveTo(-3.6, 15.0, 0, 11.8);
		c.quadraticCurveTo(3.6, 15.0, 7.2, 11.2);
		c.stroke();
	} else if (faceMode === 'focus') {
		const cm = (g: Ctx) => {
			g.beginPath();
			g.roundRect(-10.0, 9.8, 20, 7.2, 3.4);
		};
		cm(c);
		c.fillStyle = '#ffffff';
		c.fill();
		ink(c, cm, inkCol, 2.6);
		c.strokeStyle = inkCol;
		c.lineWidth = 1.7;
		c.beginPath();
		c.moveTo(-9.0, 13.4);
		c.lineTo(9.0, 13.4);
		c.stroke();
	} else if (faceMode === 'gulp' || faceMode === 'eat' || eatOpen > 0.12) {
		const kE = faceMode === 'eat' ? Math.max(0.55, eatOpen) : Math.max(0.28, eatOpen);
		const mw = 6.8 + kE * 5.6;
		const mh = 4.6 + kE * 7.2;
		const mp = (g: Ctx) => {
			g.beginPath();
			g.ellipse(0, 11.4, mw, mh, 0, 0, TAU);
		};
		mp(c);
		c.fillStyle = '#2b0a18';
		c.fill();
		c.save();
		mp(c);
		c.clip();
		c.fillStyle = '#ff6c8e';
		c.beginPath();
		c.ellipse(0, 11.4 + mh * 0.56, mw * 0.65, mh * 0.46, 0, 0, TAU);
		c.fill();
		c.restore();
		ink(c, mp, inkCol, 2.5);
	} else if (isH1) {
		if (showBuff || faceMode === 'snap') {
			const gp = (g: Ctx) => {
				g.beginPath();
				g.moveTo(-11.2, 9.2);
				g.quadraticCurveTo(0, 13.8, 12.2, 7.4);
				g.quadraticCurveTo(8.5, 17.8, 0, 17.8);
				g.quadraticCurveTo(-8.5, 17.8, -11.2, 9.2);
				g.closePath();
			};
			gp(c);
			c.fillStyle = '#ffffff';
			c.fill();
			ink(c, gp, inkCol, 2.5);
			c.strokeStyle = inkCol;
			c.lineWidth = 1.6;
			c.beginPath();
			c.moveTo(-9.0, 12.8);
			c.quadraticCurveTo(0, 15.2, 10.0, 11.2);
			c.stroke();
		} else {
			c.strokeStyle = inkCol;
			c.lineWidth = 3.1;
			c.lineCap = 'round';
			c.beginPath();
			c.moveTo(-9.2, 9.8);
			c.quadraticCurveTo(0, 15.4, 10.4, 8.2);
			c.stroke();
			const tooth = (g: Ctx) => {
				g.beginPath();
				g.moveTo(2.4, 11.0);
				g.lineTo(5.4, 15.8);
				g.lineTo(8.0, 9.6);
				g.closePath();
			};
			tooth(c);
			c.fillStyle = '#ffffff';
			c.fill();
			ink(c, tooth, inkCol, 1.7);
		}
	} else {
		// Kira confident sly fox smirk (twin fangs peek when Hypnosis Buff is active!)
		c.strokeStyle = inkCol;
		c.lineWidth = 3.0;
		c.lineCap = 'round';
		c.beginPath();
		c.moveTo(-8.2, 10.2);
		c.quadraticCurveTo(0.8, 15.4, 10.2, 8.2);
		c.stroke();
		const fangR = (g: Ctx) => {
			g.beginPath();
			g.moveTo(4.2, 10.6);
			g.lineTo(6.4, 14.8);
			g.lineTo(8.2, 9.4);
			g.closePath();
		};
		fangR(c);
		c.fillStyle = '#ffffff';
		c.fill();
		ink(c, fangR, inkCol, 1.6);
		if (showBuff) {
			const fangL = (g: Ctx) => {
				g.beginPath();
				g.moveTo(-6.2, 11.0);
				g.lineTo(-4.4, 14.8);
				g.lineTo(-2.6, 11.4);
				g.closePath();
			};
			fangL(c);
			c.fillStyle = '#ffffff';
			c.fill();
			ink(c, fangL, inkCol, 1.5);
		}
	}
}
export function drawSeasonRebelBody(
	ctx: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	st: SeasonRebelPose
): void {
	const pal = PAL[st.hero];
	const isH1 = pal.isBlitz;
	const inkCol = pal.ink;
	const seed = isH1 ? 0.5 : 2.3;
	const whip = clamp(st.whip ?? 0, -1.0, 1.0);

	const scaleMul = st.scaleMul ?? 1.0;
	const sxExtra = st.sxExtra ?? 1.0;
	const syExtra = st.syExtra ?? 1.0;
	const ox = st.ox ?? 0,
		oy = st.oy ?? 0;
	const alpha = st.alpha ?? 1;
	const flash = st.flash ?? 0;
	if (alpha <= 0.01 || scaleMul <= 0.02) return;

	const rawBuff = clamp01(st.buffAmt ?? (st.overdrive ? 1 : 0));
	const blinkOff = st.buffBlink ? Math.floor(t * 13) % 2 === 0 : false;
	const buffAmt = blinkOff ? rawBuff * 0.2 : rawBuff;
	const showBuff = buffAmt > 0.35;
	const isGhost = !!st.ghostCol;

	const stance = clamp01(st.stance ?? st.run ?? 0);
	const stride = st.stride ?? t * 7.2;
	const gp = stance > 0.08 ? Math.sin(stride) * stance : 0;
	const stretch = gp * 0.095;
	const hopY = stance > 0.08 ? -Math.max(0, gp) * 3.8 : Math.sin(t * 2.8 + seed) * 1.1;

	const tailAng =
		st.tailAngle ?? (stance > 0.08 ? Math.atan2(st.vy ?? 0, st.vx ?? 1) + Math.PI : Math.PI * 0.86);
	const bx = Math.cos(tailAng),
		by = Math.sin(tailAng);
	const hx = -bx,
		hy = -by;
	const px = -by,
		py = bx;
	const lookVec = st.look || (stance > 0.3 ? { x: hx, y: hy } : { x: 0, y: 0 });

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(S / 100, S / 100);
	ctx.globalAlpha *= alpha;
	ctx.beginPath();
	ctx.rect(-47, -47, 94, 94);
	ctx.clip();

	// Contact shadow
	if (!isGhost && st.shadow !== false) {
		const shScale = clamp(scaleMul * (1 - clamp01(-oy / 42) * 0.45), 0.25, 1.15);
		ctx.fillStyle = 'rgba(10,5,14,0.34)';
		ctx.beginPath();
		ctx.ellipse(
			bx * 4 * stance + ox * 0.5,
			36.5,
			lerp(21.5, 27 + stretch * 14, stance) * shScale,
			4.8 * shScale,
			0,
			0,
			TAU
		);
		ctx.fill();
	}

	if (st.ball) {
		ctx.translate(ox, 4 + oy);
		ctx.scale(scaleMul * sxExtra, scaleMul * syExtra);
		drawTurboBall(ctx, pal, t, (st.dist ?? t * 4) * 4.5);
		ctx.restore();
		return;
	}

	ctx.save();
	ctx.translate(ox, hopY + oy);
	ctx.scale(scaleMul * sxExtra, scaleMul * syExtra);

	const headX = hx * (9.5 + stretch * 14) * stance;
	const headY = lerp(-3.5, hy * 4.5 + 3.5, stance);
	const rumpX = lerp(bx * 6, headX + bx * (18 + stretch * 15), stance);
	const rumpY = lerp(19.5, headY + by * 10 + 9.0, stance);

	// 1. SIGNATURE TAILS (Squirrel Plasma Tail | Kira Fanned Flame-Edged Twin-Tails!)
	const wag = Math.sin(t * lerp(3.4, 11.0, stance) + seed) * lerp(3.8, 5.8, stance);
	const ghostFill = st.ghostCol || pal.bodyMid;

	if (isH1) {
		const liftCurl = lerp(18, 8, stance);
		const tailLen = lerp(26, 33, buffAmt);
		const mX = clamp(rumpX + bx * (14 + buffAmt * 4) + px * (wag * 0.45 + whip * 8), -44, 44);
		const mY = clamp(
			rumpY + by * (12 + buffAmt * 4) + py * (wag * 0.45 + whip * 8) - liftCurl * 0.65,
			-44,
			34
		);
		const eX = clamp(rumpX + bx * tailLen + px * (wag + whip * 12), -45, 45);
		const eY = clamp(rumpY + by * (tailLen * 0.85) + py * (wag + whip * 12) - liftCurl, -45, 32);

		const tp = (g: Ctx) => {
			g.beginPath();
			g.moveTo(rumpX + px * 6, rumpY + py * 6);
			g.quadraticCurveTo(
				mX + px * lerp(14.5, 17.5, buffAmt),
				mY + py * lerp(14.5, 17.5, buffAmt),
				eX,
				eY
			);
			g.quadraticCurveTo(
				mX - px * lerp(11.5, 13.5, buffAmt),
				mY - py * lerp(11.5, 13.5, buffAmt),
				rumpX - px * 6,
				rumpY - py * 6
			);
			g.closePath();
		};
		tp(ctx);
		ctx.fillStyle = ghostFill;
		ctx.fill();
		if (!isGhost) {
			ctx.save();
			tp(ctx);
			ctx.clip();
			ctx.strokeStyle = showBuff ? '#fff8b8' : pal.spark;
			ctx.lineWidth = lerp(5.2, 10.5, buffAmt);
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(rumpX, rumpY);
			ctx.quadraticCurveTo(mX, mY, eX, eY);
			ctx.stroke();
			ctx.fillStyle = showBuff ? '#ffffff' : pal.cream;
			ctx.beginPath();
			ctx.arc(eX, eY, lerp(10, 16.5, buffAmt), 0, TAU);
			ctx.fill();
			ctx.restore();
			ink(ctx, tp, inkCol, 3.6);
		}

		// Bold filled lightning-bolt spark popping off Blitz's tail in Blitz-Time!
		if (buffAmt > 0.35 && !isGhost) {
			const j = Math.sin(t * 24) * 4;
			drawFilledBoltPoly(
				ctx,
				clamp(eX - 6, -44, 44),
				clamp(eY - 2, -44, 36),
				clamp(eX + 8 + j, -45, 45),
				clamp(eY - 16, -45, 30),
				4.0,
				'#fff8b8',
				inkCol
			);
		}
	} else {
		// KIRA: Bold cel-shaded magenta-gold charm flame tongues flaring off her fanned twin-tails!
		const fanBoost = lerp(10.5, 18.5, buffAmt);
		const lenBoost = lerp(26, 34, buffAmt);
		for (const fork of [-1, 1]) {
			const fan = fork * fanBoost;
			const mX = clamp(rumpX + bx * 13 + px * (wag * 0.45 + whip * 7 + fan * 0.72), -44, 44);
			const mY = clamp(
				rumpY + by * 12 + py * (wag * 0.45 + whip * 7 + fan * 0.72) - lerp(5, 11, buffAmt),
				-44,
				35
			);
			const eX = clamp(rumpX + bx * lenBoost + px * (wag + whip * 11 + fan * 1.12), -45, 45);
			const eY = clamp(
				rumpY + by * (lenBoost * 0.85) + py * (wag + whip * 11 + fan * 1.12) - lerp(9, 16, buffAmt),
				-45,
				34
			);

			// Outer bold ink-outlined golden-pink charm flame sheath around each tail when charged!
			if (buffAmt > 0.25 && !isGhost) {
				const fw = Math.sin(t * 16 + fork * 2) * 3.5;
				const flP = (g: Ctx) => {
					g.beginPath();
					g.moveTo(mX + px * 11, mY + py * 11);
					g.quadraticCurveTo(
						clamp(eX + px * 8, -45, 45),
						clamp(eY - 8 + fw, -45, 36),
						clamp(eX + bx * 9, -45, 45),
						clamp(eY - 12 - fw, -45, 34)
					);
					g.quadraticCurveTo(
						clamp(eX - px * 8, -45, 45),
						clamp(eY + 4, -45, 36),
						mX - px * 10,
						mY - py * 10
					);
					g.closePath();
				};
				flP(ctx);
				ctx.fillStyle = '#ff54b8';
				ctx.fill();
				ink(ctx, flP, inkCol, 3.0);
			}

			const tp = (g: Ctx) => {
				g.beginPath();
				g.moveTo(rumpX + px * 4.8, rumpY + py * 4.8);
				g.quadraticCurveTo(
					mX + px * lerp(9.8, 12.6, buffAmt),
					mY + py * lerp(9.8, 12.6, buffAmt),
					eX,
					eY
				);
				g.quadraticCurveTo(
					mX - px * lerp(8.2, 10.2, buffAmt),
					mY - py * lerp(8.2, 10.2, buffAmt),
					rumpX - px * 4.8,
					rumpY - py * 4.8
				);
				g.closePath();
			};
			tp(ctx);
			ctx.fillStyle = ghostFill;
			ctx.fill();
			if (!isGhost) {
				ctx.save();
				tp(ctx);
				ctx.clip();
				ctx.fillStyle = buffAmt > 0.25 ? KIRA.gold : pal.cream;
				ctx.beginPath();
				ctx.arc(eX, eY, lerp(10.5, 16.0, buffAmt), 0, TAU);
				ctx.fill();
				if (buffAmt > 0.25) {
					ctx.fillStyle = '#ffffff';
					ctx.beginPath();
					ctx.arc(eX, eY, 7.2 * buffAmt, 0, TAU);
					ctx.fill();
				}
				ctx.restore();
				ink(ctx, tp, inkCol, 3.3);
			}
		}
	}

	// 2. REAR PAWS & TORSO
	const drawPaw = (pxP: number, pyP: number, col: string = pal.pawCol, chargedGlow = false) => {
		const cx = clamp(pxP, -42, 42),
			cy = clamp(pyP, -18, 36);
		const pp = (g: Ctx) => {
			g.beginPath();
			g.ellipse(cx, cy, chargedGlow ? 7.2 : 6.0, chargedGlow ? 5.2 : 4.0, 0, 0, TAU);
		};
		pp(ctx);
		ctx.fillStyle = isGhost ? ghostFill : chargedGlow ? '#fff4a8' : col;
		ctx.fill();
		if (!isGhost) ink(ctx, pp, chargedGlow ? '#ff3898' : inkCol, chargedGlow ? 3.2 : 2.8);
	};
	const reach = gp * 8.4;
	drawPaw(
		lerp(-10.5, rumpX + bx * (4 + reach * 0.8) - px * 8, stance),
		lerp(32.0, rumpY + 12.0 - Math.max(0, -gp) * 4.5, stance)
	);
	drawPaw(
		lerp(10.5, rumpX + bx * (4 + reach * 0.8) + px * 8, stance),
		lerp(32.0, rumpY + 12.0 - Math.max(0, -gp) * 4.5, stance)
	);

	const bodyCx = lerp(0, (headX + rumpX) * 0.5, stance);
	const bodyCy = lerp(17.5, (headY + rumpY) * 0.5 + 6.5, stance);
	const bodyRx = lerp(20.5, 21.5 + stretch * 8, stance);
	const bodyRy = lerp(15.0, 13.0, stance);
	const torsoP = (g: Ctx) => {
		g.beginPath();
		g.ellipse(
			bodyCx,
			bodyCy,
			bodyRx,
			bodyRy,
			stance * Math.atan2(rumpY - headY, rumpX - headX) * 0.25,
			0,
			TAU
		);
	};
	torsoP(ctx);
	ctx.fillStyle = ghostFill;
	ctx.fill();
	if (!isGhost) {
		ctx.save();
		torsoP(ctx);
		ctx.clip();
		ctx.fillStyle = pal.bodyShade;
		ctx.beginPath();
		ctx.rect(-40, -10, 80, 56);
		ctx.arc(bodyCx - 4, bodyCy - 5, bodyRx, 0, TAU);
		ctx.fill('evenodd');
		ctx.fillStyle = pal.cream;
		ctx.beginPath();
		ctx.ellipse(
			bodyCx + lookVec.x * 2.5,
			bodyCy + 3,
			lerp(13.5, 11, stance),
			lerp(10.5, 6.5, stance),
			0,
			0,
			TAU
		);
		ctx.fill();
		ctx.restore();
		ink(ctx, torsoP, inkCol, 3.8);
	}

	// Front paws (Kira's front paws GLOW brightly in Touch-Hypnosis Buff so "touch = charm" reads instantly!)
	const fCol = stance > 0.5 ? pal.pawCol : pal.handCol;
	const kiraChargedPaws = !isH1 && showBuff && !isGhost;
	let fLx = lerp(-12.5 + lookVec.x * 2.0, headX + hx * (4 + reach) - px * 8.5, stance);
	let fLy = lerp(18.0, headY + 22.5 - Math.max(0, gp) * 5.2, stance);
	let fRx = lerp(12.5 + lookVec.x * 2.0, headX + hx * (4 + reach) + px * 8.5, stance);
	let fRy = lerp(18.0, headY + 22.5 - Math.max(0, gp) * 5.2, stance);

	if ((st.faceMode === 'snap' || st.faceMode === 'touchWink') && stance < 0.4) {
		fRx = 21;
		fRy = 2;
	} else if (kiraChargedPaws && stance < 0.4) {
		fLx = -17 + Math.sin(t * 7.5) * 2.5;
		fLy = 12 + Math.cos(t * 7.5) * 3.0;
		fRx = 17 + Math.sin(t * 7.5) * 2.5;
		fRy = 12 - Math.cos(t * 7.5) * 3.0;
	}
	drawPaw(fLx, fLy, fCol, kiraChargedPaws);
	drawPaw(fRx, fRy, fCol, kiraChargedPaws);

	// Tiny 4-point star sparkle right on Kira's glowing front paw when Touch-Ready!
	if (kiraChargedPaws && stance < 0.4) {
		drawComicStar(ctx, fRx + 4, fRy - 6, 6.0, 2.0, t * 4, '#fff8c4', inkCol, 1.4);
	}

	// 3. EXPRESSIVE HEAD + EARS + TUFT / GOLD PENDULUM (100% UNOBSTRUCTED FACE!)
	ctx.save();
	ctx.translate(headX, headY);
	ctx.rotate(stance > 0.3 ? hx * 0.08 : lookVec.x * 0.05);

	const earPin = stance * 0.16 + (isH1 ? buffAmt * 0.22 : 0);
	for (const side of [-1, 1]) {
		ctx.save();
		ctx.translate(side * 14.5, -13.0);
		ctx.rotate(side * (0.28 + earPin) - hx * 0.14 * stance + whip * 0.28);
		const ep = (g: Ctx) => {
			g.beginPath();
			g.moveTo(-side * 6.5, 4);
			if (isH1 && side === 1) {
				g.quadraticCurveTo(2, -16, 13.5, -21);
				g.lineTo(13, -10.5);
				g.lineTo(9.2, -8.5);
				g.lineTo(14.5, -4.0);
				g.quadraticCurveTo(14, 4, 7, 9);
			} else if (isH1) {
				g.quadraticCurveTo(-2, -16, -13.5, -21);
				g.quadraticCurveTo(-15.5, -4, -7, 9);
			} else {
				g.quadraticCurveTo(side * 3, -18.5, side * 15.5, -22.5);
				g.quadraticCurveTo(side * 16.5, -3, side * 7.5, 9);
			}
			g.closePath();
		};
		ep(ctx);
		ctx.fillStyle = ghostFill;
		ctx.fill();
		if (!isGhost) {
			ctx.save();
			ep(ctx);
			ctx.clip();
			ctx.fillStyle = pal.cream;
			ctx.beginPath();
			ctx.ellipse(side * 5.5, -5, 5.0, 6.8, side * 0.22, 0, TAU);
			ctx.fill();
			ctx.fillStyle = isH1
				? showBuff
					? pal.sparkHot
					: pal.spark
				: showBuff
					? KIRA.gold
					: pal.cream;
			ctx.beginPath();
			ctx.arc(side * (isH1 ? 13.5 : 15.5), isH1 ? -20 : -21, lerp(6.4, 9.5, buffAmt), 0, TAU);
			ctx.fill();
			ctx.restore();
			ink(ctx, ep, inkCol, 3.4);
		}
		if (!isH1 && side === -1 && !isGhost) {
			drawGoldPendulum(
				ctx,
				-11.5,
				-4,
				buffAmt > 0.2 ? Math.sin(t * 10.5) * 0.55 * buffAmt : whip * 0.4,
				buffAmt,
				inkCol,
				t
			);
		}
		ctx.restore();
	}

	// Blitz spiky electric forehead cowlick (surges bright gold-white in Blitz-Time)
	if (isH1) {
		ctx.save();
		ctx.translate(0, -19.5);
		ctx.rotate(-hx * 0.16 * stance + whip * 0.25);
		const boost = lerp(1.0, 1.52, buffAmt);
		const tuft = (g: Ctx) => {
			g.beginPath();
			g.moveTo(-6.5, 3);
			g.lineTo(-4.5, -10.5 * boost);
			g.lineTo(0.5, -5.0 * boost);
			g.lineTo(6.0, -13.0 * boost);
			g.lineTo(7.2, 3);
			g.closePath();
		};
		tuft(ctx);
		ctx.fillStyle = isGhost ? ghostFill : showBuff ? '#fffee6' : pal.spark;
		ctx.fill();
		if (!isGhost) ink(ctx, tuft, inkCol, 2.8);
		ctx.restore();
	}

	const headP = (g: Ctx) => {
		g.beginPath();
		g.moveTo(-21.5, -2);
		g.arc(0, -2, 21.5, Math.PI, 0, false);
		g.lineTo(26.0, 6.5);
		g.lineTo(20.0, 12.5);
		g.quadraticCurveTo(14.5, 21.5, 0, 22.0);
		g.quadraticCurveTo(-14.5, 21.5, -20.0, 12.5);
		g.lineTo(-26.0, 6.5);
		g.closePath();
	};
	headP(ctx);
	ctx.fillStyle = ghostFill;
	ctx.fill();
	if (!isGhost) {
		ctx.save();
		headP(ctx);
		ctx.clip();
		ctx.fillStyle = pal.bodyLit;
		ctx.beginPath();
		ctx.ellipse(-6, -11, 19, 12, -0.3, 0, TAU);
		ctx.fill();
		if (!isH1) {
			ctx.fillStyle = pal.cream;
			ctx.beginPath();
			ctx.ellipse(lookVec.x * 2.5, 13.0, 20, 11.5, 0, 0, TAU);
			ctx.fill();
		}
		ctx.fillStyle = pal.bodyShade;
		ctx.beginPath();
		ctx.rect(-30, -30, 60, 60);
		ctx.arc(-4.5, -6, 23.5, 0, TAU);
		ctx.fill('evenodd');
		if (buffAmt > 0.25) {
			ctx.strokeStyle = isH1 ? '#fff8b8' : '#ffe694';
			ctx.lineWidth = 3.0 * buffAmt;
			headP(ctx);
			ctx.stroke();
		}
		if (flash > 0.02) {
			ctx.fillStyle = `rgba(255,254,244,${clamp01(flash).toFixed(3)})`;
			ctx.fillRect(-30, -30, 60, 60);
		}
		ctx.restore();
		ink(ctx, headP, inkCol, 4.0);
	}

	if (!isGhost) {
		ctx.save();
		ctx.translate(lookVec.x * 3.8, lookVec.y * 2.0 + 0.6);
		ctx.scale(0.84, 0.84);
		drawCritterFace(ctx, pal, lookVec, t, st, showBuff);
		ctx.restore();
	}
	ctx.restore(); // end head

	ctx.restore(); // end body transform
	ctx.restore(); // end tile box
}

export function drawSeasonRebel(
	ctx: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	st: SeasonRebelPose
): void {
	drawSeasonRebelBody(ctx, x, y, S, t, st);
	const alpha = st.alpha ?? 1;
	if (alpha <= 0.01 || st.ghostCol) return;
	const pal = PAL[st.hero];
	const buff =
		(st.buffAmt ?? Number(Boolean(st.overdrive))) *
		(st.buffBlink && Math.floor(t * 13) % 2 === 0 ? 0.2 : 1);
	const pulse = 0.86 + 0.14 * Math.sin(t * 10.5 + (pal.isKira ? 1.5 : 0));
	if (buff > 0.05 || st.ball) {
		stampRebelGlow(
			ctx,
			pal.isBlitz ? 'aqua' : 'magma',
			x,
			y,
			S * (st.ball ? 0.56 : 0.7),
			0.44 * (st.ball ? 1 : buff) * pulse * alpha
		);
	}
	const eat = st.eatGlow ?? 0;
	if (eat > 0.04)
		stampRebelGlow(
			ctx,
			'white',
			x + ((st.ox ?? 0) * S) / 100,
			y + S * 0.13,
			S * 0.34,
			eat * 0.65 * alpha
		);
}

export function drawBlitzTag(c: Ctx, x: number, y: number, S: number, prog: number): void {
	if (prog <= 0 || prog >= 1) return;
	const fade = 1 - prog;
	const sc = 0.72 + smoothstep(0, 0.35, prog) * 0.52;
	c.save();
	c.translate(x, y);
	c.globalAlpha *= clamp01(fade * 1.65);

	// Thick outlined cyan-gold 4-point comic impact cross!
	drawComicStar(
		c,
		0,
		0,
		S * 0.68 * sc,
		S * 0.16 * sc * fade,
		-0.55,
		'#3ce8ff',
		INK,
		Math.max(2.0, S * 0.052)
	);
	drawComicStar(c, 0, 0, S * 0.48 * sc, S * 0.11 * sc * fade, -0.55, '#fffce0', null, 0);

	// Bold diagonal slash blade with dark ink border
	c.rotate(-0.62);
	const len = S * (0.62 + prog * 0.35);
	const hw = S * 0.14 * fade;
	const sl = (g: Ctx) => {
		g.beginPath();
		g.moveTo(-len, 0);
		g.quadraticCurveTo(0, -hw, len, 0);
		g.quadraticCurveTo(0, hw, -len, 0);
		g.closePath();
	};
	sl(c);
	c.fillStyle = '#ffffff';
	c.fill();
	ink(c, sl, INK, Math.max(1.8, S * 0.045));
	c.restore();
}
export function drawBlitzDetonation(c: Ctx, x: number, y: number, S: number, prog: number): void {
	if (prog <= 0 || prog >= 1) return;
	c.save();

	// --- LAYER A: WIDE BOLD FILLED POLYGONAL LIGHTNING BLADE FROM SKY! ---
	if (prog < 0.44) {
		const bp = prog / 0.44;
		const bf = 1 - bp;
		const topY = y - S * 2.4;
		const halfW = S * 0.28 * (0.4 + 0.6 * bf); // almost HALF A TILE wide!
		const bladeP = (g: Ctx) => {
			g.beginPath();
			// Left jagged outer edge tapering cleanly to impact point
			g.moveTo(x - halfW * 0.9, topY);
			g.lineTo(x + halfW * 0.8, topY);
			g.lineTo(x + halfW * 0.35, y - S * 1.15);
			g.lineTo(x + halfW * 0.95, y - S * 1.05);
			g.lineTo(x + halfW * 0.18, y - S * 0.42);
			g.lineTo(x + halfW * 0.55, y - S * 0.36);
			g.lineTo(x, y + S * 0.06); // sharp impact tip!
			g.lineTo(x - halfW * 0.45, y - S * 0.52);
			g.lineTo(x - halfW * 0.1, y - S * 0.58);
			g.lineTo(x - halfW * 0.85, y - S * 1.25);
			g.lineTo(x - halfW * 0.25, y - S * 1.32);
			g.closePath();
		};
		c.save();
		c.globalAlpha *= clamp01(bf * 1.5);
		bladeP(c);
		c.fillStyle = '#3ce8ff';
		c.fill();
		ink(c, bladeP, INK, Math.max(2.2, S * 0.06));
		// Inner blinding white-gold polygon core
		c.save();
		c.translate(x, y);
		c.scale(0.56, 0.94);
		c.translate(-x, -y);
		bladeP(c);
		c.fillStyle = '#fffde4';
		c.fill();
		c.restore();
		c.restore();
	}

	// --- LAYER B: BOLD COMIC SMOKE PUFFS WITH DARK INK OUTLINES BILLOWING OUTWARD ---
	if (prog > 0.12) {
		const sp = easeRange(0.12, 1.0, prog);
		const sf = 1 - sp;
		const puffCount = 5;
		for (let i = 0; i < puffCount; i += 1) {
			const a = (i / puffCount) * TAU + 0.35;
			const dist = S * (0.12 + smoothstep(0, 1, sp) * (0.58 + (i % 2) * 0.16));
			const px = x + Math.cos(a) * dist;
			const py = y + Math.sin(a) * dist * 0.78 - S * 0.12 * sp;
			const pr = S * (0.17 + 0.12 * Math.sin(sp * Math.PI)) * (1 - sp * 0.42);
			if (pr < 1.2) continue;
			c.save();
			c.globalAlpha *= clamp01(sf * 1.45);
			const puff = (g: Ctx) => {
				g.beginPath();
				g.arc(px, py, pr, 0, TAU);
			};
			puff(c);
			c.fillStyle = i % 2 === 0 ? '#d6faff' : '#ffffff';
			c.fill();
			// Cel-shade crescent on smoke cloud
			c.save();
			puff(c);
			c.clip();
			c.fillStyle = i % 2 === 0 ? '#68d8f8' : '#bfe8f8';
			c.beginPath();
			c.arc(px + pr * 0.35, py + pr * 0.35, pr * 0.95, 0, TAU);
			c.fill();
			c.restore();
			ink(c, puff, INK, Math.max(1.6, S * 0.042));
			c.restore();
		}
	}

	// --- LAYER C: SHARP OUTLINED COMIC STARBURST + THICK AMBER-CYAN SHOCK RING ---
	if (prog < 0.68) {
		const ep = prog / 0.68;
		const ef = 1 - ep;
		c.save();
		c.globalAlpha *= clamp01(ef * 1.5);
		// Thick cel shockwave ring (dark ink rim + bright amber fill)
		const rRing = S * (0.2 + smoothstep(0, 1, ep) * 0.68);
		c.strokeStyle = INK;
		c.lineWidth = Math.max(3.5, S * 0.14 * ef);
		c.beginPath();
		c.arc(x, y, rRing, 0, TAU);
		c.stroke();
		c.strokeStyle = '#ffbe3b';
		c.lineWidth = Math.max(2.0, S * 0.08 * ef);
		c.stroke();

		// Jagged 10-point white/gold comic starburst polygon right in the core!
		const starR = S * (0.34 + Math.sin(ep * Math.PI) * 0.34);
		const burstP = (g: Ctx) => {
			g.beginPath();
			for (let k = 0; k < 20; k += 1) {
				const a = (k / 20) * TAU + ep * 0.3;
				const rad = k % 2 === 0 ? starR : starR * 0.48;
				const px = x + Math.cos(a) * rad,
					py = y + Math.sin(a) * rad;
				if (k === 0) g.moveTo(px, py);
				else g.lineTo(px, py);
			}
			g.closePath();
		};
		burstP(c);
		c.fillStyle = ep < 0.35 ? '#ffffff' : '#ffbe3b';
		c.fill();
		ink(c, burstP, INK, Math.max(1.8, S * 0.048));
		if (ep < 0.55) {
			c.save();
			c.translate(x, y);
			c.scale(0.55, 0.55);
			c.translate(-x, -y);
			burstP(c);
			c.fillStyle = '#ffffff';
			c.fill();
			c.restore();
		}
		c.restore();
	}

	// --- LAYER D: CHUNKY OUTLINED COMBO SCORE POPUP (`×4! +800`) ---
	c.restore();
}
export function drawKiraCharm(c: Ctx, x: number, y: number, S: number, prog: number): void {
	if (prog <= 0 || prog >= 1) return;
	const fade = 1 - prog;
	c.save();
	c.translate(x, y);
	c.globalAlpha *= clamp01(fade * 1.55);

	// 1. Expanding bold ink-outlined stylized Heart-Wave!
	const hSc = (0.35 + smoothstep(0, 1, prog) * 1.05) * (S / 100);
	c.save();
	c.scale(hSc, hSc);
	const hp = (g: Ctx) => {
		g.beginPath();
		g.moveTo(0, 26);
		g.bezierCurveTo(-48, -4, -38, -44, 0, -14);
		g.bezierCurveTo(38, -44, 48, -4, 0, 26);
		g.closePath();
	};
	// Thick dark ink heart ring + hot pink & gold fill rim!
	hp(c);
	c.strokeStyle = INK;
	c.lineWidth = 14 * fade + 4;
	c.lineJoin = 'round';
	c.stroke();
	c.strokeStyle = '#ff54b8';
	c.lineWidth = 8 * fade + 2;
	c.stroke();
	c.strokeStyle = '#fff8c4';
	c.lineWidth = 3 * fade + 1;
	c.stroke();
	c.restore();

	// 2. Fan of 6 chunky ink-outlined golden 4-point comic stars bursting outward!
	for (let i = 0; i < 6; i += 1) {
		const a = (i / 6) * TAU + 0.3 + prog * 0.6;
		const d = S * (0.16 + smoothstep(0, 1, prog) * 0.78);
		const sx = Math.cos(a) * d;
		const sy = Math.sin(a) * d * 0.85 - S * 0.14 * prog;
		const rStar = S * (0.17 - 0.08 * prog) * (i % 2 === 0 ? 1.15 : 0.85);
		drawComicStar(
			c,
			sx,
			sy,
			rStar,
			rStar * 0.36,
			a + prog * 2.5,
			i % 2 === 0 ? '#ffd644' : '#ff68c4',
			INK,
			Math.max(1.5, S * 0.04)
		);
	}

	// 3. Initial crisp comic pop burst at contact center
	if (prog < 0.35) {
		const p0 = 1 - prog / 0.35;
		drawComicStar(
			c,
			0,
			0,
			S * 0.56 * (1 - p0 * 0.3),
			S * 0.22 * p0,
			prog * 2,
			'#ffffff',
			INK,
			Math.max(1.6, S * 0.045)
		);
	}
	c.restore();
}

/** One mark per ghost. Keep the existing season's ghost visible under the charge. */
export function drawBlitzMark(
	c: Ctx,
	x: number,
	y: number,
	tile: number,
	time: number,
	cooling: boolean
): void {
	c.save();
	c.translate(x, y);
	c.scale(tile / 100, tile / 100);
	if (cooling) {
		for (let i = 0; i < 3; i++) {
			const phase = (time * 1.7 + i / 3) % 1;
			c.fillStyle = `rgba(147,201,216,${(1 - phase) * 0.4})`;
			c.beginPath();
			c.arc((i - 1) * 10, -25 - phase * 14, 3 + phase * 4, 0, TAU);
			c.fill();
		}
		c.restore();
		return;
	}
	const pulse = 0.85 + 0.15 * Math.sin(time * 16);
	c.globalAlpha *= pulse;
	c.strokeStyle = '#50edff';
	c.lineWidth = 3.2;
	c.beginPath();
	c.ellipse(0, 0, 31, 26, 0, 0, TAU);
	c.stroke();
	for (const side of [-1, 1]) {
		drawFilledBoltPoly(c, side * 33, -16, side * 26, 12, 9, '#59f2ff');
	}
	c.fillStyle = '#102133';
	c.beginPath();
	c.roundRect(-13, -43, 26, 18, 5);
	c.fill();
	c.strokeStyle = '#ffbe3b';
	c.lineWidth = 2.2;
	c.stroke();
	drawFilledBoltPoly(c, 3, -41, -3, -27, 8, '#fff3a6');
	c.restore();
}

export function drawSeasonKnockout(
	c: Ctx,
	hero: RebelPose['hero'],
	x: number,
	y: number,
	S: number,
	t: number,
	p: number
): void {
	const blitz = hero === 'blitz';
	const fade = 1 - p;
	const inkColor = PAL[hero].ink;
	if (p < 0.42) stampRebelGlow(c, blitz ? 'aqua' : 'magma', x, y, S * 0.72, (1 - p / 0.42) * 0.85);
	c.save();
	c.strokeStyle = blitz ? `rgba(42,216,255,${fade * 0.85})` : `rgba(255,96,174,${fade * 0.85})`;
	c.lineWidth = Math.max(1.4, S * 0.045 * fade);
	c.beginPath();
	c.arc(x, y, S * (0.14 + 0.4 * smoothstep(0, 1, p)), 0, TAU);
	c.stroke();
	c.globalAlpha *= clamp01(fade * 1.4);
	const count = blitz ? 8 : 7;
	for (let i = 0; i < count; i++) {
		const a = (i / count) * TAU + (blitz ? 0.2 : 0.45);
		const d = S * (0.08 + (blitz ? 0.45 : 0.44) * Math.sqrt(p));
		const px = x + Math.cos(a) * d;
		const py =
			y +
			Math.sin(a) * d * (blitz ? 0.85 : 0.88) -
			S * (blitz ? 0.14 : 0.12) * Math.sin(p * Math.PI);
		const size = S * (blitz ? 0.085 - 0.04 * p : 0.075 - 0.036 * p);
		drawComicStar(
			c,
			px,
			py,
			size,
			size * (blitz ? 0.68 : 0.42),
			blitz ? 0 : a + p,
			blitz ? (i % 2 ? '#28d2ff' : '#fff6b8') : i % 2 ? '#ff68b4' : '#ffd644',
			inkColor,
			Math.max(0.9, S * 0.022)
		);
	}
	if (!blitz) {
		const lift = Math.abs(Math.sin(p * Math.PI * 2.2)) * S * 0.34 * (1 - p * 0.45);
		c.translate(x + p * S * 0.22, y + S * 0.26 - lift);
		c.rotate(p * 9.5);
		c.scale(S / 96, S / 96);
		drawGoldPendulum(c, 0, 0, 0, 0, inkColor, t);
	}
	c.restore();
}

export function drawBlitzWorld(
	c: Ctx,
	width: number,
	height: number,
	time: number,
	vertical: boolean
): void {
	c.save();
	c.fillStyle = 'rgba(12,34,74,0.19)';
	c.fillRect(0, 0, width, height);
	c.strokeStyle = 'rgba(216,250,255,0.22)';
	c.lineWidth = 1.6;
	c.lineCap = 'round';
	const travel = vertical ? height : width;
	const across = vertical ? width : height;
	for (let i = 0; i < 6; i++) {
		const edge = across * (i % 2 ? 0.94 - (i % 3) * 0.025 : 0.06 + (i % 3) * 0.025);
		const phase = (time * (3.2 + (i % 3) * 0.8) + i * 0.618) % 1;
		const length = travel * (0.12 + (i % 2) * 0.06);
		const start = (1 - phase) * (travel + length) - length;
		c.beginPath();
		if (vertical) {
			c.moveTo(edge, start);
			c.lineTo(edge, start + length);
		} else {
			c.moveTo(start, edge);
			c.lineTo(start + length, edge);
		}
		c.stroke();
	}
	c.restore();
}
