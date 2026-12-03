import { bloom, type Ctx } from './fleshPaint';

/** A tunnel pad: its centre in scene units and the side of the corridor (+1: it opens east). */
export interface Tunnel {
	readonly cx: number;
	readonly cy: number;
	readonly dir: 1 | -1;
}

const INK = '#14080a';
const SCALE = 1.22;

function drawAirlockBase(ctx: Ctx, s: number, t: number): void {
	const px = -s * 0.14;
	// 1. Recessed dark iron floor sill extending slightly into the corridor (+x)
	ctx.fillStyle = 'rgba(10,3,6,.82)';
	ctx.beginPath();
	ctx.roundRect(px - s * 0.34, -s * 0.48, s * 0.76, s * 0.96, s * 0.05);
	ctx.fill();
	ctx.fillStyle = '#363036';
	ctx.fillRect(px + s * 0.04, -s * 0.42, s * 0.32, s * 0.84);
	ctx.strokeStyle = INK;
	ctx.lineWidth = s * 0.045;
	ctx.strokeRect(px + s * 0.04, -s * 0.42, s * 0.32, s * 0.84);

	// Subtle diagonal hazard amber-iron threshold stripes painted on the floor sill
	ctx.save();
	ctx.beginPath();
	ctx.rect(px + s * 0.16, -s * 0.38, s * 0.16, s * 0.76);
	ctx.clip();
	ctx.fillStyle = 'rgba(218,136,48,.52)';
	for (let i = -3; i <= 4; i += 1) {
		ctx.beginPath();
		const y0 = i * s * 0.18;
		ctx.moveTo(px + s * 0.14, y0);
		ctx.lineTo(px + s * 0.34, y0 - s * 0.1);
		ctx.lineTo(px + s * 0.34, y0 - s * 0.02);
		ctx.lineTo(px + s * 0.14, y0 + s * 0.08);
		ctx.closePath();
		ctx.fill();
	}
	ctx.restore();

	// 2. Deep dark emitter trough behind the energy barrier
	ctx.fillStyle = '#080206';
	ctx.fillRect(px - s * 0.24, -s * 0.42, s * 0.28, s * 0.84);

	// 3. Floor-embedded animated runway chevron ticks (cleanly integrated into floor, not floating)
	ctx.save();
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	for (let i = 0; i < 3; i += 1) {
		const u = (t * 0.85 + i / 3) % 1;
		const cx = s * 0.78 - u * (s * 0.56);
		const a = 0.72 * Math.sin(u * Math.PI);
		ctx.strokeStyle = `rgba(110,236,255,${a.toFixed(3)})`;
		ctx.lineWidth = s * 0.058;
		ctx.beginPath();
		ctx.moveTo(cx + s * 0.06, -s * 0.13);
		ctx.lineTo(cx - s * 0.04, 0);
		ctx.lineTo(cx + s * 0.06, s * 0.13);
		ctx.stroke();
	}
	ctx.restore();

	// 4. Energy curtain inside the emitter trough
	drawAirlockLight(ctx, s, t, 1);

	// 5. Heavy chamfered bunker steel pylons anchored to top & bottom corridor walls
	for (const sy of [-1, 1]) {
		const yTop = sy < 0 ? -s * 0.52 : s * 0.34;
		ctx.fillStyle = '#5c555c';
		ctx.strokeStyle = INK;
		ctx.lineWidth = s * 0.06;
		ctx.lineJoin = 'round';
		ctx.beginPath();
		ctx.roundRect(px - s * 0.32, yTop, s * 0.66, s * 0.18, s * 0.04);
		ctx.fill();
		ctx.stroke();
		// Bevel highlight on upper face
		ctx.fillStyle = 'rgba(255,244,232,.26)';
		ctx.fillRect(px - s * 0.26, yTop + s * 0.025, s * 0.54, s * 0.035);
		// Dark hex bolt
		ctx.fillStyle = '#180a0e';
		ctx.beginPath();
		ctx.arc(px - s * 0.18, yTop + s * 0.09, s * 0.038, 0, Math.PI * 2);
		ctx.fill();
		// Glowing status LED diode
		ctx.fillStyle = `rgba(130,248,255,${(0.75 + 0.25 * Math.sin(t * 4.5 + sy)).toFixed(3)})`;
		ctx.beginPath();
		ctx.arc(px + s * 0.21, yTop + s * 0.09, s * 0.042, 0, Math.PI * 2);
		ctx.fill();
	}
}
function drawAirlockLight(ctx: Ctx, s: number, t: number, k: number): void {
	const px = -s * 0.14;
	ctx.save();
	ctx.globalAlpha *= k;
	// Soft floor cyan spill forward into the corridor
	bloom(ctx, px + s * 0.04, 0, s * 0.92, '80,224,255', 0.34 + 0.06 * Math.sin(t * 3.5));
	// Crisp containment curtain
	const g = ctx.createLinearGradient(px - s * 0.09, 0, px + s * 0.09, 0);
	g.addColorStop(0, 'rgba(40,180,220,.25)');
	g.addColorStop(0.5, 'rgba(215,254,255,.95)');
	g.addColorStop(1, 'rgba(40,180,220,.25)');
	ctx.fillStyle = g;
	ctx.fillRect(px - s * 0.09, -s * 0.35, s * 0.18, s * 0.7);
	// Twin crackling vertical plasma filaments
	ctx.globalCompositeOperation = 'lighter';
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	for (let f = 0; f < 2; f += 1) {
		ctx.strokeStyle = f === 0 ? 'rgba(235,255,255,.92)' : 'rgba(90,230,255,.65)';
		ctx.lineWidth = s * (f === 0 ? 0.032 : 0.052);
		ctx.beginPath();
		const segs = 7;
		for (let i = 0; i <= segs; i += 1) {
			const u = i / segs;
			const yy = -s * 0.34 + u * s * 0.68;
			const env = Math.sin(u * Math.PI);
			const wob = Math.sin(u * 13 + t * (10 + f * 4) + f * 2.1) * s * 0.06 * env;
			if (i === 0) ctx.moveTo(px + wob, yy);
			else ctx.lineTo(px + wob, yy);
		}
		ctx.stroke();
	}
	ctx.restore();
}

function place(ctx: Ctx, tn: Tunnel, tile: number, draw: (size: number) => void): void {
	ctx.save();
	ctx.translate(tn.cx, tn.cy);
	ctx.scale(tn.dir * SCALE, SCALE);
	draw(tile);
	ctx.restore();
}

export function paintTeleport(ctx: Ctx, tn: Tunnel, t: number, tile: number): void {
	place(ctx, tn, tile, (s) => drawAirlockBase(ctx, s, t));
}

export function paintTeleportLight(ctx: Ctx, tn: Tunnel, t: number, tile: number, k: number): void {
	place(ctx, tn, tile, (s) => drawAirlockLight(ctx, s, t, k));
}
