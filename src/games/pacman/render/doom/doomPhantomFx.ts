import type { GridService } from '../../logic/maze/GridService';
import { hash } from '../common/trailRibbon';
import type { GridLayout } from '../maze/GridView';
import { lightGlow } from './hellGhost';
import { drawBoss, type BossState } from './hellActors';

const TAU = Math.PI * 2;
const easeOut = (u: number): number => 1 - (1 - u) ** 3;
type Ctx = CanvasRenderingContext2D;

/** Reuse the corridor mask until the maze or its layout changes. */
export class DashCorridor {
	private cached: { grid: GridService; layout: GridLayout; path: Path2D } | null = null;

	get(grid: GridService, layout: GridLayout): Path2D {
		const { offsetX, offsetY, tileSize: tile } = layout;
		const cached = this.cached;
		if (
			cached?.grid === grid &&
			cached.layout.offsetX === offsetX &&
			cached.layout.offsetY === offsetY &&
			cached.layout.tileSize === tile
		)
			return cached.path;
		const path = new Path2D();
		const pad = tile * 0.048;
		for (let y = 0; y < grid.height; y++) {
			for (let x = 0; x < grid.width; x++) {
				if (!grid.isWalkable(x, y)) continue;
				const left = grid.isWalkable(x - 1, y) ? 0 : pad;
				const right = grid.isWalkable(x + 1, y) ? 0 : pad;
				const top = grid.isWalkable(x, y - 1) ? 0 : pad;
				const bottom = grid.isWalkable(x, y + 1) ? 0 : pad;
				path.rect(
					offsetX + x * tile + left,
					offsetY + y * tile + top,
					tile - left - right,
					tile - top - bottom
				);
			}
		}
		this.cached = { grid, layout, path };
		return path;
	}
}

export function inkDroplet(
	ctx: Ctx,
	x: number,
	y: number,
	angle: number,
	length: number,
	width: number,
	fill: string,
	ink: string,
	alpha: number
): void {
	if (alpha <= 0.02 || length <= 0.5) return;
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(angle);
	ctx.globalAlpha *= alpha;
	ctx.beginPath();
	ctx.moveTo(length, 0);
	ctx.quadraticCurveTo(length * 0.2, -width, -length * 0.72, 0);
	ctx.quadraticCurveTo(length * 0.2, width, length, 0);
	ctx.closePath();
	ctx.fillStyle = fill;
	ctx.fill();
	ctx.strokeStyle = ink;
	ctx.lineWidth = Math.max(0.7, width * 0.38);
	ctx.stroke();
	ctx.restore();
}

export function drawPhantomRift(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	progress: number,
	clip?: Path2D
): void {
	if (progress <= 0 || progress >= 1) return;
	const strength = Math.sin(progress * Math.PI);
	const h = tile * 0.44 * (0.4 + 0.6 * strength);
	const w = tile * 0.16 * strength;
	lightGlow(ctx, x, y, tile * 0.85 * strength, '148,100,255', 0.65 * strength);
	lightGlow(ctx, x, y, tile * 0.48 * strength, '120,244,255', 0.55 * strength);
	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.translate(x, y);
	ctx.beginPath();
	ctx.moveTo(0, -h);
	ctx.quadraticCurveTo(w, -h * 0.35, w * 0.55, 0);
	ctx.quadraticCurveTo(w, h * 0.35, 0, h);
	ctx.quadraticCurveTo(-w, h * 0.35, -w * 0.55, 0);
	ctx.quadraticCurveTo(-w, -h * 0.35, 0, -h);
	ctx.closePath();
	ctx.fillStyle = '#14062c';
	ctx.fill();
	ctx.strokeStyle = '#7ef4ff';
	ctx.lineWidth = Math.max(1.4, tile * 0.038 * strength);
	ctx.stroke();
	ctx.fillStyle = `rgba(224,254,255,${0.92 * strength})`;
	ctx.beginPath();
	ctx.ellipse(0, 0, w * 0.35, h * 0.72, 0, 0, TAU);
	ctx.fill();
	ctx.restore();
}

export function drawPhantomShatter(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	progress: number,
	heading: number,
	clip?: Path2D
): void {
	if (progress < 0 || progress >= 1) return;
	const fade = 1 - progress;
	lightGlow(ctx, x, y, tile * (0.55 + 0.7 * progress), '158,110,255', 0.52 * fade);
	const spread = easeOut(progress);
	const dx = Math.cos(heading) * tile * 0.14 * progress;
	const dy = Math.sin(heading) * tile * 0.14 * progress;
	ctx.save();
	if (clip) ctx.clip(clip);
	ctx.strokeStyle = `rgba(140,244,255,${0.8 * fade * fade})`;
	ctx.lineWidth = Math.max(1.2, tile * 0.045 * fade);
	ctx.beginPath();
	ctx.arc(x, y, tile * (0.16 + 0.42 * spread), 0, TAU);
	ctx.stroke();
	for (let i = 0; i < 10; i++) {
		const a = (i * TAU) / 10 + hash(i, 7) * 0.35;
		const dist = tile * (0.1 + 0.42 * spread);
		const size = tile * (0.085 - 0.045 * progress);
		ctx.save();
		ctx.translate(x + Math.cos(a) * dist + dx, y + Math.sin(a) * dist * 0.72 + dy);
		ctx.rotate(a + progress * 4.5);
		ctx.globalAlpha *= fade;
		ctx.beginPath();
		ctx.moveTo(size, 0);
		ctx.lineTo(0, size * 0.55);
		ctx.lineTo(-size, 0);
		ctx.lineTo(0, -size * 0.55);
		ctx.closePath();
		ctx.fillStyle = i % 2 === 0 ? '#a8f6ff' : '#c69cff';
		ctx.fill();
		ctx.strokeStyle = '#180832';
		ctx.lineWidth = Math.max(0.9, tile * 0.022);
		ctx.stroke();
		ctx.restore();
	}
	ctx.restore();
}

export function drawDashMeeting(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	progress: number
): void {
	if (progress < 0 || progress >= 1) return;
	const strength = Math.sin(progress * Math.PI);
	lightGlow(ctx, x, y, tile * (0.9 + 0.8 * progress), '255,190,120', 0.65 * strength);
	lightGlow(ctx, x, y, tile * (0.7 + 0.6 * progress), '138,242,255', 0.55 * strength);
}

/** Tint the boss art in a small alpha layer, including the versions without an echo palette. */
export class PhantomBody {
	private layer: Ctx | null = null;

	draw(
		ctx: Ctx,
		x: number,
		y: number,
		tile: number,
		time: number,
		state: BossState,
		heading: number
	): void {
		const side = tile * 2;
		const matrix = ctx.getTransform();
		const pixels = Math.max(1, Math.ceil(side * Math.hypot(matrix.a, matrix.b)));
		this.layer ??= document.createElement('canvas').getContext('2d');
		const layer = this.layer;
		if (!layer) return;
		if (layer.canvas.width !== pixels || layer.canvas.height !== pixels) {
			layer.canvas.width = pixels;
			layer.canvas.height = pixels;
		}
		layer.setTransform(pixels / side, 0, 0, pixels / side, 0, 0);
		layer.clearRect(0, 0, side, side);
		drawBoss(layer, tile, tile, tile, time, state);
		layer.globalCompositeOperation = 'source-atop';
		const tint = layer.createLinearGradient(0, tile * 0.55, 0, tile * 1.45);
		tint.addColorStop(0, 'rgba(136,246,255,0.64)');
		tint.addColorStop(0.5, 'rgba(139,95,238,0.65)');
		tint.addColorStop(1, 'rgba(44,14,100,0.83)');
		layer.fillStyle = tint;
		layer.fillRect(0, 0, side, side);
		layer.globalCompositeOperation = 'source-over';

		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		ctx.globalAlpha *= 0.42;
		const offset = tile * (0.16 + Math.sin(time * 14) * 0.06);
		ctx.strokeStyle = '#7ef4ff';
		ctx.lineWidth = Math.max(1.4, tile * 0.036);
		ctx.beginPath();
		ctx.ellipse(
			x - Math.cos(heading) * offset,
			y - Math.sin(heading) * offset,
			tile * 0.34,
			tile * 0.36,
			0,
			0,
			TAU
		);
		ctx.stroke();
		ctx.restore();
		ctx.drawImage(layer.canvas, x - tile, y - tile, side, side);
	}
}
