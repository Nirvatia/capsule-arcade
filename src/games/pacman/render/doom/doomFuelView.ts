import { DOOM_DIRECTION_STEP } from '../../logic/doom/DoomGraph';
import type { GridLayout } from '../maze/GridView';
import type { RenderFrame } from '../RenderFrame';
import type { SharedLayers } from '../SharedLayers';
import { blinkFuelAlpha, type BloodBlinkScene } from './BloodBlinkView';
import { fuelLight, fuelSprites } from './fuelArt';

/** Quiet fuel sprites, with a brighter pass along the hero's approach. */
export function drawFuelField(
	frame: RenderFrame,
	layout: GridLayout,
	canEat: boolean,
	attract: ReturnType<SharedLayers['attract']>,
	blink: BloodBlinkScene | null
): void {
	const { ctx, grid, pixelRatio } = frame;
	const { player, progress } = frame.level;
	if (!grid || !progress) return;
	const S = layout.tileSize;
	const { quiet, lit } = fuelSprites(S * pixelRatio);
	const ux = attract ? Math.cos(attract.angle) : 0;
	const uy = attract ? Math.sin(attract.angle) : 0;
	const drawFuel = (sprite: HTMLCanvasElement, x: number, y: number): void => {
		let cx = x + 0.5;
		let cy = y + 0.5;
		let scale = 1;
		if (attract) {
			const dx = cx - attract.x;
			const dy = cy - attract.y;
			const ahead = dx * ux + dy * uy;
			if (ahead > -0.2 && ahead < 0.9 && Math.abs(dx * uy - dy * ux) < 0.45) {
				const pull = (1 - Math.max(0, ahead) / 0.9) ** 2;
				cx -= dx * 0.45 * pull;
				cy -= dy * 0.45 * pull;
				scale -= 0.35 * pull;
			}
		}
		ctx.drawImage(
			sprite,
			layout.offsetX + (cx - scale / 2) * S,
			layout.offsetY + (cy - scale / 2) * S,
			S * scale,
			S * scale
		);
	};
	// the food he cannot eat now (a full meter, an empty hand) shows faded
	const faded = canEat ? 1 : 0.45;
	for (let y = 0; y < grid.height; y += 1) {
		for (let x = 0; x < grid.width; x += 1) {
			if (progress.isCollected(x, y)) {
				continue;
			}
			if (grid.isDot(x, y)) {
				ctx.globalAlpha = faded * blinkFuelAlpha(blink, x, y);
				drawFuel(quiet, x, y);
				ctx.globalAlpha = 1;
			}
		}
	}
	if (!canEat || !player?.facing) return;
	const [dx, dy] = DOOM_DIRECTION_STEP[player.facing];
	const position = player.position;
	let x = Math.floor(position.x);
	let y = Math.floor(position.y);
	for (let step = 0; step < 4 && grid.isPlayerWalkable(x, y); step++, x += dx, y += dy) {
		const ahead = (x + 0.5 - position.x) * dx + (y + 0.5 - position.y) * dy;
		const brightness = fuelLight(ahead) * blinkFuelAlpha(blink, x, y);
		if (brightness > 0 && grid.isDot(x, y) && !progress.isCollected(x, y)) {
			ctx.globalAlpha = brightness;
			drawFuel(lit, x, y);
		}
	}
	ctx.globalAlpha = 1;
}
