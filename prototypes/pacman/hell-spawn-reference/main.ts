import { GRID_DOOM, DOOM_PICKUP_TILES } from '../../../src/games/pacman/config/mazes/doom';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import { HellBlinkyView, type BossSnapshot } from '../../../src/games/pacman/render/doom/HellBlinkyView';
import { fleshFoodSprite } from '../../../src/games/pacman/render/doom/fleshKit';
import type { GridLayout } from '../../../src/games/pacman/render/maze/GridView';

type Ctx = CanvasRenderingContext2D;
type SpawnFrame = { t: number; y: number; gate: number; intro: number; alpha?: number; bossLight?: boolean };
type FrameLayers = {
	interior?: (ctx: Ctx, layout: GridLayout, frame: SpawnFrame) => void;
	boss?: (ctx: Ctx, layout: GridLayout, frame: SpawnFrame, drawCurrent: () => void) => void;
};

export function createScene(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d')!;
	const world = new DoomWorld(GRID_DOOM, DOOM_PICKUP_TILES);
	const boss = new HellBlinkyView();
	world.resize(canvas.width, canvas.height, 1);
	world.update(1 / 60);
	const layout = world.layout;
	const { offsetX, offsetY, tileSize: tile } = layout;
	const food = fleshFoodSprite(tile);

	return {
		draw(frame: SpawnFrame, layers: FrameLayers = {}) {
			const { t, y, gate, intro } = frame;
			const snap: BossSnapshot = {
				x: 12.5, y, intro, phase: 1, shape: 'normal', state: intro < 1 ? 'INTRO' : 'CHASE',
				dir: intro < 1 ? 'DOWN' : 'UP', look: Math.PI / 2, progress: 0, alpha: frame.alpha ?? 1, hit: 0, echo: false
			};
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			world.setGateOpen(gate);
			world.drawWorld(ctx);
			world.drawMood(ctx, frame.bossLight === false ? [] : [{ x: snap.x, y, r: 3.2, tint: 0xff3a2a, a: 0.85 }]);
			GRID_DOOM.forEach((row, cy) => row.forEach((token, cx) => {
				if (token === 'DT') ctx.drawImage(food, offsetX + cx * tile, offsetY + cy * tile, tile, tile);
			}));
			layers.interior?.(ctx, layout, frame);
			const drawCurrent = () => boss.draw(ctx, snap, layout, t);
			if (layers.boss) layers.boss(ctx, layout, frame, drawCurrent);
			else drawCurrent();
			world.drawOverlay(ctx);
		}
	};
}

Object.assign(window, { createHellScene: createScene });
