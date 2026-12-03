import { clamp01, easeIn, easeOut } from '../actors/hero/Hero';
import { MX, MY, SCENE_TILE } from './fleshBake';
import { rng } from './fleshNoise';
import { bloom, chamferRect, TAU, type Ctx } from './fleshPaint';
import { drawBoss } from './hellActors';

const T_TENSION = 0.32;
const T_HEAT = 0.62;
const T_EYES = 0.92;
const T_SNAP = 1.76;
const T_APEX = 1.98;
const T_LAND = 2.18;
const T_HANDOFF = 2.86;
const T_COOL = 4.2;

export interface AbyssFrame {
	readonly time: number;
	readonly abyssGlow: number;
	readonly tension: number;
	readonly tensionPulse: number;
	readonly chainHeat: number;
	readonly snapped: boolean;
	readonly sinceSnap: number;
	readonly snapProg: number;
	readonly snapFlash: number;
	readonly snapShock: number;
	readonly landShock: number;
	readonly landFlash: number;
	readonly sparkBurst: number;
	readonly sparkOriginY: number;
	readonly mistScatter: number;
	readonly bossZ: number;
}

export interface AbyssBoss {
	readonly x: number;
	readonly y: number;
	readonly phase: number;
}

/** Exact 5x3 lair coordinates in scene space (32 px / tile): cols 10..14, rows 12..14. */
const LAIR_C0 = 10;
const LAIR_R0 = 12;
const LAIR_COLS = 5;
const LAIR_ROWS = 3;
const LAIR_X0 = MX + LAIR_C0 * SCENE_TILE;
const LAIR_Y0 = MY + LAIR_R0 * SCENE_TILE;
const LAIR_W = LAIR_COLS * SCENE_TILE; // 160
const LAIR_H = LAIR_ROWS * SCENE_TILE; // 96

/** Chasm opening inside the perimeter steel rim (wider than furnace — almost the whole room is a drop!). */
const WELL_X0 = LAIR_X0 + 8;
const WELL_X1 = LAIR_X0 + LAIR_W - 8;
const WELL_Y0 = LAIR_Y0 + 13; // Leaves a sturdy beveled threshold ledge right at the sliding gate
const WELL_Y1 = LAIR_Y0 + LAIR_H - 7;
const WELL_W = WELL_X1 - WELL_X0; // 144
const WELL_H = WELL_Y1 - WELL_Y0; // 76
const WELL_CX = (WELL_X0 + WELL_X1) / 2;
const WELL_CY = (WELL_Y0 + WELL_Y1) / 2;
const WELL_CH = 11;

/** Perspective vanishing point deep down the shaft (shifted slightly down to show top-left cutaway). */
const VP_X = WELL_CX;
const VP_Y = WELL_CY + 7;

const smooth = (p: number) => {
	const k = clamp01(p);
	return k * k * (3 - 2 * k);
};
const progress = (t: number, from: number, to: number) => clamp01((t - from) / (to - from));

/** Deterministic chains, depth mist layers, shackle sparks, snapped flying links & landing debris. */
const ABYSS_FX = (() => {
	const r = rng(919);
	// 4 heavy corner shackles bolted to the chamfered steel rim, descending toward the deep vanishing point
	const chains = [
		{
			ax: WELL_X0 + 4,
			ay: WELL_Y0 + 5,
			tx: VP_X - 10,
			ty: VP_Y - 5,
			sideX: -1,
			sideY: -1,
			seed: 1.2
		},
		{
			ax: WELL_X1 - 4,
			ay: WELL_Y0 + 5,
			tx: VP_X + 10,
			ty: VP_Y - 5,
			sideX: 1,
			sideY: -1,
			seed: 2.7
		},
		{
			ax: WELL_X0 + 4,
			ay: WELL_Y1 - 4,
			tx: VP_X - 11,
			ty: VP_Y + 6,
			sideX: -1,
			sideY: 1,
			seed: 4.1
		},
		{ ax: WELL_X1 - 4, ay: WELL_Y1 - 4, tx: VP_X + 11, ty: VP_Y + 6, sideX: 1, sideY: 1, seed: 5.5 }
	];
	// Two strata of slow abyssal shadow-smoke clouds drifting at different shaft depths
	const makeMistLayer = (count: number, scale: number) =>
		Array.from({ length: count }, (_, i) => ({
			x: (r() - 0.5) * WELL_W * scale,
			y: (r() - 0.5) * WELL_H * scale,
			rx: (18 + r() * 20) * scale,
			ry: (10 + r() * 12) * scale,
			speed: (0.12 + r() * 0.2) * (i % 2 ? 1 : -1),
			ph: r() * TAU
		}));
	const mistDeep = makeMistLayer(7, 0.62);
	const mistMid = makeMistLayer(7, 0.88);

	// Rising abyssal ember motes drifting silently out of the deep void
	const abyssMotes = Array.from({ length: 20 }, () => ({
		x: (r() - 0.5) * (WELL_W * 0.58),
		y: (r() - 0.5) * (WELL_H * 0.54),
		speed: 0.38 + r() * 0.68,
		phase: r(),
		size: 1.1 + r() * 1.7,
		sway: 2 + r() * 4.5
	}));

	// Flying severed chain links blasted outward when the boss snaps all 4 chains!
	const flyingLinks = [];
	for (let ci = 0; ci < 4; ci += 1) {
		const ch = chains[ci];
		const mx = ch.ax + (ch.tx - ch.ax) * 0.45;
		const my = ch.ay + (ch.ty - ch.ay) * 0.45;
		for (let k = 0; k < 3; k += 1) {
			const a = Math.atan2(ch.ay - VP_Y, ch.ax - VP_X) + (r() - 0.5) * 1.1;
			flyingLinks.push({
				x0: mx + (r() - 0.5) * 8,
				y0: my + (r() - 0.5) * 6,
				vx: Math.cos(a) * (36 + r() * 48),
				vy: Math.sin(a) * (24 + r() * 34),
				lift: 28 + r() * 44,
				spin: (r() < 0.5 ? -1 : 1) * (9 + r() * 12),
				rot0: r() * TAU,
				delay: k * 0.025,
				life: 0.52 + r() * 0.28
			});
		}
	}

	// High-energy snap & landing spark burst
	const sparks = Array.from({ length: 30 }, (_, i) => {
		const a = (i / 30) * TAU + (r() - 0.5) * 0.25;
		return {
			vx: Math.cos(a) * (28 + r() * 52),
			vy: Math.sin(a) * (18 + r() * 30),
			lift: 24 + r() * 46,
			size: 1.3 + r() * 1.9,
			delay: r() * 0.08,
			life: 0.38 + r() * 0.38
		};
	});

	return { chains, mistDeep, mistMid, abyssMotes, flyingLinks, sparks };
})();

/** Helper: draws one depth-stratum of dark swirling abyssal mist inside the well. */
function drawMistStratum(
	c: Ctx,
	clouds: typeof ABYSS_FX.mistDeep,
	alpha: number,
	redness: number,
	t: number,
	scatter: number
): void {
	if (alpha <= 0.01) return;
	c.save();
	chamferRect(c, WELL_CX, WELL_CY, WELL_W, WELL_H, WELL_CH);
	c.clip();
	for (const cl of clouds) {
		const drift = Math.sin(t * cl.speed + cl.ph) * 9;
		const pushX = cl.x * (1 + scatter * 0.55) + drift;
		const pushY = cl.y * (1 + scatter * 0.45) + Math.cos(t * cl.speed * 0.8 + cl.ph) * 4;
		const cx = VP_X + pushX;
		const cy = VP_Y + pushY;
		const rx = cl.rx * (1 + scatter * 0.25);
		const ry = cl.ry * (1 + scatter * 0.25);
		const g = c.createRadialGradient(cx, cy, 0, cx, cy, rx);
		const rCh = Math.round(22 + 95 * redness);
		const gCh = Math.round(6 + 22 * redness);
		const bCh = Math.round(14 + 10 * redness);
		g.addColorStop(0, `rgba(${rCh},${gCh},${bCh},${(alpha * (1 - scatter * 0.45)).toFixed(3)})`);
		g.addColorStop(
			0.55,
			`rgba(${rCh},${gCh},${bCh},${(alpha * 0.45 * (1 - scatter * 0.45)).toFixed(3)})`
		);
		g.addColorStop(1, `rgba(${rCh},${gCh},${bCh},0)`);
		c.fillStyle = g;
		c.beginPath();
		c.ellipse(cx, cy, rx, ry, 0, 0, TAU);
		c.fill();
	}
	c.restore();
}

/**
 * Draws the 4 heavy iron chains anchored to the corner shackles:
 * - Intact: perspective links descending down into the dark abyss, pulling taut, vibrating,
 *   and glowing incandescent orange from the bottom upward as the boss strains against them.
 * - Snapped: upper segments recoil sharply back toward the corner brackets and dangle loosely
 *   over the dark chasm edge, swaying in the updraft.
 */
function drawAbyssChains(c: Ctx, st: AbyssFrame, t: number, emissivePass: boolean): void {
	const { tension, chainHeat, snapped, sinceSnap, tensionPulse } = st;
	c.save();
	chamferRect(c, WELL_CX, WELL_CY, WELL_W + 4, WELL_H + 4, WELL_CH);
	c.clip();

	for (const ch of ABYSS_FX.chains) {
		const dx = ch.tx - ch.ax;
		const dy = ch.ty - ch.ay;
		const len = Math.hypot(dx, dy);
		const nx = -dy / len;
		const ny = dx / len;

		if (!snapped) {
			// Intact chain descending all the way into the abyssal depths
			const links = 15;
			const sag = (1 - tension) * 7.5;
			const rattle = tension * (1.1 + 1.8 * tensionPulse);
			for (let i = links; i >= 0; i -= 1) {
				const u = i / links; // 0 = corner shackle (top/near), 1 = deep abyss (far)
				const scale = 1 - u * 0.68; // Strong perspective taper!
				const vib =
					rattle > 0.05 ? Math.sin(t * 78 + i * 1.6 + ch.seed) * rattle * Math.sin(u * Math.PI) : 0;
				const sagOff = Math.sin(u * Math.PI) * sag;
				const px = ch.ax + dx * u + nx * vib;
				const py = ch.ay + dy * u + ny * vib + sagOff;
				const nextU = Math.min(1, (i + 1) / links);
				const ang = Math.atan2(ch.ay + dy * nextU - py, ch.ax + dx * nextU - px);

				// Heat climbs UP from the bottom of the abyss (u = 1) toward the shackles (u = 0)
				const localHeat = clamp01((chainHeat * 1.45 - (1 - u)) * 2.2);
				// Depth darkness fade so deepest links dissolve into pitch-black abyss
				const depthVis = clamp01(1 - u * 0.78 + localHeat * 0.55);

				c.save();
				c.translate(px, py);
				c.rotate(ang);
				const lw = 6.6 * scale;
				const lh = (i % 2 === 0 ? 3.8 : 1.7) * scale;

				if (!emissivePass) {
					c.globalAlpha = depthVis;
					// Crisp dark ink border
					c.strokeStyle = '#0c0206';
					c.lineWidth = (i % 2 === 0 ? 2.8 : 2.5) * scale;
					c.beginPath();
					c.ellipse(0, 0, lw * 0.5, lh * 0.5, 0, 0, TAU);
					c.stroke();
					// Forged gunmetal iron -> glowing cherry-orange metal as heat rises
					const ironCol =
						localHeat > 0.05
							? `rgb(${Math.round(92 + 163 * localHeat)},${Math.round(84 + 62 * localHeat)},${Math.round(92 - 58 * localHeat)})`
							: i % 2 === 0
								? '#665e68'
								: '#4e4750';
					c.strokeStyle = ironCol;
					c.lineWidth = (i % 2 === 0 ? 1.55 : 1.35) * scale;
					c.stroke();
					// Specular catch-glint on upper edge of near links
					if (u < 0.65 && i % 2 === 0) {
						c.strokeStyle = `rgba(255,238,224,${(0.36 * (1 - u)).toFixed(3)})`;
						c.lineWidth = 0.75 * scale;
						c.beginPath();
						c.arc(0, -0.3 * scale, lw * 0.35, Math.PI * 1.1, Math.PI * 1.9);
						c.stroke();
					}
				} else if (localHeat > 0.05) {
					c.globalCompositeOperation = 'lighter';
					c.strokeStyle = `rgba(255,122,40,${(0.78 * localHeat).toFixed(3)})`;
					c.lineWidth = 2.6 * scale;
					c.beginPath();
					c.ellipse(0, 0, lw * 0.5, lh * 0.5, 0, 0, TAU);
					c.stroke();
					c.strokeStyle = `rgba(255,236,158,${(0.92 * localHeat).toFixed(3)})`;
					c.lineWidth = 1.0 * scale;
					c.stroke();
				}
				c.restore();
			}
		} else {
			// SNAPPED! Severed upper chain tail whips back toward its corner bracket & dangles into the chasm
			const whip = Math.exp(-sinceSnap * 4.5) * Math.cos(sinceSnap * 18 + ch.seed);
			const sway = Math.sin(t * 2.2 + ch.seed) * 3.8 + whip * 12;
			const tailLinks = 6;
			const cool = Math.max(0, 1 - sinceSnap * 1.15);
			// End of severed chain droops downward over the edge with gravity + slight inward pull
			const endX = ch.ax - ch.sideX * (15 + whip * 5) + sway * 0.55;
			const endY = ch.ay + (ch.sideY < 0 ? 22 : 12) + Math.abs(whip) * 4;
			for (let i = tailLinks; i >= 0; i -= 1) {
				const u = i / tailLinks;
				const scale = 1 - u * 0.32;
				const curve = Math.sin(u * Math.PI) * (4 + whip * 6);
				const px = ch.ax + (endX - ch.ax) * u + curve * 0.35;
				const py = ch.ay + (endY - ch.ay) * u + Math.sin(u * Math.PI) * 3.5;
				const nextU = Math.min(1, (i + 1) / tailLinks);
				const nxP = ch.ax + (endX - ch.ax) * nextU;
				const nyP = ch.ay + (endY - ch.ay) * nextU;
				const ang = Math.atan2(nyP - py, nxP - px);
				const tipHeat = cool * Math.pow(u, 1.3);

				c.save();
				c.translate(px, py);
				c.rotate(ang);
				const lw = 6.5 * scale;
				const lh = (i % 2 === 0 ? 3.8 : 1.7) * scale;
				if (!emissivePass) {
					c.strokeStyle = '#0c0206';
					c.lineWidth = 2.7 * scale;
					c.beginPath();
					c.ellipse(0, 0, lw * 0.5, lh * 0.5, 0, 0, TAU);
					c.stroke();
					c.strokeStyle =
						tipHeat > 0.1
							? `rgb(${Math.round(92 + 160 * tipHeat)},${Math.round(82 + 56 * tipHeat)},${Math.round(88 - 52 * tipHeat)})`
							: i % 2 === 0
								? '#645c66'
								: '#4a434c';
					c.lineWidth = 1.5 * scale;
					c.stroke();
				} else if (tipHeat > 0.08) {
					c.globalCompositeOperation = 'lighter';
					c.strokeStyle = `rgba(255,134,46,${(0.85 * tipHeat).toFixed(3)})`;
					c.lineWidth = 2.3 * scale;
					c.beginPath();
					c.ellipse(0, 0, lw * 0.5, lh * 0.5, 0, 0, TAU);
					c.stroke();
				}
				c.restore();
			}
		}
	}
	c.restore();
}

/** Draws the 4 heavy iron corner shackles/brackets mounted on the steel chasm rim. */
function drawCornerBrackets(c: Ctx, st: AbyssFrame, t: number, emissivePass: boolean): void {
	const { tension, tensionPulse, snapped } = st;
	for (const ch of ABYSS_FX.chains) {
		if (!emissivePass) {
			c.save();
			c.translate(ch.ax, ch.ay);
			// Bolted steel anchor plate
			c.fillStyle = '#100308';
			c.beginPath();
			c.arc(0, 0, 7.6, 0, TAU);
			c.fill();
			c.fillStyle = '#5d555e';
			c.beginPath();
			c.arc(0, 0, 6.1, 0, TAU);
			c.fill();
			// Specular top bevel
			c.fillStyle = 'rgba(255,242,232,.34)';
			c.beginPath();
			c.arc(-1.2, -1.2, 3.2, 0, TAU);
			c.fill();
			// Heavy dark mooring pin
			c.fillStyle = '#1c1218';
			c.beginPath();
			c.arc(0, 0, 2.7, 0, TAU);
			c.fill();
			c.restore();
		} else if (!snapped && tension > 0.15 && tensionPulse > 0.05) {
			// Friction sparks spitting from the 4 corner brackets as the chains groan under load!
			c.save();
			c.globalCompositeOperation = 'lighter';
			const sp = tension * tensionPulse;
			const sg = c.createRadialGradient(ch.ax, ch.ay, 0, ch.ax, ch.ay, 10 * sp);
			sg.addColorStop(0, `rgba(255,232,150,${(0.85 * sp).toFixed(3)})`);
			sg.addColorStop(1, 'rgba(255,96,30,0)');
			c.fillStyle = sg;
			c.fillRect(ch.ax - 10, ch.ay - 10, 20, 20);
			for (let k = 0; k < 3; k += 1) {
				const u = (t * 4.5 + k * 0.33 + ch.seed) % 1;
				const a = Math.atan2(VP_Y - ch.ay, VP_X - ch.ax) + (k - 1) * 0.55;
				const sx = ch.ax + Math.cos(a) * u * 14;
				const sy = ch.ay + Math.sin(a) * u * 14 - u * 4;
				c.fillStyle = `rgba(255,236,160,${((1 - u) * sp).toFixed(3)})`;
				c.beginPath();
				c.arc(sx, sy, 1.3 * (1 - u * 0.5), 0, TAU);
				c.fill();
			}
			c.restore();
		}
	}
}

/**
 * LAYER 1 (PRE-NIGHT): The Abyssal Well chasm — steel perimeter rim beams, worn hazard stripes,
 * top gate landing apron, 5 stepped perspective abyss ledges descending into total blackness,
 * and the distant smoldering crimson heart far below.
 */
function drawAbyssWellBase(c: Ctx, st: AbyssFrame, t: number): void {
	const { abyssGlow } = st;
	const pulse = 0.84 + 0.16 * Math.sin(t * 2.8);
	c.save();
	c.beginPath();
	c.rect(LAIR_X0 - 3, LAIR_Y0 - 3, LAIR_W + 6, LAIR_H + 6);
	c.clip();

	// 1. Narrow beveled bunker steel perimeter girders & top gate landing threshold apron
	const rg = c.createLinearGradient(LAIR_X0, LAIR_Y0, LAIR_X0 + LAIR_W, LAIR_Y0 + LAIR_H);
	rg.addColorStop(0, '#504850');
	rg.addColorStop(0.5, '#3e373f');
	rg.addColorStop(1, '#2b252c');
	c.fillStyle = rg;
	c.fillRect(LAIR_X0 - 3, LAIR_Y0 - 3, LAIR_W + 6, LAIR_H + 6);

	// Worn amber-black hazard caution strips along top gate apron & bottom edge
	c.save();
	c.beginPath();
	c.rect(WELL_X0 + 18, WELL_Y0 - 5.2, WELL_W - 36, 4.0);
	c.rect(WELL_X0 + 24, WELL_Y1 + 1.4, WELL_W - 48, 3.6);
	c.clip();
	c.fillStyle = 'rgba(216,134,44,.52)';
	for (let xh = WELL_X0; xh < WELL_X1 + 24; xh += 9.5) {
		c.beginPath();
		c.moveTo(xh, LAIR_Y0);
		c.lineTo(xh + 4.8, LAIR_Y0);
		c.lineTo(xh - 18, LAIR_Y0 + LAIR_H);
		c.lineTo(xh - 22.8, LAIR_Y0 + LAIR_H);
		c.closePath();
		c.fill();
	}
	c.restore();

	// Crisp dark chamfered curb outlining the sheer abyss drop-off
	chamferRect(c, WELL_CX, WELL_CY, WELL_W + 4, WELL_H + 4, WELL_CH + 1.5);
	c.fillStyle = '#100308';
	c.fill();

	// 2. INSIDE THE ABYSSAL CHASM (5 stepped perspective tiers -> infinite darkness!)
	c.save();
	chamferRect(c, WELL_CX, WELL_CY, WELL_W, WELL_H, WELL_CH);
	c.clip();

	// Pitch-black void backdrop
	c.fillStyle = '#040104';
	c.fillRect(WELL_X0, WELL_Y0, WELL_W, WELL_H);

	// Distant crimson abyssal heart smoldering far down at the bottom
	const ag = c.createRadialGradient(VP_X, VP_Y, 1, VP_X, VP_Y, 54);
	ag.addColorStop(
		0,
		`rgba(255,${Math.round(78 + 90 * abyssGlow)},${Math.round(32 + 40 * abyssGlow)},${((0.34 + 0.62 * abyssGlow) * pulse).toFixed(3)})`
	);
	ag.addColorStop(0.36, `rgba(148,18,22,${((0.42 + 0.45 * abyssGlow) * pulse).toFixed(3)})`);
	ag.addColorStop(0.78, 'rgba(38,4,12,.35)');
	ag.addColorStop(1, 'rgba(4,1,4,0)');
	c.fillStyle = ag;
	c.fillRect(WELL_X0, WELL_Y0, WELL_W, WELL_H);

	// 5 stepped concentric iron/stone cliff tiers converging toward (VP_X, VP_Y)
	const tiers = [
		{ s: 0.28, fill: '#0a0207', rim: `rgba(218,58,28,${(0.28 + 0.42 * abyssGlow).toFixed(3)})` },
		{ s: 0.45, fill: '#13060c', rim: `rgba(180,52,30,${(0.24 + 0.32 * abyssGlow).toFixed(3)})` },
		{ s: 0.62, fill: '#1e1118', rim: 'rgba(130,68,58,.28)' },
		{ s: 0.78, fill: '#2a1f26', rim: 'rgba(146,120,118,.26)' },
		{ s: 0.91, fill: '#362c34', rim: 'rgba(182,166,168,.28)' }
	];
	const tierBox = (s: number) => {
		const cx = WELL_CX + (VP_X - WELL_CX) * (1 - s);
		const cy = WELL_CY + (VP_Y - WELL_CY) * (1 - s);
		return { cx, cy, w: WELL_W * s, h: WELL_H * s, ch: WELL_CH * s };
	};
	for (let i = tiers.length - 1; i >= 0; i -= 1) {
		const outer =
			i === tiers.length - 1
				? { cx: WELL_CX, cy: WELL_CY, w: WELL_W * 1.04, h: WELL_H * 1.04, ch: WELL_CH }
				: tierBox(tiers[i + 1].s);
		const inner = tierBox(tiers[i].s);
		c.save();
		c.beginPath();
		c.rect(outer.cx - outer.w / 2, outer.cy - outer.h / 2, outer.w, outer.h);
		const x0 = inner.cx - inner.w / 2,
			y0 = inner.cy - inner.h / 2;
		const x1 = inner.cx + inner.w / 2,
			y1 = inner.cy + inner.h / 2;
		const k = inner.ch;
		c.moveTo(x0 + k, y0);
		c.lineTo(x1 - k, y0);
		c.lineTo(x1, y0 + k);
		c.lineTo(x1, y1 - k);
		c.lineTo(x1 - k, y1);
		c.lineTo(x0 + k, y1);
		c.lineTo(x0, y1 - k);
		c.lineTo(x0, y0 + k);
		c.closePath();
		c.fillStyle = tiers[i].fill;
		c.fill('evenodd');
		// Subtle beveled inner ledge edge catching upward glow from the abyss
		chamferRect(c, inner.cx, inner.cy, inner.w, inner.h, inner.ch);
		c.strokeStyle = tiers[i].rim;
		c.lineWidth = 1.0;
		c.stroke();
		c.restore();
	}

	// Perspective structural ribs / steel stanchions converging straight down the 4 bevel corners
	const topCorners = [
		[WELL_X0 + WELL_CH, WELL_Y0],
		[WELL_X1 - WELL_CH, WELL_Y0],
		[WELL_X1, WELL_Y0 + WELL_CH],
		[WELL_X1, WELL_Y1 - WELL_CH],
		[WELL_X1 - WELL_CH, WELL_Y1],
		[WELL_X0 + WELL_CH, WELL_Y1],
		[WELL_X0, WELL_Y1 - WELL_CH],
		[WELL_X0, WELL_Y0 + WELL_CH]
	];
	for (const [cx, cy] of topCorners) {
		const ix = VP_X + (cx - WELL_CX) * 0.28;
		const iy = VP_Y + (cy - WELL_CY) * 0.28;
		const lg = c.createLinearGradient(cx, cy, ix, iy);
		lg.addColorStop(0, 'rgba(12,3,8,.9)');
		lg.addColorStop(1, 'rgba(12,3,8,.2)');
		c.strokeStyle = lg;
		c.lineWidth = 2.4;
		c.beginPath();
		c.moveTo(cx, cy);
		c.lineTo(ix, iy);
		c.stroke();
	}

	// Heavy overhang drop-shadow cast by the upper-left bunker walls straight into the chasm
	const shTop = c.createLinearGradient(WELL_CX, WELL_Y0, WELL_CX, WELL_Y0 + 24);
	shTop.addColorStop(0, 'rgba(4,1,4,.88)');
	shTop.addColorStop(1, 'rgba(4,1,4,0)');
	c.fillStyle = shTop;
	c.fillRect(WELL_X0, WELL_Y0, WELL_W, 24);

	const shLeft = c.createLinearGradient(WELL_X0, WELL_CY, WELL_X0 + 20, WELL_CY);
	shLeft.addColorStop(0, 'rgba(4,1,4,.75)');
	shLeft.addColorStop(1, 'rgba(4,1,4,0)');
	c.fillStyle = shLeft;
	c.fillRect(WELL_X0, WELL_Y0, 20, WELL_H);

	c.restore(); // end chasm clip

	// 3. Corner anchor brackets (base pass)
	drawCornerBrackets(c, st, t, false);
	c.restore();
}

/** Tiny distant ominous silhouette with piercing glowing eyes rising from the abyss depths. */
function drawAbyssSilhouette(
	c: Ctx,
	cx: number,
	cy: number,
	S: number,
	alpha: number,
	t: number
): void {
	if (alpha <= 0.01) return;
	c.save();
	c.translate(cx, cy);
	c.globalAlpha *= alpha;
	c.fillStyle = '#0e0105';
	c.strokeStyle = 'rgba(255,142,48,.85)';
	c.lineWidth = Math.max(0.85, S * 0.05);
	c.beginPath();
	c.moveTo(0, -S * 0.35);
	c.quadraticCurveTo(-S * 0.18, -S * 0.36, -S * 0.26, -S * 0.25);
	c.quadraticCurveTo(-S * 0.48, -S * 0.35, -S * 0.54, -S * 0.54);
	c.quadraticCurveTo(-S * 0.52, -S * 0.3, -S * 0.35, -S * 0.14);
	c.lineTo(-S * 0.36, S * 0.35);
	c.lineTo(-S * 0.2, S * 0.26);
	c.lineTo(-S * 0.08, S * 0.38);
	c.lineTo(S * 0.08, S * 0.38);
	c.lineTo(S * 0.2, S * 0.26);
	c.lineTo(S * 0.36, S * 0.35);
	c.lineTo(S * 0.35, -S * 0.14);
	c.quadraticCurveTo(S * 0.52, -S * 0.3, S * 0.54, -S * 0.54);
	c.quadraticCurveTo(S * 0.48, -S * 0.35, S * 0.26, -S * 0.25);
	c.quadraticCurveTo(S * 0.18, -S * 0.36, 0, -S * 0.35);
	c.closePath();
	c.fill();
	c.stroke();

	c.globalCompositeOperation = 'lighter';
	const pulse = 0.86 + 0.14 * Math.sin(t * 16);
	for (const side of [-1, 1]) {
		const ex = side * S * 0.14;
		const ey = -S * 0.08;
		const eg = c.createRadialGradient(ex, ey, 0, ex, ey, Math.max(2.2, S * 0.24));
		eg.addColorStop(0, `rgba(255,250,192,${pulse.toFixed(3)})`);
		eg.addColorStop(0.45, `rgba(255,148,42,${(0.65 * pulse).toFixed(3)})`);
		eg.addColorStop(1, 'rgba(255,70,18,0)');
		c.fillStyle = eg;
		c.beginPath();
		c.arc(ex, ey, Math.max(2.2, S * 0.24), 0, TAU);
		c.fill();
		c.fillStyle = '#fffde2';
		c.beginPath();
		c.arc(ex, ey, Math.max(0.85, S * 0.065), 0, TAU);
		c.fill();
	}
	c.restore();
}

/** Draws flying severed chain links & ember spark bursts when chains shatter and boss lands. */
function drawSnapAndImpactFx(c: Ctx, st: AbyssFrame): void {
	const { snapProg, snapFlash, snapShock, landShock, landFlash, sparkBurst, sparkOriginY } = st;
	c.save();

	// 1. Expanding shockwave ring on chain snap (at pit center) & landing (at gate threshold!)
	const drawRing = (cx: number, cy: number, prog: number, rMax: number) => {
		if (prog <= 0 || prog >= 1) return;
		const e = easeOut(prog);
		const a = (1 - prog) * (1 - prog);
		c.save();
		c.globalCompositeOperation = 'lighter';
		c.strokeStyle = `rgba(255,134,48,${(0.82 * a).toFixed(3)})`;
		c.lineWidth = 4.2 * (1 - prog * 0.6);
		c.beginPath();
		c.ellipse(cx, cy, 16 + rMax * e, 11 + rMax * 0.68 * e, 0, 0, TAU);
		c.stroke();
		c.strokeStyle = `rgba(255,248,204,${(0.95 * a).toFixed(3)})`;
		c.lineWidth = 1.6 * (1 - prog * 0.5);
		c.stroke();
		c.restore();
	};
	drawRing(WELL_CX, WELL_CY, snapShock, 76);
	drawRing(WELL_CX, LAIR_Y0 + 8, landShock, 72);

	// 2. Crisp snap/landing flash blooms
	const drawFlash = (cx: number, cy: number, f: number, rad: number) => {
		if (f <= 0.01) return;
		c.save();
		c.globalCompositeOperation = 'lighter';
		const g = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
		g.addColorStop(0, `rgba(255,250,218,${(0.82 * f).toFixed(3)})`);
		g.addColorStop(0.45, `rgba(255,132,44,${(0.48 * f).toFixed(3)})`);
		g.addColorStop(1, 'rgba(255,60,20,0)');
		c.fillStyle = g;
		c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
		c.restore();
	};
	drawFlash(WELL_CX, WELL_CY, snapFlash, 68);
	drawFlash(WELL_CX, LAIR_Y0 + 8, landFlash, 62);

	// 3. Flying snapped hot iron chain links spinning away!
	if (snapProg > 0 && snapProg < 1) {
		for (const lk of ABYSS_FX.flyingLinks) {
			const u = (snapProg - lk.delay) / lk.life;
			if (u <= 0 || u >= 1) continue;
			const a = Math.min(1, (1 - u) * 3);
			const px = lk.x0 + lk.vx * u;
			const py = lk.y0 + lk.vy * u - lk.lift * (u - 0.75 * u * u);
			c.save();
			c.globalAlpha = a;
			c.translate(px, py);
			c.rotate(lk.rot0 + lk.spin * u);
			c.strokeStyle = '#100206';
			c.lineWidth = 3.2;
			c.beginPath();
			c.ellipse(0, 0, 3.8, 2.1, 0, 0, TAU);
			c.stroke();
			c.strokeStyle = u < 0.4 ? '#ffba64' : '#6c636c';
			c.lineWidth = 1.6;
			c.stroke();
			c.restore();
		}
	}

	// 4. Crisp diamond spark bursts
	if (sparkBurst > 0 && sparkBurst < 1) {
		c.save();
		c.globalCompositeOperation = 'lighter';
		for (const sp of ABYSS_FX.sparks) {
			const u = (sparkBurst - sp.delay) / sp.life;
			if (u <= 0 || u >= 1) continue;
			const a = (1 - u) * (1 - u);
			const px = WELL_CX + sp.vx * Math.sqrt(u);
			const py = sparkOriginY + sp.vy * Math.sqrt(u) - sp.lift * (u - 0.72 * u * u);
			const sz = sp.size * (1 - u * 0.45);
			c.fillStyle = `rgba(255,134,42,${(0.84 * a).toFixed(3)})`;
			c.beginPath();
			c.arc(px, py, sz * 1.8, 0, TAU);
			c.fill();
			c.fillStyle = `rgba(255,248,208,${a.toFixed(3)})`;
			c.beginPath();
			c.moveTo(px, py - sz * 1.4);
			c.lineTo(px + sz * 0.7, py);
			c.lineTo(px, py + sz * 1.4);
			c.lineTo(px - sz * 0.7, py);
			c.closePath();
			c.fill();
		}
		c.restore();
	}
	c.restore();
}

/** Rising abyssal ember motes drifting softly upward out of the void. */
function drawAbyssMotes(c: Ctx, st: AbyssFrame, t: number): void {
	const { abyssGlow } = st;
	c.save();
	c.globalCompositeOperation = 'lighter';
	for (const m of ABYSS_FX.abyssMotes) {
		const u = (t * m.speed + m.phase) % 1;
		const a = Math.sin(u * Math.PI) * (0.32 + 0.62 * abyssGlow);
		const ex = VP_X + m.x * (0.45 + 0.55 * u) + Math.sin(t * 4.5 + m.phase * 11) * m.sway;
		const ey = VP_Y + m.y * (0.45 + 0.55 * u) - u * (24 + 34 * abyssGlow);
		const sz = m.size * (1 - u * 0.45);
		c.fillStyle = `rgba(255,112,38,${(0.68 * a).toFixed(3)})`;
		c.beginPath();
		c.arc(ex, ey, sz * 1.9, 0, TAU);
		c.fill();
		c.fillStyle = `rgba(255,244,196,${(0.9 * a).toFixed(3)})`;
		c.beginPath();
		c.arc(ex, ey, sz * 0.8, 0, TAU);
		c.fill();
	}
	c.restore();
}

/** Resample the prepared intro against the game's existing INTRO progress. */
export function abyssFrame(intro: number, after: number): AbyssFrame {
	const t = intro < 1 ? intro * T_HANDOFF : Math.min(T_COOL, T_HANDOFF + after);
	const snapped = t >= T_SNAP;
	const sinceSnap = snapped ? t - T_SNAP : 0;
	const yank = (start: number, end: number, decay: number) =>
		t >= start ? Math.exp(-(t - start) * decay) * Math.sin(progress(t, start, end) * Math.PI) : 0;
	const climb = progress(t, T_EYES, T_APEX);
	const land = t >= T_LAND;
	return {
		time: t,
		abyssGlow:
			0.18 +
			0.82 *
				smooth(progress(t, T_HEAT, T_SNAP)) *
				(1 - 0.72 * smooth(progress(t, T_LAND + 0.3, T_COOL))),
		tension: snapped ? 0 : easeOut(progress(t, T_TENSION, T_HEAT + 0.22)),
		tensionPulse: snapped
			? 0
			: Math.max(
					yank(0.36, 0.62, 8),
					yank(0.74, 1.04, 7),
					smooth(progress(t, 1.15, T_SNAP)) * 0.95
				),
		chainHeat: snapped ? 0 : smooth(progress(t, T_HEAT, T_SNAP - 0.05)),
		snapped,
		sinceSnap,
		snapProg: snapped ? progress(t, T_SNAP, T_SNAP + 0.85) : 0,
		snapFlash: snapped ? (1 - progress(t, T_SNAP, T_SNAP + 0.2)) ** 2 : 0,
		snapShock: snapped ? progress(t, T_SNAP, T_SNAP + 0.46) : 0,
		landShock: land ? progress(t, T_LAND, T_LAND + 0.48) : 0,
		landFlash: land ? (1 - progress(t, T_LAND, T_LAND + 0.22)) ** 2 : 0,
		sparkBurst: land
			? progress(t, T_LAND, T_LAND + 0.78)
			: snapped
				? progress(t, T_SNAP, T_SNAP + 0.72)
				: 0,
		sparkOriginY: land ? MY + 13.5 * SCENE_TILE : WELL_CY,
		mistScatter: snapped
			? Math.sin(progress(t, T_SNAP, T_SNAP + 0.95) * Math.PI) * 0.9
			: smooth(progress(t, 1.4, T_SNAP)) * 0.35,
		bossZ: t < T_EYES ? -1 : climb ** 2.05
	};
}

export const ABYSS_AT_REST = abyssFrame(0, 0);

/** The cutaway and iron anchors are shaded as part of the level. */
export function drawAbyssFloor(c: Ctx, frame: AbyssFrame, time: number): void {
	drawAbyssWellBase(c, frame, time);
	drawMistStratum(c, ABYSS_FX.mistDeep, 0.72, frame.abyssGlow, time, frame.mistScatter);
	drawAbyssChains(c, frame, time, false);
}

export function clipAbyssSurround(c: Ctx): void {
	c.beginPath();
	c.rect(
		LAIR_X0 - SCENE_TILE * 1.5,
		LAIR_Y0 - SCENE_TILE * 1.5,
		LAIR_W + 3 * SCENE_TILE,
		LAIR_H + 3 * SCENE_TILE
	);
	c.clip();
}

/** The upper effects and the boss are interleaved by ascent depth. */
export function drawAbyssAir(
	c: Ctx,
	frame: AbyssFrame,
	time: number,
	boss: AbyssBoss | null
): void {
	c.save();
	chamferRect(c, WELL_CX, WELL_CY, WELL_W, WELL_H, WELL_CH);
	c.clip();
	bloom(
		c,
		VP_X,
		VP_Y,
		44 + 22 * frame.abyssGlow,
		'255,112,42',
		0.52 * frame.abyssGlow * (0.85 + 0.15 * Math.sin(time * 3.2))
	);
	c.restore();
	const behindMist = frame.bossZ < 0.48;
	if (boss && behindMist) drawAbyssBoss(c, frame, time, boss);
	drawMistStratum(c, ABYSS_FX.mistMid, 0.52, frame.abyssGlow, time, frame.mistScatter);
	drawAbyssChains(c, frame, time, true);
	drawCornerBrackets(c, frame, time, true);
	if (boss && !behindMist) drawAbyssBoss(c, frame, time, boss);
	drawAbyssMotes(c, frame, time);
	drawSnapAndImpactFx(c, frame);
}

function drawAbyssBoss(c: Ctx, frame: AbyssFrame, time: number, boss: AbyssBoss): void {
	const t = frame.time;
	if (t < T_EYES) return;
	const S = SCENE_TILE;
	const finishX = MX + boss.x * S;
	const finishY = MY + boss.y * S;
	const phase = Math.max(1, Math.min(3, boss.phase)) as 1 | 2 | 3;
	const z = frame.bossZ;
	if (t < T_LAND) {
		const climb = progress(t, T_EYES, T_APEX);
		const arc = progress(t, T_APEX, T_LAND);
		const scale = t < T_APEX ? 0.14 + 1.04 * z : 1.18 - 0.18 * easeIn(arc);
		const x = VP_X + (finishX - VP_X) * smooth(climb);
		const crestY = WELL_CY - 8;
		const y =
			t < T_APEX
				? VP_Y + (crestY - VP_Y) * climb ** 1.8
				: crestY + (finishY - crestY) * smooth(arc) - Math.sin(Math.PI * arc) * 14;
		const rush = t < T_APEX ? Math.sin(climb * Math.PI) * 0.22 : (1 - arc) * 0.12;
		const reveal = smooth(progress(z, 0.16, 0.58));
		c.save();
		if (z < 0.68) {
			chamferRect(c, WELL_CX, WELL_CY, WELL_W, WELL_H, WELL_CH);
			c.clip();
		}
		if (z > 0.22 && t < T_APEX + 0.06) {
			c.save();
			c.globalCompositeOperation = 'lighter';
			c.strokeStyle = 'rgba(255,156,56,.65)';
			c.globalAlpha = Math.sin(clamp01((z - 0.22) / 0.78) * Math.PI);
			c.lineWidth = 1.6 * scale;
			c.lineCap = 'round';
			for (const ox of [-0.28, -0.1, 0.1, 0.28]) {
				c.beginPath();
				c.moveTo(x + ox * S * scale, y + S * 0.15 * scale);
				c.lineTo(VP_X + ox * S * scale * 0.35, VP_Y + 4);
				c.stroke();
			}
			c.restore();
		}
		if (reveal < 0.99) drawAbyssSilhouette(c, x, y, S * scale, 1 - reveal * 0.9, time);
		if (reveal > 0.01) {
			c.globalAlpha = reveal;
			c.translate(x, y);
			c.scale(scale * (1 - rush * 0.42), scale * (1 + rush * 0.65));
			drawBoss(c, 0, 0, S, time, {
				dir: 'DOWN',
				phase,
				mode: t >= T_SNAP ? 'cast' : 'omen',
				k: climb,
				noShadow: true,
				look: { x: 0, y: 1 }
			});
			bloom(c, 0, S * 0.26, S * 0.62, '255,165,73', 0.72 * reveal);
		}
		c.restore();
		return;
	}
	const since = t - T_LAND;
	const squash = Math.exp(-since * 10.5) * Math.cos(since * 24);
	const roar =
		smooth(progress(t, T_LAND + 0.1, T_LAND + 0.26)) *
		(1 - smooth(progress(t, T_HANDOFF - 0.16, T_HANDOFF)));
	c.save();
	c.translate(finishX, finishY + S * 0.36);
	c.scale(1 + 0.26 * squash + 0.1 * roar, 1 - 0.22 * squash + 0.1 * roar);
	c.translate(0, -S * 0.36);
	drawBoss(c, 0, 0, S, time, {
		dir: 'DOWN',
		phase,
		mode: roar > 0.12 ? 'cast' : 'chase',
		k: roar,
		look: { x: 0, y: 1 }
	});
	c.restore();
}
