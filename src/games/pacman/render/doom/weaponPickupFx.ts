import { glowTexture } from '../common/textures';
import { smoothstep } from '../common/trailRibbon';
import { inkDroplet } from './doomPhantomFx';
import { lightGlow } from './hellGhost';
import { paintSpentGauntlet, paintSpentMaw, paintSpentSting } from './pickupArt';

type Ctx = CanvasRenderingContext2D;
type PaintedWeapon = 'berserk' | 'plasma' | 'bfg';
type PaintedPickup = PaintedWeapon | 'medkit';

const INK = '#110206';
const TAU = Math.PI * 2;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOutCubic = (v: number): number => 1 - (1 - clamp01(v)) ** 3;
const easeInCubic = (v: number): number => clamp01(v) ** 3;

export const WEAPON_COLLECT_TIME = 0.62;
export const WEAPON_SPENT_TIME = 0.95;

const palettes = {
	berserk: {
		inward: '255,222,96',
		outward: '255,228,112',
		arrivalGlow: '255,212,72',
		collectRim: '255,236,128',
		collectGlow: '255,216,74',
		sparks: ['#fff6bd', '#ff982e'],
		steam: 0xc3b4b0,
		spentSpark: '#ffd87a',
		paintSpent: paintSpentGauntlet
	},
	plasma: {
		inward: '116,242,255',
		outward: '136,248,255',
		arrivalGlow: '74,234,255',
		collectRim: '164,252,255',
		collectGlow: '74,234,255',
		sparks: ['#e8feff', '#3ad8ff'],
		steam: 0xc2e4ee,
		spentSpark: '#9ef6ff',
		paintSpent: paintSpentSting
	},
	bfg: {
		inward: '121,255,151',
		outward: '158,255,183',
		arrivalGlow: '72,255,118',
		collectRim: '182,255,201',
		collectGlow: '72,255,118',
		sparks: ['#ecfff0', '#46ff80'],
		steam: 0xb8e4c4,
		spentSpark: '#9effb8',
		paintSpent: paintSpentMaw
	},
	medkit: {
		inward: '255,112,130',
		outward: '255,196,208',
		arrivalGlow: '255,86,108'
	}
} as const;

function hash2(x: number, y: number): number {
	const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
	return value - Math.floor(value);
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

export function drawWeaponArrival(
	ctx: Ctx,
	tile: number,
	progress: number,
	kind: PaintedPickup
): void {
	const palette = palettes[kind];
	ctx.save();
	if (progress < 0.38) {
		const u = progress / 0.38;
		ctx.beginPath();
		ctx.arc(0, 0, tile * lerp(1.55, 0.22, easeInCubic(u)), 0, TAU);
		ctx.strokeStyle = `rgba(${palette.inward},${0.92 * Math.sin(u * Math.PI)})`;
		ctx.lineWidth = Math.max(1.8, tile * 0.065);
		ctx.stroke();
	} else {
		const u = (progress - 0.38) / 0.62;
		ctx.beginPath();
		ctx.arc(0, 0, tile * (0.28 + 1.2 * easeOutCubic(u)), 0, TAU);
		ctx.strokeStyle = `rgba(17,2,6,${1 - u})`;
		ctx.lineWidth = Math.max(2.4, tile * 0.1 * (1 - u));
		ctx.stroke();
		ctx.strokeStyle = `rgba(${palette.outward},${0.95 * (1 - u)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.05 * (1 - u));
		ctx.stroke();
	}
	lightGlow(ctx, 0, 0, tile * 1.1 * Math.sin(progress * Math.PI), palette.arrivalGlow, 0.85);
	ctx.restore();
}

export function drawWeaponCollect(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	progress: number,
	kind: PaintedWeapon,
	clip?: Path2D
): void {
	const palette = palettes[kind];
	const fade = 1 - progress;
	const spread = easeOutCubic(progress);
	lightGlow(ctx, x, y, tile * (1.2 + 0.6 * progress), palette.collectGlow, 0.82 * fade);
	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.beginPath();
	ctx.arc(x, y, tile * (0.28 + 1.15 * spread), 0, TAU);
	ctx.strokeStyle = `rgba(17,2,6,${fade})`;
	ctx.lineWidth = Math.max(2.4, tile * 0.11 * fade);
	ctx.stroke();
	ctx.strokeStyle = `rgba(${palette.collectRim},${0.95 * fade})`;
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
			palette.sparks[i % 2],
			fade
		);
	}
	ctx.restore();
}

export function drawSpentWeapon(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	heading: number,
	progress: number,
	kind: PaintedWeapon,
	clip?: Path2D
): void {
	const palette = palettes[kind];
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
			glowTexture(palette.steam),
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
				palette.spentSpark,
				fade
			);
		}
	}
	ctx.globalAlpha *= 1 - smoothstep(0.42, 1, bounce);
	ctx.translate(lx, ly - rise);
	ctx.rotate(spin);
	ctx.scale(tile * 0.0066, tile * 0.0066);
	palette.paintSpent(ctx);
	ctx.restore();
}
