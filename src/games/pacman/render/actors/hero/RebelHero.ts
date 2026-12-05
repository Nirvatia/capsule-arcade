import { clamp01, NO_FEEL } from './Hero';
import type { HeroFeel, HeroState } from './Hero';
import { drawRebel, drawRebelBody, REBEL_BODY_RATIO } from './rebelArt';
import type { RebelFace, RebelKind, RebelPose } from './rebelArt';
import {
	paintRebelCharge,
	paintRebelImpact,
	paintRebelKnockout,
	paintRebelPortal
} from './rebelFx';
import { FLOW } from '../../../config/flowConfig';
import { drawSeasonKnockout, drawSeasonRebel, drawSeasonRebelBody } from './seasonRebelArt';

type Ctx = CanvasRenderingContext2D;
interface Point {
	readonly x: number;
	readonly y: number;
}
interface TrailPoint extends Point {
	readonly angle: number;
}

const BUMP = 0.24;
const TURN = 0.18;
const KICK = 0.32;
const KNOCKOUT = FLOW.death.shatter;
const UPDATED_ART_SCALE = 1.05;
const SHUT_EYES = 0.09;

export class RebelHero {
	readonly paintsShadow = true;
	private feel: HeroFeel & { readonly shadow?: boolean } = NO_FEEL;
	private tile = 1;
	private state: HeroState | null = null;
	private time = 0;
	private distance = 0;
	private death = 0;
	private poweredAt = -Infinity;
	private biteAt = -Infinity;
	private gulpAt = -Infinity;
	private bumpAt = -Infinity;
	private turnAt = -Infinity;
	private previousHeading = 0;
	private kickAt = -Infinity;
	private ball = false;
	private ballChanged = -Infinity;
	private sink = 0;
	private charge = 0;
	private trail: TrailPoint[] = [];
	private portalEntry: Point | null = null;
	private portalExit: Point | null = null;
	private portalAt = -Infinity;
	private eyeX = 0;
	private eyeY = 0;
	private seasonal = false;
	private stance = 0;
	private accent: 'snap' | 'touchWink' | null = null;
	private accentAt = -Infinity;

	constructor(private readonly kind: RebelKind) {}

	setSeasonArt(seasonal: boolean): void {
		if (seasonal === this.seasonal) return;
		this.seasonal = seasonal;
		this.cutTrail();
		this.stance = 0;
		this.accent = null;
	}

	playAccent(accent: 'snap' | 'touchWink'): void {
		this.accent = accent;
		this.accentAt = this.time;
	}

	setFeel(feel: HeroFeel & { readonly shadow?: boolean }): void {
		this.feel = feel;
	}

	setRadius(radius: number): void {
		this.tile = (radius / REBEL_BODY_RATIO) * (this.seasonal ? UPDATED_ART_SCALE : 1);
	}

	setSink(sink: number): void {
		this.sink = clamp01(sink);
	}

	setCharge(charge: number): void {
		this.charge = clamp01(charge);
	}

	setBall(ball: boolean): void {
		if (this.ball === ball) return;
		this.ball = ball;
		this.ballChanged = this.time;
		this.cutTrail();
	}

	teleport(): void {
		this.portalEntry = this.state;
		this.portalExit = null;
		this.portalAt = this.time;
		this.cutTrail();
	}

	cutTrail(): void {
		this.trail = [];
	}

	reset(): void {
		this.state = null;
		this.time = this.distance = this.death = 0;
		this.charge = this.sink = this.eyeX = this.eyeY = 0;
		this.poweredAt =
			this.biteAt =
			this.gulpAt =
			this.bumpAt =
			this.turnAt =
			this.kickAt =
				-Infinity;
		this.portalEntry = this.portalExit = null;
		this.ball = false;
		this.ballChanged = this.portalAt = -Infinity;
		this.cutTrail();
		this.stance = 0;
		this.accent = null;
	}

	turnKick(fromAngle: number): void {
		if (!this.feel.smear) return;
		this.previousHeading = fromAngle;
		this.turnAt = this.time;
	}

	bump(): void {
		if (this.feel.bump) this.bumpAt = this.time;
	}

	kick(): void {
		this.kickAt = this.time;
	}

	gulp(): void {
		this.gulpAt = this.time;
	}

	eat(): void {
		this.biteAt = this.time;
	}

	update(dt: number, state: HeroState): void {
		const last = this.state;
		this.state = state;
		this.time += dt;
		this.stance += (Number(state.moving) - this.stance) * Math.min(1, dt * 13);
		if (state.dying) {
			this.death += dt;
			this.cutTrail();
			return;
		}
		this.death = 0;
		if (state.power && !last?.power) this.poweredAt = this.time;
		const warp = this.time - this.portalAt < 0.14;
		const step = last ? Math.hypot(state.x - last.x, state.y - last.y) / this.tile : 0;
		if (warp && this.portalEntry && !this.portalExit && step > 0.55) this.portalExit = state;
		if (step > 1.5) this.cutTrail();
		if (step <= 1.5) this.distance += step;
		const echo = this.hasBlitzTrail(state);
		if (!this.ball && !echo) this.trail.length = 0;
		if (last && (this.ball || echo) && step > 0 && step <= 0.6) {
			const seen = this.trail.at(-1);
			if (!seen || Math.hypot(last.x - seen.x, last.y - seen.y) > this.tile * 0.14) {
				this.trail.push({ x: last.x, y: last.y, angle: last.angle });
				if (this.trail.length > 3) this.trail.shift();
			}
		}

		const look = state.look ?? state.angle;
		const gaze = this.feel.gaze ? Math.min(1, dt * 18) : 1;
		this.eyeX += ((this.feel.eye ? Math.cos(look) : 0) - this.eyeX) * gaze;
		this.eyeY += ((this.feel.eye ? Math.sin(look) : 0) - this.eyeY) * gaze;
	}

	draw(ctx: Ctx): void {
		const st = this.state;
		if (!st) return;
		const { x, y, angle } = st;
		const S = this.tile;
		const t = this.time;
		if (st.dying) {
			this.drawDeath(ctx, x, y);
			return;
		}

		const portalFade = 1 - clamp01((t - this.portalAt) / 0.25);
		if (this.portalEntry && portalFade > 0) {
			paintRebelPortal(ctx, this.portalEntry.x, this.portalEntry.y, S, t, portalFade);
			const exit = this.portalExit ?? st;
			paintRebelPortal(ctx, exit.x, exit.y, S, t + 1.2, portalFade);
		}
		const ballAge = t - this.ballChanged;
		const morph = clamp01(ballAge / 0.16);
		const pose = this.pose(st);
		if (this.ball || (this.hasBlitzTrail(st) && st.moving)) {
			const paintTrail = this.seasonal ? drawSeasonRebelBody : drawRebelBody;
			for (const [i, p] of this.trail.entries()) {
				const trailAge = (this.trail.length - i) / 4;
				paintTrail(ctx, p.x, p.y, S, t, {
					hero: this.kind,
					ball: this.ball,
					ghostCol: this.ball ? undefined : '#68eafa',
					stance: 1,
					stride: (this.distance - trailAge) * 9,
					tailAngle: p.angle + Math.PI,
					dist: this.distance - trailAge,
					scaleMul: 0.9 - trailAge * 0.4,
					alpha: 0.35 - trailAge * 0.27,
					shadow: false,
					oy: -4 - trailAge * 8
				});
			}
		}
		const launch = this.ball
			? Math.sin(Math.PI * this.sink) * 0.18 + Math.sin(Math.PI * morph) * 0.1
			: 0;
		const scale = this.ball ? 0.86 + morph * 0.14 : ballAge < 0.16 ? 0.84 + morph * 0.16 : 1;
		const accent = st.snapping
			? 'snap'
			: this.seasonal && this.accent && t - this.accentAt < 0.3
				? this.accent
				: pose.faceMode;
		const drawPose = {
			...pose,
			ball: this.ball,
			scaleMul: scale * (1 - 0.7 * this.sink) * (1 - 0.65 * portalFade),
			oy: (pose.oy ?? 0) - launch * 100,
			alpha: 1 - 0.9 * this.sink,
			flash: Math.max(pose.flash ?? 0, ballAge < 0.16 ? 0.65 * (1 - morph) : 0),
			shadow: this.feel.shadow,
			stance: accent === 'snap' ? 0.1 : this.stance,
			stride: this.distance * 9,
			tailAngle: this.stance > 0.08 ? angle + Math.PI : undefined,
			whip: pose.earWhip
		};
		if (this.seasonal) drawSeasonRebel(ctx, x, y, S, t, { ...drawPose, faceMode: accent });
		else drawRebel(ctx, x, y, S, t, drawPose);
		const impact = (t - this.bumpAt) / BUMP;
		if (impact < 1 && this.feel.puff)
			paintRebelImpact(ctx, this.kind, x, y, S, angle, impact, pose.faceMode === 'puff');
		if (this.charge > 0.02) paintRebelCharge(ctx, x, y, S, angle, t, this.charge);
	}

	private hasBlitzTrail(state: HeroState): boolean {
		return this.seasonal && this.kind === 'blitz' && state.power && state.season !== 'hell';
	}

	private pose(st: HeroState): RebelPose {
		const t = this.time;
		const vx = Math.cos(st.angle);
		const vy = Math.sin(st.angle);
		const corner = 1 - clamp01((t - this.turnAt) / TURN);
		const impact = 1 - clamp01((t - this.bumpAt) / BUMP);
		const kick = clamp01((t - this.kickAt) / KICK);
		const charge = this.charge * this.charge * (3 - 2 * this.charge);
		const powerOn = clamp01((t - this.poweredAt) / 0.3);
		const bite = (t - this.biteAt) / 0.23;
		const gulp = (t - this.gulpAt) / 0.11;
		const turnSign = Math.sin(st.angle - this.previousHeading);
		let faceMode: RebelFace = 'normal';
		let eatOpen = 0;
		let sxExtra = 1;
		let syExtra = 1;
		let ox = 0;
		let oy = 0;
		let flash = st.power ? (1 - powerOn) * 0.85 : 0;
		let bfgRim = charge;
		if (charge > 0.02) {
			faceMode = 'focus';
			ox = Math.sin(t * 68) * 2.2 * charge;
			sxExtra = syExtra = 1 + charge * 0.08;
		} else if (kick < 1) {
			const recoil = Math.exp(-kick * 6.5) * Math.cos(kick * 10);
			faceMode = kick < 0.42 ? 'winceIn' : 'normal';
			ox = -vx * recoil * 18;
			oy = -vy * recoil * 18;
			sxExtra = 1 - recoil * 0.14;
			syExtra = 1 + recoil * 0.12;
			flash = Math.max(flash, (1 - kick) * 0.65);
			bfgRim = Math.max(0, 1 - kick * 3);
		} else if (impact > 0) {
			faceMode = Math.abs(vy) > 0.6 ? 'puff' : this.kind === 'blitz' ? 'wince' : 'winceIn';
			const squash = Math.sin((1 - impact) * Math.PI);
			ox = vx * squash * 8;
			oy = vy * squash * 8;
			sxExtra = 1 - 0.24 * squash;
			syExtra = 1 + 0.22 * squash;
		} else if (bite < 1) {
			faceMode = 'eat';
			eatOpen = Math.sin(bite * Math.PI);
			sxExtra = syExtra = 1 + eatOpen * 0.14;
		} else if (bite < 1.6) {
			faceMode = 'happy';
			const bounce = Math.sin(((bite - 1) / 0.6) * Math.PI) * 0.1;
			sxExtra = 1 - bounce * 0.6;
			syExtra = 1 + bounce;
		} else if (gulp < 1) {
			faceMode = 'gulp';
			eatOpen = Math.sin(gulp * Math.PI) * 0.55;
		}
		if (Math.abs(vy) > Math.abs(vx) && (impact > 0 || kick < 1)) {
			[sxExtra, syExtra] = [syExtra, sxExtra];
		}
		const buffPop = st.power ? 1 + Math.sin(powerOn * Math.PI) * 0.14 : 1;
		return {
			hero: this.kind,
			run: st.moving && charge <= 0.02 && kick >= 1 && impact <= 0 ? 1 : 0,
			vx,
			vy,
			look: { x: this.eyeX, y: this.eyeY },
			dist: this.distance,
			corner,
			earWhip: corner * turnSign * 0.5 + impact * 0.85,
			faceMode,
			eatOpen,
			ox,
			oy,
			flash,
			bfgRim,
			eatGlow: eatOpen * (faceMode === 'eat' ? 0.9 : 0.5),
			sxExtra: sxExtra * buffPop,
			syExtra: syExtra * buffPop,
			overdrive: st.power,
			buffBlink: st.ending,
			blink: Number((t + (this.kind === 'blitz' ? 0 : 1.1)) % 3.2 > 3.2 - SHUT_EYES),
			sparks: this.feel.puff
		};
	}

	private drawDeath(ctx: Ctx, x: number, y: number): void {
		const u = clamp01(this.death / KNOCKOUT);
		if (u < 0.46) {
			const stop = 1 - clamp01(u / 0.28);
			const collapse = clamp01((u - 0.28) / 0.18);
			const render = this.seasonal ? drawSeasonRebel : drawRebel;
			render(ctx, x, y, this.tile, this.time, {
				hero: this.kind,
				faceMode: 'ko',
				ox: Math.sin(this.time * 74) * 3 * stop,
				scaleMul: 1 - 0.84 * collapse * collapse,
				flash: 0.55 * stop + collapse,
				shadow: false
			});
		} else if (u < 1) {
			const fade = (u - 0.46) / 0.54;
			if (this.seasonal) drawSeasonKnockout(ctx, this.kind, x, y, this.tile, this.time, fade);
			else paintRebelKnockout(ctx, this.kind, x, y, this.tile, fade);
		}
	}
}
