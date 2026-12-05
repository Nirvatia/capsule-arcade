import { glowTexture } from '../common/textures';
import { smoothstep } from '../common/trailRibbon';
import { inkDroplet } from './doomPhantomFx';
import { lightGlow } from './hellGhost';

type Ctx = CanvasRenderingContext2D;
interface StunLane {
	readonly vertical: boolean;
	readonly before: number;
	readonly after: number;
}

export const SPLIT_BURST_LIFE = 1.35;
export const BITE_LIFE = 0.52;
export const BOSS_HIT_LIFE = 0.55;

const INK = '#110206';
const TAU = Math.PI * 2;
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const easeOutCubic = (value: number): number => 1 - (1 - clamp01(value)) ** 3;
const easeInCubic = (value: number): number => clamp01(value) ** 3;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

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

function drawInkSpark(
	ctx: Ctx,
	x: number,
	y: number,
	angle: number,
	length: number,
	width: number,
	color: string,
	alpha: number
): void {
	inkDroplet(ctx, x, y, angle, length, width, color, INK, alpha);
}

export function drawStunFloor(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	t: number,
	fracLeft: number,
	enterP: number,
	clip: Path2D,
	lane?: StunLane
): void {
	const env = Math.min(1, enterP / 0.15) * Math.min(1, fracLeft / 0.16);
	if (env <= 0.01) return;

	ctx.save();
	ctx.clip(clip);

	if (lane) {
		ctx.save();
		ctx.translate(x, y);
		if (lane.vertical) ctx.rotate(Math.PI / 2);
		const pulse = 0.84 + 0.16 * Math.sin(t * 9.5);
		const laneLen = tile * 2.55;
		const lg = ctx.createLinearGradient(-laneLen, 0, laneLen, 0);
		lg.addColorStop(0, 'rgba(255,156,42,0)');
		lg.addColorStop(0.24, `rgba(255,176,56,${0.28 * env})`);
		lg.addColorStop(0.5, `rgba(255,228,118,${0.54 * env * pulse})`);
		lg.addColorStop(0.76, `rgba(255,176,56,${0.28 * env})`);
		lg.addColorStop(1, 'rgba(255,156,42,0)');
		const before = Math.min(laneLen, lane.before * tile);
		const after = Math.min(laneLen, lane.after * tile);
		ctx.beginPath();
		ctx.rect(-before, -tile * 0.44, before + after, tile * 0.88);
		ctx.clip();
		ctx.fillStyle = lg;
		ctx.fillRect(-laneLen, -tile * 0.44, laneLen * 2, tile * 0.88);
		ctx.globalCompositeOperation = 'lighter';
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		for (const side of [-1, 1]) {
			for (let k = 0; k < 2; k++) {
				const phase = (t * 1.45 + k * 0.5) % 1;
				const cx = side * lerp(tile * 2.15, tile * 0.56, phase);
				ctx.strokeStyle = `rgba(255,236,154,${Math.sin(phase * Math.PI) * 0.72 * env})`;
				ctx.lineWidth = Math.max(1.5, tile * 0.044);
				ctx.beginPath();
				ctx.moveTo(cx + side * tile * 0.15, -tile * 0.22);
				ctx.lineTo(cx - side * tile * 0.06, 0);
				ctx.lineTo(cx + side * tile * 0.15, tile * 0.22);
				ctx.stroke();
			}
		}
		ctx.restore();
	}

	// 2. Diegetic Golden Vulnerability Timer Ring right under boss (strictly inside +-44% tile!)
	const ringR = tile * 0.43;
	// Dark ink recessed track
	ctx.strokeStyle = `rgba(17,2,6,${(0.88 * env).toFixed(3)})`;
	ctx.lineWidth = Math.max(2.8, tile * 0.105);
	ctx.beginPath();
	ctx.arc(x, y, ringR, 0, TAU);
	ctx.stroke();

	// Empty dimmed track
	ctx.strokeStyle = `rgba(92,52,24,${(0.45 * env).toFixed(3)})`;
	ctx.lineWidth = Math.max(1.4, tile * 0.048);
	ctx.stroke();

	// Active golden countdown arc (drains smoothly clockwise; flashes warm amber under 25%)
	if (fracLeft > 0.01) {
		const urgent = fracLeft < 0.28 ? 0.62 + 0.38 * Math.sin(t * 24) : 1;
		ctx.strokeStyle =
			fracLeft < 0.28
				? `rgba(255,148,54,${(0.95 * env * urgent).toFixed(3)})`
				: `rgba(255,222,96,${(0.95 * env).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.8, tile * 0.056);
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.arc(x, y, ringR, -Math.PI / 2, -Math.PI / 2 + TAU * fracLeft);
		ctx.stroke();

		// White-gold hot tip dot on timer head
		const tipA = -Math.PI / 2 + TAU * fracLeft;
		const tx = x + Math.cos(tipA) * ringR,
			ty = y + Math.sin(tipA) * ringR;
		lightGlow(ctx, tx, ty, tile * 0.18, '255,244,180', 0.85 * env);
	}

	// Initial stun impact shockwave ring
	if (enterP < 0.38) {
		const su = enterP / 0.38,
			se = 1 - su;
		ctx.strokeStyle = `rgba(255,242,174,${(0.88 * se).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.5, tile * 0.08 * se);
		ctx.beginPath();
		ctx.arc(x, y, tile * (0.28 + 1.15 * easeOutCubic(su)), 0, TAU);
		ctx.stroke();
	}

	ctx.restore();

	// Soft golden glow allowed to gently illuminate adjacent corridor walls
	lightGlow(ctx, x, y, tile * 1.55, '255,198,74', 0.34 * env);
}

export function drawStunOverlay(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	t: number,
	fracLeft: number,
	clip: Path2D
) {
	const env = Math.min(1, fracLeft / 0.16);
	if (env <= 0.01) return;

	// Tight orbiting dizzy halo strictly INSIDE [-46%, +46%] of tile — NEVER climbs onto top wall!
	ctx.save();
	ctx.clip(clip);
	ctx.translate(x, y);
	ctx.scale(tile / 100, tile / 100);
	ctx.beginPath();
	ctx.rect(-47, -47, 94, 94);
	ctx.clip();
	ctx.globalAlpha = env;

	// Subtle golden orbit track right around the boss's brow (y = -28, ry = 8 -> max top = -36!)
	ctx.strokeStyle = 'rgba(255,226,126,0.42)';
	ctx.lineWidth = 2.0;
	ctx.beginPath();
	ctx.ellipse(0, -28, 32, 8.5, 0, 0, TAU);
	ctx.stroke();

	// 3 crisp ink-outlined mini bone-skulls + golden 4-point dizzy stars strictly inside [-44..44]
	for (let i = 0; i < 3; i++) {
		const a = t * 4.2 + (i * TAU) / 3;
		const depth = Math.sin(a); // -1 back, +1 front
		const sx = Math.cos(a) * 32;
		const sy = -28 + depth * 8.5;
		const sc = 0.78 + 0.28 * ((depth + 1) * 0.5);

		// Little 4-point golden star trailing behind each skull
		{
			const sa = a - 0.55;
			const stx = Math.cos(sa) * 31,
				sty = -28 + Math.sin(sa) * 8;
			const sr = 5.4 * sc * 1;
			ctx.save();
			ctx.translate(stx, sty);
			ctx.rotate(t * 5 + i);
			ctx.beginPath();
			for (let k = 0; k < 8; k++) {
				const ka = (k * Math.PI) / 4,
					kr = k % 2 === 0 ? sr : sr * 0.36;
				if (k === 0) ctx.moveTo(Math.cos(ka) * kr, Math.sin(ka) * kr);
				else ctx.lineTo(Math.cos(ka) * kr, Math.sin(ka) * kr);
			}
			ctx.closePath();
			ctx.fillStyle = '#fff3a8';
			ctx.fill();
			ctx.strokeStyle = INK;
			ctx.lineWidth = 1.8;
			ctx.stroke();
			ctx.restore();
		}

		// Graphic mini skull
		ctx.save();
		ctx.translate(sx, sy);
		ctx.scale(sc, sc);
		const skP = (g: Ctx) => {
			g.beginPath();
			g.arc(0, -1, 7.6, 0, TAU);
			g.roundRect(-4.6, 4, 9.2, 4.8, 2);
		};
		skP(ctx);
		ctx.fillStyle = '#f8ebd0';
		ctx.fill();
		strokeInk(ctx, skP, INK, 2.8);
		ctx.fillStyle = '#24050a';
		ctx.beginPath();
		ctx.arc(-2.8, -1.2, 2.1, 0, TAU);
		ctx.arc(2.8, -1.2, 2.1, 0, TAU);
		ctx.fill();
		ctx.restore();
	}
	ctx.restore();
}

export function drawSplitOmen(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	t: number,
	p: number,
	clip: Path2D
): void {
	const climax = p > 0.72 ? 0.7 + 0.3 * Math.sin(t * 52) : 1;

	ctx.save();
	ctx.clip(clip);

	// 1. Fracturing dark pressure caldera expanding under the boss
	const rad = tile * (0.28 + 0.45 * easeOutCubic(p));
	ctx.fillStyle = `rgba(14,2,6,${(0.55 + 0.35 * p).toFixed(3)})`;
	ctx.beginPath();
	ctx.ellipse(x, y + tile * 0.06, rad, rad * 0.68, 0, 0, TAU);
	ctx.fill();

	// 2. Jagged molten-gold fault lines cracking outward across the corridor floor
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * TAU + hash2(i, 3.1) * 0.28;
		const len = tile * (0.35 + 0.85 * easeOutCubic(p)) * (0.75 + 0.25 * hash2(i, 7.7));
		const mx = x + Math.cos(a + 0.16) * len * 0.52,
			my = y + Math.sin(a + 0.16) * len * 0.52;
		const ex = x + Math.cos(a) * len,
			ey = y + Math.sin(a) * len;
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(2, tile * (0.07 + 0.03 * p));
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(mx, my);
		ctx.lineTo(ex, ey);
		ctx.stroke();
		ctx.strokeStyle = `rgba(255,${Math.round(108 + 128 * p)},${Math.round(36 + 88 * p)},${Math.min(1, (0.7 + 0.3 * p) * climax).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.1, tile * (0.028 + 0.024 * p));
		ctx.stroke();
	}

	// 3. Imploding compression ring pulling energy inward before detonation
	const compR = tile * lerp(1.65, 0.24, easeInCubic(p));
	ctx.strokeStyle = `rgba(255,228,128,${Math.min(1, 0.35 + 0.65 * p).toFixed(3)})`;
	ctx.lineWidth = Math.max(1.4, tile * (0.03 + 0.05 * p));
	ctx.beginPath();
	ctx.arc(x, y, compR, 0, TAU);
	ctx.stroke();

	// 4. Pressurized crimson droplets & gold sparks rising around boss
	{
		for (let i = 0; i < 10; i++) {
			const ph = (t * 2.1 + hash2(i, 6.2)) % 1;
			const a = hash2(i, 1.9) * TAU;
			const d = tile * (0.18 + 0.45 * (1 - ph));
			const sx = x + Math.cos(a) * d,
				sy = y + Math.sin(a) * d * 0.65 - ph * tile * 0.25;
			drawInkSpark(
				ctx,
				sx,
				sy,
				Math.atan2(y - sy, x - sx),
				tile * 0.11 * p,
				tile * 0.038,
				i % 2 === 0 ? '#ffe88c' : '#ff5a32',
				Math.sin(ph * Math.PI)
			);
		}
	}
	ctx.restore();

	lightGlow(ctx, x, y, tile * (0.9 + 0.9 * p), '255,112,38', 0.42 * p * climax);
}

export function drawSplitBurst(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	layer: 'floor' | 'air',
	clip?: Path2D
): void {
	if (age < 0 || age > SPLIT_BURST_LIFE) return;

	ctx.save();
	if (clip) ctx.clip(clip);

	// 1. Charred crater & glowing blood-ichor residue settling under the Heart-Core
	const residueEnv = smoothstep(0, 0.12, age) * (1 - smoothstep(0.65, 1.35, age));
	if (layer === 'floor' && residueEnv > 0.01) {
		const cr = tile * (0.62 + 0.22 * easeOutCubic(Math.min(1, age / 0.35)));
		ctx.fillStyle = `rgba(14,2,6,${(0.75 * residueEnv).toFixed(3)})`;
		ctx.beginPath();
		ctx.ellipse(x, y + tile * 0.06, cr, cr * 0.66, 0, 0, TAU);
		ctx.fill();
		ctx.strokeStyle = `rgba(255,92,38,${(0.62 * residueEnv).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.036);
		ctx.stroke();
	}

	if (layer === 'floor') {
		ctx.restore();
		return;
	}

	// 2. Dual graphic shockwave rings (bold ink-backed golden ring + inner crimson heat wave)
	const rU = clamp01(age / 0.44);
	if (rU < 1) {
		const env = 1 - rU;
		const rad = tile * (0.25 + 2.35 * easeOutCubic(rU));
		ctx.strokeStyle = `rgba(17,2,6,${(0.85 * env).toFixed(3)})`;
		ctx.lineWidth = Math.max(2.6, tile * 0.14 * env);
		ctx.beginPath();
		ctx.arc(x, y, rad, 0, TAU);
		ctx.stroke();

		ctx.strokeStyle = `rgba(255,222,126,${Math.min(1, 0.96 * env).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.4, tile * 0.072 * env);
		ctx.stroke();

		const innerR = tile * (0.18 + 1.55 * easeOutCubic(rU));
		ctx.strokeStyle = `rgba(255,96,42,${(0.85 * env).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.055 * env);
		ctx.beginPath();
		ctx.arc(x, y, innerR, 0, TAU);
		ctx.stroke();
	}

	// 3. Tumbling ink-outlined basalt & crimson shell fragments + blazing teardrop sparks
	{
		for (let i = 0; i < 16; i++) {
			const life = 0.55 + hash2(i, 4.1) * 0.45;
			if (age > life) continue;
			const u = age / life,
				env = 1 - u;
			const a = (i / 16) * TAU + (hash2(i, 8.3) - 0.5) * 0.25;
			const dist = tile * (0.28 + (1.1 + hash2(i, 2.7) * 1.0) * easeOutCubic(u));
			const sx = x + Math.cos(a) * dist;
			const sy = y + Math.sin(a) * dist * 0.72 - tile * 0.32 * (u - 0.85 * u * u);

			if (i % 2 === 0) {
				// Jagged shell/basalt polygon chunk with specular edge
				const sz = tile * (0.095 + hash2(i, 5.1) * 0.05) * (1 - u * 0.35);
				ctx.save();
				ctx.translate(sx, sy);
				ctx.rotate(a + u * 6.5);
				ctx.globalAlpha = Math.min(1, env * 1.6);
				ctx.beginPath();
				ctx.moveTo(sz, -sz * 0.2);
				ctx.lineTo(sz * 0.25, sz * 0.75);
				ctx.lineTo(-sz * 0.85, sz * 0.35);
				ctx.lineTo(-sz * 0.55, -sz * 0.65);
				ctx.closePath();
				ctx.fillStyle = i % 4 === 0 ? '#d8342a' : '#4a262c';
				ctx.fill();
				ctx.strokeStyle = INK;
				ctx.lineWidth = Math.max(1.2, tile * 0.028);
				ctx.stroke();
				ctx.fillStyle = 'rgba(255,222,168,0.65)';
				ctx.beginPath();
				ctx.arc(-sz * 0.2, -sz * 0.2, sz * 0.22, 0, TAU);
				ctx.fill();
				ctx.restore();
			} else {
				drawInkSpark(ctx, sx, sy, a, tile * 0.18 * env, tile * 0.052 * env, '#fff0a8', env);
			}
		}
	}

	// 4. Smoke plumes (cached glow disc — super fast)
	const smokeDisc = glowTexture(0x3a2a2e);
	for (let i = 0; i < 6; i++) {
		const life = 0.95 + hash2(i, 1.3) * 0.35;
		if (age > life) continue;
		const u = age / life,
			a = (i / 6) * TAU + 0.4;
		const d = tile * (0.15 + 0.65 * easeOutCubic(u));
		const sr = tile * (0.22 + 0.32 * u),
			sa = Math.sin(u * Math.PI) * 0.45;
		ctx.globalAlpha = sa;
		ctx.drawImage(
			smokeDisc,
			x + Math.cos(a) * d - sr,
			y + Math.sin(a) * d * 0.65 - sr,
			sr * 2,
			sr * 2
		);
	}
	ctx.globalAlpha = 1;
	ctx.restore();

	// Soft detonation flash bloom allowed to kiss adjacent walls
	const fU = clamp01(age / 0.32);
	if (fU < 1) {
		const fe = (1 - fU) * (1 - fU);
		lightGlow(ctx, x, y, tile * (2.6 * (0.6 + 0.5 * fU)), '255,156,56', 0.78 * fe);
		lightGlow(ctx, x, y, tile * 1.45, '255,250,218', 0.92 * fe);
	}
}

export function drawBite(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	heading: number,
	clip?: Path2D
): void {
	if (age < 0 || age > BITE_LIFE) return;
	const snap = easeOutCubic(clamp01(age / 0.11)); // jaws slam shut fast!
	const fade = 1 - smoothstep(0.16, 0.5, age);
	if (fade <= 0.01) return;

	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, y);
	ctx.rotate(heading);
	ctx.globalAlpha = fade;

	// 1. Graphic crimson-gold impact flash + crisp 4-point star
	if (age < 0.22) {
		const fu = 1 - age / 0.22;
		lightGlow(ctx, 0, 0, tile * (0.95 + 0.5 * age * 4), '255,74,48', 0.78 * fu);
		lightGlow(ctx, 0, 0, tile * 0.55, '255,244,210', 0.88 * fu);
	}

	// 2. Dual Serrated Fang-Jaw Crunch (upper + lower curved white bone fangs snapping shut!)
	const jawGap = tile * lerp(0.46, 0.04, snap);
	const jawW = tile * 0.42;
	for (const side of [-1, 1]) {
		const jy = side * jawGap;
		ctx.save();
		ctx.translate(0, jy);

		// Dark red gum/bite crescent arc
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(2.6, tile * 0.11);
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(-jawW, -side * tile * 0.08);
		ctx.quadraticCurveTo(0, side * tile * 0.22, jawW, -side * tile * 0.08);
		ctx.stroke();

		ctx.strokeStyle = '#ff4438';
		ctx.lineWidth = Math.max(1.4, tile * 0.052);
		ctx.stroke();

		// 4 crisp bone-white fangs per jaw pointing inward
		const fangXs = [-0.66, -0.22, 0.22, 0.66];
		for (let f = 0; f < fangXs.length; f++) {
			const fx = fangXs[f] * jawW;
			const fLen = tile * (f === 0 || f === 3 ? 0.22 : 0.16);
			const fW = tile * 0.068;
			const fyBase = side * tile * 0.05 * (1 - Math.abs(fangXs[f]));
			ctx.beginPath();
			ctx.moveTo(fx - fW, fyBase);
			ctx.lineTo(fx, fyBase - side * fLen);
			ctx.lineTo(fx + fW, fyBase);
			ctx.closePath();
			ctx.fillStyle = '#fff9ee';
			ctx.fill();
			ctx.strokeStyle = INK;
			ctx.lineWidth = Math.max(1.2, tile * 0.032);
			ctx.stroke();
		}
		ctx.restore();
	}

	// 3. Graphic diagonal crimson slash ribbons across the bite
	const slashU = clamp01(age / 0.34);
	const slashEnv = 1 - slashU;
	if (slashEnv > 0.02) {
		for (let i = -1; i <= 1; i++) {
			const ang = -0.68 + i * 0.16;
			const off = i * tile * 0.11;
			const sl = tile * (0.48 + 0.38 * easeOutCubic(slashU));
			ctx.save();
			ctx.translate(off * 0.5, off * 0.5);
			ctx.rotate(ang);
			ctx.beginPath();
			ctx.moveTo(-sl, 0);
			ctx.quadraticCurveTo(0, -tile * 0.06 * slashEnv, sl, 0);
			ctx.quadraticCurveTo(0, tile * 0.02 * slashEnv, -sl, 0);
			ctx.closePath();
			ctx.fillStyle = i === 0 ? '#fff2d8' : '#ff5438';
			ctx.fill();
			ctx.strokeStyle = INK;
			ctx.lineWidth = Math.max(1, tile * 0.024);
			ctx.stroke();
			ctx.restore();
		}
	}

	// 4. Flying crimson-amber ink sparks bursting sideways from the crunch
	{
		const su = clamp01(age / 0.45);
		for (let i = 0; i < 10; i++) {
			const a = (i / 10) * TAU + hash2(i, 2.3) * 0.3;
			const d = tile * (0.14 + 0.65 * easeOutCubic(su));
			drawInkSpark(
				ctx,
				Math.cos(a) * d,
				Math.sin(a) * d,
				a,
				tile * 0.14 * (1 - su),
				tile * 0.044 * (1 - su),
				i % 2 === 0 ? '#fff4c8' : '#ff5638',
				1 - su
			);
		}
	}
	ctx.restore();
}

export function drawBossHit(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	strength: number,
	clip?: Path2D
): void {
	if (age < 0 || age > BOSS_HIT_LIFE) return;
	const u = clamp01(age / 0.48),
		env = 1 - u;

	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, y);
	ctx.globalAlpha *= strength;

	// 1. Crisp 4-point graphic comic hit-star + shock ring on impact frame
	if (age < 0.2) {
		const fu = age / 0.2,
			fe = 1 - fu;
		lightGlow(ctx, 0, 0, tile * (1.25 + 0.4 * fu), '255,220,130', 0.85 * fe);
		ctx.save();
		ctx.rotate(-0.22 + fu * 0.4);
		const rBig = tile * (0.42 + 0.28 * easeOutCubic(fu)),
			rIn = rBig * 0.26;
		ctx.beginPath();
		for (let i = 0; i < 8; i++) {
			const a = (i * Math.PI) / 4,
				r = i % 2 === 0 ? rBig : rIn;
			if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
			else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
		}
		ctx.closePath();
		ctx.fillStyle = '#fff9e0';
		ctx.fill();
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(1.5, tile * 0.042);
		ctx.stroke();
		ctx.restore();
	}

	// 2. Sharp impact shock ring
	if (age < 0.3) {
		const ru = age / 0.3,
			re = 1 - ru;
		ctx.strokeStyle = `rgba(255,204,108,${(0.9 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.4, tile * 0.065 * re);
		ctx.beginPath();
		ctx.arc(0, 0, tile * (0.22 + 0.72 * easeOutCubic(ru)), 0, TAU);
		ctx.stroke();
	}

	// 3. Tumbling obsidian/bone armor splinters & molten blood droplets flying away from hit
	{
		for (let i = 0; i < 12; i++) {
			const a = -0.95 + (i / 11) * 1.9 + (hash2(i, 5.1) - 0.5) * 0.35; // fan out rightward away from hero
			const spd = 0.55 + hash2(i, 9.2) * 0.75;
			const sx = Math.cos(a) * tile * spd * easeOutCubic(u);
			const sy = Math.sin(a) * tile * spd * easeOutCubic(u) + tile * 0.35 * u * u;
			if (i % 3 === 0) {
				// Jagged bone/armor chip
				const sz = tile * 0.085 * (1 - u * 0.3);
				ctx.save();
				ctx.translate(sx, sy);
				ctx.rotate(a + u * 8);
				ctx.globalAlpha = env;
				ctx.beginPath();
				ctx.moveTo(sz, 0);
				ctx.lineTo(-sz * 0.4, sz * 0.65);
				ctx.lineTo(-sz * 0.8, -sz * 0.5);
				ctx.closePath();
				ctx.fillStyle = i % 6 === 0 ? '#f4e2c2' : '#d82824';
				ctx.fill();
				ctx.strokeStyle = INK;
				ctx.lineWidth = Math.max(1, tile * 0.026);
				ctx.stroke();
				ctx.restore();
			} else {
				drawInkSpark(
					ctx,
					sx,
					sy,
					a,
					tile * 0.15 * env,
					tile * 0.044 * env,
					i % 2 === 0 ? '#ffe48a' : '#ff4c2e',
					env
				);
			}
		}
	}
	ctx.restore();
}

function drawObsidianHornDebris(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	rot: number,
	scale: number
) {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(rot);
	ctx.scale(scale, scale);
	const hp = (g: Ctx) => {
		g.beginPath();
		g.moveTo(-tile * 0.16, tile * 0.07);
		g.quadraticCurveTo(-tile * 0.03, -tile * 0.12, tile * 0.21, -tile * 0.14);
		g.quadraticCurveTo(tile * 0.06, -0.01 * tile, tile * 0.01, tile * 0.09);
		g.closePath();
	};
	hp(ctx);
	ctx.fillStyle = '#241c2c';
	ctx.fill();
	ctx.save();
	hp(ctx);
	ctx.clip();
	ctx.strokeStyle = 'rgba(255,168,68,0.88)';
	ctx.lineWidth = Math.max(1.2, tile * 0.032);
	ctx.beginPath();
	ctx.moveTo(-tile * 0.14, tile * 0.04);
	ctx.quadraticCurveTo(-tile * 0.01, -tile * 0.1, tile * 0.19, -tile * 0.12);
	ctx.stroke();
	ctx.restore();
	strokeInk(ctx, hp, INK, Math.max(1.5, tile * 0.038));
	ctx.restore();
}

function drawMaskShardDebris(ctx: Ctx, x: number, y: number, tile: number, rot: number) {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(rot);
	const sp = (g: Ctx) => {
		g.beginPath();
		g.moveTo(-tile * 0.12, -tile * 0.06);
		g.lineTo(tile * 0.1, -tile * 0.08);
		g.lineTo(tile * 0.14, tile * 0.04);
		g.lineTo(0, tile * 0.08);
		g.lineTo(-tile * 0.11, tile * 0.05);
		g.closePath();
	};
	sp(ctx);
	ctx.fillStyle = '#e8d2ae';
	ctx.fill();
	ctx.fillStyle = '#fff9ec';
	ctx.beginPath();
	ctx.ellipse(-tile * 0.02, -tile * 0.03, tile * 0.06, tile * 0.025, -0.2, 0, TAU);
	ctx.fill();
	strokeInk(ctx, sp, INK, Math.max(1.3, tile * 0.032));
	ctx.restore();
}

export function drawBossDeath(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	p: number,
	t: number,
	clip: Path2D,
	drawBody: (x: number, y: number, strength: number) => void
): void {
	// 1. AFTERMATH POOL — "Омут крови" quality viscous blood-ichor pool STRICTLY CLIPPED to walkable corridor!
	const poolP = clamp01((p - 0.39) / 0.24);
	if (poolP > 0.01) {
		const open = easeOutCubic(poolP);
		ctx.save();
		ctx.clip(clip);

		const pts: [number, number][] = [];
		const N = 32;
		for (let i = 0; i < N; i++) {
			const a = (i / N) * TAU;
			const lobe =
				1 +
				0.12 * Math.sin(a * 2 + 1.1) +
				0.08 * Math.sin(a * 3 + 2.4) +
				0.04 * Math.sin(a * 5 + t * 1.4);
			pts.push([Math.cos(a) * tile * 0.88 * open * lobe, Math.sin(a) * tile * 0.44 * open * lobe]);
		}
		const tracePool = (sc: number) => {
			ctx.beginPath();
			pts.forEach((pt, i) => {
				const px = x + pt[0] * sc,
					py = y + tile * 0.06 + pt[1] * sc;
				if (i === 0) ctx.moveTo(px, py);
				else ctx.lineTo(px, py);
			});
			ctx.closePath();
		};

		// Dark wet stain + bold ink border + crimson lip + deep glossy core
		tracePool(1.12);
		ctx.fillStyle = 'rgba(18,2,6,0.58)';
		ctx.fill();
		tracePool(1.06);
		ctx.fillStyle = '#12030a';
		ctx.fill();
		tracePool(1.0);
		ctx.fillStyle = '#5c0c14';
		ctx.fill();
		tracePool(0.92);
		const pg = ctx.createRadialGradient(
			x - tile * 0.12,
			y - tile * 0.04,
			tile * 0.04,
			x,
			y + tile * 0.06,
			tile * 0.85
		);
		pg.addColorStop(0, '#140105');
		pg.addColorStop(0.55, '#34050c');
		pg.addColorStop(1, '#680e18');
		ctx.fillStyle = pg;
		ctx.fill();

		// Cooling ember heart glow inside the pool
		const heartHeat = Math.max(0.25, 1 - (p - 0.42) * 1.15);
		lightGlow(ctx, x, y + tile * 0.06, tile * 0.56 * open, '255,108,38', 0.55 * heartHeat);

		// Wet glossy meniscus specular arcs (signature Омут крови finish!)
		ctx.lineCap = 'round';
		ctx.strokeStyle = 'rgba(255,222,212,0.42)';
		ctx.lineWidth = Math.max(1.2, tile * 0.032);
		ctx.beginPath();
		ctx.ellipse(
			x - tile * 0.22 * open,
			y - tile * 0.04 * open,
			tile * 0.34 * open,
			tile * 0.12 * open,
			-0.18,
			3.4,
			4.65
		);
		ctx.stroke();
		ctx.strokeStyle = 'rgba(255,222,212,0.24)';
		ctx.lineWidth = Math.max(1, tile * 0.022);
		ctx.beginPath();
		ctx.ellipse(
			x + tile * 0.24 * open,
			y + tile * 0.14 * open,
			tile * 0.22 * open,
			tile * 0.08 * open,
			-0.15,
			0.2,
			1.45
		);
		ctx.stroke();

		// Slow simmering lava bubbles popping in the death pool
		for (let i = 0; i < 6; i++) {
			const bp = (t * (1.1 + hash2(i, 3.1) * 0.8) + hash2(i, 7.2)) % 1;
			const bx = x + (hash2(i, 2.2) - 0.5) * tile * 1.15 * open;
			const by = y + tile * 0.06 + (hash2(i, 5.5) - 0.5) * tile * 0.55 * open;
			if (bp < 0.74) {
				const br = tile * (0.024 + 0.036 * easeOutCubic(bp / 0.74));
				ctx.fillStyle = INK;
				ctx.beginPath();
				ctx.arc(bx, by, br * 1.25, 0, TAU);
				ctx.fill();
				ctx.fillStyle = i % 2 === 0 ? '#ff6a28' : '#b81426';
				ctx.beginPath();
				ctx.arc(bx, by, br, 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#fff4e0';
				ctx.beginPath();
				ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.3, 0, TAU);
				ctx.fill();
			} else {
				const rp = (bp - 0.74) / 0.26;
				ctx.strokeStyle = `rgba(255,180,110,${((1 - rp) * 0.65).toFixed(3)})`;
				ctx.lineWidth = Math.max(0.8, tile * 0.018);
				ctx.beginPath();
				ctx.arc(bx, by, tile * (0.045 + rp * 0.055), 0, TAU);
				ctx.stroke();
			}
		}

		// Cracked bone-mask shard settling inside the pool
		if (p > 0.56) {
			const mu = clamp01((p - 0.56) / 0.18);
			drawMaskShardDebris(
				ctx,
				x - tile * 0.08,
				y + tile * (0.12 - 0.24 * (1 - easeOutCubic(mu))),
				tile,
				-0.35 + (1 - mu) * 2.4
			);
		}
		ctx.restore();
	}

	// 2. PHASE 1: OVERLOAD & FRACTURING RAYS (p < 0.40)
	if (p < 0.4) {
		const s = p / 0.4;
		// Fracturing ground pressure under boss
		drawSplitOmen(ctx, x, y, tile, t, s, clip);

		// Blazing incandescent light rays tearing out of boss's cracks
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		for (let i = 0; i < 10; i++) {
			const a = (i / 10) * TAU + t * 0.55 + hash2(i, 4.1) * 0.2;
			const len = tile * (0.45 + 1.95 * easeInCubic(s)) * (0.75 + 0.35 * hash2(i, 9.1));
			const w = tile * (0.035 + 0.085 * s);
			const g = ctx.createLinearGradient(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
			g.addColorStop(0, `rgba(255,250,218,${Math.min(1, 0.45 + 0.55 * s).toFixed(3)})`);
			g.addColorStop(0.55, `rgba(255,134,44,${(0.45 * s).toFixed(3)})`);
			g.addColorStop(1, 'rgba(255,60,18,0)');
			ctx.fillStyle = g;
			ctx.beginPath();
			ctx.moveTo(x + Math.cos(a + Math.PI / 2) * w, y + Math.sin(a + Math.PI / 2) * w);
			ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
			ctx.lineTo(x + Math.cos(a - Math.PI / 2) * w, y + Math.sin(a - Math.PI / 2) * w);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();

		// Boss trembling violently & flashing white-hot (kept inside wall-safe bounds!)
		const jx = Math.sin(t * 78) * tile * 0.045 * s;
		const jy = Math.cos(t * 64) * tile * 0.025 * s;
		ctx.save();
		ctx.clip(clip);
		drawBody(x + jx, y + jy, s);
		ctx.restore();
		lightGlow(ctx, x, y, tile * (0.75 + 1.15 * s), '255,232,168', 0.35 + 0.65 * s);
		return;
	}

	// 3. PHASE 2: CATASTROPHIC DETONATION (0.40 .. 0.72)
	const c = clamp01((p - 0.4) / 0.32),
		env = 1 - c;
	if (c < 1) {
		lightGlow(ctx, x, y, tile * (2.6 + 1.1 * c), '255,148,48', 0.82 * env);
		lightGlow(ctx, x, y, tile * (1.7 + 0.5 * c), '255,252,226', 0.96 * env * env);

		ctx.save();
		ctx.clip(clip);

		// Bold ink-rimmed shockwave rings
		const r1 = tile * (0.35 + 2.85 * easeOutCubic(c));
		ctx.strokeStyle = `rgba(17,2,6,${(0.9 * env).toFixed(3)})`;
		ctx.lineWidth = Math.max(2.6, tile * 0.15 * env);
		ctx.beginPath();
		ctx.arc(x, y, r1, 0, TAU);
		ctx.stroke();
		ctx.strokeStyle = `rgba(255,236,168,${Math.min(1, 0.96 * env).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.4, tile * 0.08 * env);
		ctx.stroke();

		const r2 = tile * (0.25 + 1.85 * easeOutCubic(c));
		ctx.strokeStyle = `rgba(255,92,38,${(0.88 * env).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.06 * env);
		ctx.beginPath();
		ctx.arc(x, y, r2, 0, TAU);
		ctx.stroke();

		// Graphic flying magma ribbons, bone mask splinters & molten drops
		{
			for (let i = 0; i < 18; i++) {
				const a = (i / 18) * TAU + hash2(i, 3.1) * 0.2;
				const d = tile * (0.35 + (1.2 + hash2(i, 7.7) * 1.1) * easeOutCubic(c));
				const sx = x + Math.cos(a) * d,
					sy = y + Math.sin(a) * d * 0.68 - tile * 0.25 * (c - 0.9 * c * c);
				drawInkSpark(
					ctx,
					sx,
					sy,
					a,
					tile * 0.2 * env,
					tile * 0.056 * env,
					i % 3 === 0 ? '#fff6c4' : i % 2 === 0 ? '#ff6428' : '#cc1828',
					env
				);
			}
		}
		ctx.restore();
	}

	// 4. TUMBLING OBSIDIAN HORNS planting dramatically into the corridor floor!
	ctx.save();
	ctx.clip(clip);
	for (const side of [-1, 1]) {
		const hu = clamp01((p - 0.4) / 0.34);
		const hx = x + side * tile * (0.14 + 0.44 * easeOutCubic(hu));
		const arc = Math.sin(hu * Math.PI) * tile * 0.38; // kept cleanly within corridor height!
		const hy = y + tile * 0.08 - arc;
		const rot =
			side > 0 ? lerp(-6.2, 0.38, easeOutCubic(hu)) : lerp(6.2, Math.PI - 0.38, easeOutCubic(hu));
		drawObsidianHornDebris(ctx, hx, hy, tile, rot, 1.12);

		// Small dust/ember puff right when each horn lands
		const landAge = (p - 0.72) / 0.14;
		if (landAge > 0 && landAge < 1) {
			const le = 1 - landAge;
			ctx.strokeStyle = `rgba(255,186,104,${(0.7 * le).toFixed(3)})`;
			ctx.lineWidth = Math.max(1, tile * 0.03 * le);
			ctx.beginPath();
			ctx.ellipse(
				hx,
				y + tile * 0.12,
				tile * (0.08 + 0.22 * landAge),
				tile * (0.04 + 0.1 * landAge),
				0,
				0,
				TAU
			);
			ctx.stroke();
		}
	}

	// 5. Rising aftermath embers & soft smoke wisps from the death pool
	if (p > 0.55) {
		const smokeDisc = glowTexture(0xd8c6c2);
		for (let i = 0; i < 6; i++) {
			const ph = (t * 0.85 + hash2(i, 6.1)) % 1;
			const sx = x + (hash2(i, 2.9) - 0.5) * tile * 0.95;
			const sy = y + tile * 0.08 - ph * tile * 0.38;
			const sr = tile * (0.1 + 0.14 * ph);
			ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.22;
			ctx.drawImage(smokeDisc, sx - sr, sy - sr, sr * 2, sr * 2);
			ctx.globalAlpha = 1;
			if (i % 2 === 0) {
				drawInkSpark(
					ctx,
					sx,
					sy,
					-Math.PI / 2,
					tile * 0.085 * (1 - ph * 0.4),
					tile * 0.028,
					'#ffd87a',
					Math.sin(ph * Math.PI) * 0.85
				);
			}
		}
	}
	ctx.restore();
}
