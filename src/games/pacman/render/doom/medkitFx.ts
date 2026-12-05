import { inkDroplet } from './doomPhantomFx';
import { lightGlow } from './hellGhost';

type Ctx = CanvasRenderingContext2D;
const MED_INK = '#24050c';
const TAU = Math.PI * 2;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOutCubic = (v: number): number => 1 - (1 - clamp01(v)) ** 3;

function easeOutBack(v: number): number {
	const u = v - 1;
	return 1 + 2.70158 * u ** 3 + 1.70158 * u ** 2;
}

export const MEDKIT_HEAL_TIME = 1.15;

function hash2(x: number, y: number): number {
	const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
	return value - Math.floor(value);
}

function strokeInk(ctx: Ctx, path: (ctx: Ctx) => void, color: string, width: number): void {
	path(ctx);
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.stroke();
}

function drawHealCross(
	ctx: Ctx,
	x: number,
	y: number,
	sz: number,
	alpha: number,
	glowCol = '#ff485e',
	coreCol = '#fff6f8'
) {
	if (alpha <= 0.02 || sz <= 0.8) return;
	const a = sz * 0.34;
	ctx.save();
	ctx.translate(x, y);
	ctx.globalAlpha *= alpha;
	const p = (g: Ctx) => {
		g.beginPath();
		g.moveTo(-a, -sz);
		g.lineTo(a, -sz);
		g.lineTo(a, -a);
		g.lineTo(sz, -a);
		g.lineTo(sz, a);
		g.lineTo(a, a);
		g.lineTo(a, sz);
		g.lineTo(-a, sz);
		g.lineTo(-a, a);
		g.lineTo(-sz, a);
		g.lineTo(-sz, -a);
		g.lineTo(-a, -a);
		g.closePath();
	};
	p(ctx);
	ctx.fillStyle = glowCol;
	ctx.fill();
	strokeInk(ctx, p, MED_INK, Math.max(1.2, sz * 0.24));
	ctx.fillStyle = coreCol;
	ctx.fillRect(-a * 0.48, -sz * 0.62, a * 0.96, sz * 1.24);
	ctx.fillRect(-sz * 0.62, -a * 0.48, sz * 1.24, a * 0.96);
	ctx.restore();
}

export function drawHealAura(
	ctx: Ctx,
	hx: number,
	hy: number,
	tile: number,
	healAge: number
): void {
	if (healAge < 0 || healAge >= MEDKIT_HEAL_TIME) return;
	const hu = healAge / MEDKIT_HEAL_TIME;
	const he = 1 - hu;
	// 1. Rich circular ruby-rose & warm pearl glow centered strictly on the hero
	lightGlow(ctx, hx, hy, tile * (1.28 + 0.22 * Math.sin(hu * Math.PI)), '255,64,98', 0.92 * he);
	lightGlow(
		ctx,
		hx,
		hy,
		tile * (0.72 + 0.18 * he),
		'255,244,248',
		0.96 * Math.max(0, 1 - healAge / 0.36)
	);

	// 2. Crisp ink-rimmed circular restoration halo & double radial heartbeat rings centered on Blitz!
	ctx.save();
	ctx.translate(hx, hy);

	// Compact luminous restorative aura disc tightly hugging the hero
	const auraR = tile * (0.46 + 0.06 * Math.sin(healAge * 18));
	const ag = ctx.createRadialGradient(0, 0, auraR * 0.25, 0, 0, auraR);
	ag.addColorStop(0, `rgba(255,242,246,${(0.32 * he).toFixed(3)})`);
	ag.addColorStop(0.72, `rgba(255,82,114,${(0.42 * he).toFixed(3)})`);
	ag.addColorStop(1, 'rgba(255,60,92,0)');
	ctx.fillStyle = ag;
	ctx.beginPath();
	ctx.arc(0, 0, auraR, 0, TAU);
	ctx.fill();

	// Double circular "lub-dub" heartbeat waves expanding cleanly around the hero (compact radius <= 1.05 tile)
	for (let k = 0; k < 2; k++) {
		const ku = clamp01((healAge - k * 0.15) / 0.56);
		if (ku <= 0 || ku >= 1) continue;
		const ke = 1 - ku;
		const rad = tile * (0.28 + 0.78 * easeOutCubic(ku));
		ctx.strokeStyle = MED_INK;
		ctx.lineWidth = Math.max(2.6, tile * 0.115 * ke);
		ctx.beginPath();
		ctx.arc(0, 0, rad, 0, TAU);
		ctx.stroke();
		ctx.strokeStyle =
			k === 0
				? `rgba(255,248,250,${(0.98 * ke).toFixed(3)})`
				: `rgba(255,76,108,${(0.96 * ke).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.4, tile * 0.056 * ke);
		ctx.stroke();
	}

	// Rotating circular restorative crest ring hugging Blitz
	if (healAge < 0.85) {
		const ce = Math.sin((healAge / 0.85) * Math.PI);
		const cr = tile * 0.45 * (0.9 + 0.1 * Math.sin(healAge * 14));
		ctx.lineCap = 'round';
		for (let s = 0; s < 3; s++) {
			const a0 = healAge * 5.2 + s * (TAU / 3);
			ctx.strokeStyle = MED_INK;
			ctx.lineWidth = Math.max(2.2, tile * 0.072 * ce);
			ctx.beginPath();
			ctx.arc(0, 0, cr, a0, a0 + 1.15);
			ctx.stroke();
			ctx.strokeStyle =
				s % 2 === 0
					? `rgba(255,240,245,${(0.95 * ce).toFixed(3)})`
					: `rgba(255,96,126,${(0.95 * ce).toFixed(3)})`;
			ctx.lineWidth = Math.max(1.1, tile * 0.036 * ce);
			ctx.stroke();
		}
	}
	ctx.restore();
}

export function drawHealCrests(
	ctx: Ctx,
	hx: number,
	hy: number,
	tile: number,
	healAge: number
): void {
	if (healAge < 0 || healAge >= MEDKIT_HEAL_TIME) return;

	// 1. Crisp bold '+' badge popping right above Blitz's brow (compact vertical travel)
	if (healAge < 0.82) {
		const cu = healAge / 0.82;
		const popSc = cu < 0.22 ? easeOutBack(cu / 0.22) : 1;
		const fade = cu < 0.65 ? 1 : 1 - (cu - 0.65) / 0.35;
		const cy = hy - tile * (0.26 + 0.3 * easeOutCubic(cu));
		lightGlow(ctx, hx, cy, tile * 0.42 * popSc, '255,78,108', 0.82 * fade);
		drawHealCross(ctx, hx, cy, tile * 0.175 * popSc, fade, '#ff2646', '#ffffff');
	}

	// 2. Radial burst of 10 compact graphic '+' crosses & sparkling pearl stars orbiting tightly around Blitz!
	const crossCount = 10;
	for (let i = 0; i < crossCount; i++) {
		const delay = (i % 5) * 0.05;
		const lu = clamp01((healAge - delay) / 0.78);
		if (lu <= 0 || lu >= 1) continue;
		const le = Math.sin(lu * Math.PI);
		const ang = (i / crossCount) * TAU + lu * 1.45;
		const rad = tile * (0.28 + (0.34 + hash2(i, 4.1) * 0.22) * easeOutCubic(lu));
		const cx = hx + Math.cos(ang) * rad;
		const cy = hy + Math.sin(ang) * rad * 0.82 - lu * tile * 0.18;
		if (i % 3 !== 2) {
			drawHealCross(
				ctx,
				cx,
				cy,
				tile * (0.088 + 0.036 * hash2(i, 2.2)) * (0.65 + 0.35 * le),
				le,
				'#ff3454',
				'#ffffff'
			);
		} else {
			inkDroplet(ctx, cx, cy, ang, tile * 0.13 * le, tile * 0.042, '#fff6fa', MED_INK, le);
		}
	}
}
