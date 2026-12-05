import type { LevelProgress } from '../level/LevelProgress';
import type { GridPoint } from '../maze/GridModel';
import type { GridService } from '../maze/GridService';
import { FOOD_REGROW_EVERY, FOOD_REGROW_MIN_DIST } from './DoomBalance';

/** Replenishes one eaten dot at a time away from the hero during the fight. */
export class DoomFoodRegrowth {
	private elapsed = 0;
	private readonly random = Math.random;

	constructor(
		private readonly grid: GridService,
		private readonly progress: LevelProgress
	) {}

	reset(): void {
		this.elapsed = 0;
	}

	update(dt: number, hero: GridPoint): boolean {
		this.elapsed += dt;
		if (this.elapsed < FOOD_REGROW_EVERY) {
			return false;
		}
		this.elapsed -= FOOD_REGROW_EVERY;

		const candidates: GridPoint[] = [];
		for (let y = 0; y < this.grid.height; y += 1) {
			for (let x = 0; x < this.grid.width; x += 1) {
				if (
					this.grid.isDot(x, y) &&
					this.progress.isCollected(x, y) &&
					Math.abs(x - hero.x) + Math.abs(y - hero.y) >= FOOD_REGROW_MIN_DIST
				) {
					candidates.push({ x, y });
				}
			}
		}
		if (candidates.length === 0) {
			return false;
		}
		const tile = candidates[Math.floor(this.random() * candidates.length)];
		return this.progress.restoreDot(tile.x, tile.y);
	}
}
