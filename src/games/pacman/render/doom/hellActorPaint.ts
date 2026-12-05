import { context, makeCanvas } from './fleshNoise';
import type { Ctx } from './fleshPaint';

export const INK = '#110206';

export function inkPath(ctx: Ctx, path: () => void, width: number): void {
	path();
	ctx.lineWidth = width;
	ctx.strokeStyle = INK;
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	ctx.stroke();
}

const STOPS = {
	amber: [
		[0, 'rgba(255,244,182,0.92)'],
		[0.44, 'rgba(255,188,62,0.42)'],
		[1, 'rgba(255,130,28,0)']
	],
	fire: [
		[0, 'rgba(255,232,148,0.95)'],
		[0.32, 'rgba(255,134,42,0.58)'],
		[0.68, 'rgba(255,62,20,0.18)'],
		[1, 'rgba(255,40,14,0)']
	],
	crimson: [
		[0, 'rgba(255,74,48,0.92)'],
		[0.4, 'rgba(225,28,32,0.36)'],
		[1, 'rgba(180,10,18,0)']
	],
	lilac: [
		[0, 'rgba(246,238,255,0.88)'],
		[0.38, 'rgba(220,194,250,0.44)'],
		[0.74, 'rgba(149,110,196,0.14)'],
		[1, 'rgba(110,70,160,0)']
	],
	steam: [
		[0, 'rgba(232,222,216,0.68)'],
		[0.55, 'rgba(210,200,196,0.22)'],
		[1, 'rgba(200,190,188,0)']
	]
} as const;

type Glow = keyof typeof STOPS;
const sprites = new Map<Glow, HTMLCanvasElement>();

export function actorGlow(ctx: Ctx, color: Glow, x: number, y: number, r: number, a: number): void {
	if (a <= 0.01 || r <= 0) return;
	let sprite = sprites.get(color);
	if (!sprite) {
		sprite = makeCanvas(96, 96);
		const paint = context(sprite);
		const gradient = paint.createRadialGradient(48, 48, 0, 48, 48, 48);
		for (const [stop, value] of STOPS[color]) gradient.addColorStop(stop, value);
		paint.fillStyle = gradient;
		paint.fillRect(0, 0, 96, 96);
		sprites.set(color, sprite);
	}
	ctx.save();
	ctx.globalCompositeOperation = color === 'steam' ? 'source-over' : 'lighter';
	ctx.globalAlpha *= a;
	ctx.drawImage(sprite, x - r, y - r, 2 * r, 2 * r);
	ctx.restore();
}
