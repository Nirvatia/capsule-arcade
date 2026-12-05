import { BFG_TRACER_VISIBLE, type DoomBfgTracer } from '../../logic/doom/DoomWeaponService';
import { smoothstep } from '../common/trailRibbon';
import type { GridLayout } from '../maze/GridView';
import { inkDroplet } from './doomPhantomFx';
import { lightGlow } from './hellGhost';

type Ctx = CanvasRenderingContext2D;
const INK = '#110206';
const BFG_INK = '#071d0c';
const TAU = Math.PI * 2;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOutCubic = (v: number): number => 1 - (1 - clamp01(v)) ** 3;

export const MAW_FIRE_LIFE = 0.24;
export const MAW_GLANCE_LIFE = 0.52;
export const MAW_FULL_LIFE = 0.76;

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
	inkDroplet(ctx, x, y, angle, length, width, color, BFG_INK, alpha);
}

function drawBfgLightning(
	ctx: Ctx,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	jitter: number,
	segs: number,
	lw: number,
	alpha: number,
	seed: number,
	colMid = '#46ff80'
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
		const j = (hash2(i * 19.3 + seed, seed * 4.1) - 0.5) * 2 * jitter * Math.sin(f * Math.PI);
		pts.push([lerp(x0, x1, f) + nx * j, lerp(y0, y1, f) + ny * j]);
	}
	pts.push([x1, y1]);
	ctx.save();
	ctx.globalAlpha *= alpha;
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	ctx.beginPath();
	pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
	ctx.strokeStyle = BFG_INK;
	ctx.lineWidth = lw * 2.35;
	ctx.stroke();
	ctx.strokeStyle = colMid;
	ctx.lineWidth = lw * 1.3;
	ctx.stroke();
	ctx.strokeStyle = '#f2fff5';
	ctx.lineWidth = lw * 0.55;
	ctx.stroke();
	ctx.restore();
}

function drawBoilingBfgSphere(
	ctx: Ctx,
	x: number,
	y: number,
	rad: number,
	tile: number,
	t: number,
	intensity: number
) {
	ctx.save();
	ctx.translate(x, y);

	// 1. Short, lively emerald plasma flare prominences licking tightly off the sphere
	const flareCount = 6;
	for (let i = 0; i < flareCount; i++) {
		const a = t * (i % 2 === 0 ? 5.2 : -4.1) + (i / flareCount) * TAU;
		const pulse = 0.65 + 0.35 * Math.sin(t * 19 + i * 2.1);
		const fLen = rad * (1.28 + 0.26 * pulse);
		const fSpread = 0.3;
		ctx.save();
		ctx.beginPath();
		ctx.moveTo(Math.cos(a - fSpread) * rad * 0.85, Math.sin(a - fSpread) * rad * 0.85);
		ctx.quadraticCurveTo(
			Math.cos(a + 0.14) * fLen * 1.05,
			Math.sin(a + 0.14) * fLen * 1.05,
			Math.cos(a + fSpread) * rad * 0.85,
			Math.sin(a + fSpread) * rad * 0.85
		);
		ctx.closePath();
		ctx.fillStyle = i % 2 === 0 ? '#54ff88' : '#20d85c';
		ctx.fill();
		ctx.strokeStyle = BFG_INK;
		ctx.lineWidth = Math.max(1.1, tile * 0.028);
		ctx.stroke();
		ctx.restore();
	}

	// 2. Main compact sphere with churning internal plasma eddies clipped inside
	const orbP = (g: Ctx) => {
		g.beginPath();
		g.arc(0, 0, rad, 0, TAU);
	};
	const og = ctx.createRadialGradient(-rad * 0.15, -rad * 0.15, rad * 0.08, 0, 0, rad);
	og.addColorStop(0, '#ffffff');
	og.addColorStop(0.45, '#a8ffbc');
	og.addColorStop(0.8, '#22e85e');
	og.addColorStop(1, '#086426');
	orbP(ctx);
	ctx.fillStyle = og;
	ctx.fill();

	ctx.save();
	orbP(ctx);
	ctx.clip();
	// Swirling internal dark-emerald & neon-lime plasma convection bands
	ctx.rotate(t * 6.5);
	for (let k = 0; k < 3; k++) {
		const a = k * (TAU / 3);
		ctx.fillStyle = 'rgba(6,84,32,0.52)';
		ctx.beginPath();
		ctx.ellipse(
			Math.cos(a) * rad * 0.46,
			Math.sin(a) * rad * 0.46,
			rad * 0.44,
			rad * 0.22,
			a + 0.65,
			0,
			TAU
		);
		ctx.fill();
		ctx.fillStyle = 'rgba(182,255,198,0.68)';
		ctx.beginPath();
		ctx.ellipse(
			Math.cos(a + 0.9) * rad * 0.34,
			Math.sin(a + 0.9) * rad * 0.34,
			rad * 0.3,
			rad * 0.14,
			a + 1.4,
			0,
			TAU
		);
		ctx.fill();
	}
	// Bright inner ionized rim
	ctx.strokeStyle = 'rgba(218,255,226,0.88)';
	ctx.lineWidth = Math.max(1.2, rad * 0.16);
	ctx.beginPath();
	ctx.arc(0, 0, rad * 0.86, 0, TAU);
	ctx.stroke();
	ctx.restore();

	// Bold dark-emerald ink silhouette
	strokeInk(ctx, orbP, BFG_INK, Math.max(1.6, tile * 0.044));

	// 3. Blazing star-like incandescent white-hot heart
	ctx.save();
	ctx.rotate(-t * 8.2);
	const cr1 = rad * (0.58 + 0.08 * Math.sin(t * 34)),
		cr2 = rad * 0.3;
	ctx.beginPath();
	for (let i = 0; i < 8; i++) {
		const a = (i * Math.PI) / 4,
			rr = i % 2 === 0 ? cr1 : cr2;
		if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
		else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
	}
	ctx.closePath();
	ctx.fillStyle = '#ffffff';
	ctx.fill();
	ctx.restore();

	// 4. Crisp high-contrast electric arcs dancing right across & tightly around the sphere
	{
		const snap = Math.floor(t * 28);
		for (let i = 0; i < 4; i++) {
			const a0 = t * (i % 2 === 0 ? 7.5 : -6.2) + i * (TAU / 4);
			const a1 = a0 + 1.05 + hash2(snap, i * 3.1) * 0.45;
			const r0 = rad * 0.65;
			const r1 = rad * (1.28 + 0.22 * hash2(snap + 7, i));
			drawBfgLightning(
				ctx,
				Math.cos(a0) * r0,
				Math.sin(a0) * r0,
				Math.cos(a1) * r1,
				Math.sin(a1) * r1,
				rad * 0.38,
				4,
				Math.max(1.0, tile * 0.028),
				0.94 * intensity,
				i * 19 + snap,
				i % 2 === 0 ? '#8cffaa' : '#3cff78'
			);
		}
	}
	ctx.restore();
}

export function drawMawCharge(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	t: number,
	p: number,
	heading: number,
	clip?: Path2D
): void {
	if (p <= 0.01) return;
	const mx = x + Math.cos(heading) * tile * 0.44;
	const hy = y + Math.sin(heading) * tile * 0.44;
	const climax = p > 0.72 ? 0.8 + 0.2 * Math.sin(t * 58) : 1;
	const rad = tile * (0.065 + 0.145 * easeOutCubic(p)) * (1 + Math.sin(t * 44) * 0.055);

	lightGlow(ctx, mx, hy, tile * (0.42 + 0.48 * p), '64,255,112', 0.78 * p * climax);
	lightGlow(ctx, mx, hy, tile * (0.2 + 0.22 * p), '236,255,240', 0.94 * p);

	ctx.save();
	if (clip) ctx.clip(clip);

	// Tight crackling plasma arcs & ionized sparks pulling straight into the charging core
	{
		const snap = Math.floor(t * 26);
		for (let i = 0; i < 5; i++) {
			const ph = 1 - ((t * 3.6 + i * 0.2) % 1);
			const a = i * (TAU / 5) + t * 2.4 + hash2(i, 4.2);
			const d = rad + ph * tile * 0.3;
			drawInkSpark(
				ctx,
				mx + Math.cos(a) * d,
				hy + Math.sin(a) * d,
				a + Math.PI,
				tile * (0.09 * ph * p),
				tile * 0.028,
				'#ccffd8',
				ph * p
			);
		}
		for (let i = 0; i < 3; i++) {
			const a = t * 5.2 + i * (TAU / 3) + (hash2(snap, i) - 0.5) * 0.7;
			const d = tile * (0.34 - 0.08 * p);
			drawBfgLightning(
				ctx,
				mx + Math.cos(a) * d,
				hy + Math.sin(a) * d,
				mx,
				hy,
				tile * 0.065,
				4,
				Math.max(0.95, tile * 0.026 * p),
				p * 0.94,
				i * 11 + snap,
				'#7aff9e'
			);
		}
	}

	drawBoilingBfgSphere(ctx, mx, hy, rad, tile, t, p);
	ctx.restore();
}

export function drawMawFire(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	heading: number,
	clip?: Path2D
): void {
	const dur = MAW_FIRE_LIFE;
	if (age < 0 || age > dur) return;
	const u = age / dur,
		env = 1 - u;
	const mx = x + Math.cos(heading) * tile * 0.44;
	const hy = y + Math.sin(heading) * tile * 0.44;

	lightGlow(ctx, mx, hy, tile * (0.72 + 0.3 * env), '72,255,118', 0.88 * env);
	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(mx, hy);
	ctx.rotate(heading);

	// Tight vertical recoil flash-ring right off the barrel
	const rx = tile * (0.04 + 0.12 * easeOutCubic(u));
	const ry = tile * (0.14 + 0.22 * easeOutCubic(u));
	ctx.strokeStyle = BFG_INK;
	ctx.lineWidth = Math.max(2.0, tile * 0.075 * env);
	ctx.beginPath();
	ctx.ellipse(tile * 0.08 * u, 0, rx, ry, 0, 0, TAU);
	ctx.stroke();
	ctx.strokeStyle = `rgba(210,255,222,${(0.95 * env).toFixed(3)})`;
	ctx.lineWidth = Math.max(1.1, tile * 0.036 * env);
	ctx.stroke();

	{
		for (let i = 0; i < 6; i++) {
			const a = (hash2(i, 4.7) - 0.5) * 1.1;
			const d = tile * (0.14 + 0.56 * easeOutCubic(u));
			drawInkSpark(
				ctx,
				Math.cos(a) * d,
				Math.sin(a) * d,
				a,
				tile * 0.12 * env,
				tile * 0.034,
				i % 2 === 0 ? '#ecfff0' : '#46ff80',
				env
			);
		}
	}
	ctx.restore();
}

function drawBfgCorridorRay(
	ctx: Ctx,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	tile: number,
	t: number,
	env: number,
	widthMul: number,
	seed: number
) {
	if (env <= 0.015) return;
	const dx = x1 - x0,
		dy = y1 - y0,
		len = Math.hypot(dx, dy);
	if (len < 4) return;
	const ang = Math.atan2(dy, dx);
	const pulse = 0.88 + 0.12 * Math.sin(t * 58 + seed);
	const halfW = tile * 0.23 * widthMul * (0.65 + 0.35 * env);

	ctx.save();
	ctx.translate(x0, y0);
	ctx.rotate(ang);

	// 1. Dark-green ink silhouette backing along full corridor beam
	ctx.fillStyle = `rgba(7,29,12,${(0.86 * env).toFixed(3)})`;
	ctx.fillRect(0, -(halfW + tile * 0.042), len, (halfW + tile * 0.042) * 2);

	// 2. Intense emerald BFG plasma beam body
	const bg = ctx.createLinearGradient(0, -halfW, 0, halfW);
	bg.addColorStop(0, `rgba(18,176,68,${(0.75 * env).toFixed(3)})`);
	bg.addColorStop(0.28, `rgba(68,255,120,${(0.95 * env).toFixed(3)})`);
	bg.addColorStop(0.5, `rgba(242,255,246,${(0.98 * env * pulse).toFixed(3)})`);
	bg.addColorStop(0.72, `rgba(68,255,120,${(0.95 * env).toFixed(3)})`);
	bg.addColorStop(1, `rgba(18,176,68,${(0.75 * env).toFixed(3)})`);
	ctx.fillStyle = bg;
	ctx.fillRect(0, -halfW, len, halfW * 2);

	// 3. Blazing incandescent core spine
	ctx.save();
	ctx.globalCompositeOperation = 'lighter';
	const coreH = Math.max(2, halfW * 0.56 * pulse);
	ctx.fillStyle = `rgba(244,255,248,${(0.96 * env).toFixed(3)})`;
	ctx.fillRect(0, -coreH, len, coreH * 2);

	// Traveling high-velocity energy pulses racing down the corridor beam
	const waveStep = tile * 2.4;
	const waveOff = (t * tile * 18) % waveStep;
	for (let wx = waveOff; wx < len; wx += waveStep) {
		ctx.strokeStyle = `rgba(218,255,228,${(0.85 * env).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.045 * env);
		ctx.beginPath();
		ctx.moveTo(wx - tile * 0.16, -halfW * 0.92);
		ctx.lineTo(wx + tile * 0.1, 0);
		ctx.lineTo(wx - tile * 0.16, halfW * 0.92);
		ctx.stroke();
	}
	ctx.restore();

	// 4. Twin high-voltage BFG lightning arcs crackling along the entire corridor!
	{
		const segs = Math.max(6, Math.min(26, Math.round(len / (tile * 0.65))));
		const snap = Math.floor(t * 28) + seed * 17;
		drawBfgLightning(
			ctx,
			0,
			0,
			len,
			0,
			halfW * 1.15,
			segs,
			Math.max(1.1, tile * 0.036 * env),
			env * 0.95,
			snap,
			'#86ffa8'
		);
		drawBfgLightning(
			ctx,
			0,
			0,
			len,
			0,
			halfW * 0.85,
			segs,
			Math.max(0.9, tile * 0.024 * env),
			env * 0.78,
			snap + 9,
			'#d6ffe0'
		);
	}
	ctx.restore();

	// 5. Wall impact flare & ricochet sparks where beam hits far end of corridor!
	lightGlow(ctx, x1, y1, tile * 0.78 * widthMul, '82,255,126', 0.85 * env);
	{
		for (let i = 0; i < 4; i++) {
			const a = ang + Math.PI + (hash2(i + seed, Math.floor(t * 18)) - 0.5) * 1.5;
			const d = tile * (0.12 + 0.36 * (1 - env * 0.5));
			drawInkSpark(
				ctx,
				x1 + Math.cos(a) * d,
				y1 + Math.sin(a) * d,
				a,
				tile * 0.12 * env,
				tile * 0.035,
				'#e6ffec',
				env
			);
		}
	}
}

/** Paint the existing damage rays, at their real origin and against the actual corridor ends. */
export function drawMawTracers(
	ctx: Ctx,
	tracers: readonly DoomBfgTracer[],
	layout: GridLayout,
	time: number,
	clip?: Path2D
): void {
	if (!tracers.length) return;
	const tile = layout.tileSize;
	ctx.save();
	if (clip) ctx.clip(clip);
	const paintedCenters = new Set<string>();
	for (const tracer of tracers) {
		const progress = clamp01(1 - tracer.timer / BFG_TRACER_VISIBLE);
		const energy = (1 - progress) ** 0.78;
		const reach = easeOutCubic(Math.min(1, (progress + 0.035) / 0.16));
		const width = tracer.impact === 'full' ? 1 : 0.58;
		const cellX = Math.floor(tracer.x);
		const cellY = Math.floor(tracer.y);
		const x = layout.offsetX + tracer.x * tile;
		const y = layout.offsetY + tracer.y * tile;
		const endX =
			tracer.dx === 0
				? x
				: layout.offsetX + (cellX + (tracer.dx > 0 ? tracer.length : 1 - tracer.length)) * tile;
		const endY =
			tracer.dy === 0
				? y
				: layout.offsetY + (cellY + (tracer.dy > 0 ? tracer.length : 1 - tracer.length)) * tile;
		drawBfgCorridorRay(
			ctx,
			x,
			y,
			lerp(x, endX, reach),
			lerp(y, endY, reach),
			tile,
			time,
			energy,
			width,
			tracer.dx * 4 + tracer.dy * 2
		);
		const key = `${tracer.x},${tracer.y}`;
		if (!paintedCenters.has(key)) {
			paintedCenters.add(key);
			lightGlow(ctx, x, y, tile * 0.95 * width, '118,255,148', 0.95 * energy);
			ctx.fillStyle = `rgba(242,255,246,${energy})`;
			ctx.beginPath();
			ctx.arc(x, y, tile * 0.28 * width * (0.7 + 0.3 * energy), 0, TAU);
			ctx.fill();
		}
	}
	ctx.restore();
}

export function drawMawOrb(
	ctx: Ctx,
	x: number,
	screenY: number,
	tile: number,
	t: number,
	heading: number,
	distance: number,
	targetReach: number | null,
	clip?: Path2D
): void {
	const rad = tile * 0.23 * (1 + Math.sin(t * 42) * 0.045);
	const curX = 0;
	const y = 0;
	const muzzleX = tile * 0.44 - distance;
	lightGlow(ctx, x, screenY, tile * 0.92, '62,255,108', 0.86);
	lightGlow(ctx, x, screenY, tile * 0.44, '236,255,240', 0.98);
	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, screenY);
	ctx.rotate(heading);
	if (targetReach !== null && targetReach < tile * 2.4 && targetReach > tile * 0.45) {
		const snap = Math.floor(t * 28);
		const reach = smoothstep(tile * 2.4, tile * 1.4, targetReach);
		drawBfgLightning(
			ctx,
			rad,
			y,
			targetReach - tile * 0.22,
			y,
			tile * 0.13,
			6,
			Math.max(1.3, tile * 0.038),
			0.95 * reach,
			snap + 31,
			'#78ff9e'
		);
		drawBfgLightning(
			ctx,
			rad * 0.8,
			y,
			targetReach - tile * 0.22,
			y + tile * 0.08,
			tile * 0.09,
			5,
			Math.max(0.9, tile * 0.022),
			0.76 * reach,
			snap + 47,
			'#d8ffe2'
		);
	}

	// 2. Dynamic Ionized Plasma Wake: glowing plasma beads & ink sparks shedding off the orb (no lightning tail!)
	const wakeLen = Math.min(curX - muzzleX, tile * 2.15);
	if (wakeLen > 6) {
		// Swirling ionized plasma beads & crisp ink-outlined sparks shedding off the orb
		for (let i = 0; i < 11; i++) {
			const ph = (t * 4.2 + hash2(i, 6.2)) % 1;
			const ex = curX - rad * 0.8 - ph * wakeLen;
			if (ex < muzzleX) continue;
			const side = i % 2 === 0 ? 1 : -1;
			const ey = y + Math.sin(ph * 11 + i * 2.1) * tile * 0.17 * side;
			const ea = (1 - ph) * 0.94;
			if (i % 3 === 0) {
				const br = tile * (0.052 - 0.032 * ph);
				lightGlow(ctx, ex, ey, br * 3.0, '72,255,124', 0.6 * ea);
				ctx.fillStyle = '#52ff86';
				ctx.strokeStyle = BFG_INK;
				ctx.lineWidth = Math.max(1, tile * 0.024);
				ctx.beginPath();
				ctx.arc(ex, ey, br, 0, TAU);
				ctx.fill();
				ctx.stroke();
				ctx.fillStyle = '#ffffff';
				ctx.beginPath();
				ctx.arc(ex, ey, br * 0.45, 0, TAU);
				ctx.fill();
			} else {
				drawInkSpark(
					ctx,
					ex,
					ey,
					Math.PI + side * 0.18,
					tile * 0.115 * (1 - ph * 0.45),
					tile * 0.034,
					i % 2 === 0 ? '#eefff2' : '#46ff80',
					ea
				);
			}
		}
	}

	drawBoilingBfgSphere(ctx, curX, y, rad, tile, t, 1);
	ctx.restore();
}

export function drawMawGlance(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	heading: number,
	clip?: Path2D
): void {
	const dur = MAW_GLANCE_LIFE;
	if (age < 0 || age > dur) return;
	const u = age / dur,
		env = 1 - u;

	lightGlow(ctx, x, y, tile * (1.1 + 0.45 * u), '118,255,112', 0.82 * env);
	lightGlow(ctx, x, y, tile * 0.62, '255,232,126', 0.9 * env * env);

	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, y);
	ctx.rotate(heading);

	if (age < 0.3) {
		const ru = age / 0.3,
			re = 1 - ru;
		const rad = tile * (0.24 + 0.72 * easeOutCubic(ru));
		ctx.strokeStyle = BFG_INK;
		ctx.lineWidth = Math.max(2.4, tile * 0.115 * re);
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.arc(tile * 0.1, 0, rad, Math.PI * 0.55, Math.PI * 1.45);
		ctx.stroke();
		ctx.strokeStyle = `rgba(164,255,146,${(0.95 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.3, tile * 0.058 * re);
		ctx.stroke();
	}

	{
		for (let i = 0; i < 10; i++) {
			const a = Math.PI + (hash2(i, 4.1) - 0.5) * 1.9;
			const d = tile * (0.14 + (0.52 + hash2(i, 7.9) * 0.42) * easeOutCubic(u));
			drawInkSpark(
				ctx,
				Math.cos(a) * d,
				Math.sin(a) * d * 0.8 + tile * 0.2 * u * u,
				a,
				tile * 0.14 * env,
				tile * 0.04 * env,
				i % 2 === 0 ? '#e8ffdc' : '#ffba38',
				env
			);
		}
	}
	ctx.restore();
}

export function drawMawFull(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	clip?: Path2D
): void {
	const dur = MAW_FULL_LIFE;
	if (age < 0 || age > dur) return;
	const u = age / dur,
		env = 1 - u;

	if (age < 0.34) {
		const fu = age / 0.34,
			fe = (1 - fu) * (1 - fu);
		lightGlow(ctx, x, y, tile * (2.2 + 0.8 * fu), '68,255,116', 0.94 * fe);
		lightGlow(ctx, x, y, tile * 1.35, '238,255,242', 1.0 * fe);
	}

	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, y);

	// Crisp ink-backed shockwave rings (no muddy floor puddle!)
	if (age < 0.5) {
		const ru = age / 0.5,
			re = 1 - ru;
		const r1 = tile * (0.26 + 2.05 * easeOutCubic(ru));
		ctx.strokeStyle = `rgba(7,29,12,${(0.9 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(2.6, tile * 0.14 * re);
		ctx.beginPath();
		ctx.arc(0, 0, r1, 0, TAU);
		ctx.stroke();
		ctx.strokeStyle = `rgba(82,255,124,${(0.96 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.4, tile * 0.078 * re);
		ctx.stroke();
		ctx.strokeStyle = `rgba(244,255,246,${(0.95 * re * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(0.9, tile * 0.032 * re);
		ctx.stroke();

		const r2 = tile * (0.18 + 1.25 * easeOutCubic(ru));
		ctx.strokeStyle = `rgba(255,226,102,${(0.86 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.1, tile * 0.048 * re);
		ctx.beginPath();
		ctx.arc(0, 0, r2, 0, TAU);
		ctx.stroke();
	}

	// Flying boss armor/bone chunks + radiant emerald plasma sparks
	{
		for (let i = 0; i < 16; i++) {
			const a = (i / 16) * TAU + hash2(i, 3.7) * 0.24;
			const d = tile * (0.22 + (0.85 + hash2(i, 8.9) * 0.85) * easeOutCubic(u));
			const px = Math.cos(a) * d,
				py = Math.sin(a) * d * 0.74 + tile * 0.28 * u * u;
			if (i % 3 === 0) {
				const sz = tile * 0.09 * (1 - u * 0.3);
				ctx.save();
				ctx.translate(px, py);
				ctx.rotate(a + u * 9);
				ctx.globalAlpha = env;
				ctx.beginPath();
				ctx.moveTo(sz, 0);
				ctx.lineTo(-sz * 0.45, sz * 0.65);
				ctx.lineTo(-sz * 0.8, -sz * 0.5);
				ctx.closePath();
				ctx.fillStyle = i % 6 === 0 ? '#f2e0be' : '#df2a24';
				ctx.fill();
				ctx.strokeStyle = INK;
				ctx.lineWidth = Math.max(1.1, tile * 0.028);
				ctx.stroke();
				ctx.restore();
			} else {
				drawInkSpark(
					ctx,
					px,
					py,
					a,
					tile * 0.16 * env,
					tile * 0.046 * env,
					i % 2 === 0 ? '#ecfff0' : '#46ff80',
					env
				);
			}
		}
	}
	ctx.restore();
}
