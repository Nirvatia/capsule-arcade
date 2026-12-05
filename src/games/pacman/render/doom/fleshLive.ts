// What moves in the flesh hell (the owner's accepted scene): a slow heartbeat (about 2.5 s)
// drives the glow of the wounds in the walls, the lair's heart and the swelling of the cysts; blood runs along the veins in time with it and the pools
// ripple. The baked layers come from `fleshBake`; everything here is drawn in the scene's own
// units, so the caller maps the scene onto the screen first.
import type { FleshBake } from './fleshBake';
import { ABYSS_SURROUND, FRAME, SCENE_TILE } from './fleshBake';
import {
	ABYSS_AT_REST,
	drawAbyssAir,
	drawAbyssFloor,
	type AbyssBoss,
	type AbyssFrame
} from './abyssLair';
import { paintGateBars, paintGateGlow } from './fleshGate';
import { paintTeleport, paintTeleportLight } from './fleshTeleport';
import { context, makeCanvas, veinAt } from './fleshNoise';

/**
 * How much of the beat's height the light shows, 0..1: the rhythm is the beat's, the peak is
 * low (the owner found the glow too hot at the top of the beat, then the pulse tiring to the
 * eye). The resting glow is unchanged.
 */
const PEAK = 0.28;

/**
 * The heartbeat, 0..~1.1: a beat and a softer one after it, 2.5 s apart. Each is a slow swell
 * (about 0.6 s wide), not a flash: the light breathes rather than blinks.
 */
export function heartbeat(t: number): number {
	const ph = (t * 0.4) % 1;
	return (
		Math.exp(-Math.pow(ph / 0.12, 2)) +
		Math.exp(-Math.pow((ph - 1) / 0.12, 2)) +
		0.5 * Math.exp(-Math.pow((ph - 0.24) / 0.14, 2))
	);
}

const sprites = new Map<string, HTMLCanvasElement>();

/** A soft round glow in one colour, 48 px, cached. */
function glowSprite(color: string): HTMLCanvasElement {
	let c = sprites.get(color);
	if (!c) {
		c = makeCanvas(48, 48);
		const x = context(c);
		const g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
		g.addColorStop(0, `rgba(${color},1)`);
		g.addColorStop(0.3, `rgba(${color},0.45)`);
		g.addColorStop(1, `rgba(${color},0)`);
		x.fillStyle = g;
		x.fillRect(0, 0, 48, 48);
		sprites.set(color, c);
	}
	return c;
}

const GLOW = '255,74,50';

let lairGlowSprite: HTMLCanvasElement | null = null;

/**
 * The lair's heart glow, painted once and scaled with the beat: a gradient built and filled
 * every frame costs a weak machine more than the rest of the scene.
 */
function lairGlow(): HTMLCanvasElement {
	if (!lairGlowSprite) {
		const n = 256;
		const c = makeCanvas(n, n);
		const x = context(c);
		const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
		g.addColorStop(0, 'rgba(255,90,60,.85)');
		g.addColorStop(0.5, 'rgba(210,40,40,.35)');
		g.addColorStop(1, 'rgba(160,10,20,0)');
		x.fillStyle = g;
		x.fillRect(0, 0, n, n);
		lairGlowSprite = c;
	}
	return lairGlowSprite;
}

export class FleshLive {
	/** How far the lair gate is open, 0 (shut) .. 1 (slid into its posts). */
	private gateOpen = 0;

	constructor(private readonly bake: FleshBake) {}

	setGate(open: number): void {
		this.gateOpen = Number.isFinite(open) ? Math.max(0, Math.min(1, open)) : 0;
	}

	/**
	 * Draws the wounds' and the cord's own light again, on top of the night: what glows by itself
	 * is not darkened, so the maze stays readable in the dark. `k` 0..1 is how much of it stays.
	 */
	drawCord(ctx: CanvasRenderingContext2D, t: number, k: number): void {
		if (k <= 0) {
			return;
		}
		const b = this.bake;
		const beat = heartbeat(t) * PEAK;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		ctx.globalAlpha = k * (0.42 + 0.18 * beat);
		ctx.drawImage(b.emis, b.local.x, b.local.y);
		ctx.globalAlpha = k * 0.2;
		ctx.drawImage(b.glow, b.local.x, b.local.y);
		ctx.globalAlpha = k * (0.48 + 0.24 * beat);
		ctx.drawImage(b.cordEmis, b.local.x, b.local.y);
		ctx.globalAlpha = k * (0.36 + 0.2 * beat);
		ctx.drawImage(b.cordGlow, b.local.x, b.local.y);
		ctx.globalAlpha = k * 0.72;
		ctx.drawImage(b.nightRim, b.local.x, b.local.y);
		if (b.gate) {
			ctx.globalAlpha = k * (0.65 + 0.25 * beat);
			paintGateGlow(ctx, b.gate, this.gateOpen);
		}
		ctx.globalAlpha = 1;
		for (const tn of b.tunnels) {
			paintTeleportLight(ctx, tn, t, SCENE_TILE, k);
		}
		ctx.restore();
	}

	/**
	 * Draws the scene, in scene units. `view` is the part of the scene on screen: only that part
	 * of the big ground is drawn.
	 */
	draw(
		ctx: CanvasRenderingContext2D,
		t: number,
		view: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
		lair: AbyssFrame = ABYSS_AT_REST
	): void {
		const b = this.bake;
		const beat = heartbeat(t) * PEAK;
		const T = SCENE_TILE;
		ctx.save();
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';
		const gx0 = Math.max(FRAME.x0, Math.floor(view.x));
		const gy0 = Math.max(FRAME.y0, Math.floor(view.y));
		const gx1 = Math.min(FRAME.x0 + FRAME.w, Math.ceil(view.x + view.w));
		const gy1 = Math.min(FRAME.y0 + FRAME.h, Math.ceil(view.y + view.h));
		if (gx1 > gx0 && gy1 > gy0) {
			ctx.drawImage(
				b.ground,
				gx0 - FRAME.x0,
				gy0 - FRAME.y0,
				gx1 - gx0,
				gy1 - gy0,
				gx0,
				gy0,
				gx1 - gx0,
				gy1 - gy0
			);
		}

		// blood runs along the veins in time with the heart
		ctx.globalCompositeOperation = 'lighter';
		for (const v of b.veins) {
			const d = (t * 14 + v.ph * v.len) % v.len;
			const p = veinAt(v, d);
			const sz = (10 + v.w * 2.4) * (1 + 0.5 * beat);
			ctx.globalAlpha = 0.14 + 0.28 * Math.min(1, beat + 0.25);
			ctx.drawImage(glowSprite(GLOW), p[0] - sz / 2, p[1] - sz / 2, sz, sz);
		}
		ctx.globalCompositeOperation = 'source-over';
		// ripples on the pools of blood
		ctx.strokeStyle = 'rgba(230,110,110,1)';
		ctx.lineWidth = 1.5;
		for (const p of b.pools) {
			const u = (t * 0.1 + p.ph * 0.1) % 1;
			ctx.globalAlpha = 0.35 * (1 - u);
			ctx.beginPath();
			ctx.ellipse(p.x, p.y, p.r * 1.2 * u, p.r * 0.9 * u, 0, 0, 7);
			ctx.stroke();
		}
		ctx.globalAlpha = 1;
		// the cysts breathe, and glow a little with the beat
		for (const c of b.cysts) {
			const k = 1 + 0.02 * beat + 0.005 * Math.sin(t * 0.5 + c.ph);
			const s = c.sprite.width * k;
			ctx.drawImage(c.sprite, c.x - s / 2, c.y - s / 2, s, s);
		}
		ctx.globalCompositeOperation = 'lighter';
		for (const c of b.cysts) {
			const sz = c.r * (1.6 + 0.5 * beat);
			ctx.globalAlpha = 0.16 + 0.28 * Math.min(1, beat);
			ctx.drawImage(glowSprite(GLOW), c.x - sz, c.y - sz, sz * 2, sz * 2);
		}
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = 1;

		// the maze: corridors, walls; the tunnels' gateways and the lair's gate on top
		ctx.drawImage(
			b.maze,
			b.local.x,
			b.local.y,
			b.maze.width / b.detailScale,
			b.maze.height / b.detailScale
		);
		ctx.globalAlpha = 0.32;
		ctx.drawImage(b.floorGlow, b.local.x, b.local.y);
		ctx.globalAlpha = 1;
		for (const tn of b.tunnels) {
			paintTeleport(ctx, tn, t, T);
		}
		if (b.wallsOverlay) {
			drawAbyssFloor(ctx, lair, t);
			const { x, y, w, h } = ABYSS_SURROUND;
			ctx.drawImage(b.wallsOverlay, x, y, w, h);
		}
		if (b.gate) {
			paintGateBars(ctx, b.gate, this.gateOpen);
		}

		// the wounds and the lair's heart glow with the beat
		ctx.globalCompositeOperation = 'lighter';
		ctx.globalAlpha = 0.42 + 0.18 * beat;
		ctx.drawImage(b.emis, b.local.x, b.local.y);
		ctx.globalAlpha = 0.22 + 0.1 * beat;
		ctx.drawImage(b.glow, b.local.x, b.local.y);
		ctx.globalAlpha = 0.42 + 0.2 * beat;
		ctx.drawImage(b.cordEmis, b.local.x, b.local.y);
		ctx.globalAlpha = 0.3 + 0.15 * beat;
		ctx.drawImage(b.cordGlow, b.local.x, b.local.y);
		if (b.gate) {
			ctx.save();
			ctx.globalAlpha = 0.72 + 0.22 * beat;
			paintGateGlow(ctx, b.gate, this.gateOpen);
			ctx.restore();
		}
		const lr = T * (2.6 + 0.45 * beat);
		ctx.globalAlpha = 0.24 + 0.16 * Math.min(1, beat + 0.2);
		ctx.drawImage(lairGlow(), b.lair.x - lr, b.lair.y - lr, lr * 2, lr * 2);
		ctx.restore();
	}

	drawLairAir(
		ctx: CanvasRenderingContext2D,
		lair: AbyssFrame,
		t: number,
		boss: AbyssBoss | null
	): boolean {
		if (!this.bake.wallsOverlay) return false;
		drawAbyssAir(ctx, lair, t, boss);
		return boss !== null;
	}
}
