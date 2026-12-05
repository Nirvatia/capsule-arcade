// Canvas effects from the Blitz and Kira character sheet.
import { clamp01 } from './Hero';
import type { RebelKind } from './rebelArt';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#110206';

const GLOW_STOPS = {
	aqua: [
		[0, 'rgba(224,254,255,0.96)'],
		[0.34, 'rgba(42,216,255,0.58)'],
		[0.7, 'rgba(18,128,236,0.18)'],
		[1, 'rgba(12,80,180,0)']
	],
	magma: [
		[0, 'rgba(255,246,196,0.96)'],
		[0.34, 'rgba(255,148,46,0.58)'],
		[0.7, 'rgba(242,46,112,0.20)'],
		[1, 'rgba(180,18,74,0)']
	],
	bfg: [
		[0, 'rgba(232,255,236,0.98)'],
		[0.32, 'rgba(72,255,126,0.64)'],
		[0.68, 'rgba(20,196,76,0.20)'],
		[1, 'rgba(12,120,44,0)']
	],
	portal: [
		[0, 'rgba(220,254,255,0.95)'],
		[0.4, 'rgba(68,224,255,0.52)'],
		[0.75, 'rgba(26,120,236,0.16)'],
		[1, 'rgba(14,72,180,0)']
	],
	white: [
		[0, 'rgba(255,255,255,0.96)'],
		[0.42, 'rgba(255,244,218,0.48)'],
		[1, 'rgba(255,220,160,0)']
	]
} as const;

type Glow = keyof typeof GLOW_STOPS;
const glowSprites = new Map<Glow, HTMLCanvasElement>();

export function stampRebelGlow(
	ctx: Ctx,
	color: Glow,
	x: number,
	y: number,
	radius: number,
	alpha: number
): void {
	if (alpha <= 0.01 || radius <= 0) return;
	let sprite = glowSprites.get(color);
	if (!sprite) {
		sprite = document.createElement('canvas');
		sprite.width = sprite.height = 96;
		const paint = sprite.getContext('2d');
		if (!paint) return;
		const gradient = paint.createRadialGradient(48, 48, 0, 48, 48, 48);
		for (const [stop, value] of GLOW_STOPS[color]) gradient.addColorStop(stop, value);
		paint.fillStyle = gradient;
		paint.fillRect(0, 0, 96, 96);
		glowSprites.set(color, sprite);
	}
	ctx.save();
	ctx.globalCompositeOperation = 'lighter';
	ctx.globalAlpha *= clamp01(alpha);
	ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
	ctx.restore();
}

function disc(ctx: Ctx, x: number, y: number, radius: number, fill: string): void {
	ctx.fillStyle = fill;
	ctx.beginPath();
	ctx.arc(x, y, radius, 0, TAU);
	ctx.fill();
}

export function paintRebelCharge(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	angle: number,
	t: number,
	charge: number
): void {
	const muzzleX = x + Math.cos(angle) * tile * 0.54;
	const muzzleY = y + Math.sin(angle) * tile * 0.54;
	const r = tile * (0.06 + 0.16 * charge) * (1 + Math.sin(t * 36) * 0.08);
	stampRebelGlow(ctx, 'bfg', muzzleX, muzzleY, tile * (0.28 + 0.34 * charge), 0.72 * charge);
	ctx.save();
	const alpha = ctx.globalAlpha;
	for (let i = 0; i < 6; i++) {
		const phase = 1 - ((t * 3.2 + i / 6) % 1);
		const a = (i / 6) * TAU + t * 2.4;
		const d = r + phase * tile * 0.36;
		ctx.globalAlpha = alpha * phase * charge;
		disc(
			ctx,
			muzzleX + Math.cos(a) * d,
			muzzleY + Math.sin(a) * d,
			Math.max(1.1, tile * 0.028 * phase),
			'#9effb8'
		);
	}
	ctx.globalAlpha = alpha;
	disc(ctx, muzzleX, muzzleY, r, '#36f06e');
	ctx.strokeStyle = INK;
	ctx.lineWidth = Math.max(1.3, tile * 0.036);
	ctx.stroke();
	disc(ctx, muzzleX - r * 0.2, muzzleY - r * 0.2, r * 0.48, '#eaffef');
	ctx.restore();
}

export function paintRebelShot(ctx: Ctx, x: number, y: number, tile: number, angle: number): void {
	const radius = tile * 0.2;
	stampRebelGlow(ctx, 'bfg', x, y, tile * 0.55, 0.78);
	ctx.save();
	ctx.globalCompositeOperation = 'source-over';
	ctx.translate(x, y);
	ctx.rotate(angle);
	ctx.fillStyle = 'rgba(54,240,110,0.55)';
	ctx.beginPath();
	ctx.ellipse(-radius * 0.6, 0, radius * 1.9, radius * 0.58, 0, 0, TAU);
	ctx.fill();
	disc(ctx, 0, 0, radius, '#48ff80');
	ctx.strokeStyle = INK;
	ctx.lineWidth = Math.max(1.3, tile * 0.035);
	ctx.stroke();
	disc(ctx, 0, 0, radius * 0.52, '#ffffff');
	ctx.restore();
}

export function paintRebelImpact(
	ctx: Ctx,
	hero: RebelKind,
	x: number,
	y: number,
	tile: number,
	angle: number,
	p: number,
	puff: boolean
): void {
	const fade = 1 - p;
	const colors = hero === 'blitz' ? ['#e8feff', '#26d0ff'] : ['#fff6b8', '#ff9628'];
	ctx.save();
	ctx.translate(x, y);
	ctx.globalAlpha *= Math.min(1, fade * 1.25);
	ctx.rotate(angle);
	ctx.strokeStyle = INK;
	ctx.lineWidth = Math.max(0.8, tile * 0.02);
	for (let i = 0; i < 6; i++) {
		const a = Math.PI * (0.65 + (i / 5) * 0.72);
		const d = tile * (0.14 + 0.44 * Math.sqrt(p));
		disc(
			ctx,
			tile * 0.24 + Math.cos(a) * d,
			Math.sin(a) * d,
			Math.max(1.2, tile * (0.075 - 0.035 * p)),
			colors[i % 2]
		);
		ctx.stroke();
	}
	ctx.restore();

	if (!puff || fade <= 0.12) return;
	ctx.save();
	ctx.translate(x - tile * 0.12, y - tile * (0.44 + Math.sin(p * Math.PI) * 0.12));
	ctx.rotate(p * 4.5);
	ctx.globalAlpha *= fade;
	ctx.beginPath();
	for (let i = 0; i < 8; i++) {
		const a = (i * Math.PI) / 4;
		const r = tile * 0.11 * (i % 2 === 0 ? 1 : 0.42);
		ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
	}
	ctx.closePath();
	ctx.fillStyle = '#ffe658';
	ctx.fill();
	ctx.strokeStyle = INK;
	ctx.lineWidth = Math.max(1, tile * 0.026);
	ctx.stroke();
	ctx.restore();
}

export function paintRebelPortal(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	t: number,
	fade: number
): void {
	if (fade <= 0.03) return;
	const r = tile * 0.38;
	stampRebelGlow(ctx, 'portal', x, y, tile * 0.68, fade * 0.75);
	ctx.save();
	ctx.translate(x, y + tile * 0.14);
	ctx.globalAlpha *= fade;
	for (let i = 0; i < 3; i++) {
		const u = (t * 0.8 + i / 3) % 1;
		ctx.strokeStyle = `rgba(180,250,255,${(1 - u) * 0.85})`;
		ctx.lineWidth = Math.max(1.1, tile * 0.032);
		ctx.beginPath();
		ctx.ellipse(0, 0, r * (0.2 + u * 0.78), r * 0.56 * (0.2 + u * 0.78), 0, 0, TAU);
		ctx.stroke();
	}
	ctx.fillStyle = 'rgba(146,248,255,0.58)';
	ctx.beginPath();
	ctx.ellipse(0, -r * 0.6 * fade, r * (1 - 0.55 * fade), r * 1.25 * fade, 0, 0, TAU);
	ctx.fill();
	ctx.restore();
}

export function paintRebelKnockout(
	ctx: Ctx,
	hero: RebelKind,
	x: number,
	y: number,
	tile: number,
	p: number
): void {
	const water = hero === 'blitz';
	const fade = 1 - p;
	const edge = water ? '#0f1c2e' : '#280b1b';
	if (p < 0.42)
		stampRebelGlow(ctx, water ? 'aqua' : 'magma', x, y, tile * 0.72, (1 - p / 0.42) * 0.85);
	ctx.save();
	ctx.strokeStyle = water ? `rgba(42,216,255,${fade * 0.85})` : `rgba(255,148,46,${fade * 0.85})`;
	ctx.lineWidth = Math.max(1.4, tile * 0.045 * fade);
	ctx.beginPath();
	ctx.arc(x, y, tile * (0.14 + 0.4 * p * p * (3 - 2 * p)), 0, TAU);
	ctx.stroke();
	ctx.globalAlpha *= Math.min(1, fade * 1.4);
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * TAU + (water ? 0.2 : 0.45);
		const d = tile * (0.08 + (water ? 0.44 : 0.45) * Math.sqrt(p));
		const px = x + Math.cos(a) * d;
		const py =
			y +
			Math.sin(a) * d * (water ? 0.85 : 0.88) -
			tile * (water ? 0.22 * p : 0.12 * Math.sin(p * Math.PI));
		const bubble = water && i % 2 === 0;
		const r = tile * (water ? (0.08 - 0.03 * p) * (bubble ? 1.15 : 0.75) : 0.075 - 0.038 * p);
		const colors = water ? ['rgba(180,250,255,0.42)', '#26d0ff'] : ['#fff6b8', '#ff8628'];
		disc(ctx, px, py, Math.max(1.2, r), colors[i % 2]);
		ctx.strokeStyle = bubble ? '#e8feff' : edge;
		ctx.lineWidth = Math.max(1, tile * (bubble ? 0.025 : 0.022));
		ctx.stroke();
		if (bubble) disc(ctx, px - r * 0.3, py - r * 0.3, Math.max(0.7, r * 0.25), '#ffffff');
	}
	if (!water) {
		const bounce = Math.abs(Math.sin(p * Math.PI * 2.2)) * tile * 0.34 * (1 - p * 0.45);
		const r = tile * 0.105;
		ctx.translate(x + p * tile * 0.22, y + tile * 0.28 - bounce);
		ctx.rotate(p * 9.5);
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, TAU);
		ctx.strokeStyle = edge;
		ctx.lineWidth = Math.max(2.6, tile * 0.065);
		ctx.stroke();
		ctx.strokeStyle = '#ffd644';
		ctx.lineWidth = Math.max(1.4, tile * 0.034);
		ctx.stroke();
		disc(ctx, 0, r * 1.25, r * 0.42, '#ff8824');
	}
	ctx.restore();
}
