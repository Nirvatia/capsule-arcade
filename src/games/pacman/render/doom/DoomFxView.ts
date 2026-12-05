import {
	BFG_SHOT_LIFETIME,
	type DoomFxEvent,
	type DoomBfgShot,
	type DoomBfgTracer,
	type DoomStingBolt
} from '../../logic/doom/DoomWeaponService';
import type { GridLayout } from '../maze/GridView';
import { glowTexture } from './DoomSprites';
import { rgba } from '../common/color';
import {
	BITE_LIFE,
	BOSS_HIT_LIFE,
	SPLIT_BURST_LIFE,
	drawBite,
	drawBossHit,
	drawSplitBurst
} from './doomBossVfxArt';
import { drawMawOrb, drawMawTracers } from './mawArt';
import { drawStingNeedle } from './stingArt';

interface Particle {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	max: number;
	size: number;
	tint: number;
	drag: number;
	kind: 'spark' | 'smoke' | 'debris';
	active: boolean;
}

interface Ring {
	x: number;
	y: number;
	life: number;
	max: number;
	radius: number;
	tint: number;
	width: number;
}

type BossBurstKind = 'split-burst' | 'bite' | 'boss-hit';

interface BossBurst {
	kind: BossBurstKind;
	x: number;
	y: number;
	life: number;
	max: number;
	heading: number;
	strength: number;
}

const POOL = 420;
const TAU = Math.PI * 2;

export class DoomFxView {
	private readonly particles: Particle[] = [];
	private readonly rings: Ring[] = [];
	private readonly bossBursts: BossBurst[] = [];
	private shakeValue = 0;
	private hurtValue = 0;
	private lastTime = -1;
	private time = 0;

	constructor() {
		for (let i = 0; i < POOL; i += 1) {
			this.particles.push({
				x: 0,
				y: 0,
				vx: 0,
				vy: 0,
				life: 0,
				max: 1,
				size: 1,
				tint: 0,
				drag: 0.9,
				kind: 'spark',
				active: false
			});
		}
	}

	/** Extra camera shake from blasts, 0..1. */
	get shake(): number {
		return this.shakeValue;
	}

	/** Red screen-edge pulse after the player is hit, 0..1. */
	get hurt(): number {
		return this.hurtValue;
	}

	reset(): void {
		for (const p of this.particles) {
			p.active = false;
		}
		this.rings.length = 0;
		this.bossBursts.length = 0;
		this.shakeValue = 0;
		this.hurtValue = 0;
	}

	spawn(event: DoomFxEvent): void {
		const { x, y } = event;
		switch (event.kind) {
			case 'bfg-fire':
				this.shakeValue = Math.max(this.shakeValue, 0.25);
				break;
			case 'bfg-impact':
				this.shakeValue = Math.max(this.shakeValue, event.detail === 'full' ? 0.6 : 0.45);
				break;
			case 'split-burst':
				this.bossBurst('split-burst', x, y, SPLIT_BURST_LIFE);
				this.shakeValue = Math.max(this.shakeValue, 0.6);
				break;
			case 'bite':
				this.bossBurst('bite', x, y, BITE_LIFE, 1, Math.atan2(event.dy ?? 0, event.dx ?? 1));
				this.hurtValue = 1;
				this.shakeValue = Math.max(this.shakeValue, 0.4);
				break;
			case 'boss-hit':
				this.bossBurst('boss-hit', x, y, BOSS_HIT_LIFE);
				break;
			case 'player-hit':
				this.ring(x, y, 1.2, 0xff2a1a, 0.35, 0.12);
				this.radial(x, y, 14, 2, 6, 0xff4a2a, 'spark', 0.2, 0.5);
				this.hurtValue = 1;
				this.shakeValue = Math.max(this.shakeValue, 0.4);
				break;
		}
	}

	update(dt: number): void {
		this.time += dt;
		for (const p of this.particles) {
			if (!p.active) {
				continue;
			}
			p.life -= dt;
			if (p.life <= 0) {
				p.active = false;
				continue;
			}
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			const drag = Math.pow(p.drag, dt * 60);
			p.vx *= drag;
			p.vy *= drag;
		}
		for (const list of [this.rings, this.bossBursts] as Array<Array<{ life: number }>>) {
			for (let i = list.length - 1; i >= 0; i -= 1) {
				list[i].life -= dt;
				if (list[i].life <= 0) {
					list.splice(i, 1);
				}
			}
		}
		this.shakeValue = Math.max(0, this.shakeValue - dt * 2.5);
		this.hurtValue = Math.max(0, this.hurtValue - dt * 2.2);
	}

	/** Corridor beams and the split's residue are below the actors. */
	drawGround(
		ctx: CanvasRenderingContext2D,
		layout: GridLayout,
		clip?: Path2D,
		tracers: readonly DoomBfgTracer[] = []
	): void {
		const S = layout.tileSize;
		drawMawTracers(ctx, tracers, layout, this.time, clip);
		for (const burst of this.bossBursts) {
			if (burst.kind === 'split-burst') {
				drawSplitBurst(
					ctx,
					layout.offsetX + burst.x * S,
					layout.offsetY + burst.y * S,
					S,
					burst.max - burst.life,
					'floor',
					clip
				);
			}
		}
	}

	/** Projectiles, lightning and every burst, drawn over the actors. */
	drawBolts(
		ctx: CanvasRenderingContext2D,
		bolts: readonly DoomStingBolt[],
		layout: GridLayout,
		time: number,
		clip: Path2D
	): void {
		const tile = layout.tileSize;
		for (const bolt of bolts) {
			const distance = Math.hypot(bolt.x - bolt.startX, bolt.y - bolt.startY);
			if (distance < 0.46) continue;
			drawStingNeedle(
				ctx,
				layout.offsetX + bolt.x * tile,
				layout.offsetY + bolt.y * tile,
				tile,
				time,
				bolt.seed,
				Math.atan2(bolt.vy, bolt.vx),
				distance * tile,
				clip
			);
		}
	}

	draw(
		ctx: CanvasRenderingContext2D,
		layout: GridLayout,
		shots: readonly DoomBfgShot[],
		tracers: readonly DoomBfgTracer[],
		mask?: Path2D | boolean,
		boss?: { x: number; y: number }
	): void {
		const clip = typeof mask === 'boolean' ? undefined : mask;
		const S = layout.tileSize;
		const X = (x: number) => layout.offsetX + x * S;
		const Y = (y: number) => layout.offsetY + y * S;
		drawMawTracers(ctx, tracers, layout, this.time, clip);
		for (const shot of shots) {
			const speed = Math.hypot(shot.vx, shot.vy) || 1;
			const dx = shot.vx / speed;
			const dy = shot.vy / speed;
			const distance = (BFG_SHOT_LIFETIME - shot.life) * speed;
			if (distance < 0.44) continue;
			const bx = boss ? boss.x - shot.x : 0;
			const by = boss ? boss.y - shot.y : 0;
			const range = boss && Math.abs(bx * dy - by * dx) < 0.25 ? (bx * dx + by * dy) * S : null;
			drawMawOrb(
				ctx,
				X(shot.x),
				Y(shot.y),
				S,
				this.time,
				Math.atan2(dy, dx),
				distance * S,
				range,
				clip
			);
		}
		ctx.save();
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.globalCompositeOperation = 'lighter';

		for (const ring of this.rings) {
			const k = ring.life / ring.max;
			const r = ring.radius * S * Math.sqrt(1 - k);
			ctx.globalAlpha = k;
			ctx.strokeStyle = rgba(ring.tint, 1);
			ctx.lineWidth = Math.max(1, ring.width * S * k);
			ctx.beginPath();
			ctx.arc(X(ring.x), Y(ring.y), Math.max(0.5, r), 0, TAU);
			ctx.stroke();
		}

		for (const p of this.particles) {
			if (!p.active) {
				continue;
			}
			const k = p.life / p.max;
			const x = X(p.x);
			const y = Y(p.y);
			if (p.kind === 'smoke') {
				ctx.globalCompositeOperation = 'source-over';
				const r = p.size * S * (1.6 - k);
				ctx.globalAlpha = k * 0.45;
				ctx.fillStyle = rgba(p.tint, 1);
				ctx.beginPath();
				ctx.arc(x, y, r, 0, TAU);
				ctx.fill();
				ctx.globalCompositeOperation = 'lighter';
			} else if (p.kind === 'debris') {
				ctx.globalCompositeOperation = 'source-over';
				ctx.globalAlpha = Math.min(1, k * 1.5);
				ctx.fillStyle = rgba(p.tint, 1);
				const s = p.size * S;
				ctx.fillRect(x - s / 2, y - s / 2, s, s * 0.7);
				ctx.fillStyle = rgba(0xff8a3a, k * 0.8);
				ctx.fillRect(x - s / 4, y - s / 4, s / 2, s / 3);
				ctx.globalCompositeOperation = 'lighter';
			} else {
				const r = Math.max(0.4, p.size * S * (0.4 + 0.6 * k));
				ctx.globalAlpha = k;
				ctx.drawImage(glowTexture(p.tint), x - r * 2, y - r * 2, r * 4, r * 4);
				ctx.fillStyle = 'rgba(255,255,240,0.9)';
				ctx.beginPath();
				ctx.arc(x, y, r * 0.45, 0, TAU);
				ctx.fill();
			}
		}
		ctx.restore();
		for (const burst of this.bossBursts) {
			const x = X(burst.x);
			const y = Y(burst.y);
			const age = burst.max - burst.life;
			if (burst.kind === 'split-burst') {
				drawSplitBurst(ctx, x, y, S, age, 'air', clip);
			} else if (burst.kind === 'bite') {
				drawBite(ctx, x, y, S, age, burst.heading, clip);
			} else {
				drawBossHit(ctx, x, y, S, age, burst.strength, clip);
			}
		}
	}

	private bossBurst(
		kind: BossBurstKind,
		x: number,
		y: number,
		life: number,
		strength = 1,
		heading = 0
	): void {
		this.bossBursts.push({ kind, x, y, life, max: life, heading, strength });
	}

	/** Red pulse around the screen edges after taking damage. */
	drawHurt(ctx: CanvasRenderingContext2D, width: number, height: number): void {
		if (this.hurtValue <= 0) {
			return;
		}
		ctx.save();
		const g = ctx.createRadialGradient(
			width / 2,
			height / 2,
			Math.min(width, height) * 0.35,
			width / 2,
			height / 2,
			Math.max(width, height) * 0.75
		);
		g.addColorStop(0, 'rgba(255,0,0,0)');
		g.addColorStop(1, `rgba(200,0,0,${0.45 * this.hurtValue})`);
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, width, height);
		ctx.restore();
	}

	private emit(
		x: number,
		y: number,
		vx: number,
		vy: number,
		life: number,
		size: number,
		tint: number,
		drag: number,
		kind: Particle['kind']
	): void {
		for (const p of this.particles) {
			if (!p.active) {
				p.x = x;
				p.y = y;
				p.vx = vx;
				p.vy = vy;
				p.life = life;
				p.max = life;
				p.size = size;
				p.tint = tint;
				p.drag = drag;
				p.kind = kind;
				p.active = true;
				return;
			}
		}
	}

	/** Radial burst; speeds in tiles per second, sizes in tiles. */
	private radial(
		x: number,
		y: number,
		n: number,
		vmin: number,
		vmax: number,
		tint: number,
		kind: Particle['kind'],
		lmin: number,
		lmax: number
	): void {
		for (let i = 0; i < n; i += 1) {
			const a = Math.random() * TAU;
			const v = vmin + Math.random() * (vmax - vmin);
			const size =
				kind === 'smoke'
					? 0.25 + Math.random() * 0.25
					: kind === 'debris'
						? 0.06 + Math.random() * 0.08
						: 0.05 + Math.random() * 0.07;
			this.emit(
				x,
				y,
				Math.cos(a) * v,
				Math.sin(a) * v,
				lmin + Math.random() * (lmax - lmin),
				size,
				tint,
				kind === 'smoke' ? 0.95 : 0.9,
				kind
			);
		}
	}

	private ring(
		x: number,
		y: number,
		radius: number,
		tint: number,
		life: number,
		width: number
	): void {
		this.rings.push({ x, y, radius, tint, life, max: life, width });
	}
}
