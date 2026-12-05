import { BLINK_TIMING } from './DoomBalance';
import { DoomBossService } from './DoomBossService';
import { bfsDistanceFrom, doomTileKey, isLairSpace } from './DoomGraph';
import { findBlinkTarget } from './DoomTargeting';
import { STEP, enterPhase, makeWorld, seededRandom, skipIntro } from './doomTestWorld';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('Hell blink', () => {
	afterEach(() => vi.restoreAllMocks());

	it('never blinks into the lair or onto a tunnel pad', () => {
		const { grid } = makeWorld();
		let picked = 0;
		for (let seed = 1; seed <= 12; seed += 1) {
			vi.spyOn(Math, 'random').mockImplementation(seededRandom(seed));
			for (let y = 0; y < grid.height; y += 1) {
				for (let x = 0; x < grid.width; x += 1) {
					if (!grid.isPlayerWalkable(x, y)) {
						continue;
					}
					const target = findBlinkTarget(grid, { x: 1, y: 1 }, { x, y }, 'RIGHT');
					if (target) {
						picked += 1;
						expect(isLairSpace(grid, target.x, target.y)).toBe(false);
						expect(grid.isTeleport(target.x, target.y)).toBe(false);
					}
				}
			}
			vi.restoreAllMocks();
		}
		expect(picked).toBeGreaterThan(0);
	});

	it('chooses a destination eight walkable tiles away when one is available', () => {
		const { grid } = makeWorld();
		const playerTile = { x: 12, y: 20 };
		const distances = bfsDistanceFrom(grid, playerTile);
		for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
			vi.spyOn(Math, 'random').mockReturnValue(roll);
			const target = findBlinkTarget(grid, { x: 11, y: 10 }, playerTile, 'RIGHT');
			expect(target).not.toBeNull();
			expect(distances.get(doomTileKey(target!))).toBe(8);
		}
	});

	it('warns a new exit when the hero has moved far away before the boss emerges', () => {
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
		const { grid, player } = makeWorld();
		const boss = new DoomBossService(grid, { x: 8, y: 10 });
		const start = { x: 12, y: 20 };
		let playerPos = { x: start.x + 0.5, y: start.y + 0.5 };
		vi.spyOn(player, 'position', 'get').mockImplementation(() => playerPos);
		vi.spyOn(player, 'facing', 'get').mockReturnValue('RIGHT');
		skipIntro(boss, player);
		enterPhase(boss, player, 3);
		boss.debugForceAttack('blink');
		for (let i = 0; i < 360 && !boss.blinkFrame?.exit; i++) boss.update(STEP, player);

		const warned = boss.blinkFrame;
		expect.assert(warned?.exit, 'blink warns its first exit');
		const oldDistances = bfsDistanceFrom(grid, warned.exit);
		const reachable = bfsDistanceFrom(grid, start);
		const movedTo = [...reachable]
			.filter(([key, steps]) => steps <= 8 && (oldDistances.get(key) ?? 0) > 10)
			.map(([key]) => {
				const [x, y] = key.split(',').map(Number);
				return { x, y };
			})
			.find((tile) => findBlinkTarget(grid, warned.entrance, tile, 'RIGHT'));
		expect.assert(movedTo, 'the hero can move far enough to force a new warning');
		playerPos = { x: movedTo.x + 0.5, y: movedTo.y + 0.5 };
		for (let i = 0; i < 60 && boss.blinkFrame?.exitAt === warned.exitAt; i++) {
			boss.update(STEP, player);
		}

		const redirected = boss.blinkFrame!;
		expect(redirected.returning).toBe(false);
		expect(redirected.exit).not.toEqual(warned.exit);
		expect(redirected.time - redirected.exitAt).toBeLessThan(STEP);
		expect(bfsDistanceFrom(grid, movedTo).get(doomTileKey(redirected.exit!))).toBeLessThanOrEqual(
			8
		);
		expect(boss.tile).toEqual(warned.origin);
	});

	it('holds its warned exit, then returns through the entrance if the hero occupies it', () => {
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
		const { grid, player } = makeWorld();
		const boss = new DoomBossService(grid, { x: 8, y: 10 });
		let playerPos = { x: 12.5, y: 20.5 };
		vi.spyOn(player, 'position', 'get').mockImplementation(() => playerPos);
		vi.spyOn(player, 'facing', 'get').mockReturnValue('RIGHT');
		skipIntro(boss, player);
		enterPhase(boss, player, 3);
		boss.debugForceAttack('blink');
		for (let i = 0; i < 360 && !boss.blinkFrame?.exit; i++) boss.update(STEP, player);

		const warned = boss.blinkFrame;
		expect(warned?.exit).toBeTruthy();
		boss.consumeBossContactHit();
		const { origin, entrance, exit } = warned!;
		expect(
			Math.abs(origin.x - entrance.x) + Math.abs(origin.y - entrance.y)
		).toBeGreaterThanOrEqual(2);
		playerPos = { x: exit!.x + 0.5, y: exit!.y + 0.5 };
		for (let i = 0; i < 25; i++) boss.update(STEP, player);
		expect(boss.blinkFrame?.exit).toEqual(exit);
		expect(boss.tile).toEqual(origin);
		for (let i = 0; i < 30 && !boss.blinkFrame?.returning; i++) boss.update(STEP, player);
		expect(boss.blinkFrame?.exit).toEqual(entrance);
		expect(boss.blinkFrame?.returning).toBe(true);

		const returnTime = BLINK_TIMING.land - BLINK_TIMING.warning + 0.2;
		for (let t = 0; t < returnTime && boss.state !== 'RECOVER'; t += STEP) {
			boss.update(STEP, player);
			expect(boss.consumeBossContactHit()).toBe(false);
		}
		expect(boss.state).toBe('RECOVER');
		expect(boss.tile).toEqual(entrance);
	});
});
