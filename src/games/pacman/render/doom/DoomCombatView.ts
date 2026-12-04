import type { GridLayout } from '../maze/GridView';
import type { GridService } from '../../logic/maze/GridService';
import type { DoomBossService } from '../../logic/doom/DoomBossService';
import type { DoomAbilityService } from '../../logic/doom/DoomAbilityService';
import type { DoomPickupModel } from '../../logic/doom/DoomPickupModel';
import type { DoomMinion } from '../../logic/doom/DoomMinions';
import { minionPosition } from '../../logic/doom/DoomMinions';
import { BROOD_MINION_LIFETIME, VOID_FLICKER } from '../../logic/doom/DoomBalance';
import type { DoomLight } from './DoomWorld';
import { pickupArt } from './pickupArt';
import {
	drawPickupPad,
	drawPickupVisual,
	PICKUP_ARRIVAL,
	type PickupVisual
} from './pickupSpawnArt';
import { drawImp } from './HellImpView';
import {
	drawLaneBeam,
	drawLaneWarning,
	drawRiftBeam,
	drawRiftWarning,
	RiftScars
} from './doomRift';
import type { Lane } from './doomRift';
import { CROSS_ACTIVE } from '../../logic/doom/DoomBalance';
import { block, liveTile, sealLocked, sealWarn, warnTile } from './attackArt';
import { drawSlowHandTile, slowHandGrip, slowHands } from './finaleArt';
import type { Tile } from './attackArt';

const IMP_SPAWN_TIME = 0.32;
const IMP_DEATH_TIME = 0.36;

export class DoomCombatView {
	/** The hero (tile coordinates), whom the slow tiles' hands reach for; set before `drawGround`. */
	hero: { x: number; y: number } | null = null;

	private readonly scars = new RiftScars();
	private idleHands: CanvasRenderingContext2D | null = null;
	private idleHandsFrame = -1;
	/** When the cross's burst was first seen, for its short fade. */
	private crossT0 = -1;
	private readonly arrivals = new Map<
		DoomPickupModel,
		{ kind: NonNullable<DoomPickupModel['kind']>; since: number }
	>();
	private pickupsSeen = false;
	private pickups: PickupVisual[] = [];
	private readonly minionDeaths = new Map<DoomMinion, number | null>();

	clearMinions(): void {
		this.minionDeaths.clear();
	}

	resetPickups(): void {
		this.arrivals.clear();
		this.pickupsSeen = false;
		this.pickups = [];
	}

	preparePickups(doom: DoomAbilityService | null, layout: GridLayout, time: number): void {
		this.pickups = [];
		if (!doom?.pickupsShown) return;
		const tile = layout.tileSize;
		for (const pickup of doom.pickupList) {
			const kind = pickup.kind;
			if (!kind) {
				this.arrivals.delete(pickup);
				continue;
			}
			let arrival = this.arrivals.get(pickup);
			if (!arrival || arrival.kind !== kind) {
				arrival = { kind, since: this.pickupsSeen ? time : -Infinity };
				this.arrivals.set(pickup, arrival);
			}
			const { x, y } = pickup.tile;
			this.pickups.push({
				kind,
				tile,
				x: layout.offsetX + (x + 0.5) * tile,
				y: layout.offsetY + (y + 0.5) * tile,
				time,
				age: time - arrival.since,
				phase: x * 1.7 + y * 0.9,
				ready: doom.canCollect(kind)
			});
		}
		this.pickupsSeen = true;
	}

	drawPickupPads(ctx: CanvasRenderingContext2D): void {
		for (const pickup of this.pickups) drawPickupPad(ctx, pickup);
	}

	addPickupLights(lights: DoomLight[], layout: GridLayout): void {
		for (const { kind, x, y, tile, age, ready } of this.pickups) {
			const u = Math.min(1, age / PICKUP_ARRIVAL);
			const boost = u < 0.3 ? u * 3.2 : Math.sin(((u - 0.3) / 0.7) * Math.PI) * 2.4;
			lights.push({
				x: (x - layout.offsetX) / tile,
				y: (y - layout.offsetY) / tile,
				r: 3.5 + boost,
				tint: pickupArt[kind].glow,
				a: (ready ? 1 : 0.45) * (u < 1 ? Math.min(1, 0.52 + 0.62 * Math.sin(u * Math.PI)) : 0.85)
			});
		}
	}

	/** Everything lying on the floor, drawn under the boss. */
	drawGround(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		grid: GridService,
		layout: GridLayout,
		time: number
	): void {
		this.drawCorruption(ctx, boss, grid, layout, time);
		this.drawVoidCells(ctx, boss, layout, time);
		this.drawPendingSeals(ctx, boss, layout, time);
		this.scars.track(boss.hazardList, time);
		this.scars.draw(ctx, layout, time);
		this.drawHazardWarnings(ctx, boss, layout, time);
		this.drawCrossTelegraph(ctx, boss, grid, layout, time);
		for (const pickup of this.pickups) drawPickupVisual(ctx, pickup);
	}

	/** Hazard blasts and minions, drawn over the boss (projectiles live in DoomFxView). */
	drawAir(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		layout: GridLayout,
		time: number,
		heroArmed = false
	): void {
		this.drawHazardBlasts(ctx, boss, layout, time);
		this.drawMinions(ctx, boss, layout, time, heroArmed);
	}

	/** Pull: chains of void dragging the player toward the boss. */
	drawPull(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		player: { x: number; y: number },
		layout: GridLayout,
		time: number
	): void {
		const left = boss.pullRemaining;
		if (left <= 0) {
			return;
		}
		const s = layout.tileSize;
		const b = boss.position;
		const x0 = layout.offsetX + b.x * s;
		const y0 = layout.offsetY + b.y * s;
		const x1 = layout.offsetX + player.x * s;
		const y1 = layout.offsetY + player.y * s;
		const fade = Math.min(1, left / 0.5);
		const len = Math.hypot(x1 - x0, y1 - y0);
		const nx = len > 0 ? -(y1 - y0) / len : 0;
		const ny = len > 0 ? (x1 - x0) / len : 0;
		ctx.save();
		for (let strand = 0; strand < 3; strand += 1) {
			const cord = () => {
				ctx.beginPath();
				for (let i = 0; i <= 24; i += 1) {
					const u = i / 24;
					const wave =
						Math.sin(u * 10 - time * 9 + strand * 2.1) * s * 0.18 * Math.sin(u * Math.PI);
					const x = x0 + (x1 - x0) * u + nx * wave;
					const y = y0 + (y1 - y0) * u + ny * wave;
					if (i === 0) {
						ctx.moveTo(x, y);
					} else {
						ctx.lineTo(x, y);
					}
				}
				ctx.stroke();
			};
			// a dark body, then the hot line: the same cord as the maze's outline
			ctx.globalCompositeOperation = 'source-over';
			ctx.strokeStyle = `rgba(30,4,8,${0.7 * fade})`;
			ctx.lineWidth = Math.max(1.4, s * 0.1);
			cord();
			ctx.globalCompositeOperation = 'lighter';
			ctx.strokeStyle = `rgba(255,96,64,${0.55 * fade})`;
			ctx.lineWidth = Math.max(1, s * 0.04);
			cord();
		}
		// beads crawling toward the boss
		for (let i = 0; i < 6; i += 1) {
			const u = 1 - ((time * 0.9 + i / 6) % 1);
			ctx.fillStyle = `rgba(255,190,120,${0.8 * fade})`;
			ctx.beginPath();
			ctx.arc(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, Math.max(1, s * 0.07), 0, Math.PI * 2);
			ctx.fill();
		}
		ctx.restore();
	}

	/** Phase 3: hands of the damned reach out of the outer corridors' tiles (they slow the player). */
	private drawCorruption(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		grid: GridService,
		layout: GridLayout,
		time: number
	): void {
		if (boss.corruption <= 0) {
			return;
		}
		const tiles: Tile[] = [];
		for (let y = 0; y < grid.height; y += 1) {
			for (let x = 0; x < grid.width; x += 1) {
				if (boss.isCorrupted(x, y)) {
					tiles.push({ c: x, r: y });
				}
			}
		}
		if (!tiles.length) return;
		const { offsetX, offsetY, tileSize } = layout;
		this.idleHands ??= document.createElement('canvas').getContext('2d');
		const atlas = this.idleHands;
		if (!atlas) {
			slowHands(ctx, tiles, offsetX, offsetY, tileSize, time, this.hero);
			return;
		}
		// The idle sway depends on column and time, so one animated row serves every slow tile.
		const size = Math.max(1, Math.ceil(tileSize * Math.abs(ctx.getTransform().a)));
		const frame = Math.floor(time * 30);
		if (atlas.canvas.width !== grid.width * size || atlas.canvas.height !== size) {
			atlas.canvas.width = grid.width * size;
			atlas.canvas.height = size;
			this.idleHandsFrame = -1;
		}
		if (frame !== this.idleHandsFrame) {
			atlas.clearRect(0, 0, atlas.canvas.width, size);
			for (let c = 0; c < grid.width; c++) {
				drawSlowHandTile(atlas, { c, r: 0 }, 0, 0, size, time, null);
			}
			this.idleHandsFrame = frame;
		}
		for (const tile of tiles) {
			if (slowHandGrip(tile, this.hero) > 0) {
				drawSlowHandTile(ctx, tile, offsetX, offsetY, tileSize, time, this.hero);
			} else {
				ctx.drawImage(
					atlas.canvas,
					tile.c * size,
					0,
					size,
					size,
					offsetX + tile.c * tileSize,
					offsetY + tile.r * tileSize,
					tileSize,
					tileSize
				);
			}
		}
	}

	private drawPendingSeals(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		layout: GridLayout,
		time: number
	): void {
		const s = layout.tileSize;
		for (const seal of boss.pendingSealList) {
			const p = 1 - Math.max(0, seal.warn) / seal.total;
			sealWarn(ctx, layout.offsetX + seal.x * s, layout.offsetY + seal.y * s, s, p, time);
		}
	}

	private drawHazardWarnings(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		layout: GridLayout,
		time: number
	): void {
		const s = layout.tileSize;
		ctx.save();
		for (const hazard of boss.hazardList) {
			if (hazard.warn <= 0 || hazard.warn > hazard.warnVisible) {
				continue;
			}
			const p = 1 - hazard.warn / hazard.warnVisible;
			// a later wave (the eruption's outer ring) stays dim until its turn comes
			const soon = Math.min(1, Math.max(0.3, 1.3 - hazard.warn));
			const flicker = (p > 0.75 && hazard.warn < 0.4 ? 0.5 + 0.5 * Math.sin(time * 50) : 1) * soon;
			const rift = hazard.kind === 'rift';
			if (rift) {
				drawRiftWarning(ctx, hazard, layout, p, flicker, time);
				continue;
			}
			ctx.globalAlpha = soon;
			for (const tile of hazard.tiles) {
				warnTile(ctx, layout.offsetX + tile.x * s, layout.offsetY + tile.y * s, s, p, time);
			}
			// a ring that closes on the middle of the blast
			const mid = centre(hazard.tiles);
			ctx.globalAlpha = flicker;
			ctx.strokeStyle = 'rgba(255,214,110,.95)';
			ctx.lineWidth = Math.max(1.4, s * 0.07);
			ctx.setLineDash([s * 0.2, s * 0.14]);
			ctx.lineDashOffset = -time * s;
			ctx.beginPath();
			ctx.arc(
				layout.offsetX + (mid.x + 0.5) * s,
				layout.offsetY + (mid.y + 0.5) * s,
				s * (2.6 - 1.4 * p),
				0,
				Math.PI * 2
			);
			ctx.stroke();
			ctx.setLineDash([]);
			ctx.globalAlpha = 1;
		}
		ctx.restore();
	}

	private drawHazardBlasts(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		layout: GridLayout,
		time: number
	): void {
		const s = layout.tileSize;
		ctx.save();
		for (const hazard of boss.hazardList) {
			if (hazard.warn > 0) {
				continue;
			}
			const k = Math.max(0, hazard.active / hazard.activeTotal);
			if (hazard.kind === 'rift' && hazard.tiles.length > 0) {
				drawRiftBeam(ctx, hazard, layout, k, time);
				continue;
			}
			for (const tile of hazard.tiles) {
				liveTile(ctx, layout.offsetX + tile.x * s, layout.offsetY + tile.y * s, s, k);
			}
			// the shock wave runs out from the middle
			const mid = centre(hazard.tiles);
			ctx.strokeStyle = `rgba(255,236,200,${0.85 * k})`;
			ctx.lineWidth = Math.max(2, s * 0.12);
			ctx.beginPath();
			ctx.arc(
				layout.offsetX + (mid.x + 0.5) * s,
				layout.offsetY + (mid.y + 0.5) * s,
				s * (1 + 1.6 * (1 - k)),
				0,
				Math.PI * 2
			);
			ctx.stroke();
		}
		ctx.restore();
	}

	private drawVoidCells(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		layout: GridLayout,
		time: number
	): void {
		const s = layout.tileSize;
		for (const cell of boss.voidCellList) {
			const px = layout.offsetX + cell.x * s;
			const py = layout.offsetY + cell.y * s;
			let alpha = 1.0;
			if (cell.timer < VOID_FLICKER) {
				alpha = 0.4 + 0.6 * Math.abs(Math.sin(time * 10));
			}
			if (cell.kind === 'seal') {
				sealLocked(ctx, px, py, s, time, alpha);
			} else {
				block(ctx, px, py, s, time, alpha);
			}
		}
	}

	/** The cross's four arms: marked like the rift while he winds up, burst when he lets go. */
	private drawCrossTelegraph(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		grid: GridService,
		layout: GridLayout,
		time: number
	): void {
		const rs = boss.renderState;
		const telegraph = boss.state === 'TELEGRAPH' && rs.shape === 'cross';
		const active = boss.state === 'ACTIVE' && rs.shape === 'cross';
		if (!active) {
			this.crossT0 = -1;
		}
		if (!telegraph && !active) {
			return;
		}
		const tile = boss.tile;
		const lanes: Lane[] = [];
		for (const dir of [
			{ dx: 1, dy: 0 },
			{ dx: -1, dy: 0 },
			{ dx: 0, dy: 1 },
			{ dx: 0, dy: -1 }
		]) {
			let cx = tile.x + dir.dx;
			let cy = tile.y + dir.dy;
			let steps = 0;
			let last: { x: number; y: number } | null = null;
			while (steps < 32 && grid.isInside(cx, cy) && grid.isWalkable(cx, cy)) {
				last = { x: cx, y: cy };
				cx += dir.dx;
				cy += dir.dy;
				steps += 1;
			}
			if (last) {
				lanes.push({ a: { x: tile.x + dir.dx, y: tile.y + dir.dy }, b: last });
			}
		}
		ctx.save();
		if (telegraph) {
			const p = rs.progress;
			const soon = p > 0.85 ? 0.55 + 0.45 * Math.sin(p * 120) : 1;
			for (const lane of lanes) {
				drawLaneWarning(ctx, lane, layout, p, soon, time);
			}
		} else {
			if (this.crossT0 < 0) {
				this.crossT0 = time;
			}
			const k = Math.max(0, 1 - (time - this.crossT0) / CROSS_ACTIVE);
			for (const lane of lanes) {
				drawLaneBeam(ctx, lane, layout, k, time);
			}
		}
		ctx.restore();
	}

	/** Track the last pose long enough to finish the death animation after removal. */
	private drawMinions(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		layout: GridLayout,
		time: number,
		heroArmed: boolean
	): void {
		const s = layout.tileSize;
		const active = boss.minionList;
		for (const minion of active) {
			if (minion.lifetime > 0) this.minionDeaths.set(minion, null);
		}
		for (const [minion, deathStart] of this.minionDeaths) {
			const alive = active.includes(minion) && minion.lifetime > 0;
			const death = alive ? null : (deathStart ?? time);
			const die = death === null ? 0 : (time - death) / IMP_DEATH_TIME;
			if (die >= 1) {
				this.minionDeaths.delete(minion);
				continue;
			}
			this.minionDeaths.set(minion, death);
			const pos = minionPosition(minion);
			const spawn = (BROOD_MINION_LIFETIME - minion.lifetime) / IMP_SPAWN_TIME;
			const scared =
				heroArmed && this.hero && Math.hypot(pos.x - this.hero.x, pos.y - this.hero.y) <= 2;
			drawImp(
				ctx,
				minion.kind,
				layout.offsetX + pos.x * s,
				layout.offsetY + pos.y * s,
				s,
				minion.facing,
				time,
				alive ? Math.min(1, minion.lifetime / 2) : 1 - die,
				!alive ? 'die' : spawn < 1 ? 'spawn' : scared ? 'scared' : 'walk',
				alive ? Math.min(1, spawn) : die
			);
		}
	}
}

/** The middle of a set of tiles, in tile coordinates. */
function centre(tiles: readonly { readonly x: number; readonly y: number }[]): {
	x: number;
	y: number;
} {
	const n = Math.max(1, tiles.length);
	return {
		x: tiles.reduce((m, t) => m + t.x, 0) / n,
		y: tiles.reduce((m, t) => m + t.y, 0) / n
	};
}
