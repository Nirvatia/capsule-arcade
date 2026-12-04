import type { DoomDirection } from '../../logic/doom/DoomGraph';
import type { DoomMinionKind } from '../../logic/doom/DoomMinions';
import { drawImp as paintImp } from './hellActors';
import type { ImpMode } from './fangImp';

const KIND: Record<DoomMinionKind, 0 | 1 | 2> = { pinky: 0, inky: 1, clyde: 2 };

/**
 * A Fanged Imp at the tile centre, in pixels. The three body shapes follow the brood's kind order.
 */
export function drawImp(
	ctx: CanvasRenderingContext2D,
	kind: DoomMinionKind,
	x: number,
	y: number,
	tileSize: number,
	facing: DoomDirection | null,
	time: number,
	alpha: number,
	mode: ImpMode = 'walk',
	progress = 0
): void {
	if (alpha <= 0.01 || !(tileSize > 0)) {
		return;
	}
	ctx.save();
	ctx.globalAlpha *= alpha;
	paintImp(ctx, x, y, tileSize, time, {
		dir: facing ?? 'DOWN',
		mode,
		k: progress,
		kind: KIND[kind],
		seed: KIND[kind] * 0.37 + ((x * 0.013 + y * 0.007) % 1)
	});
	ctx.restore();
}
