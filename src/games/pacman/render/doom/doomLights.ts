import type { PacmanStateName } from '../../core/Events';
import { DOOM_DIRECTION_STEP } from '../../logic/doom/DoomGraph';
import type { LevelLoader } from '../../logic/level/LevelLoader';
import type { GridService } from '../../logic/maze/GridService';
import { blinkLight, type BloodBlinkScene } from './BloodBlinkView';
import type { DoomLight } from './DoomWorld';
import { BOSS_NIGHT_TINT } from './bossVisibility';

/** Light-map sources carried by the actors (tile-center coordinates, radius in tiles). */
export function collectDoomLights(
	level: LevelLoader,
	state: PacmanStateName,
	grid: GridService,
	ahead: number,
	blink: BloodBlinkScene | null
): DoomLight[] {
	const lights: DoomLight[] = [];
	const player = level.player;
	if (player && state !== 'death') {
		const p = player.position;
		lights.push({ x: p.x, y: p.y, r: 6.5, tint: 0xffe2b0, a: 1 });
		if (ahead > 0 && player.facing) {
			// a second light thrown along his heading, as far as the corridor goes
			const v = DOOM_DIRECTION_STEP[player.facing];
			for (let d = ahead; d >= 0.5; d -= 0.25) {
				const x = p.x + v[0] * d;
				const y = p.y + v[1] * d;
				if (
					grid.isInside(Math.floor(x), Math.floor(y)) &&
					grid.isWalkable(Math.floor(x), Math.floor(y))
				) {
					lights.push({ x, y, r: 4.5, tint: 0xffd8a0, a: 0.8 });
					break;
				}
			}
		}
	}
	const boss = level.doomBoss;
	const doom = level.doom;
	if (!boss || !doom || boss.defeated) {
		return lights;
	}
	const core = doom.split.active ? doom.split.core : null;
	if (core) {
		lights.push({ x: core.x + 0.5, y: core.y + 0.5, r: 2.6, tint: 0xff3a2a, a: 0.8 });
		return lights;
	}
	if (blink) lights.push(...blinkLight(blink));
	else
		lights.push({
			x: boss.position.x,
			y: boss.position.y,
			r: 3.3,
			tint: BOSS_NIGHT_TINT[boss.phase - 1],
			a: 0.78
		});
	const echo = boss.echoPosition();
	if (echo) {
		lights.push({ x: echo.x, y: echo.y, r: 2.6, tint: 0x9a6aff, a: 0.7 });
	}
	for (const shot of doom.shots) {
		lights.push({ x: shot.x, y: shot.y, r: 3.5, tint: 0x60ff70, a: 1 });
	}
	for (const hazard of boss.hazardList) {
		if (hazard.warn <= 0 && hazard.tiles.length > 0) {
			const mid = hazard.tiles[Math.floor(hazard.tiles.length / 2)];
			// the light of a burst dies down with it instead of cutting out
			const k = Math.max(0, Math.min(1, hazard.active / hazard.activeTotal));
			lights.push({ x: mid.x + 0.5, y: mid.y + 0.5, r: 6, tint: 0xff6a3a, a: 0.25 + 0.75 * k });
		}
	}
	return lights;
}
