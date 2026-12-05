import type { PlayerService } from '../actors/PlayerService';
import type { GridPoint } from '../maze/GridModel';
import type { GridService } from '../maze/GridService';
import { BLINK_DEST_MAX_DIST, BLINK_TIMING } from './DoomBalance';
import type { DoomBossModel } from './DoomBossModel';
import { adjacentTile, bfsDistanceFrom, doomTileKey, isCorridorTile } from './DoomGraph';
import { findBlinkTarget, playerTileOf } from './DoomTargeting';

interface BlinkAttack {
	readonly origin: GridPoint;
	readonly entrance: GridPoint;
	exit: GridPoint | null;
	exitAt: number;
	returning: boolean;
	checkedBreach: boolean;
}

export interface DoomBlinkFrame extends Readonly<BlinkAttack> {
	readonly time: number;
}

/** Owns the blink's route, warning pools and landing. The boss service handles recovery and cooldown. */
export class DoomBlink {
	private attack: BlinkAttack | null = null;
	private contactGrace = false;

	constructor(
		private readonly grid: GridService,
		private readonly model: DoomBossModel
	) {}

	get airborne(): boolean {
		return this.model.attackKind === 'blink' && this.model.state === 'ACTIVE';
	}

	get frame(): DoomBlinkFrame | null {
		const attack = this.attack;
		if (!attack || this.model.attackKind !== 'blink') return null;
		const timer = this.model.stateTimer;
		if (this.model.state === 'TELEGRAPH') return { ...attack, time: timer };
		if (this.model.state === 'ACTIVE') return { ...attack, time: BLINK_TIMING.jump + timer };
		if (this.model.state === 'RECOVER') {
			return { ...attack, time: attack.exitAt + BLINK_TIMING.land - BLINK_TIMING.warning + timer };
		}
		return null;
	}

	start(entrance: GridPoint): void {
		this.attack = {
			origin: this.model.tile,
			entrance,
			exit: null,
			exitAt: BLINK_TIMING.warning,
			returning: false,
			checkedBreach: false
		};
		this.model.beginTelegraph('blink', BLINK_TIMING.jump);
	}

	enterActive(): void {
		this.model.beginActive(BLINK_TIMING.land - BLINK_TIMING.jump);
	}

	reset(): void {
		this.attack = null;
		this.contactGrace = false;
	}

	/** If the boss landed on the player, wait for separation before contact can hit again. */
	blocksContact(inRange: boolean): boolean {
		const blocked = this.contactGrace;
		this.contactGrace = blocked && inRange;
		return blocked;
	}

	/** Returns true when the active phase has finished and the boss can recover. */
	update(player: PlayerService, speedFactor: () => number): boolean {
		const attack = this.attack;
		if (!attack) return true;

		const t = BLINK_TIMING.jump + this.model.stateTimer;
		if (t < attack.exitAt) return false;
		const available = (tile: GridPoint): boolean => {
			const { x, y } = player.position;
			return (
				isCorridorTile(this.grid, tile.x, tile.y) &&
				!this.grid.isVoidBlocked(tile.x, tile.y) &&
				Math.hypot(tile.x + 0.5 - x, tile.y + 0.5 - y) > 0.85
			);
		};
		const returnThroughEntrance = (): void => {
			attack.exitAt = t;
			attack.exit = available(attack.entrance) ? attack.entrance : attack.origin;
			attack.returning = true;
		};
		const chooseExit = (): GridPoint | null => {
			const tile = playerTileOf(player);
			let projected = tile;
			const direction = player.facing;
			if (direction && !player.isMovementLocked) {
				const travel =
					player.baseSpeed * speedFactor() * (BLINK_TIMING.land - BLINK_TIMING.warning);
				for (let step = 0; step < Math.floor(travel); step++) {
					const next = adjacentTile(projected, direction);
					if (!isCorridorTile(this.grid, next.x, next.y) || this.grid.isVoidBlocked(next.x, next.y))
						break;
					projected = next;
				}
			}
			return findBlinkTarget(this.grid, attack.entrance, tile, direction, projected);
		};
		if (!attack.exit) {
			const target = chooseExit();
			if (!target || !available(target)) {
				returnThroughEntrance();
				return false;
			}
			// Start at the actual simulation tick that commits the destination.
			attack.exitAt = t;
			attack.exit = target;
		}
		const exitTime = t - attack.exitAt + BLINK_TIMING.warning;
		if (exitTime < BLINK_TIMING.breach) return false;
		if (!attack.returning && !available(attack.exit)) {
			returnThroughEntrance();
			return false;
		}
		if (!attack.returning && !attack.checkedBreach) {
			attack.checkedBreach = true;
			const distance = bfsDistanceFrom(this.grid, playerTileOf(player)).get(
				doomTileKey(attack.exit)
			);
			if (distance === undefined || distance > BLINK_DEST_MAX_DIST + 2) {
				const target = chooseExit();
				if (target && available(target)) {
					// A replacement pool gets a full warning before the boss can emerge.
					attack.exitAt = t;
					attack.exit = target;
				} else {
					returnThroughEntrance();
				}
				return false;
			}
		}
		if (exitTime >= BLINK_TIMING.land) {
			this.contactGrace = !available(attack.exit);
			this.model.teleportTo(attack.exit);
			return true;
		}
		return false;
	}
}
