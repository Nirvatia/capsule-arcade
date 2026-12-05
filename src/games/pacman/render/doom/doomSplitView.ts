import { SPLIT_FEAR, SPLIT_MERGE } from '../../logic/doom/DoomBalance';
import type { DoomDirection } from '../../logic/doom/DoomGraph';
import type { DoomSplitService } from '../../logic/doom/DoomSplitService';
import type { LevelProgress } from '../../logic/level/LevelProgress';
import type { GridService } from '../../logic/maze/GridService';
import type { GridLayout } from '../maze/GridView';
import type { DoomLight } from './DoomWorld';
import { core as drawCore } from './bossArt';
import { drawGhost } from './hellActors';

export function collectSplitCrystals(grid: GridService, progress: LevelProgress): DoomLight[] {
	const crystals: DoomLight[] = [];
	for (let y = 0; y < grid.height; y++) {
		for (let x = 0; x < grid.width; x++) {
			if (grid.isEnergizer(x, y) && !progress.isCollected(x, y)) {
				crystals.push({ x: x + 0.5, y: y + 0.5, r: 3.4, tint: 0xf05ae8, a: 0.86 });
			}
		}
	}
	return crystals;
}

/** The split: the core where he burst and the four ghosts (or their way back to it). */
export function drawDoomSplit(
	ctx: CanvasRenderingContext2D,
	split: DoomSplitService,
	layout: GridLayout,
	time: number
): void {
	const core = split.core;
	const S = layout.tileSize;
	const X = (x: number) => layout.offsetX + x * S;
	const Y = (y: number) => layout.offsetY + y * S;
	if (core) {
		drawCore(ctx, X(core.x + 0.5), Y(core.y + 0.5), S, time);
	}
	if (split.stage === 'merge' && core) {
		const u = Math.min(1, split.stageElapsed / SPLIT_MERGE);
		const e = u * u * (3 - 2 * u);
		for (const m of split.mergeFrom) {
			const x = m.x + (core.x + 0.5 - m.x) * e;
			const y = m.y + (core.y + 0.5 - m.y) * e;
			const dx = core.x + 0.5 - m.x;
			const dy = core.y + 0.5 - m.y;
			drawGhost(ctx, X(x), Y(y), S, time, {
				dir: headingOf(dx, dy),
				kind: (m.ghost % 4) as 0 | 1 | 2 | 3,
				mode: 'merge',
				k: u,
				mergeAngle: Math.atan2(dy, dx)
			});
		}
		return;
	}
	const drainProgress = Math.min(1, (SPLIT_FEAR - split.fear) / 0.18);
	const drain = drainProgress * drainProgress * (3 - 2 * drainProgress);
	for (const { drone, index } of split.ghosts) {
		const fright = drone.state === 'fright' ? split.fear : 0;
		drawGhost(ctx, X(drone.x), Y(drone.y), S, time, {
			dir: headingOf(drone.dx, drone.dy),
			kind: (index % 4) as 0 | 1 | 2 | 3,
			mode: fright <= 0 ? 'walk' : fright < 2 ? 'blink' : 'fright',
			drain: fright > 0 ? drain : 0,
			k: 0
		});
	}
}

export function splitLightLane(grid: GridService, x: number, y: number) {
	const col = Math.floor(x);
	const row = Math.floor(y);
	const count = (dx: number, dy: number) => {
		let tiles = 0;
		while (tiles < 2 && grid.isWalkable(col + dx * (tiles + 1), row + dy * (tiles + 1))) {
			tiles++;
		}
		return tiles;
	};
	const left = count(-1, 0);
	const right = count(1, 0);
	const up = count(0, -1);
	const down = count(0, 1);
	return up + down > left + right
		? { vertical: true, before: y - row + up, after: row + 1 - y + down }
		: { vertical: false, before: x - col + left, after: col + 1 - x + right };
}

function headingOf(dx: number, dy: number): DoomDirection {
	return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'RIGHT' : 'LEFT') : dy > 0 ? 'DOWN' : 'UP';
}
