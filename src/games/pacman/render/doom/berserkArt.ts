import { glowTexture } from '../common/textures';
import { smoothstep } from '../common/trailRibbon';
import { inkDroplet } from './doomPhantomFx';
import { lightGlow } from './hellGhost';
import { paintSpentGauntlet } from './pickupArt';

type Ctx = CanvasRenderingContext2D;
const INK = '#110206';
const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const clamp01 = (v: number): number => clamp(v, 0, 1);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOutCubic = (v: number): number => 1 - (1 - clamp01(v)) ** 3;
const easeInCubic = (v: number): number => clamp01(v) ** 3;

export const COUNTER_IMPACT_TIME = 0.56;
export const RUSH_IMPACT_TIME = 0.44;
export const BERSERK_COLLECT_TIME = 0.62;
export const BERSERK_SPENT_TIME = 0.95;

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

export function drawCounterWindow(
	ctx: Ctx,
	x: number,
	y: number,
	bossX: number,
	bossY: number,
	tile: number,
	t: number,
	clip: Path2D
): void {
	const pulse = 0.86 + 0.14 * Math.sin(t * 14);
	const dx = bossX - x;
	const dy = bossY - y;

	// 1. Corridor-clipped converging target chevrons pointing right at the attacking boss!
	ctx.save();
	ctx.clip(clip);
	ctx.translate(x, y);
	ctx.rotate(Math.atan2(dy, dx));
	ctx.globalCompositeOperation = 'lighter';
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	const dist = Math.hypot(dx, dy);
	for (let k = 0; k < 3; k++) {
		const ph = (t * 2.4 + k / 3) % 1;
		const cx = tile * 0.45 + ph * Math.max(0, dist - tile * 0.9);
		const a = Math.sin(ph * Math.PI) * 0.72;
		ctx.strokeStyle = `rgba(255,228,112,${Math.min(1, a).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.5, tile * 0.044);
		ctx.beginPath();
		ctx.moveTo(cx - tile * 0.16, -tile * 0.22);
		ctx.lineTo(cx + tile * 0.08, 0);
		ctx.lineTo(cx - tile * 0.16, tile * 0.22);
		ctx.stroke();
	}
	ctx.restore();

	// 2. Rotating Golden Battle Crown strictly inside +-45% of hero's tile
	lightGlow(ctx, x, y, tile * 0.85, '255,204,64', 0.44 * pulse);
	ctx.save();
	ctx.clip(clip);
	ctx.translate(x, y);
	const r = tile * 0.43;

	// Ink-backed rotating segmented battle ring
	for (let i = 0; i < 4; i++) {
		const a0 = t * 3.8 + (i * Math.PI) / 2;
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(2.6, tile * 0.082);
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.arc(0, 0, r, a0, a0 + 0.92);
		ctx.stroke();
		ctx.strokeStyle = '#ffd858';
		ctx.lineWidth = Math.max(1.4, tile * 0.04);
		ctx.stroke();
		ctx.strokeStyle = '#fffce0';
		ctx.lineWidth = Math.max(0.8, tile * 0.016);
		ctx.stroke();
	}

	// 4 sharp golden counter fangs orbiting at 45°
	for (let i = 0; i < 4; i++) {
		const a = -t * 2.6 + (i * Math.PI) / 2 + Math.PI / 4;
		const fx = Math.cos(a) * r,
			fy = Math.sin(a) * r;
		ctx.save();
		ctx.translate(fx, fy);
		ctx.rotate(a);
		ctx.beginPath();
		ctx.moveTo(tile * 0.09, 0);
		ctx.lineTo(-tile * 0.03, tile * 0.045);
		ctx.lineTo(-tile * 0.03, -tile * 0.045);
		ctx.closePath();
		ctx.fillStyle = '#fff9d0';
		ctx.fill();
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(1.1, tile * 0.026);
		ctx.stroke();
		ctx.restore();
	}
	ctx.restore();
}

export function drawBerserkRush(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	t: number,
	age: number,
	distance: number,
	heading: number,
	isCounter: boolean,
	clip: Path2D
): void {
	const hx = 0;
	const hy = 0;
	const sx = -Math.max(0, distance);
	const rushProg = Math.min(1, age / 0.36);

	lightGlow(ctx, x, y, tile * 0.92, isCounter ? '255,216,74' : '255,78,38', 0.65);
	ctx.save();
	ctx.clip(clip);
	ctx.translate(x, y);
	ctx.rotate(heading);

	// The launch ring stays at the start as the vortex moves away.

	// Vertical launch sonic ring kicking off at startXTile
	if (rushProg < 0.45) {
		const lu = rushProg / 0.45,
			le = 1 - lu;
		ctx.save();
		ctx.translate(sx, hy);
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(2.6, tile * 0.11 * le);
		ctx.beginPath();
		ctx.ellipse(
			0,
			0,
			tile * (0.08 + 0.14 * lu),
			tile * (0.24 + 0.22 * easeOutCubic(lu)),
			0,
			0,
			TAU
		);
		ctx.stroke();
		ctx.strokeStyle = isCounter
			? `rgba(255,232,126,${(0.95 * le).toFixed(3)})`
			: `rgba(255,112,56,${(0.95 * le).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.4, tile * 0.055 * le);
		ctx.stroke();
		ctx.restore();
	}

	// Turbulent tapered slipstream wake stretching behind the spinning vortex
	const trailLen = Math.min(hx - sx + tile * 0.15, tile * (isCounter ? 3.4 : 2.8));
	if (trailLen > 4) {
		const segs = 14;
		const traceWake = (hScale: number, amp: number, ph: number) => {
			ctx.beginPath();
			ctx.moveTo(hx + tile * 0.08, hy - tile * 0.34 * hScale);
			for (let i = 1; i <= segs; i++) {
				const f = i / segs;
				const x = hx - f * trailLen;
				const taper = (1 - f) ** 0.72;
				const wave = Math.sin(f * 13 - t * 44 + ph) * tile * amp * taper;
				ctx.lineTo(
					x,
					clamp(hy - tile * 0.36 * hScale * taper + wave, hy - tile * 0.44, hy + tile * 0.44)
				);
			}
			ctx.lineTo(hx - trailLen, hy);
			for (let i = segs; i >= 1; i--) {
				const f = i / segs;
				const x = hx - f * trailLen;
				const taper = (1 - f) ** 0.72;
				const wave = Math.sin(f * 14 - t * 42 + ph + 2.2) * tile * amp * taper;
				ctx.lineTo(
					x,
					clamp(hy + tile * 0.36 * hScale * taper + wave, hy - tile * 0.44, hy + tile * 0.44)
				);
			}
			ctx.lineTo(hx + tile * 0.08, hy + tile * 0.34 * hScale);
			ctx.closePath();
		};

		// Outer ink silhouette
		traceWake(1.06, 0.045, 0);
		ctx.fillStyle = 'rgba(17,2,6,0.92)';
		ctx.fill();

		// Fiery blood-crimson (rush) OR blazing gold-amber (3x counter) body
		traceWake(0.92, 0.042, 0.5);
		const wg = ctx.createLinearGradient(hx, hy, hx - trailLen, hy);
		if (isCounter) {
			wg.addColorStop(0, '#fff4b0');
			wg.addColorStop(0.32, '#ffbc2e');
			wg.addColorStop(0.75, '#e85218');
			wg.addColorStop(1, 'rgba(130,18,12,0)');
		} else {
			wg.addColorStop(0, '#ff8e48');
			wg.addColorStop(0.32, '#df2224');
			wg.addColorStop(0.78, '#740a16');
			wg.addColorStop(1, 'rgba(42,4,10,0)');
		}
		ctx.fillStyle = wg;
		ctx.fill();

		// Incandescent inner jet core
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		traceWake(0.45, 0.035, 1.8);
		ctx.fillStyle = isCounter ? 'rgba(255,252,216,0.92)' : 'rgba(255,204,118,0.82)';
		ctx.fill();

		// Crackling golden lightning bolt arcing down the slipstream in 3x Counter!
		if (isCounter) {
			ctx.strokeStyle = '#fffde6';
			ctx.lineWidth = Math.max(1.5, tile * 0.045);
			ctx.lineJoin = 'round';
			ctx.beginPath();
			for (let i = 0; i <= 8; i++) {
				const f = i / 8;
				const lx = hx - f * trailLen * 0.92;
				const ly =
					hy +
					(i === 0 ? 0 : (hash2(i + Math.floor(t * 28), 3.7) - 0.5) * tile * 0.42 * (1 - f * 0.4));
				if (i === 0) ctx.moveTo(lx, ly);
				else ctx.lineTo(lx, ly);
			}
			ctx.stroke();
		}
		ctx.restore();

		// Flying ink sparks shedding off the vortex wake
		{
			for (let i = 0; i < 10; i++) {
				const ph = (t * 4.5 + hash2(i, 6.2)) % 1;
				const px = hx - tile * 0.25 - ph * trailLen * 0.85;
				const side = i % 2 === 0 ? 1 : -1;
				const py = hy + side * tile * (0.14 + 0.24 * hash2(i, 2.8));
				drawInkSpark(
					ctx,
					px,
					clamp(py, hy - tile * 0.42, hy + tile * 0.42),
					Math.PI + side * 0.15,
					tile * 0.13 * (1 - ph * 0.4),
					tile * 0.038,
					isCounter ? '#fff6b8' : i % 2 === 0 ? '#ffc458' : '#ff462e',
					Math.sin(ph * Math.PI)
				);
			}
		}
	}
	// The body comes up over the first part of the launch.
	const morph = 0.6 + 0.4 * Math.min(1, age / 0.12);
	ctx.scale(morph, morph);
	// Slight forward kinetic squash/stretch
	ctx.scale(1.07, 0.94);

	const spin = t * (isCounter ? 24 : 19);
	const rOut = tile * 0.42;

	// 3 curved razor crescent blades sweeping around Blitz's spinning core
	ctx.save();
	ctx.rotate(spin);
	for (let i = 0; i < 3; i++) {
		ctx.rotate(TAU / 3);
		const bladeP = (g: Ctx) => {
			g.beginPath();
			g.arc(0, 0, rOut, -0.35, 1.38, false);
			g.quadraticCurveTo(rOut * 0.55, rOut * 0.72, rOut * 0.68, -rOut * 0.08);
			g.arc(0, 0, rOut * 0.58, 1.02, -0.22, true);
			g.closePath();
		};
		const bg = ctx.createLinearGradient(-rOut, -rOut, rOut, rOut);
		if (isCounter) {
			bg.addColorStop(0, '#ffffff');
			bg.addColorStop(0.45, '#ffe052');
			bg.addColorStop(1, '#ff7a18');
		} else {
			bg.addColorStop(0, '#fff2d8');
			bg.addColorStop(0.38, '#ff6830');
			bg.addColorStop(1, '#b81020');
		}
		bladeP(ctx);
		ctx.fillStyle = bg;
		ctx.fill();
		strokeInk(ctx, bladeP, INK, Math.max(1.8, tile * 0.048));

		// Razor bright leading highlight arc
		ctx.strokeStyle = '#ffffff';
		ctx.lineWidth = Math.max(1.2, tile * 0.026);
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.arc(0, 0, rOut * 0.9, -0.2, 0.88);
		ctx.stroke();
	}
	ctx.restore();

	// Cyan core at the center of the three blades.
	const coreR = tile * 0.21;
	const coreP = (g: Ctx) => {
		g.beginPath();
		g.arc(0, 0, coreR, 0, TAU);
	};
	coreP(ctx);
	ctx.fillStyle = '#18bce8';
	ctx.fill();
	ctx.save();
	coreP(ctx);
	ctx.clip();
	ctx.fillStyle = '#8ef4ff';
	ctx.beginPath();
	ctx.arc(-coreR * 0.28, -coreR * 0.28, coreR * 0.65, 0, TAU);
	ctx.fill();
	ctx.restore();
	strokeInk(ctx, coreP, INK, Math.max(1.8, tile * 0.046));

	// Leading kinetic bow-wave right in front of the vortex
	ctx.save();
	ctx.globalCompositeOperation = 'lighter';
	ctx.strokeStyle = isCounter ? 'rgba(255,250,204,0.95)' : 'rgba(255,198,120,0.88)';
	ctx.lineWidth = Math.max(1.6, tile * 0.052);
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.arc(0, 0, tile * 0.45, -0.82, 0.82);
	ctx.stroke();
	ctx.restore();

	ctx.restore();
}

export function drawBerserkImpact(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	age: number,
	heading: number,
	isCounter: boolean,
	clip?: Path2D
): void {
	const dur = isCounter ? COUNTER_IMPACT_TIME : RUSH_IMPACT_TIME;
	if (age < 0 || age > dur) return;
	const u = clamp01(age / dur),
		env = 1 - u;
	const sc = isCounter ? 1.28 : 1;

	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, y);
	ctx.rotate(heading);

	// 1. Impact bloom + piercing horizontal counter-cleave beam (for 3x Counter!)
	if (age < 0.22) {
		const fu = age / 0.22,
			fe = 1 - fu;
		lightGlow(
			ctx,
			0,
			0,
			tile * (isCounter ? 1.95 : 1.35) * sc,
			isCounter ? '255,214,72' : '255,84,42',
			0.92 * fe
		);
		lightGlow(ctx, 0, 0, tile * 0.9 * sc, '255,252,226', 0.96 * fe * fe);

		if (isCounter) {
			ctx.save();
			ctx.globalCompositeOperation = 'lighter';
			const bLen = tile * (1.8 + 1.1 * easeOutCubic(fu));
			const bH = tile * 0.16 * fe;
			ctx.beginPath();
			ctx.moveTo(-bLen, 0);
			ctx.quadraticCurveTo(0, -bH, bLen, 0);
			ctx.quadraticCurveTo(0, bH, -bLen, 0);
			ctx.closePath();
			ctx.fillStyle = `rgba(255,250,206,${(0.95 * fe).toFixed(3)})`;
			ctx.fill();
			ctx.restore();
		}
	}

	// 2. Bold ink-rimmed impact shockwave ring
	if (age < 0.34) {
		const ru = age / 0.34,
			re = 1 - ru;
		const rad = tile * (0.22 + (isCounter ? 1.25 : 0.85) * easeOutCubic(ru));
		ctx.strokeStyle = `rgba(17,2,6,${(0.9 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(2.6, tile * 0.13 * re);
		ctx.beginPath();
		ctx.arc(0, 0, rad, 0, TAU);
		ctx.stroke();
		ctx.strokeStyle = isCounter
			? `rgba(255,232,126,${(0.96 * re).toFixed(3)})`
			: `rgba(255,108,52,${(0.92 * re).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.4, tile * 0.068 * re);
		ctx.stroke();
	}

	// 3. Graphic comic X-Slash + 4-point starburst
	const slU = clamp01(age / 0.32),
		slE = 1 - slU;
	if (slE > 0.02) {
		const slLen = tile * (0.58 + 0.42 * easeOutCubic(slU)) * sc;
		const slW = tile * 0.115 * slE * sc;
		for (const ang of isCounter ? [-0.66, 0.66] : [-0.72]) {
			ctx.save();
			ctx.rotate(ang);
			const sp = (g: Ctx) => {
				g.beginPath();
				g.moveTo(-slLen, 0);
				g.quadraticCurveTo(0, -slW, slLen, 0);
				g.quadraticCurveTo(0, slW * 0.45, -slLen, 0);
				g.closePath();
			};
			sp(ctx);
			ctx.fillStyle = isCounter ? '#fff6c4' : '#ff5834';
			ctx.fill();
			strokeInk(ctx, sp, INK, Math.max(1.4, tile * 0.036));
			ctx.restore();
		}

		// 4-point comic hit star in center
		if (slU < 0.65) {
			const stE = 1 - slU / 0.65;
			const rBig = tile * (0.34 + 0.24 * easeOutCubic(slU)) * sc,
				rIn = rBig * 0.28;
			ctx.save();
			ctx.rotate(0.25 + slU * 0.5);
			ctx.globalAlpha = stE;
			const stP = (g: Ctx) => {
				g.beginPath();
				for (let i = 0; i < 8; i++) {
					const a = (i * Math.PI) / 4,
						rr = i % 2 === 0 ? rBig : rIn;
					if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
					else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
				}
				g.closePath();
			};
			stP(ctx);
			ctx.fillStyle = '#ffffff';
			ctx.fill();
			strokeInk(ctx, stP, INK, Math.max(1.4, tile * 0.038));
			ctx.restore();
		}
	}

	// 4. Directional spray of armor/bone splinters & molten blood droplets
	{
		const cnt = isCounter ? 16 : 11;
		for (let i = 0; i < cnt; i++) {
			const a = -1.15 + (i / (cnt - 1)) * 2.3 + (hash2(i, 4.1) - 0.5) * 0.28;
			const d = tile * (0.24 + (0.65 + hash2(i, 8.7) * 0.72) * easeOutCubic(u)) * sc;
			const px = Math.cos(a) * d,
				py = Math.sin(a) * d * 0.76 + tile * 0.28 * u * u;
			if (i % 3 === 0) {
				const sz = tile * 0.088 * (1 - u * 0.3);
				ctx.save();
				ctx.translate(px, py);
				ctx.rotate(a + u * 8.5);
				ctx.globalAlpha = env;
				ctx.beginPath();
				ctx.moveTo(sz, 0);
				ctx.lineTo(-sz * 0.45, sz * 0.65);
				ctx.lineTo(-sz * 0.78, -sz * 0.48);
				ctx.closePath();
				ctx.fillStyle = isCounter ? '#fff0b8' : '#e6d0aa';
				ctx.fill();
				ctx.strokeStyle = INK;
				ctx.lineWidth = Math.max(1, tile * 0.025);
				ctx.stroke();
				ctx.restore();
			} else {
				drawInkSpark(
					ctx,
					px,
					py,
					a,
					tile * 0.16 * env,
					tile * 0.048 * env,
					isCounter ? (i % 2 === 0 ? '#fff9cc' : '#ffba2e') : i % 2 === 0 ? '#ffe08a' : '#e02422',
					env
				);
			}
		}
	}
	ctx.restore();
}

export function drawBerserkArrival(ctx: Ctx, tile: number, progress: number): void {
	ctx.save();
	if (progress < 0.38) {
		const u = progress / 0.38;
		ctx.beginPath();
		ctx.arc(0, 0, tile * lerp(1.55, 0.22, easeInCubic(u)), 0, TAU);
		ctx.strokeStyle = `rgba(255,222,96,${0.92 * Math.sin(u * Math.PI)})`;
		ctx.lineWidth = Math.max(1.8, tile * 0.065);
		ctx.stroke();
	} else {
		const u = (progress - 0.38) / 0.62;
		ctx.beginPath();
		ctx.arc(0, 0, tile * (0.28 + 1.2 * easeOutCubic(u)), 0, TAU);
		ctx.strokeStyle = `rgba(17,2,6,${1 - u})`;
		ctx.lineWidth = Math.max(2.4, tile * 0.1 * (1 - u));
		ctx.stroke();
		ctx.strokeStyle = `rgba(255,228,112,${0.95 * (1 - u)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.05 * (1 - u));
		ctx.stroke();
	}
	lightGlow(ctx, 0, 0, tile * 1.1 * Math.sin(progress * Math.PI), '255,212,72', 0.85);
	ctx.restore();
}

export function drawBerserkCollect(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	progress: number,
	clip?: Path2D
): void {
	const fade = 1 - progress;
	const spread = easeOutCubic(progress);
	lightGlow(ctx, x, y, tile * (1.2 + 0.6 * progress), '255,216,74', 0.82 * fade);
	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.beginPath();
	ctx.arc(x, y, tile * (0.28 + 1.15 * spread), 0, TAU);
	ctx.strokeStyle = `rgba(17,2,6,${fade})`;
	ctx.lineWidth = Math.max(2.4, tile * 0.11 * fade);
	ctx.stroke();
	ctx.strokeStyle = `rgba(255,236,128,${0.95 * fade})`;
	ctx.lineWidth = Math.max(1.2, tile * 0.055 * fade);
	ctx.stroke();
	for (let i = 0; i < 12; i++) {
		const a = (i * TAU) / 12 + hash2(i, 3.1) * 0.3;
		const d = tile * (0.18 + 0.82 * spread);
		drawInkSpark(
			ctx,
			x + Math.cos(a) * d,
			y + Math.sin(a) * d * 0.72 - tile * 0.32 * progress,
			a,
			tile * 0.14 * fade,
			tile * 0.042,
			i % 2 === 0 ? '#fff6bd' : '#ff982e',
			fade
		);
	}
	ctx.restore();
}

export function drawSpentBerserk(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	heading: number,
	progress: number,
	clip?: Path2D
): void {
	const bounceAt = 0.56;
	const back = lerp(0.12, 1.38, Math.min(1, progress / 0.85));
	const lx = x - Math.cos(heading) * tile * back;
	const ly = y - Math.sin(heading) * tile * back;
	const bounce = Math.max(0, (progress - bounceAt) / (1 - bounceAt));
	const launch = Math.min(1, progress / bounceAt);
	const first = progress < bounceAt;
	const rise = first
		? Math.sin(launch * Math.PI) * tile * 0.52
		: Math.sin(Math.min(1, bounce * 1.8) * Math.PI) * tile * 0.16 * (1 - bounce) - tile * 0.1;
	const spin = -launch * Math.PI * 1.65 - bounce * 0.85;
	ctx.save();
	if (clip) ctx.clip(clip);
	if (!first && progress < bounceAt + 0.36) {
		const u = (progress - bounceAt) / 0.36;
		const fade = 1 - u;
		const radius = tile * (0.16 + 0.24 * u);
		ctx.save();
		ctx.globalAlpha *= 0.45 * fade;
		ctx.drawImage(
			glowTexture(0xc3b4b0),
			lx - radius,
			ly + tile * 0.12 - radius,
			2 * radius,
			2 * radius
		);
		ctx.restore();
		for (let i = 0; i < 6; i++) {
			const a = -Math.PI * 0.9 + i * Math.PI * 0.16;
			const d = tile * (0.08 + 0.34 * easeOutCubic(u));
			drawInkSpark(
				ctx,
				lx + Math.cos(a) * d,
				ly + tile * 0.12 + Math.sin(a) * d,
				a,
				tile * 0.1 * fade,
				tile * 0.032,
				'#ffd87a',
				fade
			);
		}
	}
	ctx.globalAlpha *= 1 - smoothstep(0.42, 1, bounce);
	ctx.translate(lx, ly - rise);
	ctx.rotate(spin);
	ctx.scale(tile * 0.0066, tile * 0.0066);
	paintSpentGauntlet(ctx);
	ctx.restore();
}
