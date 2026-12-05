// Blitz and Kira from the owner's HEROES_SPRITESHEET.
import { clamp } from '../../common/math';
import { clamp01 } from './Hero';
import { stampRebelGlow } from './rebelFx';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const BODY = 28.5;
export const REBEL_BODY_RATIO = BODY / 100;

export type RebelKind = 'blitz' | 'kira';
export type RebelFace =
	'normal' | 'happy' | 'gulp' | 'eat' | 'focus' | 'wince' | 'winceIn' | 'puff' | 'ko';

export interface RebelPose {
	readonly hero: RebelKind;
	readonly run?: number;
	readonly vx?: number;
	readonly vy?: number;
	readonly look?: { readonly x: number; readonly y: number };
	readonly dist?: number;
	readonly corner?: number;
	readonly overdrive?: boolean;
	readonly buffBlink?: boolean;
	readonly faceMode?: RebelFace;
	readonly eatOpen?: number;
	readonly eatGlow?: number;
	readonly scaleMul?: number;
	readonly sxExtra?: number;
	readonly syExtra?: number;
	readonly ox?: number;
	readonly oy?: number;
	readonly alpha?: number;
	readonly ball?: boolean;
	readonly earWhip?: number;
	readonly bfgRim?: number;
	readonly flash?: number;
	readonly blink?: number;
	readonly shadow?: boolean;
	readonly sparks?: boolean;
}

const REBEL_PAL = {
	blitz: {
		isBlitz: true,
		isKira: false,
		ink: '#0f1c2e',
		bodyMid: '#16b8e8',
		bodyLit: '#7ceaff',
		bodyShade: '#0b62a6',
		earMain: '#16b8e8',
		earInner: '#0c5690',
		earAccent: '#fff8eb',
		finCol: '#0e82c8',
		finLit: '#8ef4ff',
		gillCol: '#0a467a',
		beltCol: 'rgba(10,64,132,0.82)',
		beltRim: 'rgba(232,252,255,0.88)',
		beltHot: '#8ef8ff',
		markCol: '#ff7e42',
		sparkA: '#e6fcff',
		sparkB: '#2ed2ff',
		eyeIris: '#0c5ca6',
		glow: 'aqua'
	},
	kira: {
		isBlitz: false,
		isKira: true,
		ink: '#280b1b',
		bodyMid: '#f23878',
		bodyLit: '#ff86b2',
		bodyShade: '#991046',
		earMain: '#f23878',
		earInner: '#6e0a34',
		earAccent: '#ffaa2e',
		beltCol: 'rgba(32,14,24,0.86)',
		beltRim: 'rgba(255,196,68,0.92)',
		beltHot: '#ffd866',
		markCol: '#ffda62',
		sparkA: '#fff6c2',
		sparkB: '#ff9a2e',
		blush: 'rgba(255,168,86,0.44)',
		eyeIris: '#c81858',
		glow: 'magma'
	}
} as const;

type RebelPalette = (typeof REBEL_PAL)[RebelKind];

function ink(c: Ctx, pathFn: (ctx: Ctx) => void, col: string, lw = 4.6): void {
	pathFn(c);
	c.lineWidth = lw;
	c.strokeStyle = col;
	c.lineJoin = 'round';
	c.lineCap = 'round';
	c.stroke();
}

function drawRebelEars(
	c: Ctx,
	pal: RebelPalette,
	vx: number,
	vy: number,
	runAmt: number,
	whip: number,
	t: number,
	seed: number,
	isOver: boolean
): void {
	const inkCol = pal.ink;
	const flutter = Math.sin(t * (runAmt > 0.05 ? 14 : 3.1) + seed) * (runAmt > 0.05 ? 0.06 : 0.025);
	const dragX = runAmt > 0.05 ? -vx * (isOver ? 6.2 : 4.5) : 0;
	const dragY = runAmt > 0.05 ? -vy * (isOver ? 4.2 : 3.2) : 0;

	// --- BLITZ TOP SHARK DORSAL FIN-TUFT (leans with inertia; becomes razor hydro-blade in Buff!) ---
	if (pal.isBlitz) {
		c.save();
		c.translate(0, -25.5);
		const finTilt = -vx * (isOver ? 0.34 : 0.22) * runAmt + whip * 0.35 + flutter;
		c.rotate(finTilt);
		const finH = isOver ? 19.5 : 13.5;
		const finP = (g: Ctx) => {
			g.beginPath();
			g.moveTo(-7.5, 4);
			g.quadraticCurveTo(-4, -finH * 0.85, (vx < -0.2 ? -6.5 : 6.5) + dragX * 0.35, -finH);
			g.quadraticCurveTo(5, -finH * 0.35, 8.5, 4);
			g.closePath();
		};
		finP(c);
		c.fillStyle = isOver ? '#7ef4ff' : pal.finCol;
		c.fill();
		c.save();
		finP(c);
		c.clip();
		c.fillStyle = isOver ? '#ffffff' : pal.finLit;
		c.beginPath();
		c.ellipse(-3, -finH * 0.45, 5, finH * 0.45, -0.25, 0, TAU);
		c.fill();
		c.restore();
		ink(c, finP, inkCol, 3.6);
		c.restore();
	}

	// --- SIDE EARS (BLITZ: Shark-Fin Ears w/ Battle Notch | KIRA: Magma-Tipped Cat Ears + Gold Ember Hoop) ---
	for (const side of [-1, 1]) {
		c.save();
		c.translate(side * 16.5, -16.5);
		const baseRot = side * (pal.isKira ? 0.34 : 0.3);
		const buffSweep = isOver ? side * 0.16 : 0;
		const speedFold =
			side * (runAmt * 0.14) - vx * 0.14 * runAmt + whip * 0.28 + flutter * side + buffSweep;
		c.rotate(baseRot + speedFold);

		if (pal.isBlitz) {
			const ext = isOver ? 1.2 : 1.0;
			if (side === 1) {
				// Right ear: shark-fin ear with distinctive battle notch (turns into swept hydro-blade in Buff!)
				const earP = (g: Ctx) => {
					g.beginPath();
					g.moveTo(-7.5, 4);
					g.quadraticCurveTo(3, -17 * ext, 18.5 * ext + dragX * 0.32, -21.5 * ext + dragY * 0.28);
					g.lineTo(15.5, -9.5);
					g.lineTo(11.5, -7.2); // crisp shark-fin battle notch!
					g.lineTo(17.5, -2.5);
					g.quadraticCurveTo(15.5, 7, 8.5, 11);
					g.closePath();
				};
				earP(c);
				c.fillStyle = isOver ? '#4ce4ff' : pal.earMain;
				c.fill();
				c.save();
				earP(c);
				c.clip();
				c.fillStyle = isOver ? '#ffffff' : pal.earInner;
				c.beginPath();
				c.ellipse(7, -5, 7.5, 6.2, 0.3, 0, TAU);
				c.fill();
				if (isOver) {
					c.fillStyle = '#e8feff';
					c.beginPath();
					c.arc(18.5 * ext + dragX * 0.32, -21 * ext + dragY * 0.28, 10, 0, TAU);
					c.fill();
				}
				c.restore();
				ink(c, earP, inkCol, 4.0);
			} else {
				// Left ear: sleek swept shark-fin ear
				const earP = (g: Ctx) => {
					g.beginPath();
					g.moveTo(7.5, 4);
					g.quadraticCurveTo(-3, -17 * ext, -18 * ext + dragX * 0.32, -21.5 * ext + dragY * 0.28);
					g.quadraticCurveTo(-19, -3, -8.5, 11);
					g.closePath();
				};
				earP(c);
				c.fillStyle = isOver ? '#4ce4ff' : pal.earMain;
				c.fill();
				c.save();
				earP(c);
				c.clip();
				c.fillStyle = isOver ? '#ffffff' : pal.earInner;
				c.beginPath();
				c.ellipse(-7, -5, 7.5, 6.2, -0.3, 0, TAU);
				c.fill();
				if (isOver) {
					c.fillStyle = '#e8feff';
					c.beginPath();
					c.arc(-18 * ext + dragX * 0.32, -21 * ext + dragY * 0.28, 10, 0, TAU);
					c.fill();
				}
				c.restore();
				ink(c, earP, inkCol, 4.0);
			}
		} else {
			// KIRA: Sleek cat ears with smoldering golden-orange tips (ignite into live flame tongues in Buff!)
			const flameWob = isOver ? Math.sin(t * 18 + side * 1.4) * 3.2 : 0;
			const earP = (g: Ctx) => {
				g.beginPath();
				g.moveTo(-side * 7.5, 4);
				if (isOver) {
					// Ignited sleek flame-tongue ear silhouette (keeps native 2-ear silhouette!)
					g.bezierCurveTo(
						side * 2,
						-16,
						side * 15 + flameWob,
						-27,
						side * 21.5 + dragX * 0.35 + flameWob,
						-25.5 + dragY * 0.28
					);
					g.quadraticCurveTo(side * 16 + flameWob * 0.5, -14, side * 21, -8);
					g.quadraticCurveTo(side * 19, 3, side * 9, 11);
				} else {
					g.quadraticCurveTo(side * 4, -18, side * 18 + dragX * 0.3, -21.5 + dragY * 0.28);
					g.quadraticCurveTo(side * 20, -3, side * 9, 11);
				}
				g.closePath();
			};
			earP(c);
			c.fillStyle = pal.earMain;
			c.fill();
			c.save();
			earP(c);
			c.clip();
			c.fillStyle = pal.earInner;
			c.beginPath();
			c.ellipse(side * 7, -4, 7.2, 6.0, side * 0.3, 0, TAU);
			c.fill();
			// Smoldering golden-orange magma ear tip (flares white-gold in Buff!)
			c.fillStyle = isOver ? '#ff9c24' : '#ff962a';
			c.beginPath();
			c.arc(
				side * (isOver ? 20 : 18) + dragX * 0.3,
				(isOver ? -22 : -20.5) + dragY * 0.25,
				isOver ? 13.5 : 8.5,
				0,
				TAU
			);
			c.fill();
			c.fillStyle = isOver ? '#fff8b8' : '#ffe078';
			c.beginPath();
			c.arc(
				side * (isOver ? 20.5 : 18) + dragX * 0.3,
				(isOver ? -23.5 : -21) + dragY * 0.25,
				isOver ? 7.5 : 4.2,
				0,
				TAU
			);
			c.fill();
			c.restore();
			ink(c, earP, inkCol, 4.0);

			// Signature GOLD HOOP EARRING with glowing ember-drop on left ear (side === -1)
			if (side === -1) {
				c.save();
				c.translate(-14.8, -5.8);
				c.rotate(whip * 0.45 + Math.sin(t * 6.5) * 0.14);

				// Solar starburst rays behind gold earring during Kira's Volcanic Buff!
				if (isOver) {
					c.strokeStyle = '#fff4a8';
					c.lineWidth = 2.2;
					c.lineCap = 'round';
					const rayRot = t * 5.0;
					for (let k = 0; k < 6; k += 1) {
						const a = rayRot + (k / 6) * TAU;
						c.beginPath();
						c.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
						c.lineTo(Math.cos(a) * 13.5, Math.sin(a) * 13.5);
						c.stroke();
					}
				}

				// Gold hoop ring
				c.strokeStyle = inkCol;
				c.lineWidth = 6.0;
				c.beginPath();
				c.arc(0, 0, 6.2, 0, TAU);
				c.stroke();
				c.strokeStyle = isOver ? '#fff498' : '#ffd644';
				c.lineWidth = 3.0;
				c.beginPath();
				c.arc(0, 0, 6.2, 0, TAU);
				c.stroke();

				// Tiny glowing ember-drop charm at bottom of gold hoop!
				const dropP = (g: Ctx) => {
					g.beginPath();
					g.moveTo(0, 4.2);
					g.quadraticCurveTo(4.0, 9.5, 0, 12.2);
					g.quadraticCurveTo(-4.0, 9.5, 0, 4.2);
					g.closePath();
				};
				dropP(c);
				c.fillStyle = isOver ? '#ffffff' : '#ff8824';
				c.fill();
				ink(c, dropP, inkCol, 2.0);
				c.fillStyle = '#fff8c4';
				c.beginPath();
				c.arc(-0.8, 8.2, 1.3, 0, TAU);
				c.fill();

				c.restore();
			}
		}
		c.restore();
	}
}

/** High-visibility 3-blade turbo portal ball: Azure Whirlpool (Blitz) vs Magma Meteor (Kira). */
function drawTurboBall(c: Ctx, pal: RebelPalette, t: number, rollPhase: number): void {
	const R = BODY;
	const spin = rollPhase * 1.45 + t * 14 * (pal.isBlitz ? 1 : -1);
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
	// Deep core shade
	c.fillStyle = pal.bodyShade;
	c.beginPath();
	c.arc(4, 5, R * 0.96, 0, TAU);
	c.fill();

	// 3 bold high-contrast swirling turbo blades (reads sharply even at 32 px!)
	c.save();
	c.rotate(spin);
	for (let i = 0; i < 3; i += 1) {
		c.rotate(TAU / 3);
		c.beginPath();
		c.moveTo(0, 0);
		c.bezierCurveTo(10, -14, 24, -12, 30, 3);
		c.quadraticCurveTo(18, 12, 0, 5);
		c.closePath();
		c.fillStyle = pal.isBlitz ? '#e8feff' : '#ffe26a';
		c.fill();
		c.strokeStyle = inkCol;
		c.lineWidth = 2.6;
		c.stroke();
	}
	// Hot spinning center hub
	c.beginPath();
	c.arc(0, 0, 8.5, 0, TAU);
	c.fillStyle = pal.isBlitz ? '#28d2ff' : '#ff5a22';
	c.fill();
	c.beginPath();
	c.arc(-2, -2, 4.2, 0, TAU);
	c.fillStyle = '#ffffff';
	c.fill();
	c.restore();

	// Outer crisp gloss highlight
	c.fillStyle = 'rgba(255,255,255,0.62)';
	c.beginPath();
	c.ellipse(-10, -13, 9.5, 4.5, -0.5, 0, TAU);
	c.fill();
	c.restore();

	ink(c, ballP, inkCol, 4.8);
}
export function drawRebelBody(
	ctx: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	st: RebelPose
): void {
	const pal = REBEL_PAL[st.hero];
	const inkCol = pal.ink;
	const run = st.run ?? 0;
	const vx = st.vx ?? 0,
		vy = st.vy ?? 0;
	const look = st.look || { x: run > 0.05 ? vx : 0, y: run > 0.05 ? vy : 0 };
	const dist = st.dist ?? 0;
	const corner = st.corner ?? 0;
	const seed = pal.isKira ? 2.1 : 0.4;
	const isOver = !!st.overdrive;
	const buffBlink = st.buffBlink ? Math.floor(t * 11) % 2 === 0 : false;
	const showBuff = isOver && !buffBlink;
	const faceMode = st.faceMode || 'normal'; // normal | happy | gulp | eat | focus | wince | winceIn | puff | ko
	const eatOpen = st.eatOpen ?? 0;
	const scaleMul = st.scaleMul ?? 1.0;
	const sxExtra = st.sxExtra ?? 1.0;
	const syExtra = st.syExtra ?? 1.0;
	const ox = st.ox ?? 0,
		oy = st.oy ?? 0;
	const alpha = st.alpha ?? 1;
	const bfgRim = st.bfgRim ?? 0;
	const flash = st.flash ?? 0;

	if (alpha <= 0.01 || scaleMul <= 0.02) return;

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(S / 100, S / 100);
	const ownAlpha = ctx.globalAlpha * alpha;
	ctx.globalAlpha = ownAlpha;
	// Keep the silhouette inside the tile.
	ctx.beginPath();
	ctx.rect(-47, -47, 94, 94);
	ctx.clip();

	// Contact shadow on ground
	const hopY = run > 0.05 ? 1.2 + Math.abs(Math.sin(dist * Math.PI * 2.2)) * 1.5 : 0;
	if (st.shadow !== false) {
		const shScale = clamp(
			(1 - hopY * 0.032) * scaleMul * (1 - clamp01(-oy / 42) * 0.45),
			0.25,
			1.12
		);
		ctx.fillStyle = 'rgba(10,5,14,0.42)';
		ctx.beginPath();
		ctx.ellipse(ox * 0.5, 40.5, 23.5 * shScale, 4.8 * shScale, 0, 0, TAU);
		ctx.fill();
	}

	// Corner drift sparks / water splashes behind moving hero
	if (run > 0.05 && !st.ball && st.sparks !== false) {
		const nSparks = corner > 0.14 ? 3 : 2;
		for (let i = 0; i < nSparks; i += 1) {
			const ph = (t * 5.6 + i * 0.34 + seed) % 1;
			const spread = (i - 0.8) * (corner > 0.14 ? 9.5 : 5.5);
			const sxP = clamp(-vx * (16 + ph * 22) - vy * spread, -43, 43);
			const syP = clamp(-vy * (16 + ph * 22) + vx * spread + 22 - ph * 8, -36, 42);
			const rad = (corner > 0.14 ? 4.5 : 3.0) * (1 - ph * 0.65);
			ctx.fillStyle = i === 0 ? pal.sparkA : pal.sparkB;
			ctx.globalAlpha = ownAlpha * (1 - ph) * (corner > 0.14 ? 0.95 : 0.68);
			ctx.beginPath();
			ctx.arc(sxP, syP, rad, 0, TAU);
			ctx.fill();
		}
		ctx.globalAlpha = ownAlpha;
	}

	// Portal ball.
	if (st.ball) {
		ctx.save();
		ctx.translate(ox, 5.0 - hopY + oy);
		ctx.scale(scaleMul * sxExtra, scaleMul * syExtra);
		drawTurboBall(ctx, pal, t, dist * 4.5);
		ctx.restore();
		ctx.restore();
		return;
	}

	// Main body transform (Live Roll + Drift squash/lean + animation modifiers)
	const breath = run > 0.05 ? 0 : Math.sin(t * 2.8 + seed) * 0.022;
	const stretchAng = Math.atan2(vy, vx);
	const sxMove = run > 0.05 ? 1.04 + corner * 0.06 : 1 + breath;
	const syMove = run > 0.05 ? 0.96 - corner * 0.05 : 1 - breath;
	const lean = run > 0.05 ? vx * 0.12 + corner * (vx !== 0 ? -vx : 1) * 0.16 : look.x * 0.045;
	const earWhip = (st.earWhip ?? 0) + (run > 0.05 ? corner * (vx !== 0 ? -vx : vy) * 1.15 : 0);

	ctx.save();
	ctx.translate(ox, 5.0 - hopY + oy);
	ctx.scale(scaleMul, scaleMul);

	if (run > 0.05) {
		ctx.rotate(stretchAng);
		ctx.scale(sxMove * sxExtra, syMove * syExtra);
		ctx.rotate(-stretchAng);
		ctx.rotate(lean);
	} else {
		ctx.translate(0, 26);
		ctx.scale(sxMove * sxExtra, syMove * syExtra);
		ctx.rotate(lean);
		ctx.translate(0, -26);
	}

	// --- UNIQUE BUFF BACK-LAYER EFFECTS (strictly inside ±45.5!) ---
	if (showBuff && pal.isBlitz) {
		// BLITZ BUFF («Цунами-Охотник»): Swirling cel-shaded ocean wave ribbon with white foam!
		ctx.save();
		ctx.rotate(t * 6.8);
		for (let k = 0; k < 2; k += 1) {
			ctx.save();
			ctx.rotate(k * Math.PI);
			const waveArc = (g: Ctx) => {
				g.beginPath();
				g.arc(0, 0, 42.5, -0.95, 0.95, false);
				g.arc(-2, 0, 34.5, 0.75, -0.75, true);
				g.closePath();
			};
			waveArc(ctx);
			ctx.fillStyle = '#18b4ff';
			ctx.fill();
			ctx.save();
			waveArc(ctx);
			ctx.clip();
			ctx.strokeStyle = '#ffffff';
			ctx.lineWidth = 4.2;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.arc(0, 0, 41.2, -0.82, 0.72);
			ctx.stroke();
			ctx.restore();
			ink(ctx, waveArc, inkCol, 2.8);
			// Tiny orbiting sea-foam droplets
			ctx.fillStyle = '#e8feff';
			ctx.beginPath();
			ctx.arc(38, 22, 3.2, 0, TAU);
			ctx.fill();
			ctx.strokeStyle = inkCol;
			ctx.lineWidth = 1.8;
			ctx.stroke();
			ctx.restore();
		}
		ctx.restore();
	} else if (showBuff && pal.isKira) {
		// KIRA BUFF («Вулканический Всплеск»): Back half of tilted molten magma ring!
		ctx.save();
		ctx.rotate(-0.32);
		ctx.strokeStyle = inkCol;
		ctx.lineWidth = 9.0;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.ellipse(0, 2, 41.5, 16.5, 0, Math.PI, TAU);
		ctx.stroke();
		ctx.strokeStyle = '#ff7822';
		ctx.lineWidth = 5.4;
		ctx.stroke();
		ctx.strokeStyle = '#fff4a8';
		ctx.lineWidth = 2.2;
		ctx.stroke();
		ctx.restore();
	}

	// 1. EARS & SHARK FIN-TUFT
	drawRebelEars(ctx, pal, vx, vy, run, earWhip, t, seed, showBuff);

	// 2. CORE CEL-SHADED SPHERE BODY
	const R = BODY;
	const orbP = (g: Ctx) => {
		g.beginPath();
		g.arc(0, 0, R, 0, TAU);
	};
	orbP(ctx);
	ctx.fillStyle = pal.bodyMid;
	ctx.fill();

	ctx.save();
	orbP(ctx);
	ctx.clip();

	// Upper-left lit dome highlight
	ctx.fillStyle = pal.bodyLit;
	ctx.beginPath();
	ctx.ellipse(-9, -11, R * 0.85, R * 0.66, -0.35, 0, TAU);
	ctx.fill();

	// 3D CURVED MERIDIAN ROLL BELT — ONLY VISIBLE IN MOTION (`run > 0.05`, ZERO "scotch tape" in idle!)
	if (run > 0.05) {
		ctx.save();
		const angMove = Math.atan2(vy, vx);
		ctx.rotate(angMove);
		const rollPhase = dist * 4.5;
		for (let k = 0; k < 2; k += 1) {
			const a = rollPhase + k * Math.PI;
			const z = Math.cos(a);
			if (z <= -0.18) continue;
			// Spherical meridian curve curving organically around the ball!
			const uFrac = Math.sin(a); // -1 .. +1
			const halfW = Math.max(2.2, (showBuff ? 5.6 : 4.6) * clamp01(z + 0.18));
			const sgn = uFrac >= 0 ? 1 : -1;

			// Curved spherical strip using Bezier arcs hugging the 3D hemisphere
			const xMid = uFrac * R * 1.08;
			const xEdge = uFrac * R * 0.72;
			ctx.fillStyle = showBuff ? pal.beltHot : pal.beltCol;
			ctx.beginPath();
			ctx.moveTo(xEdge - halfW, -R);
			ctx.quadraticCurveTo(xMid - halfW, 0, xEdge - halfW, R);
			ctx.lineTo(xEdge + halfW, R);
			ctx.quadraticCurveTo(xMid + halfW, 0, xEdge + halfW, -R);
			ctx.closePath();
			ctx.fill();

			// Crisp wave-foam (Blitz) or molten-gold magma vein (Kira) along curved meridian!
			ctx.strokeStyle = showBuff ? '#ffffff' : pal.beltRim;
			ctx.lineWidth = pal.isBlitz ? 2.4 : 2.8;
			ctx.beginPath();
			ctx.moveTo(xEdge + (pal.isBlitz ? halfW * 0.55 : 0), -R);
			ctx.quadraticCurveTo(
				xMid + (pal.isBlitz ? halfW * 0.55 : 0),
				0,
				xEdge + (pal.isBlitz ? halfW * 0.55 : 0),
				R
			);
			ctx.stroke();

			// Rolling diamond mark at meridian equator
			const dSz = 5.0 * clamp01(z + 0.12);
			const mx = xMid * 0.92;
			ctx.fillStyle = pal.markCol;
			ctx.beginPath();
			ctx.moveTo(mx, -dSz);
			ctx.lineTo(mx + dSz * 0.82 * sgn, 0);
			ctx.lineTo(mx, dSz);
			ctx.lineTo(mx - dSz * 0.82 * sgn, 0);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
	}

	// Lower-right cel shadow crescent
	ctx.fillStyle = pal.bodyShade;
	ctx.globalAlpha = ownAlpha * 0.72;
	ctx.beginPath();
	ctx.ellipse(12, 16, R * 1.06, R * 0.74, -0.22, 0, TAU);
	ctx.fill();
	ctx.globalAlpha = ownAlpha;

	// Top-left glossy highlight pill
	ctx.fillStyle = 'rgba(255,255,255,0.68)';
	ctx.beginPath();
	ctx.ellipse(-10.5, -14.5, 10.2, 4.6, -0.48, 0, TAU);
	ctx.fill();

	// Emerald catchlight on the side facing the charge.
	if (bfgRim > 0.04) {
		const aim = Math.atan2(vy, vx);
		ctx.strokeStyle = `rgba(116,255,158,${(bfgRim * 0.95).toFixed(3)})`;
		ctx.lineWidth = 5.5;
		ctx.beginPath();
		ctx.arc(0, 0, R - 2.0, aim - 0.85, aim + 0.85);
		ctx.stroke();
	}

	// Buff inner bright rim pulse
	if (showBuff) {
		ctx.strokeStyle = pal.beltHot;
		ctx.lineWidth = 3.0;
		ctx.beginPath();
		ctx.arc(0, 0, R - 1.8, 0, TAU);
		ctx.stroke();
	}

	// Short white flash on activation / hit / kick
	if (flash > 0.02) {
		ctx.fillStyle = `rgba(255,254,244,${clamp01(flash).toFixed(3)})`;
		ctx.fillRect(-R - 2, -R - 2, R * 2 + 4, R * 2 + 4);
	}
	ctx.restore();

	// Heavy cel-shaded outer ink contour
	ink(ctx, orbP, inkCol, 4.8);

	// 3. EXPRESSIVE FRONTAL FACE (SHIFTED ALONG HEADING / CURSOR)
	const fx = run > 0.05 ? vx * 6.5 : look.x * 6.5;
	const fy = (run > 0.05 ? vy * 4.0 : look.y * 4.0) + 1.0;

	ctx.save();
	ctx.translate(fx, fy);

	// Cheek accents: Blitz = 2 neat dark-blue shark gill stripes | Kira = warm ember blush
	if (pal.isBlitz && !showBuff && faceMode !== 'ko' && faceMode !== 'puff') {
		ctx.strokeStyle = pal.gillCol;
		ctx.lineWidth = 2.4;
		ctx.lineCap = 'round';
		for (const side of [-1, 1]) {
			for (let gi = 0; gi < 2; gi += 1) {
				const gx = side * (16.5 + gi * 3.4);
				ctx.beginPath();
				ctx.moveTo(gx, 3.8);
				ctx.quadraticCurveTo(gx + side * 0.8, 6.8, gx - side * 0.4, 9.4);
				ctx.stroke();
			}
		}
	} else if (
		pal.isKira &&
		!showBuff &&
		faceMode !== 'wince' &&
		faceMode !== 'winceIn' &&
		faceMode !== 'ko'
	) {
		// Kira warm glowing ember blush
		ctx.fillStyle = pal.blush;
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.ellipse(side * 16.5, 6.5, 5.2, 2.8, 0, 0, TAU);
			ctx.fill();
		}
	}
	// Extra cute pink puffed cheeks for `puff` bump alternative!
	if (faceMode === 'puff') {
		ctx.fillStyle = pal.isBlitz ? 'rgba(255,134,168,0.62)' : 'rgba(255,198,128,0.66)';
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.ellipse(side * 16.8, 7.2, 6.2, 3.8, 0, 0, TAU);
			ctx.fill();
		}
	}

	// --- EYES ---
	const isBlinking = faceMode === 'normal' && !showBuff && (st.blink ?? 0) > 0.5;
	for (const side of [-1, 1]) {
		const ex = side * 10.2,
			ey = -2.4;
		if (faceMode === 'ko') {
			ctx.strokeStyle = inkCol;
			ctx.lineWidth = 4.4;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(ex - 5.2, ey - 5.2);
			ctx.lineTo(ex + 5.2, ey + 5.2);
			ctx.moveTo(ex + 5.2, ey - 5.2);
			ctx.lineTo(ex - 5.2, ey + 5.2);
			ctx.stroke();
		} else if (faceMode === 'wince') {
			// Outward chevron eyes: <>
			ctx.strokeStyle = inkCol;
			ctx.lineWidth = 4.2;
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo(ex - side * 5.8, ey - 4.8);
			ctx.lineTo(ex + side * 4.0, ey);
			ctx.lineTo(ex - side * 5.8, ey + 4.8);
			ctx.stroke();
		} else if (faceMode === 'winceIn') {
			// Tight inward squeeze eyes: ><
			ctx.strokeStyle = inkCol;
			ctx.lineWidth = 4.2;
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo(ex + side * 5.8, ey - 4.8);
			ctx.lineTo(ex - side * 4.0, ey);
			ctx.lineTo(ex + side * 5.8, ey + 4.8);
			ctx.stroke();
		} else if (faceMode === 'puff') {
			// Cute asymmetric glossy "oops!" round eyes
			const er = side === -1 ? 8.2 : 6.4;
			const ep = (g: Ctx) => {
				g.beginPath();
				g.arc(ex, ey + (side === 1 ? 0.8 : 0), er, 0, TAU);
			};
			ep(ctx);
			ctx.fillStyle = '#ffffff';
			ctx.fill();
			ink(ctx, ep, inkCol, 3.0);
			ctx.fillStyle = inkCol;
			ctx.beginPath();
			ctx.arc(ex - side * 1.4, ey + 0.5, er * 0.44, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#ffffff';
			ctx.beginPath();
			ctx.arc(ex - side * 1.4 - 1.4, ey - 1.2, er * 0.24, 0, TAU);
			ctx.fill();
		} else if (faceMode === 'happy' || isBlinking) {
			// Happy curved `^ ^` eyes (or natural blink)
			ctx.strokeStyle = inkCol;
			ctx.lineWidth = 3.8;
			ctx.lineCap = 'round';
			ctx.beginPath();
			if (faceMode === 'happy') {
				ctx.moveTo(ex - 6.2, ey + 2.0);
				ctx.quadraticCurveTo(ex, ey - 6.8, ex + 6.2, ey + 2.0);
			} else {
				ctx.moveTo(ex - 6.4, ey + 0.5);
				ctx.quadraticCurveTo(ex, ey + 3.2, ex + 6.4, ey + 0.5);
			}
			ctx.stroke();
		} else if (showBuff) {
			// Fierce elemental Buff eyes: glowing cyan (Blitz) vs blazing gold feline (Kira)!
			const ep = (g: Ctx) => {
				g.beginPath();
				g.moveTo(ex - side * 8.2, ey - 1.0);
				g.lineTo(ex + side * 9.2, ey - 7.8);
				g.quadraticCurveTo(ex + side * 8.2, ey + 6.4, ex, ey + 6.0);
				g.quadraticCurveTo(ex - side * 7.2, ey + 5.2, ex - side * 8.2, ey - 1.0);
				g.closePath();
			};
			ep(ctx);
			ctx.fillStyle = pal.isBlitz ? '#d8feff' : '#fffce0';
			ctx.fill();
			ctx.save();
			ep(ctx);
			ctx.clip();
			const px = ex + look.x * 2.8,
				py = ey + look.y * 2.0;
			if (pal.isBlitz) {
				ctx.fillStyle = '#00b4ff';
				ctx.beginPath();
				ctx.arc(px, py, 4.6, 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#ffffff';
				ctx.beginPath();
				ctx.arc(px, py, 2.0, 0, TAU);
				ctx.fill();
			} else {
				// Kira glowing golden feline slit pupil!
				ctx.fillStyle = '#ff9618';
				ctx.beginPath();
				ctx.arc(px, py, 4.8, 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#280b1b';
				ctx.beginPath();
				ctx.ellipse(px, py, 1.8, 4.6, 0, 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#ffffff';
				ctx.beginPath();
				ctx.arc(px - 1.5, py - 1.5, 1.4, 0, TAU);
				ctx.fill();
			}
			ctx.restore();
			ink(ctx, ep, inkCol, 3.0);
		} else {
			// Expressive base cartoon eyes
			const ep = (g: Ctx) => {
				g.beginPath();
				g.ellipse(ex, ey, 7.1, 8.4, 0, 0, TAU);
			};
			ep(ctx);
			ctx.fillStyle = '#ffffff';
			ctx.fill();
			ctx.save();
			ep(ctx);
			ctx.clip();
			const px = ex + look.x * 3.0,
				py = ey + look.y * 2.6;
			ctx.fillStyle = pal.eyeIris;
			ctx.beginPath();
			ctx.arc(px, py, 4.8, 0, TAU);
			ctx.fill();
			ctx.fillStyle = inkCol;
			ctx.beginPath();
			ctx.arc(px, py, 2.7, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#ffffff';
			ctx.beginPath();
			ctx.arc(px - 1.5, py - 1.7, 1.65, 0, TAU);
			ctx.fill();
			ctx.restore();
			ink(ctx, ep, inkCol, 3.0);

			// Brow / sleek cat eyelash
			if (pal.isKira) {
				ctx.strokeStyle = inkCol;
				ctx.lineWidth = 3.4;
				ctx.lineCap = 'round';
				ctx.beginPath();
				ctx.moveTo(ex - side * 6.4, ey - 5.4);
				ctx.quadraticCurveTo(ex, ey - 8.4, ex + side * 7.0, ey - 5.3);
				ctx.lineTo(ex + side * 9.8, ey - 8.2);
				ctx.stroke();
			} else {
				ctx.strokeStyle = inkCol;
				ctx.lineWidth = 4.0;
				ctx.lineCap = 'round';
				ctx.beginPath();
				ctx.moveTo(ex - side * 6.4, ey - 6.8 + (faceMode === 'focus' ? 2.2 : 0));
				ctx.lineTo(ex + side * 7.8, ey - 10.8 + (faceMode === 'focus' ? 1.2 : 0));
				ctx.stroke();
			}
		}
	}

	// --- MOUTH ---
	if (faceMode === 'ko') {
		const om = (g: Ctx) => {
			g.beginPath();
			g.ellipse(0, 12.5, 4.8, 5.8, 0, 0, TAU);
		};
		om(ctx);
		ctx.fillStyle = '#240a14';
		ctx.fill();
		ink(ctx, om, inkCol, 2.8);
	} else if (faceMode === 'wince' || faceMode === 'winceIn') {
		ctx.strokeStyle = inkCol;
		ctx.lineWidth = 3.4;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.beginPath();
		ctx.moveTo(-9, 13);
		ctx.lineTo(-3, 10.5);
		ctx.lineTo(3, 13.5);
		ctx.lineTo(9, 10.5);
		ctx.stroke();
	} else if (faceMode === 'puff') {
		// Cute cat `ω` mouth with tiny pink tongue tip!
		const tg = (g: Ctx) => {
			g.beginPath();
			g.arc(0, 13.8, 3.6, 0, Math.PI);
			g.closePath();
		};
		tg(ctx);
		ctx.fillStyle = '#ff688c';
		ctx.fill();
		ink(ctx, tg, inkCol, 2.0);
		ctx.strokeStyle = inkCol;
		ctx.lineWidth = 3.2;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-7.5, 11.2);
		ctx.quadraticCurveTo(-3.8, 15.2, 0, 11.8);
		ctx.quadraticCurveTo(3.8, 15.2, 7.5, 11.2);
		ctx.stroke();
	} else if (faceMode === 'focus') {
		// Clenched determined teeth during BFG charge
		const cm = (g: Ctx) => {
			g.beginPath();
			g.roundRect(-10.5, 9.5, 21, 7.5, 3.5);
		};
		cm(ctx);
		ctx.fillStyle = '#ffffff';
		ctx.fill();
		ink(ctx, cm, inkCol, 2.8);
		ctx.strokeStyle = inkCol;
		ctx.lineWidth = 1.8;
		ctx.beginPath();
		ctx.moveTo(-9.5, 13.2);
		ctx.lineTo(9.5, 13.2);
		ctx.stroke();
	} else if (faceMode === 'gulp' || faceMode === 'eat' || eatOpen > 0.08) {
		// Wide juicy eating chomp!
		const kE = faceMode === 'eat' ? Math.max(0.5, eatOpen) : Math.max(0.25, eatOpen);
		const mw = 8.5 + kE * 7.0;
		const mh = 5.5 + kE * 9.5;
		const mp = (g: Ctx) => {
			g.beginPath();
			g.ellipse(0, 11.5, mw, mh, 0, 0, TAU);
		};
		mp(ctx);
		ctx.fillStyle = '#260812';
		ctx.fill();
		ctx.save();
		mp(ctx);
		ctx.clip();
		ctx.fillStyle = '#ff5c7a';
		ctx.beginPath();
		ctx.ellipse(0, 11.5 + mh * 0.62, mw * 0.65, mh * 0.48, 0, 0, TAU);
		ctx.fill();
		// Cute little fangs peeking on wide chomp
		ctx.fillStyle = '#ffffff';
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(side * (mw * 0.35), 11.5 - mh);
			ctx.lineTo(side * (mw * 0.48), 11.5 - mh + 5.5);
			ctx.lineTo(side * (mw * 0.68), 11.5 - mh);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		ink(ctx, mp, inkCol, 3.0);
	} else if (showBuff) {
		if (pal.isBlitz) {
			// Blitz Buff: wide bold jagged shark grin!
			const grin = (g: Ctx) => {
				g.beginPath();
				g.moveTo(-14.5, 9.2);
				g.quadraticCurveTo(0, 14.5, 14.5, 8.2);
				g.quadraticCurveTo(11, 20.5, 0, 20.5);
				g.quadraticCurveTo(-11, 20.5, -14.5, 9.2);
				g.closePath();
			};
			grin(ctx);
			ctx.fillStyle = '#ffffff';
			ctx.fill();
			ctx.save();
			grin(ctx);
			ctx.clip();
			ctx.strokeStyle = inkCol;
			ctx.lineWidth = 2.0;
			ctx.lineJoin = 'miter';
			ctx.beginPath();
			ctx.moveTo(-14, 14.2);
			ctx.lineTo(-9, 11.2);
			ctx.lineTo(-4.5, 16.5);
			ctx.lineTo(0, 11.5);
			ctx.lineTo(4.5, 16.5);
			ctx.lineTo(9, 11.2);
			ctx.lineTo(14, 14.2);
			ctx.stroke();
			ctx.restore();
			ink(ctx, grin, inkCol, 2.9);
		} else {
			// Kira Buff: confident cat smirk with twin sharp fangs!
			ctx.strokeStyle = inkCol;
			ctx.lineWidth = 3.4;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(-11.5, 10.5);
			ctx.quadraticCurveTo(0, 16.2, 12.2, 8.8);
			ctx.stroke();
			for (const side of [-1, 1]) {
				const fp = (g: Ctx) => {
					g.beginPath();
					g.moveTo(side * 4.5, 11.4);
					g.lineTo(side * 7.2, 17.5);
					g.lineTo(side * 9.8, 10.2);
					g.closePath();
				};
				fp(ctx);
				ctx.fillStyle = '#ffffff';
				ctx.fill();
				ink(ctx, fp, inkCol, 1.9);
			}
		}
	} else if (pal.isBlitz) {
		// Blitz base: cheeky shark smirk with 2 small sharp teeth!
		ctx.strokeStyle = inkCol;
		ctx.lineWidth = 3.4;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-11.2, 10.2);
		ctx.quadraticCurveTo(0, 16.5, 12.0, 8.5);
		ctx.stroke();
		for (const [x0, tipY] of [
			[-4.5, 16.2],
			[4.2, 16.8]
		]) {
			const tp = (g: Ctx) => {
				g.beginPath();
				g.moveTo(x0 - 2.4, 11.5);
				g.lineTo(x0 + 0.4, tipY);
				g.lineTo(x0 + 3.0, 10.6);
				g.closePath();
			};
			tp(ctx);
			ctx.fillStyle = '#ffffff';
			ctx.fill();
			ink(ctx, tp, inkCol, 1.8);
		}
	} else {
		// Kira base: confident sleek cat smile
		ctx.strokeStyle = inkCol;
		ctx.lineWidth = 3.2;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-7.8, 10.5);
		ctx.quadraticCurveTo(0, 15.2, 9.2, 9.0);
		ctx.stroke();
	}

	ctx.restore(); // end face

	// --- KIRA BUFF FRONT HALF OF TILTED MOLTEN MAGMA RING + ORBITING SPARKS ---
	if (showBuff && pal.isKira) {
		ctx.save();
		ctx.rotate(-0.32);
		ctx.strokeStyle = inkCol;
		ctx.lineWidth = 9.0;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.ellipse(0, 2, 41.5, 16.5, 0, 0, Math.PI);
		ctx.stroke();
		ctx.strokeStyle = '#ff7822';
		ctx.lineWidth = 5.4;
		ctx.stroke();
		ctx.strokeStyle = '#fff4a8';
		ctx.lineWidth = 2.2;
		ctx.stroke();

		// Two bright orbiting magma drops around the tilted ring
		for (let i = 0; i < 2; i += 1) {
			const a = t * 5.8 + i * Math.PI;
			const oxR = Math.cos(a) * 41.5;
			const oyR = 2 + Math.sin(a) * 16.5;
			const dp = (g: Ctx) => {
				g.beginPath();
				g.arc(oxR, oyR, 3.8, 0, TAU);
			};
			dp(ctx);
			ctx.fillStyle = '#fff8b8';
			ctx.fill();
			ink(ctx, dp, inkCol, 2.0);
		}
		ctx.restore();
	}

	ctx.restore(); // end body transform
	ctx.restore(); // end tile box
}

export function drawRebel(
	ctx: Ctx,
	x: number,
	y: number,
	S: number,
	t: number,
	st: RebelPose
): void {
	drawRebelBody(ctx, x, y, S, t, st);
	const alpha = st.alpha ?? 1;
	if (alpha <= 0.01 || (st.scaleMul ?? 1) <= 0.02) return;
	const pal = REBEL_PAL[st.hero];
	const pulse = 0.84 + 0.16 * Math.sin(t * 9.5 + (pal.isKira ? 1.4 : 0));
	const showBuff = st.overdrive && !(st.buffBlink && Math.floor(t * 11) % 2 === 0);
	if (showBuff) stampRebelGlow(ctx, pal.glow, x, y, S * 0.66, 0.5 * pulse * alpha);
	if (st.ball) stampRebelGlow(ctx, pal.glow, x, y, S * 0.56, 0.46 * pulse * alpha);
	const eatGlow = st.eatGlow ?? 0;
	if (eatGlow > 0.04) {
		const running = (st.run ?? 0) > 0.05;
		const dx = running ? (st.vx ?? 0) : (st.look?.x ?? 0);
		const dy = running ? (st.vy ?? 0) : (st.look?.y ?? 0);
		const hop = running ? 1.2 + Math.abs(Math.sin((st.dist ?? 0) * Math.PI * 2.2)) * 1.5 : 0;
		const mouthX = x + (((st.ox ?? 0) + dx * 6.5) * S) / 100;
		const mouthY = y + ((16 - hop + (st.oy ?? 0) + dy * 4) * S) / 100;
		stampRebelGlow(ctx, 'white', mouthX, mouthY, S * 0.34, eatGlow * 0.65 * alpha);
	}
}
