import type { GridLayout } from '../maze/GridView';
import type { GridService } from '../../logic/maze/GridService';
import type { DoomBossService } from '../../logic/doom/DoomBossService';
import type { DoomAbilityService } from '../../logic/doom/DoomAbilityService';
import type { DoomPickupModel } from '../../logic/doom/DoomPickupModel';
import type { DoomMinion } from '../../logic/doom/DoomMinions';
import { minionPosition } from '../../logic/doom/DoomMinions';
import { BROOD_MINION_LIFETIME } from '../../logic/doom/DoomBalance';
import type { DoomLight } from './DoomWorld';
import { pickupArt } from './pickupArt';
import {
	drawPickupPad,
	drawPickupVisual,
	PICKUP_ARRIVAL,
	type PickupVisual
} from './pickupSpawnArt';
import { drawImp } from './HellImpView';
import { DoomAttackView } from './DoomAttackView';
import { DoomPullView } from './DoomPullView';
import { block, sealLocked, sealWarn } from './attackArt';

const IMP_SPAWN_TIME = 0.32;
const IMP_DEATH_TIME = 0.36;

export class DoomCombatView {
	/** The hero (tile coordinates), used to aim the imps' reaction. */
	hero: { x: number; y: number } | null = null;

	private readonly attacks = new DoomAttackView();
	private readonly pull = new DoomPullView();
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
		this.drawVoidCells(ctx, boss, layout, time);
		this.drawPendingSeals(ctx, boss, layout, time);
		this.attacks.drawGround(ctx, boss, grid, layout, time);
		for (const pickup of this.pickups) drawPickupVisual(ctx, pickup);
	}

	/** Hazard blasts and minions, drawn over the boss (projectiles live in DoomFxView). */
	drawAir(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		grid: GridService,
		layout: GridLayout,
		time: number,
		heroArmed = false
	): void {
		this.attacks.drawBlasts(ctx, boss, grid, layout, time);
		this.drawMinions(ctx, boss, layout, time, heroArmed);
	}

	drawPull(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		player: { x: number; y: number },
		layout: GridLayout,
		time: number
	): void {
		this.pull.draw(ctx, boss, player, layout, time);
	}

	drawPullCollar(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		player: { x: number; y: number },
		layout: GridLayout
	): void {
		this.pull.drawCollar(ctx, boss, player, layout);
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
			const age = Math.max(0, cell.duration - cell.timer);
			if (cell.kind === 'seal') {
				sealLocked(ctx, px, py, s, time, 1, age, cell.timer);
			} else {
				block(ctx, px, py, s, time, 1, age, cell.timer);
			}
		}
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
