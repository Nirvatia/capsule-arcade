import { CROSS_ACTIVE } from '../../logic/doom/DoomBalance';
import type { DoomBossService } from '../../logic/doom/DoomBossService';
import type { DoomHazard } from '../../logic/doom/DoomHazards';
import type { GridPoint } from '../../logic/maze/GridModel';
import type { GridService } from '../../logic/maze/GridService';
import type { GridLayout } from '../maze/GridView';
import {
	drawCross,
	drawEruption,
	drawRift,
	type AttackStage,
	type CrossArm
} from './doomAttackEffects';

const RIFT_COOL = 1.15;
const CROSS_COOL = 1.15;
const ERUPTION_COOL = 1.05;

const CROSS_DIRECTIONS = [
	{ dx: 1, dy: 0 },
	{ dx: -1, dy: 0 },
	{ dx: 0, dy: 1 },
	{ dx: 0, dy: -1 }
];

interface CrossGeometry {
	readonly center: GridPoint;
	readonly arms: readonly CrossArm[];
	readonly tiles: readonly GridPoint[];
}

function crossGeometry(grid: GridService, center: GridPoint): CrossGeometry {
	const tiles = [center];
	const arms: CrossArm[] = [];
	for (const { dx, dy } of CROSS_DIRECTIONS) {
		let end = center;
		for (let step = 1; step <= 32; step++) {
			const x = center.x + dx * step;
			const y = center.y + dy * step;
			if (!grid.isWalkable(x, y)) break;
			end = { x, y };
			tiles.push(end);
		}
		if (end !== center) arms.push({ end, dx, dy });
	}
	return { center, tiles, arms };
}

function drawHazard(
	ctx: CanvasRenderingContext2D,
	hazard: DoomHazard,
	grid: GridService,
	layout: GridLayout,
	time: number,
	stage: AttackStage
): void {
	const origin = hazard.visual?.origin ?? hazard.tiles[0];
	if (!origin) return;
	if (hazard.kind === 'rift' && hazard.axis) {
		drawRift(ctx, hazard.tiles, hazard.axis, origin, grid, layout, time, stage);
	} else if (hazard.kind === 'eruption') {
		drawEruption(
			ctx,
			hazard.tiles,
			origin,
			grid,
			layout,
			time,
			stage,
			hazard.visual?.outerWave ?? false
		);
	}
}

export class DoomAttackView {
	private boss: DoomBossService | null = null;
	private readonly cooling = new Map<DoomHazard, number>();
	private cross: (CrossGeometry & { end: number }) | null = null;

	drawGround(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		grid: GridService,
		layout: GridLayout,
		time: number
	): void {
		if (boss !== this.boss) {
			this.boss = boss;
			this.cooling.clear();
			this.cross = null;
		}
		for (const [hazard, end] of this.cooling) {
			const progress = (time - end) / (hazard.kind === 'rift' ? RIFT_COOL : ERUPTION_COOL);
			if (progress >= 1) this.cooling.delete(hazard);
			else if (progress >= 0 && !boss.hazardList.includes(hazard)) {
				drawHazard(ctx, hazard, grid, layout, time, { mode: 'cool', progress });
			}
		}

		// The outer wave is queued after the inner one and paints underneath it.
		for (let i = boss.hazardList.length - 1; i >= 0; i--) {
			const hazard = boss.hazardList[i];
			if (hazard.warn <= 0) {
				this.cooling.set(hazard, time + hazard.active);
			} else if (hazard.warn <= hazard.warnVisible) {
				const progress = 1 - hazard.warn / hazard.warnVisible;
				drawHazard(ctx, hazard, grid, layout, time, { mode: 'warn', progress });
			}
		}
		this.drawCross(ctx, boss, grid, layout, time);
	}

	drawBlasts(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		grid: GridService,
		layout: GridLayout,
		time: number
	): void {
		for (let i = boss.hazardList.length - 1; i >= 0; i--) {
			const hazard = boss.hazardList[i];
			if (hazard.warn > 0) continue;
			const progress = Math.max(0, Math.min(1, 1 - hazard.active / hazard.activeTotal));
			drawHazard(ctx, hazard, grid, layout, time, { mode: 'blast', progress });
		}
	}

	private drawCross(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		grid: GridService,
		layout: GridLayout,
		time: number
	): void {
		const { shape, progress } = boss.renderState;
		if (shape === 'cross' && boss.state === 'TELEGRAPH') {
			this.cross = null;
			const { center, arms, tiles } = crossGeometry(grid, boss.tile);
			drawCross(ctx, center, arms, tiles, grid, layout, time, { mode: 'warn', progress });
		} else if (shape === 'cross' && boss.state === 'ACTIVE') {
			const { center, arms, tiles, end } = (this.cross ??= {
				...crossGeometry(grid, boss.tile),
				end: time + CROSS_ACTIVE
			});
			const progress = Math.max(0, Math.min(1, 1 - (end - time) / CROSS_ACTIVE));
			drawCross(ctx, center, arms, tiles, grid, layout, time, { mode: 'blast', progress });
		} else if (this.cross) {
			const { center, arms, tiles, end } = this.cross;
			const progress = Math.max(0, (time - end) / CROSS_COOL);
			if (progress >= 1) this.cross = null;
			else drawCross(ctx, center, arms, tiles, grid, layout, time, { mode: 'cool', progress });
		}
	}
}
