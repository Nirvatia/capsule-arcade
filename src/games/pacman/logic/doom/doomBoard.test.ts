import { DOOM_PICKUP_TILES, GRID_DOOM } from '../../config/mazes/doom';
import { GRID_DOOM as DRAWN_DOOM } from '../../config/mazes/grid_doom';
import type { PlayerDirection } from '../actors/PlayerModel';
import { GridModel } from '../maze/GridModel';
import { GridService } from '../maze/GridService';
import { FOOD_REGROW_EVERY, FOOD_REGROW_MIN_DIST, INTRO_DURATION } from './DoomBalance';
import { bfsDistanceFrom, isCorridorTile, isLairSpace } from './DoomGraph';
import { straightSegment } from './DoomHazards';
import { assertDoomMap } from './DoomMapValidation';
import { minionPosition } from './DoomMinions';
import type { DoomMinionSwarm } from './DoomMinionSwarm';
import { chooseChaseDirection } from './DoomMovement';
import { STEP, eat, fight, makeWorld } from './doomTestWorld';
import { describe, expect, it } from 'vitest';

describe('Hell board and navigation', () => {
	it('enemy pathing never routes through the empty border', () => {
		const { grid } = makeWorld();
		const distances = bfsDistanceFrom(grid, { x: 2, y: 12 });
		for (const key of distances.keys()) {
			const [x, y] = key.split(',').map(Number);
			expect(grid.tileAt(x, y), key).not.toBe('ES');
		}
	});

	it('boss and minions never leave the maze', () => {
		const { grid, player, boss } = makeWorld();
		const dirs: PlayerDirection[] = ['UP', 'LEFT', 'DOWN', 'RIGHT'];
		let r = 7;
		const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
		for (let t = 0; t < 90; t += STEP) {
			if (rand() < 0.02) {
				player.setDesiredDirection(dirs[Math.floor(rand() * 4)]);
			}
			player.update(STEP);
			boss.update(STEP, player);
			boss.consumeBossContactHit();
			boss.consumeMinionContactHit();
			expect(grid.isWalkable(boss.tile.x, boss.tile.y)).toBe(true);
			for (const m of boss.minionList) {
				expect(grid.isWalkable(m.tile.x, m.tile.y)).toBe(true);
			}
		}
	});

	it('minions keep moving while the boss telegraphs an attack', () => {
		const { player, boss } = makeWorld();
		for (let t = 0; t < INTRO_DURATION + 0.1; t += STEP) {
			boss.update(STEP, player);
		}
		const internals = boss as unknown as {
			swarm: DoomMinionSwarm;
			model: { beginTelegraph(kind: string, duration: number): void };
		};
		internals.swarm.spawn(boss.tile, boss.hp);
		internals.model.beginTelegraph('brood', 10);
		const before = minionPosition(boss.minionList[0]);
		for (let i = 0; i < 60; i += 1) {
			boss.update(STEP, player);
		}
		const after = minionPosition(boss.minionList[0]);
		expect(after).not.toEqual(before);
	});

	it('runs rifts and splits along corridors only, never through the lair or a pad', () => {
		const { grid } = makeWorld();
		for (let y = 0; y < grid.height; y += 1) {
			for (let x = 0; x < grid.width; x += 1) {
				if (!isCorridorTile(grid, x, y)) {
					continue;
				}
				for (const axis of ['x', 'y'] as const) {
					for (const t of straightSegment(grid, { x, y }, axis).tiles) {
						expect(isLairSpace(grid, t.x, t.y)).toBe(false);
						expect(grid.isTeleport(t.x, t.y)).toBe(false);
					}
				}
			}
		}
	});

	it('does not step onto a tunnel pad and is not held in a dead end by the locked reverse', () => {
		const { grid } = makeWorld();
		let pad: { x: number; y: number } | null = null;
		for (let y = 0; y < grid.height; y += 1) {
			for (let x = 0; x < grid.width; x += 1) {
				if (grid.isTeleport(x, y) && !pad) {
					pad = { x, y };
				}
			}
		}
		expect(pad).not.toBeNull();
		const p = pad as { x: number; y: number };
		const inward = grid.walkableNeighbors(p.x, p.y).find((n) => !grid.isTeleport(n.x, n.y));
		expect(inward).toBeDefined();
		const first = inward as { x: number; y: number };
		const toward = first.x < p.x ? 'LEFT' : first.x > p.x ? 'RIGHT' : first.y < p.y ? 'UP' : 'DOWN';
		// next to the pad, chasing someone beyond it: he never chooses the pad
		const far = { x: p.x, y: p.y };
		const away = chooseChaseDirection(grid, first, toward === 'LEFT' ? 'LEFT' : 'RIGHT', far, true);
		const stepped =
			away === null
				? null
				: { x: first.x + (away === 'RIGHT' ? 1 : away === 'LEFT' ? -1 : 0), y: first.y };
		expect(stepped && grid.isTeleport(stepped.x, stepped.y)).toBeFalsy();
		// standing on the pad, facing out, reverse locked: he is let back in
		const out = chooseChaseDirection(grid, p, toward === 'LEFT' ? 'RIGHT' : 'LEFT', first, true);
		expect(out).not.toBeNull();
	});

	it('preserves the authored maze, including dots under pickups', () => {
		const grid = new GridService(new GridModel(GRID_DOOM));
		const spawn = grid.bossSpawn()!;
		expect(DRAWN_DOOM[spawn.y][spawn.x]).toBe('LT');
		const restored = GRID_DOOM.map((row, y) =>
			row.map((token, x) => (x === spawn.x && y === spawn.y ? 'LT' : token))
		);
		expect(restored).toEqual(DRAWN_DOOM);
		for (const p of DOOM_PICKUP_TILES) {
			expect(grid.isDot(p.x, p.y)).toBe(true);
		}
		expect(() => assertDoomMap(grid, DOOM_PICKUP_TILES)).not.toThrow();
	});

	it('rejects pickup locations on a wall, an energizer or a tunnel', () => {
		const grid = new GridService(new GridModel(GRID_DOOM));
		expect(() => assertDoomMap(grid, [{ x: 4, y: 12 }])).toThrow(/not an arena tile/);
		expect(() => assertDoomMap(grid, [{ x: 2, y: 2 }])).toThrow(/energizer or tunnel/);
		expect(() => assertDoomMap(grid, [{ x: 1, y: 13 }])).toThrow(/energizer or tunnel/);
	});
});

describe('the food grows back', () => {
	it('an eaten tile away from the hero fills again, and the meter does not count it', () => {
		const f = fight();
		f.run(INTRO_DURATION + 0.1);
		f.progress.setDotGate(null);
		eat(f, 10000);
		expect(f.progress.remainingDots).toBe(0);
		const meter = f.doom.food;
		const hero = f.player.tile;
		const step = (): void => {
			f.player.update(STEP);
			f.doom.update(STEP, f.player);
		};
		for (let t = 0; t < FOOD_REGROW_EVERY * 4 + 0.1; t += STEP) {
			step();
		}
		expect(f.progress.remainingDots).toBe(4);
		expect(f.doom.food).toBe(meter);
		for (let y = 0; y < f.grid.height; y += 1) {
			for (let x = 0; x < f.grid.width; x += 1) {
				if (f.grid.isDot(x, y) && !f.progress.isCollected(x, y)) {
					expect(Math.abs(x - hero.x) + Math.abs(y - hero.y)).toBeGreaterThanOrEqual(
						FOOD_REGROW_MIN_DIST
					);
				}
			}
		}
	});
});
