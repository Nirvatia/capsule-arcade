import type { GridService } from '../../logic/maze/GridService';
import type { DoomDirection } from '../../logic/doom/DoomGraph';
import type { DoomShape, DoomStateName } from '../../logic/doom/DoomBossModel';
import type { GridLayout } from '../maze/GridView';
import { dirAngle, lightGlow } from './hellGhost';
import { LavaDash } from './doomDashFx';
import { drawPhantomRift, drawPhantomShatter, PhantomBody } from './doomPhantomFx';
import { drawBoss } from './hellActors';
import type { BossMode, BossState } from './hellActors';

/** Everything the view needs about one body (the boss or its phase-3 echo). */
export interface BossSnapshot {
	/** Tile-center coordinates. */
	readonly x: number;
	readonly y: number;
	readonly phase: number;
	readonly state: DoomStateName;
	readonly shape: DoomShape;
	/** Where the body is heading (or aims, during a wind-up). */
	readonly dir: DoomDirection;
	/** Telegraph progress 0..1. */
	readonly progress: number;
	readonly alpha: number;
	/** 0..1 while the boss materialises at the start of the fight. */
	readonly intro: number;
	/** Angle toward the player: his eyes never leave him. */
	readonly look: number;
	/** 0..1 after taking a hit (he squeezes his eyes and recoils). */
	readonly hit: number;
	readonly stingFlash?: number;
	readonly mawFlash?: number;
	/** The phase-3 decoy: same body, cold violet and translucent. */
	readonly echo: boolean;
	readonly echoMotion?: 'appearing' | 'running' | 'shattering';
	/** He has just hit the hero: he gloats. */
	readonly gloat?: boolean;
}

/** What his body and face do now, from the fight's state (`hellActors.drawBoss`). */
function modeOf(snap: BossSnapshot, tele: number): { mode: BossMode; k: number } {
	if (snap.hit > 0.05) return { mode: 'hit', k: 1 - snap.hit };
	switch (snap.state) {
		case 'STUNNED':
			return { mode: 'stunned', k: 0 };
		case 'TRANSITION':
			return { mode: 'omen', k: 0.8 };
		case 'TELEGRAPH':
			// the dash's crouch, or the swell before a cast
			return snap.shape === 'wedge'
				? { mode: 'windup', k: Math.min(1, tele * 1.3) }
				: { mode: 'charge', k: tele };
		case 'ACTIVE':
			return snap.shape === 'wedge' ? { mode: 'windup', k: 1 } : { mode: 'cast', k: 0.3 };
		case 'RECOVER':
			return { mode: 'recover', k: 0 };
		default:
			return { mode: snap.gloat ? 'gloat' : 'chase', k: 0 };
	}
}

/** The Horned Tooth tracks the hero and changes its expression with the fight. The third phase has a torn bone mask, crimson jaw and obsidian horns. */
export class HellBlinkyView {
	private lava = new LavaDash();
	private readonly phantom = new PhantomBody();
	private layout: GridLayout | null = null;
	private heading = 0;
	private dashHeading = 0;

	reset(): void {
		this.lava = new LavaDash();
		this.layout = null;
	}

	private checkLayout(layout: GridLayout): void {
		const previous = this.layout;
		if (
			previous &&
			(previous.tileSize !== layout.tileSize ||
				previous.offsetX !== layout.offsetX ||
				previous.offsetY !== layout.offsetY)
		)
			this.reset();
		this.layout = layout;
	}

	drawEchoWake(
		ctx: CanvasRenderingContext2D,
		layout: GridLayout,
		time: number,
		clip?: Path2D
	): void {
		this.checkLayout(layout);
		ctx.save();
		if (clip) ctx.clip(clip);
		ctx.globalAlpha *= 0.85;
		this.lava.drawFloor(ctx, layout.tileSize, time, true);
		this.lava.drawAir(ctx, layout.tileSize, time, true, this.heading);
		ctx.restore();
	}

	draw(
		ctx: CanvasRenderingContext2D,
		snap: BossSnapshot,
		layout: GridLayout,
		time: number,
		clip?: Path2D,
		grid?: GridService
	): void {
		this.checkLayout(layout);
		const S = layout.tileSize;
		const phase = Math.min(3, Math.max(1, Math.floor(snap.phase))) as 1 | 2 | 3;
		const intro = Math.min(1, Math.max(0, snap.intro));
		const tele = snap.state === 'TELEGRAPH' ? snap.progress : 0;
		const stunned = snap.state === 'STUNNED';
		const transition = snap.state === 'TRANSITION';
		const dash = snap.state === 'ACTIVE' && snap.shape === 'wedge';
		const dashTele = snap.state === 'TELEGRAPH' && snap.shape === 'wedge';
		const heading = dirAngle(snap.dir);
		this.heading = heading;
		if (dash || dashTele) this.dashHeading = heading;
		const cx = layout.offsetX + snap.x * S;
		const cy = layout.offsetY + snap.y * S;
		let x = cx;
		let y = cy;
		if (dashTele) {
			const back = S * 0.2 * Math.min(1, tele * 2);
			x -= Math.cos(heading) * back;
			y -= Math.sin(heading) * back;
		}
		const lava = this.lava;
		lava.update(cx, cy, dashTele, dash, snap.progress, time, S);
		const morph = lava.morph;

		ctx.save();
		if (clip) ctx.clip(clip);
		if (snap.echo) ctx.globalAlpha *= 0.85;
		lava.drawFloor(ctx, S, time, snap.echo);
		ctx.globalAlpha *= snap.alpha;
		if (dashTele) {
			const dx = Math.round(Math.cos(heading));
			const dy = Math.round(Math.sin(heading));
			const col = Math.floor(snap.x);
			const row = Math.floor(snap.y);
			let reach = 0.55;
			for (let step = 1; step <= 3; step++) {
				if (grid && !grid.isWalkable(col + step * dx, row + step * dy)) break;
				reach += 1;
			}
			lava.drawCrouch(ctx, x, y, S, snap.echo, heading, time, reach);
		}
		if (!snap.echo) lava.drawBrake(ctx, S, time, this.dashHeading);
		ctx.restore();

		if (snap.echoMotion === 'shattering') {
			drawPhantomShatter(ctx, cx, cy, S, 1 - snap.alpha, heading, clip);
			ctx.save();
			if (clip) ctx.clip(clip);
			lava.drawAir(ctx, S, time, true, heading);
			ctx.restore();
			return;
		}
		if (snap.echoMotion === 'appearing') drawPhantomRift(ctx, cx, cy, S, snap.alpha, clip);
		if (snap.alpha <= 0.01) return;

		const shiver = (transition ? 0.08 : 0) + (stunned ? 0.03 : 0);
		if (shiver > 0) {
			x += Math.sin(time * 90) * S * 0.5 * shiver;
			y += Math.cos(time * 77) * S * 0.5 * shiver;
		}

		ctx.save();
		ctx.globalAlpha *= snap.alpha * (snap.echo ? 0.88 : 1) * (0.3 + 0.7 * intro);

		// The body shrinks as it turns into the ball.
		if (morph < 0.999) {
			const { mode, k } = modeOf(snap, tele);
			const state: BossState = {
				dir: snap.dir,
				phase,
				mode,
				...(snap.echo && { echo: true }),
				k,
				look: { x: Math.cos(snap.look), y: Math.sin(snap.look) }
			};
			const size = (0.3 + 0.7 * intro) * (1 - 0.4 * morph);
			const bodyTime = time * (stunned ? 0.35 : 1);
			ctx.save();
			ctx.globalAlpha *= Math.pow(1 - morph, 0.7);
			if (clip && (snap.echo || dashTele || morph > 0)) ctx.clip(clip);
			ctx.translate(x, y);
			ctx.scale(size, size);
			ctx.translate(-x, -y);
			if (snap.echo) this.phantom.draw(ctx, x, y, S, bodyTime, state, heading);
			else drawBoss(ctx, x, y, S, bodyTime, state);
			ctx.restore();
		}
		if (morph > 0.005) lava.drawBall(ctx, x, y, S, heading, phase, time, snap.echo, snap.hit, clip);
		if (snap.stingFlash && !snap.echo) {
			lightGlow(ctx, x, y, S * 0.46, '102,244,255', 0.48 * snap.stingFlash);
		}
		if (snap.mawFlash && !snap.echo) {
			lightGlow(ctx, x, y, S * 0.55, '116,255,158', 0.55 * snap.mawFlash);
		}
		if (clip) ctx.clip(clip);
		lava.drawAir(ctx, S, time, snap.echo, this.dashHeading);
		if (!snap.echo) lava.drawSteam(ctx, S, time, 0.7);
		ctx.restore();
	}
}
