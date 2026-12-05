import { glowTexture } from '../common/textures';
import { inkDroplet } from './doomPhantomFx';
import { lightGlow } from './hellGhost';

type Ctx = CanvasRenderingContext2D;
const INK = '#110206';
const PLASMA_INK = '#081828';
const TAU = Math.PI * 2;
const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
const clamp01 = (v: number): number => clamp(v, 0, 1);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOutCubic = (v: number): number => 1 - (1 - clamp01(v)) ** 3;

export const STING_MUZZLE_LIFE = 0.16;
export const STING_BOSS_HIT_LIFE = 0.42;
export const STING_WALL_HIT_LIFE = 0.72;
export const STING_IMP_HIT_LIFE = 0.62;

function hash2(x: number, y = 0): number {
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
	inkDroplet(ctx, x, y, angle, length, width, color, PLASMA_INK, alpha);
}

function drawPlasmaArc(
	ctx: Ctx,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	jitter: number,
	segs: number,
	lw: number,
	colCore: string,
	alpha: number,
	seed: number
) {
	if (alpha <= 0.02) return;
	const dx = x1 - x0,
		dy = y1 - y0,
		len = Math.hypot(dx, dy) || 1;
	const nx = -dy / len,
		ny = dx / len;
	const pts = [[x0, y0]];
	for (let i = 1; i < segs; i++) {
		const f = i / segs;
		const j = (hash2(i * 17.3 + seed, seed * 3.7) - 0.5) * 2 * jitter * Math.sin(f * Math.PI);
		pts.push([lerp(x0, x1, f) + nx * j, lerp(y0, y1, f) + ny * j]);
	}
	pts.push([x1, y1]);
	ctx.save();
	ctx.globalAlpha *= alpha;
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	ctx.beginPath();
	pts.forEach(([px, py], i) => {
		if (i === 0) ctx.moveTo(px, py);
		else ctx.lineTo(px, py);
	});
	ctx.strokeStyle = PLASMA_INK;
	ctx.lineWidth = lw * 2.2;
	ctx.stroke();
	ctx.strokeStyle = '#38d6ff';
	ctx.lineWidth = lw * 1.25;
	ctx.stroke();
	ctx.strokeStyle = colCore;
	ctx.lineWidth = lw * 0.58;
	ctx.stroke();
	ctx.restore();
}

export function drawStingMuzzle(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	shotIdx: number,
	heading: number,
	clip?: Path2D
): void {
	const dur = STING_MUZZLE_LIFE;
	if (age < 0 || age > dur) return;
	const u = age / dur,
		env = 1 - u;
	const mx = x + Math.cos(heading) * tile * 0.46;
	const my = y + Math.sin(heading) * tile * 0.46;

	lightGlow(ctx, mx, my, tile * (0.58 + 0.32 * env), '74,234,255', 0.88 * env);
	lightGlow(ctx, mx, my, tile * 0.28, '240,254,255', 0.96 * env * env);

	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(mx, my);
	ctx.rotate(heading);

	// Vertical recoil pressure ring popping off barrel mouth
	const rx = tile * (0.04 + 0.1 * easeOutCubic(u));
	const ry = tile * (0.14 + 0.24 * easeOutCubic(u));
	ctx.strokeStyle = PLASMA_INK;
	ctx.lineWidth = Math.max(2, tile * 0.075 * env);
	ctx.beginPath();
	ctx.ellipse(tile * 0.04 * u, 0, rx, ry, 0, 0, TAU);
	ctx.stroke();
	ctx.strokeStyle = `rgba(178,252,255,${(0.95 * env).toFixed(3)})`;
	ctx.lineWidth = Math.max(1.1, tile * 0.036 * env);
	ctx.stroke();

	// 3-prong graphic star flash (forward lance + 2 angled vents)
	const len = tile * (0.48 + 0.16 * env);
	const sp = (g: Ctx) => {
		g.beginPath();
		g.moveTo(-tile * 0.06, 0);
		g.lineTo(tile * 0.1, -tile * 0.26 * env);
		g.lineTo(tile * 0.14, -tile * 0.07 * env);
		g.lineTo(len, 0);
		g.lineTo(tile * 0.14, tile * 0.07 * env);
		g.lineTo(tile * 0.1, tile * 0.26 * env);
		g.closePath();
	};
	sp(ctx);
	ctx.fillStyle = '#68f0ff';
	ctx.fill();
	strokeInk(ctx, sp, PLASMA_INK, Math.max(1.3, tile * 0.036));

	// Hot white inner spear
	ctx.beginPath();
	ctx.moveTo(0, 0);
	ctx.lineTo(tile * 0.08, -tile * 0.04 * env);
	ctx.lineTo(len * 0.72, 0);
	ctx.lineTo(tile * 0.08, tile * 0.04 * env);
	ctx.closePath();
	ctx.fillStyle = '#ffffff';
	ctx.fill();

	// 4 sharp plasma ejecta sparks
	{
		for (let i = 0; i < 4; i++) {
			const a = (i < 2 ? -1 : 1) * (0.38 + (i % 2) * 0.42);
			const d = tile * (0.14 + 0.42 * easeOutCubic(u));
			drawInkSpark(
				ctx,
				Math.cos(a) * d,
				Math.sin(a) * d,
				a,
				tile * 0.11 * env,
				tile * 0.032,
				'#d8feff',
				env
			);
		}
	}
	ctx.restore();
}

export function drawStingNeedle(
	ctx: Ctx,
	x: number,
	screenY: number,
	tile: number,
	time: number,
	shotIdx: number,
	heading: number,
	distance: number,
	clip?: Path2D
): void {
	const muzzleX = tile * 0.46 - distance;
	const trailLen = Math.min(Math.max(0, -muzzleX), tile * 1.45);
	const curX = 0;
	const y = 0;
	const t = time;
	lightGlow(ctx, x, screenY, tile * 0.66, '64,228,255', 0.72);
	lightGlow(
		ctx,
		x + Math.cos(heading) * tile * 0.05,
		screenY + Math.sin(heading) * tile * 0.05,
		tile * 0.3,
		'240,254,255',
		0.92
	);
	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, screenY);
	ctx.rotate(heading);
	// 1. Tapered plasma wake ribbon behind bolt
	if (trailLen > 4) {
		const w0 = tile * 0.115;
		const traceWake = (pad: number) => {
			ctx.beginPath();
			ctx.moveTo(curX, y - w0 - pad);
			ctx.quadraticCurveTo(curX - trailLen * 0.45, y - w0 * 0.48 - pad * 0.5, curX - trailLen, y);
			ctx.quadraticCurveTo(curX - trailLen * 0.45, y + w0 * 0.48 + pad * 0.5, curX, y + w0 + pad);
			ctx.closePath();
		};
		traceWake(tile * 0.024);
		ctx.fillStyle = 'rgba(8,24,40,0.88)';
		ctx.fill();
		const wg = ctx.createLinearGradient(curX, y, curX - trailLen, y);
		wg.addColorStop(0, '#a6fbff');
		wg.addColorStop(0.35, '#26ceff');
		wg.addColorStop(1, 'rgba(12,110,200,0)');
		traceWake(0);
		ctx.fillStyle = wg;
		ctx.fill();

		// White incandescent spine
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		ctx.strokeStyle = 'rgba(240,254,255,0.92)';
		ctx.lineWidth = Math.max(1.2, tile * 0.042);
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(curX, y);
		ctx.lineTo(curX - trailLen * 0.72, y);
		ctx.stroke();

		// 2 tiny oscillating containment rings shed along the plasma wake
		for (let r = 1; r <= 2; r++) {
			const f = r * 0.34;
			const rx = curX - trailLen * f;
			if (rx < muzzleX) continue;
			const radY = tile * (0.145 - f * 0.05);
			ctx.strokeStyle = `rgba(164,252,255,${(0.85 - f * 0.5).toFixed(3)})`;
			ctx.lineWidth = Math.max(1.0, tile * 0.028);
			ctx.beginPath();
			ctx.ellipse(rx, y, tile * 0.04, radY, 0, 0, TAU);
			ctx.stroke();
		}
		ctx.restore();

		// Micro electric crackle hugging the wake
		{
			drawPlasmaArc(
				ctx,
				curX - tile * 0.05,
				y,
				curX - trailLen * 0.78,
				y,
				tile * 0.095,
				5,
				Math.max(1.0, tile * 0.026),
				'#ffffff',
				0.85,
				Math.floor(t * 28) + shotIdx * 9
			);
		}
	}

	// 2. Razor-Sharp Plasma Lance Head with Bold Ink Silhouette
	ctx.translate(curX, y);
	const hl = tile * 0.28,
		hw = tile * 0.135;
	const headP = (g: Ctx) => {
		g.beginPath();
		g.moveTo(hl, 0);
		g.quadraticCurveTo(hl * 0.18, -hw, -hl * 0.55, -hw * 0.72);
		g.lineTo(-hl * 0.22, 0);
		g.lineTo(-hl * 0.55, hw * 0.72);
		g.quadraticCurveTo(hl * 0.18, hw, hl, 0);
		g.closePath();
	};
	const hg = ctx.createLinearGradient(-hl * 0.5, 0, hl, 0);
	hg.addColorStop(0, '#0e96dc');
	hg.addColorStop(0.55, '#68f2ff');
	hg.addColorStop(1, '#ffffff');
	headP(ctx);
	ctx.fillStyle = hg;
	ctx.fill();
	strokeInk(ctx, headP, PLASMA_INK, Math.max(1.5, tile * 0.042));

	// Pure white hot needle center
	ctx.beginPath();
	ctx.moveTo(hl * 0.78, 0);
	ctx.quadraticCurveTo(0, -hw * 0.42, -hl * 0.18, 0);
	ctx.quadraticCurveTo(0, hw * 0.42, hl * 0.78, 0);
	ctx.closePath();
	ctx.fillStyle = '#ffffff';
	ctx.fill();
	ctx.restore();
}

export function drawStingBossHit(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	shotIdx: number,
	heading: number,
	clip?: Path2D
): void {
	const dur = STING_BOSS_HIT_LIFE;
	if (age < 0 || age > dur) return;
	const u = age / dur,
		env = 1 - u;

	lightGlow(ctx, x, y, tile * (0.95 + 0.45 * u), '68,232,255', 0.85 * env);
	lightGlow(ctx, x, y, tile * 0.48, '244,254,255', 0.96 * env * env);

	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, y);
	ctx.rotate(heading);

	// 1. Ink-rimmed cyan shockwave ring
	if (age < 0.26) {
		const ru = age / 0.26,
			re = 1 - ru;
		const rad = tile * (0.14 + 0.58 * easeOutCubic(ru));
		ctx.strokeStyle = `rgba(8,24,40,${(0.88 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(2.2, tile * 0.095 * re);
		ctx.beginPath();
		ctx.arc(0, 0, rad, 0, TAU);
		ctx.stroke();
		ctx.strokeStyle = `rgba(154,252,255,${(0.95 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.046 * re);
		ctx.stroke();
	}

	// 2. Sharp 4-point electric starburst on impact
	if (age < 0.18) {
		const su = age / 0.18,
			se = 1 - su;
		const r1 = tile * (0.28 + 0.22 * easeOutCubic(su)),
			r2 = r1 * 0.28;
		ctx.save();
		ctx.rotate(0.35 + shotIdx * 0.6);
		ctx.globalAlpha = se;
		const sp = (g: Ctx) => {
			g.beginPath();
			for (let i = 0; i < 8; i++) {
				const a = (i * Math.PI) / 4,
					r = i % 2 === 0 ? r1 : r2;
				if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
				else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
			}
			g.closePath();
		};
		sp(ctx);
		ctx.fillStyle = '#ffffff';
		ctx.fill();
		strokeInk(ctx, sp, PLASMA_INK, Math.max(1.2, tile * 0.032));
		ctx.restore();
	}

	// 3. Sizzling plasma arcs crawling across the boss's crimson hide!
	{
		for (let k = 0; k < 2; k++) {
			const a0 = -0.9 + k * 1.6 + shotIdx * 0.5;
			const a1 = a0 + 1.15;
			const r = tile * (0.26 + 0.14 * u);
			drawPlasmaArc(
				ctx,
				Math.cos(a0) * r,
				Math.sin(a0) * r,
				Math.cos(a1) * r,
				Math.sin(a1) * r,
				tile * 0.11,
				5,
				Math.max(1.0, tile * 0.03 * env),
				'#ffffff',
				env,
				shotIdx * 13 + k * 5 + Math.floor(age * 24)
			);
		}
	}

	// 4. Back-splashing cyan plasma droplets + crimson boss hide splinters
	{
		for (let i = 0; i < 9; i++) {
			const a = Math.PI + (i - 4) * 0.34 + (hash2(i + shotIdx * 7, 3.1) - 0.5) * 0.22;
			const d = tile * (0.14 + (0.42 + hash2(i, 7.2) * 0.36) * easeOutCubic(u));
			const px = Math.cos(a) * d,
				py = Math.sin(a) * d * 0.8 + tile * 0.2 * u * u;
			if (i % 3 === 0) {
				const sz = tile * 0.068 * (1 - u * 0.3);
				ctx.save();
				ctx.translate(px, py);
				ctx.rotate(a + u * 7);
				ctx.globalAlpha = env;
				ctx.beginPath();
				ctx.moveTo(sz, 0);
				ctx.lineTo(-sz * 0.5, sz * 0.6);
				ctx.lineTo(-sz * 0.7, -sz * 0.5);
				ctx.closePath();
				ctx.fillStyle = '#e02822';
				ctx.fill();
				ctx.strokeStyle = INK;
				ctx.lineWidth = Math.max(1, tile * 0.024);
				ctx.stroke();
				ctx.restore();
			} else {
				drawInkSpark(
					ctx,
					px,
					py,
					a,
					tile * 0.13 * env,
					tile * 0.038 * env,
					i % 2 === 0 ? '#e6feff' : '#3ad8ff',
					env
				);
			}
		}
	}
	ctx.restore();
}

export function drawStingWallHit(
	ctx: Ctx,
	wallX: number,
	y: number,
	tile: number,
	age: number,
	shotIdx: number,
	heading: number,
	clip?: Path2D
): void {
	const dur = STING_WALL_HIT_LIFE;
	if (age < 0 || age > dur) return;
	const u = age / dur,
		env = 1 - u;

	const heat = Math.max(0, 1 - u * 1.25);

	lightGlow(
		ctx,
		wallX - Math.cos(heading) * tile * 0.04,
		y - Math.sin(heading) * tile * 0.04,
		tile * (0.72 + 0.28 * heat),
		'68,232,255',
		0.78 * heat
	);

	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(wallX, y);
	ctx.rotate(heading);

	// 1. Molten glowing plasma weld-scar clinging cleanly to the vertical metal wall face!
	const scarH = tile * 0.24 * Math.min(1, age / 0.07);
	const scarW = tile * 0.095;
	ctx.save();
	ctx.globalAlpha = Math.min(1, env * 1.45);
	const scP = (g: Ctx) => {
		g.beginPath();
		g.ellipse(-scarW * 0.25, 0, scarW, scarH, 0, 0, TAU);
	};
	scP(ctx);
	ctx.fillStyle = '#0a1824';
	ctx.fill();
	strokeInk(ctx, scP, PLASMA_INK, Math.max(1.3, tile * 0.035));
	if (heat > 0.03) {
		ctx.fillStyle = `rgba(54,224,255,${(0.95 * heat).toFixed(3)})`;
		ctx.beginPath();
		ctx.ellipse(-scarW * 0.22, 0, scarW * 0.72, scarH * 0.78, 0, 0, TAU);
		ctx.fill();
		ctx.fillStyle = `rgba(244,254,255,${(0.95 * heat * heat).toFixed(3)})`;
		ctx.beginPath();
		ctx.ellipse(-scarW * 0.18, 0, scarW * 0.36, scarH * 0.45, 0, 0, TAU);
		ctx.fill();
	}
	ctx.restore();

	// 2. Half-ring splash bouncing back into the corridor (never penetrates behind wall!)
	if (age < 0.24) {
		const ru = age / 0.24,
			re = 1 - ru;
		const rad = tile * (0.12 + 0.46 * easeOutCubic(ru));
		ctx.strokeStyle = PLASMA_INK;
		ctx.lineWidth = Math.max(2, tile * 0.08 * re);
		ctx.beginPath();
		ctx.arc(-tile * 0.02, 0, rad, Math.PI * 0.55, Math.PI * 1.45);
		ctx.stroke();
		ctx.strokeStyle = `rgba(176,252,255,${(0.95 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.1, tile * 0.038 * re);
		ctx.stroke();
	}

	// 3. Ricocheting cyan sparks spraying back into the corridor
	if (age < 0.48) {
		const su = age / 0.48,
			se = 1 - su;
		for (let i = 0; i < 8; i++) {
			const a = Math.PI + (hash2(i + shotIdx * 5, 2.3) - 0.5) * 1.55;
			const d = tile * (0.08 + (0.48 + hash2(i, 6.7) * 0.32) * easeOutCubic(su));
			const px = Math.cos(a) * d,
				py = Math.sin(a) * d + tile * 0.22 * su * su;
			drawInkSpark(
				ctx,
				px,
				clamp(py, -tile * 0.42, tile * 0.42),
				a,
				tile * 0.12 * se,
				tile * 0.034,
				i % 2 === 0 ? '#e8feff' : '#42d8ff',
				se
			);
		}
	}

	// 4. Rising hissing vapor wisps from the hot plasma weld
	const steam = glowTexture(0xcaeef8);
	for (let i = 0; i < 3; i++) {
		const su = clamp01((age - i * 0.07) / 0.55);
		if (su <= 0 || su >= 1) continue;
		const sx = -tile * (0.08 + su * 0.18 + i * 0.04);
		const sy = -tile * (0.06 + su * 0.34);
		const sr = tile * (0.09 + 0.14 * su);
		ctx.globalAlpha = Math.sin(su * Math.PI) * 0.34;
		ctx.drawImage(steam, sx - sr, sy - sr, sr * 2, sr * 2);
	}
	ctx.globalAlpha = 1;
	ctx.restore();
}

export function drawStingImpHit(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	clip?: Path2D
): void {
	const dur = STING_IMP_HIT_LIFE;
	if (age < 0 || age > dur) return;
	const u = age / dur,
		env = 1 - u;

	lightGlow(ctx, x, y, tile * (1.15 + 0.45 * u), '68,236,255', 0.92 * env);
	lightGlow(ctx, x, y, tile * 0.58, '246,254,255', 0.96 * env * env);

	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, y);

	// 1. Bold ink-rimmed electric discharge ring
	if (age < 0.34) {
		const ru = age / 0.34,
			re = 1 - ru;
		const rad = tile * (0.18 + 0.82 * easeOutCubic(ru));
		ctx.strokeStyle = `rgba(8,24,40,${(0.9 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(2.4, tile * 0.11 * re);
		ctx.beginPath();
		ctx.arc(0, 0, rad, 0, TAU);
		ctx.stroke();
		ctx.strokeStyle = `rgba(176,252,255,${(0.96 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.052 * re);
		ctx.stroke();
	}

	// 2. Crackling radial plasma arcs snapping outward as imp disintegrates
	if (age < 0.38) {
		const ae = 1 - age / 0.38;
		for (let k = 0; k < 4; k++) {
			const a = (k * Math.PI) / 2 + 0.45 + age * 2;
			const r = tile * (0.34 + 0.38 * easeOutCubic(age / 0.38));
			drawPlasmaArc(
				ctx,
				0,
				0,
				Math.cos(a) * r,
				Math.sin(a) * r,
				tile * 0.12,
				4,
				Math.max(1, tile * 0.03 * ae),
				'#ffffff',
				ae,
				k * 7 + Math.floor(age * 28)
			);
		}
	}

	// 3. Flying bone splinters, charred imp embers & cyan plasma droplets
	{
		for (let i = 0; i < 12; i++) {
			const a = (i / 12) * TAU + hash2(i, 4.7) * 0.32;
			const d = tile * (0.14 + (0.48 + hash2(i, 8.2) * 0.42) * easeOutCubic(u));
			const px = Math.cos(a) * d,
				py = Math.sin(a) * d * 0.78 + tile * 0.24 * u * u;
			if (i % 4 === 0) {
				// Imp bone horn/tooth fragment
				const sz = tile * 0.08 * (1 - u * 0.3);
				ctx.save();
				ctx.translate(px, py);
				ctx.rotate(a + u * 9);
				ctx.globalAlpha = env;
				ctx.beginPath();
				ctx.moveTo(sz, 0);
				ctx.lineTo(-sz * 0.4, sz * 0.55);
				ctx.lineTo(-sz * 0.7, -sz * 0.45);
				ctx.closePath();
				ctx.fillStyle = '#f6e8cc';
				ctx.fill();
				ctx.strokeStyle = INK;
				ctx.lineWidth = Math.max(1, tile * 0.024);
				ctx.stroke();
				ctx.restore();
			} else {
				drawInkSpark(
					ctx,
					px,
					py,
					a,
					tile * 0.14 * env,
					tile * 0.04 * env,
					i % 2 === 0 ? '#e6feff' : '#ff9848',
					env
				);
			}
		}
	}

	// 4. Upward vaporized plasma-char puff
	const puff = glowTexture(0xa8dcec);
	for (let i = 0; i < 4; i++) {
		const pu = clamp01((age - i * 0.05) / 0.52);
		if (pu <= 0 || pu >= 1) continue;
		const sx = (hash2(i, 2.7) - 0.5) * tile * 0.34;
		const sy = -tile * (0.04 + pu * 0.36);
		const sr = tile * (0.12 + 0.18 * pu);
		ctx.globalAlpha = Math.sin(pu * Math.PI) * 0.38;
		ctx.drawImage(puff, sx - sr, sy - sr, sr * 2, sr * 2);
	}
	ctx.globalAlpha = 1;
	ctx.restore();
}

// 5F. Plasma Rifle Pickup Lifecycle: Cyan Implosion -> Electric Collect -> Overheated Spent Rifle Bounce
