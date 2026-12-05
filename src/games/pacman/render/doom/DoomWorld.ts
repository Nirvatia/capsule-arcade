// The hell's world on screen: the camera, the flesh scene (baked once in `fleshBake`, moved in
// `fleshLive`) and the screen-space post effects (mist, ash dust, embers storm, hellish night
// with lights).
import { boardPlacement } from '../common/boardScale';
import { largeBoardHudLayoutFor } from '../../config/hudLayout';
import type { GridMatrix } from '../../config/gridConfig';
import { isTeleportToken } from '../../config/gridConfig';
import type { GridLayout } from '../maze/GridView';
import { DoomLightmap } from './DoomLightmap';
import { DOOM_BG, DOOM_TILE } from './DoomBake';
import { bakeFlesh, FRAME, isHellGrate, MX, MY, SCENE_TILE } from './fleshBake';
import type { AbyssBoss, AbyssFrame } from './abyssLair';
import type { CordLook } from './fleshBake';
import { MoodBuffer } from '../common/moodBuffer';
import { FleshLive, heartbeat } from './fleshLive';
import {
	fogTexture,
	glowTexture,
	litTexture,
	streakTexture,
	vignetteTexture,
	washTexture
} from './DoomSprites';

const T = DOOM_TILE;
/** World units per logical scene unit. The maze bitmap can use twice that density. */
const SCENE_SCALE = T / SCENE_TILE;
const SHADE_SCALE = 0.25;
const SHADE_INTERVAL_MS = 30;
const BACKDROP_INTERVAL_MS = 1000 / 60;
const FOG_LIFE = 0.85;

export type MoodStyleId = 'cord' | 'torch' | 'pulse';

/** How the night and the ash storm look (the owner's redesign for the cord maze). */
export interface MoodStyle {
	readonly name: string;
	/** Darkness at full night, 0..1, and its colour (it multiplies the world). */
	readonly night: number;
	readonly shade: string;
	/** How much of the cord's own glow stays through the dark, 0..1. */
	readonly cord: number;
	/** How far ahead of the player a second light reaches, in tiles (0: none). */
	readonly headlight: number;
	/** How far the dark recedes on each heartbeat, 0..1. */
	readonly beat: number;
	/** The ash storm's tint and strength. */
	readonly storm: string;
	readonly stormAlpha: number;
}

export const MOOD_STYLES: Readonly<Record<MoodStyleId, MoodStyle>> = {
	cord: {
		name: 'Свет шнура',
		night: 0.62,
		shade: 'rgb(70,42,44)',
		cord: 0.9,
		headlight: 0,
		beat: 0.1,
		storm: 'rgb(120,44,24)',
		stormAlpha: 0.12
	},
	torch: {
		name: 'Факел',
		night: 0.8,
		shade: 'rgb(56,34,34)',
		cord: 0.35,
		headlight: 2.6,
		beat: 0,
		storm: 'rgb(120,44,24)',
		stormAlpha: 0.1
	},
	pulse: {
		name: 'Пульс',
		night: 0.7,
		shade: 'rgb(64,36,40)',
		cord: 0.6,
		headlight: 0,
		beat: 0.45,
		storm: 'rgb(130,40,24)',
		stormAlpha: 0.14
	}
};

export interface DoomLight {
	readonly x: number;
	readonly y: number;
	readonly r: number;
	readonly tint: number;
	readonly a: number;
}

interface Mist {
	x: number;
	y: number;
	w: number;
	h: number;
	v: number;
	alpha: number;
}

interface Dust {
	alpha: number;
	px: number;
	py: number;
	v: number;
	ph: number;
	sz: number;
}

interface Flake {
	st: boolean;
	s: number;
	px: number;
	py: number;
	vx: number;
	vy: number;
	ph: number;
	alpha: number;
	rot: number;
	im: HTMLCanvasElement;
}

function img(
	ctx: CanvasRenderingContext2D,
	c: HTMLCanvasElement,
	x: number,
	y: number,
	w: number,
	h: number,
	a = 1,
	add = false
): void {
	if (a <= 0) {
		return;
	}
	ctx.globalAlpha = a > 1 ? 1 : a;
	ctx.globalCompositeOperation = add ? 'lighter' : 'source-over';
	ctx.drawImage(c, x, y, w, h);
}

export class DoomWorld {
	private readonly S: GridMatrix;
	private readonly R: number;
	private readonly C: number;
	/** Portals, pickups and the lair: sources of the maze light map. */
	private readonly mazeLights: DoomLight[] = [];
	private readonly lightmap: DoomLightmap;
	private shade: HTMLCanvasElement | null = null;
	private shadeKey = '';
	private nextShadeAt = 0;
	private backdrop: CanvasRenderingContext2D | null = null;
	private nextBackdropAt = 0;
	private readonly fogs: Array<{
		x: number;
		y: number;
		age: number;
		sparks: Array<{ a: number; v: number; s: number; up: number }>;
	}> = [];
	private readonly mist: Mist[];
	private readonly dust: Dust[];
	private flakes: Flake[] = [];
	private readonly motion: number;
	private vw = 0;
	private vh = 0;
	private dpr = 1;
	private sc = 1;
	private wx = 0;
	private wy = 0;
	private t = 0;
	private d = 0;
	private stormV = 0;
	private stormT = 0;
	private nightV = 0;
	private nightT = 0;
	/** How far the lair's gate is open, 0 (shut) .. 1. */
	private gateOpen = 0;

	setGateOpen(open: number): void {
		this.gateOpen = open;
	}

	/** The flesh scene: baked the first time the world is drawn (it takes a moment). */
	private scene: FleshLive | null = null;
	private detailScale: 1 | 2 = 1;
	private atmosphereClip: Path2D | null = null;
	private readonly mood = new MoodBuffer();
	private styleId: MoodStyleId = 'cord';

	constructor(
		S: GridMatrix,
		pickupTiles: ReadonlyArray<{ x: number; y: number }>,
		private readonly cordLook: Partial<CordLook> = {},
		private readonly fixedDetail?: 1 | 2
	) {
		this.S = S;
		this.R = S.length;
		this.C = S[0].length;
		const reduce =
			typeof window !== 'undefined' &&
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion:reduce)').matches;
		this.motion = reduce ? 0.2 : 1;

		this.S.forEach((row, r) =>
			row.forEach((tt, c) => {
				if (isTeleportToken(tt)) {
					this.mazeLights.push({ x: c + 0.5, y: r + 0.5, r: 2.5, tint: 0x5ae6ff, a: 0.8 });
				}
			})
		);
		for (const tile of pickupTiles) {
			this.mazeLights.push({ x: tile.x + 0.5, y: tile.y + 0.5, r: 2.5, tint: 0xff7a2a, a: 0.8 });
		}
		this.mazeLights.push({
			x: Math.floor((this.C - 1) / 2) + 0.5,
			y: Math.floor((this.R - 1) / 2) + 0.5,
			r: 4,
			tint: 0xffd9a0,
			a: 0.55
		});
		this.lightmap = new DoomLightmap(S);
		this.mist = [0, 1, 2, 3].map((i) => ({
			x: 0,
			y: 0,
			w: 0,
			h: 0,
			v: 0.15 + i * 0.04,
			alpha: 0.1
		}));
		this.dust = Array.from({ length: 80 }, () => ({
			alpha: 0.3 + Math.random() * 0.3,
			px: Math.random(),
			py: Math.random(),
			v: 0.0004 + Math.random() * 0.0004,
			ph: Math.random() * 6,
			sz: 0
		}));
	}

	/** Adds the light-map sources of weapon pickups placed after the world was built. */
	addPickupLights(pickupTiles: ReadonlyArray<{ x: number; y: number }>): void {
		if (pickupTiles.length > 0) this.nextShadeAt = this.nextBackdropAt = 0;
		for (const tile of pickupTiles) {
			this.mazeLights.push({ x: tile.x + 0.5, y: tile.y + 0.5, r: 2.5, tint: 0xff7a2a, a: 0.8 });
		}
	}

	/** Board placement for the grid views: one tile = DOOM_TILE world units. */
	get layout(): GridLayout {
		return { tileSize: T * this.sc, offsetX: this.wx, offsetY: this.wy };
	}

	/** Ash storm and hellish night ease in and out like the prototype toggles. */
	get moodStyle(): MoodStyle {
		return MOOD_STYLES[this.styleId];
	}

	setMoodStyle(id: MoodStyleId): void {
		if (id !== this.styleId) {
			this.nextShadeAt = 0;
			this.shadeKey = '';
			this.nextBackdropAt = 0;
		}
		this.styleId = id;
	}

	setMood(storm: boolean, night: boolean): void {
		this.stormT = storm ? 1 : 0;
		this.nightT = night ? 1 : 0;
	}

	resize(vw: number, vh: number, dpr: number): void {
		if (vw === this.vw && vh === this.vh && dpr === this.dpr) {
			return;
		}
		const first = this.vw === 0;
		this.vw = vw;
		this.vh = vh;
		this.dpr = dpr;
		this.nextShadeAt = 0;
		this.shadeKey = '';
		this.nextBackdropAt = 0;
		const hud = largeBoardHudLayoutFor(vw, vh);
		const board = boardPlacement(vw, vh, this.C, this.R, T, hud.top, hud.bottom, hud.heightShare);
		this.sc = board.scale;
		this.wx = board.x;
		this.wy = board.y;
		const detailScale = this.fixedDetail ?? (T * this.sc * dpr > SCENE_TILE ? 2 : 1);
		if (detailScale !== this.detailScale) {
			this.detailScale = detailScale;
			this.scene = null;
		}
		this.atmosphereClip = this.buildAtmosphereClip();
		const W = Math.max(vw, vh);
		this.mist.forEach((f, i) => {
			f.w = W * 0.8;
			f.h = W * 0.5;
			f.y = vh * (0.15 + i * 0.22);
		});
		this.dust.forEach((p) => (p.sz = 64 * this.sc * (0.035 + Math.random() * 0.05)));
		if (first) {
			this.flakes = this.makeFlakes();
		}
	}

	/** Group adjacent grates so the screen wash has no seams inside a corridor. */
	private buildAtmosphereClip(): Path2D {
		const path = new Path2D();
		const size = T * this.sc;
		path.rect(0, 0, this.vw, this.vh);
		for (let row = 0; row < this.R; row += 1) {
			let start = -1;
			for (let col = 0; col <= this.C; col += 1) {
				if (isHellGrate(this.S, col, row)) {
					if (start < 0) start = col;
				} else if (start >= 0) {
					path.rect(this.wx + start * size, this.wy + row * size, (col - start) * size, size);
					start = -1;
				}
			}
		}
		return path;
	}

	update(dt: number): void {
		const ms = Math.min(Math.max(dt * 1000, 0), 100);
		const k = this.motion;
		this.t += (ms / 1000) * k;
		this.d = ms * 0.06 * k;
		const d = this.d;
		const t = this.t;
		for (const f of this.mist) {
			f.x += f.v * d * (1 + 6 * this.stormV);
			f.alpha = 0.1 + 0.22 * this.stormV;
			if (f.x > this.vw + f.w / 2) {
				f.x = -f.w / 2;
			}
		}
		const ez = Math.min(1, 0.04 * d);
		this.stormV += (this.stormT - this.stormV) * ez;
		this.nightV += (this.nightT - this.nightV) * ez;
		if (Math.abs(this.stormV - this.stormT) < 0.001) this.stormV = this.stormT;
		if (Math.abs(this.nightV - this.nightT) < 0.001) this.nightV = this.nightT;
		if (this.stormV > 0.02) {
			for (const p of this.flakes) {
				p.alpha = this.stormV * (p.st ? 0.6 : 0.95) * (0.7 + 0.3 * Math.sin(t * 6 + p.ph));
				p.px += p.vx * d * this.stormV + Math.sin(t * 2 + p.ph) * 0.4;
				p.py += p.vy * d * this.stormV;
				if (p.py < -30) {
					p.py = this.vh + 30;
					p.px = Math.random() * this.vw;
				}
				if (p.px > this.vw + 30) {
					p.px = -30;
				}
			}
		}
		for (const p of this.dust) {
			p.py += p.v * d * 16;
			p.px += Math.sin(t * 0.9 + p.ph) * 0.0004;
			if (p.py > 1.03) {
				p.py = -0.03;
				p.px = Math.random();
			}
		}
		for (let i = this.fogs.length - 1; i >= 0; i -= 1) {
			this.fogs[i].age += ms / 1000;
			if (this.fogs[i].age >= FOG_LIFE) {
				this.fogs.splice(i, 1);
			}
		}
	}

	/** Precompose the expensive, opaque night backdrop at display resolution, under the live actors. */
	drawBackdrop(
		ctx: CanvasRenderingContext2D,
		cache: boolean,
		paint: (target: CanvasRenderingContext2D) => void
	): void {
		if (!cache || this.vw <= 0 || this.vh <= 0) {
			this.nextBackdropAt = 0;
			paint(ctx);
			return;
		}
		this.backdrop ??= document.createElement('canvas').getContext('2d', { alpha: false });
		const target = this.backdrop;
		if (!target) {
			paint(ctx);
			return;
		}
		const { canvas } = target;
		const width = Math.max(1, Math.round(this.vw * this.dpr));
		const height = Math.max(1, Math.round(this.vh * this.dpr));
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
			this.nextBackdropAt = 0;
		}
		const now = performance.now();
		if (now + 0.5 >= this.nextBackdropAt) {
			target.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
			paint(target);
			// Keep the cadence on refresh rates that are not a multiple of 60 Hz.
			const lastTick = this.nextBackdropAt;
			this.nextBackdropAt =
				(lastTick > now - BACKDROP_INTERVAL_MS ? lastTick : now) + BACKDROP_INTERVAL_MS;
		}
		ctx.drawImage(canvas, 0, 0, width / this.dpr, height / this.dpr);
	}

	/** The flesh scene: ground, maze, walls and what moves in them. Leaves the context untransformed. */
	drawWorld(ctx: CanvasRenderingContext2D, abyss?: AbyssFrame): void {
		this.scene ??= new FleshLive(bakeFlesh(this.S, this.cordLook, this.detailScale));
		this.scene.setGate(this.gateOpen);
		ctx.save();
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';
		const k = this.sc * SCENE_SCALE;
		const view = { x: -this.wx / k + MX, y: -this.wy / k + MY, w: this.vw / k, h: this.vh / k };
		// the baked ground covers any usual screen; the plain fill is for one wider than it
		const covered =
			view.x >= FRAME.x0 &&
			view.y >= FRAME.y0 &&
			view.x + view.w <= FRAME.x0 + FRAME.w &&
			view.y + view.h <= FRAME.y0 + FRAME.h;
		if (!covered) {
			ctx.fillStyle = DOOM_BG;
			ctx.fillRect(0, 0, this.vw, this.vh);
		}
		ctx.translate(this.wx, this.wy);
		// the scene is drawn at 32 to a tile with the maze's corner at (MX, MY)
		ctx.scale(k, k);
		ctx.translate(-MX, -MY);
		this.scene.draw(ctx, this.t, view, abyss);
		ctx.restore();
	}

	drawLairAir(
		ctx: CanvasRenderingContext2D,
		abyss: AbyssFrame,
		boss: AbyssBoss | null = null
	): boolean {
		if (!this.scene) return false;
		ctx.save();
		ctx.translate(this.wx, this.wy);
		const k = this.sc * SCENE_SCALE;
		ctx.scale(k, k);
		ctx.translate(-MX, -MY);
		const drewBoss = this.scene.drawLairAir(ctx, abyss, this.t, boss);
		ctx.restore();
		return drewBoss;
	}

	/**
	 * Atmosphere under the actors: the dust, then mist, light, wash and the ash storm's tint
	 * (two passes, see `MoodBuffer`), then the hellish night. At night the darkness is cut away by a per-tile light map that spreads along
	 * corridors and stops at walls; `actorLights` (tile-center coordinates, radius in
	 * tiles) are added to the maze's own lights.
	 */
	drawMood(ctx: CanvasRenderingContext2D, actorLights: readonly DoomLight[] = []): void {
		const vw = this.vw;
		const vh = this.vh;
		const t = this.t;
		ctx.save();
		if (this.atmosphereClip) ctx.clip(this.atmosphereClip, 'evenodd');
		const pg = glowTexture(0xa89a90);
		for (const p of this.dust) {
			img(ctx, pg, p.px * vw - p.sz / 2, p.py * vh - p.sz / 2, p.sz, p.sz, p.alpha);
		}
		this.mood.draw(ctx, vw, vh, this.paintAtmosphere);
		ctx.restore();
		// darker than the prototype's red wash so the light map actually reads as light
		const st = this.moodStyle;
		const beat = Math.min(1, heartbeat(t));
		const na = st.night * (1 - st.beat * beat) * this.nightV;
		if (na > 0) {
			ctx.save();
			ctx.globalCompositeOperation = 'multiply';
			ctx.globalAlpha = na;
			ctx.drawImage(this.shadeLayer(actorLights), 0, 0, vw, vh);
			if (this.scene && st.cord > 0) {
				// what glows by itself is not darkened: the cord keeps the maze readable
				ctx.globalCompositeOperation = 'source-over';
				ctx.globalAlpha = 1;
				ctx.translate(this.wx, this.wy);
				const k = this.sc * SCENE_SCALE;
				ctx.scale(k, k);
				ctx.translate(-MX, -MY);
				this.scene.drawCord(ctx, t, st.cord * this.nightV);
			}
			ctx.restore();
		}
	}

	/** Mist, light, wash and the ash storm's tint, in screen space (see `MoodBuffer`). */
	private readonly paintAtmosphere = (ctx: CanvasRenderingContext2D, additive: boolean): void => {
		const vw = this.vw;
		const vh = this.vh;
		for (const f of this.mist) {
			img(ctx, fogTexture(), f.x - f.w / 2, f.y - f.h / 2, f.w, f.h, f.alpha);
		}
		if (additive) {
			const W = Math.max(vw, vh);
			img(ctx, litTexture(), 0, 0, W * 1.5, W * 1.5, 1, true);
		}
		img(ctx, washTexture(), 0, 0, vw, vh);
		if (this.stormV > 0) {
			ctx.globalCompositeOperation = 'source-over';
			ctx.globalAlpha = this.moodStyle.stormAlpha * this.stormV;
			ctx.fillStyle = this.moodStyle.storm;
			ctx.fillRect(0, 0, vw, vh);
		}
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';
	};

	/** Screen-space layer over the actors: wind-blown embers and the vignette. */
	drawOverlay(ctx: CanvasRenderingContext2D): void {
		ctx.save();
		if (this.stormV > 0.02) {
			// The glows add light over the entire wind layer. Keep each blend mode in one batch.
			ctx.globalCompositeOperation = 'source-over';
			for (const p of this.flakes) {
				if (!p.st) continue;
				const w = 16 * p.s;
				const h = 2 * p.s * 0.6;
				if (!this.flakeOnScreen(p, w / 2)) continue;
				ctx.save();
				ctx.translate(p.px, p.py);
				ctx.rotate(p.rot);
				ctx.globalAlpha = p.alpha;
				ctx.drawImage(p.im, -w / 2, -h / 2, w, h);
				ctx.restore();
			}
			ctx.globalCompositeOperation = 'lighter';
			for (const p of this.flakes) {
				if (p.st) continue;
				const s = (64 * p.s) / 3;
				if (!this.flakeOnScreen(p, s / 2)) continue;
				ctx.globalAlpha = p.alpha;
				ctx.drawImage(p.im, p.px - s / 2, p.py - s / 2, s, s);
			}
		}
		img(ctx, vignetteTexture(), 0, 0, this.vw, this.vh);
		ctx.restore();
	}

	private flakeOnScreen({ px, py }: Flake, radius: number): boolean {
		// Leave room for subpixel filtering and the rotation of the wind streak.
		const margin = radius + 1;
		return px >= -margin && px <= this.vw + margin && py >= -margin && py <= this.vh + margin;
	}

	/**
	 * Night tint with holes where light falls, multiplied over the world. Rendered at a
	 * quarter of the screen resolution: upscaling it is the blur, and it stays cheap.
	 */
	private shadeLayer(actorLights: readonly DoomLight[]): HTMLCanvasElement {
		const now = performance.now();
		// Static maze lights belong to this world. Only dynamic sources can dirty the mask.
		const key = actorLights
			.map(({ x, y, r, a, tint }) =>
				[
					Math.floor(x),
					Math.floor(y),
					Math.round(x * 16),
					Math.round(y * 16),
					Math.round(r * 16),
					Math.round(a * 32),
					tint
				].join(',')
			)
			.join('|');
		if (this.shade && this.nextShadeAt > 0 && (now < this.nextShadeAt || key === this.shadeKey)) {
			return this.shade;
		}
		const q = SHADE_SCALE;
		const w = Math.max(1, Math.ceil(this.vw * q));
		const h = Math.max(1, Math.ceil(this.vh * q));
		if (!this.shade || this.shade.width !== w || this.shade.height !== h) {
			this.shade = document.createElement('canvas');
			this.shade.width = w;
			this.shade.height = h;
		}
		const g = this.shade.getContext('2d');
		if (!g) {
			return this.shade;
		}
		g.setTransform(q, 0, 0, q, 0, 0);
		g.globalCompositeOperation = 'source-over';
		g.globalAlpha = 1;
		g.fillStyle = this.moodStyle.shade;
		g.fillRect(0, 0, this.vw, this.vh);
		g.globalCompositeOperation = 'destination-out';
		g.translate(this.wx, this.wy);
		g.scale(this.sc, this.sc);
		g.imageSmoothingEnabled = true;
		g.drawImage(
			this.lightmap.compute([...this.mazeLights, ...actorLights]),
			0,
			0,
			this.C * T,
			this.R * T
		);
		g.globalAlpha = 1;
		this.shadeKey = key;
		this.nextShadeAt = now + SHADE_INTERVAL_MS;
		return this.shade;
	}

	/** Doom's teleport fog, in tile-center coordinates. */
	teleportFog(x: number, y: number): void {
		const sparks = Array.from({ length: 26 }, () => {
			const a = Math.random() * Math.PI * 2;
			const v = 24 + Math.random() * 56;
			return { a, v, s: 1.6 + Math.random() * 2.6, up: 14 + Math.random() * 34 };
		});
		this.fogs.push({ x: x * T, y: y * T, age: 0, sparks });
	}

	/** Short-lived effects drawn over the actors (inside the shaken world transform). */
	drawFx(ctx: CanvasRenderingContext2D): void {
		if (this.fogs.length === 0) {
			return;
		}
		ctx.save();
		ctx.translate(this.wx, this.wy);
		ctx.scale(this.sc, this.sc);
		for (const fog of this.fogs) {
			const u = fog.age / FOG_LIFE;
			const k = 1 - u;
			// column of light, then cyan-white sparks and a ring
			const flash = Math.min(1, u * 8) * k;
			img(
				ctx,
				glowTexture(0xcff6ff),
				fog.x - 18,
				fog.y - 64 * k - 10,
				36,
				74 * k + 20,
				flash,
				true
			);
			img(ctx, glowTexture(0x40d8ff), fog.x - 34, fog.y - 34, 68, 68, flash, true);
			img(ctx, glowTexture(0xffffff), fog.x - 12, fog.y - 12, 24, 24, flash * 0.8, true);
			ctx.globalCompositeOperation = 'lighter';
			ctx.strokeStyle = `rgba(150,255,150,${0.8 * k})`;
			ctx.lineWidth = 1.6 * k + 0.3;
			ctx.globalAlpha = 1;
			ctx.beginPath();
			ctx.arc(fog.x, fog.y, 4 + Math.sqrt(u) * 30, 0, Math.PI * 2);
			ctx.stroke();
			for (const sp of fog.sparks) {
				const d = sp.v * Math.sqrt(u);
				const sx = fog.x + Math.cos(sp.a) * d;
				const sy = fog.y + Math.sin(sp.a) * d * 0.6 - sp.up * u;
				const r = sp.s * k + 0.4;
				img(ctx, glowTexture(0xcff6ff), sx - r * 2, sy - r * 2, r * 4, r * 4, k, true);
			}
		}
		ctx.restore();
	}

	private makeFlakes(): Flake[] {
		const tints = [0xff6a1a, 0xffa030, 0xff3a10];
		return Array.from({ length: 240 }, (_, i) => {
			const st = i % 3 === 0;
			const vx = st ? 10 + Math.random() * 8 : 3 + Math.random() * 4;
			const vy = st ? -(4 + Math.random() * 4) : -(2 + Math.random() * 3);
			return {
				st,
				s: st ? 0.8 + Math.random() * 1.2 : 0.1 + Math.random() * 0.16,
				px: Math.random() * this.vw,
				py: Math.random() * this.vh,
				vx,
				vy,
				ph: Math.random() * 6,
				alpha: 0,
				rot: st ? Math.atan2(vy, vx) : 0,
				im: st ? streakTexture() : glowTexture(tints[i % 3])
			};
		});
	}
}
