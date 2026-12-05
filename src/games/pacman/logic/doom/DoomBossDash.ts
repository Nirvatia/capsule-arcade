import type { GridService } from '../maze/GridService';
import type { DoomBossModel } from './DoomBossModel';
import { adjacentTile, isCorridorTile } from './DoomGraph';

/** The corridor run shared by the lava dash and the boss's half of the pincer. */
export class DoomBossDash {
	constructor(
		private readonly grid: GridService,
		private readonly model: DoomBossModel
	) {}

	start(tiles: number): void {
		this.model.beginActive(999);
		this.model.dashDirection = this.model.facing;
		this.model.dashTilesRemaining = tiles;
		this.model.dashCompleted = false;
	}

	step(dt: number, speed: number): 'blocked' | 'moving' | 'finished' {
		const direction = this.model.dashDirection;
		if (!direction) return 'blocked';

		if (!this.model.isMoving) {
			const next = adjacentTile(this.model.tile, direction);
			if (
				!this.grid.isInside(next.x, next.y) ||
				!isCorridorTile(this.grid, next.x, next.y) ||
				this.model.dashTilesRemaining <= 0
			) {
				return 'blocked';
			}
			this.model.beginMove(direction);
		}
		this.model.updateMovement(dt, speed);
		return this.model.consumeDashCompleted() ? 'finished' : 'moving';
	}
}
