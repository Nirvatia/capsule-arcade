import { GRID_DOOM } from '../../config/mazes/doom';
import { parseMaze } from '../../config/mazes/parseMaze';
import type { PlayerDirection } from '../actors/PlayerModel';
import { PlayerService } from '../actors/PlayerService';
import { ScoreModel } from '../level/ScoreModel';
import { GridModel } from '../maze/GridModel';
import { GridService } from '../maze/GridService';
import { DoomAbilityService } from './DoomAbilityService';
import { DoomArena } from './DoomArena';
import type { DoomAttackKind } from './DoomAttackCore';
import {
	ERUPTION_ACTIVE,
	ERUPTION_INNER,
	ERUPTION_RADIUS,
	ERUPTION_TELEGRAPH,
	ERUPTION_WAVE_GAP,
	SEAL_TELEGRAPH
} from './DoomBalance';
import { DoomBossService } from './DoomBossService';
import {
	DoomHazardField,
	canEscape,
	canOutlast,
	distanceRings,
	eruptionWaves,
	straightSegment
} from './DoomHazards';
import { pickSeals } from './DoomTargeting';
import type { SealPickContext } from './DoomTargeting';
import {
	STEP,
	enterPhase,
	makeWorld,
	pathTo,
	seededRandom,
	skipIntro,
	walk
} from './doomTestWorld';
import { afterEach, describe, expect, it, vi } from 'vitest';

// A long runway with a side exit immediately above the player's starting junction.
const ATTACK_CORRIDOR = parseMaze('hell attack corridor', [
	'WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL',
	'WL WL WL WL FL WL WL WL WL WL WL WL WL WL WL WL WL WL WL',
	'WL DT DT DT PM DT DT DT DT DT DT DT DT DT DT DT DT DT WL',
	'WL WL WL WL WL WL WL WL WL WL WL WL BY IY DB PY CE WL WL',
	'WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL'
]);

function sealContext(
	grid: GridService,
	player: PlayerService,
	boss: DoomBossService,
	arena: DoomArena
): SealPickContext {
	return {
		grid,
		player,
		playerTile: player.tile,
		bossTile: boss.tile,
		playerSpeed: player.baseSpeed,
		protectedTileKeys: arena.protectedKeys
	};
}

describe('Hell attacks', () => {
	afterEach(() => vi.restoreAllMocks());

	it('every phase uses its own attack set', () => {
		const expected: Record<number, DoomAttackKind[]> = {
			1: ['dash', 'rift'],
			2: ['seal', 'pull', 'rift'],
			3: ['split', 'eruption']
		};
		for (const phase of [1, 2, 3]) {
			vi.spyOn(Math, 'random').mockImplementation(seededRandom(phase * 977));
			const { grid, player, boss } = makeWorld();
			skipIntro(boss, player);
			enterPhase(boss, player, phase);
			const seen = new Set<string>();
			const counts: Record<string, number> = {};
			let lastState = '';
			const dirs: PlayerDirection[] = ['UP', 'LEFT', 'DOWN', 'RIGHT'];
			const rand = seededRandom(phase * 31);
			for (let t = 0; t < 240; t += STEP) {
				if (rand() < 0.03) {
					player.setDesiredDirection(dirs[Math.floor(rand() * 4)]);
				}
				player.update(STEP);
				boss.update(STEP, player);
				boss.consumeBossContactHit();
				boss.consumeMinionContactHit();
				boss.consumeHazardHit();
				const internals = boss as unknown as { model: { attackKind: string | null } };
				if (boss.state === 'TELEGRAPH' && internals.model.attackKind) {
					if (!seen.has(internals.model.attackKind) || lastState !== 'TELEGRAPH') {
						counts[internals.model.attackKind] = (counts[internals.model.attackKind] ?? 0) + 1;
					}
					seen.add(internals.model.attackKind);
				}
				lastState = boss.state;
				expect(grid.isWalkable(boss.tile.x, boss.tile.y)).toBe(true);
				const echo = boss.echo;
				if (echo) {
					expect(grid.isWalkable(echo.tile.x, echo.tile.y)).toBe(true);
				}
			}
			if (process.env.DOOM_STATS) {
				process.stdout.write(`STATS phase ${phase} ${JSON.stringify(counts)}\n`);
			}
			for (const kind of expected[phase]) {
				expect([...seen], `phase ${phase}`).toContain(kind);
			}
			vi.restoreAllMocks();
		}
	});

	it('a rift can be escaped through an open junction during its warning', () => {
		const { grid, player } = makeWorld(ATTACK_CORRIDOR);
		const tile = player.tile;
		const segment = straightSegment(grid, tile, 'x');
		expect(segment.tiles.length).toBeGreaterThanOrEqual(4);
		const keys = new Set(segment.tiles.map((t) => `${t.x},${t.y}`));
		expect(canEscape(grid, tile, keys, 0.9, 6)).toBe(true);
		expect(canEscape(grid, tile, keys, 0.05, 6)).toBe(false);
	});

	it('eruption: running straight out of the disc dodges both waves', () => {
		const { grid, player } = makeWorld(ATTACK_CORRIDOR);
		const waves = eruptionWaves(grid, player.tile, ERUPTION_INNER, ERUPTION_RADIUS);
		const field = new DoomHazardField();
		field.add('eruption', waves.disc, ERUPTION_TELEGRAPH, ERUPTION_ACTIVE);
		field.add('eruption', waves.ring, ERUPTION_TELEGRAPH + ERUPTION_WAVE_GAP, ERUPTION_ACTIVE);
		let caught = false;
		let inDisc = false;
		player.setDesiredDirection('RIGHT');
		for (let t = 0; t < 3; t += STEP) {
			player.update(STEP);
			const here = { x: Math.floor(player.position.x), y: Math.floor(player.position.y) };
			caught = field.update(STEP, here, false) || caught;
			inDisc =
				inDisc ||
				(t > ERUPTION_TELEGRAPH && waves.disc.some((d) => d.x === here.x && d.y === here.y));
		}
		expect(caught).toBe(false);
		expect(inDisc).toBe(false);
	});

	it('eruption can be outlasted from every tile, the old even/odd waves almost never', () => {
		const { grid } = makeWorld();
		const threats = (from: { x: number; y: number }) => {
			const waves = eruptionWaves(grid, from, ERUPTION_INNER, ERUPTION_RADIUS);
			const ringStart = ERUPTION_TELEGRAPH + ERUPTION_WAVE_GAP;
			return [
				{
					keys: new Set(waves.disc.map((t) => `${t.x},${t.y}`)),
					start: ERUPTION_TELEGRAPH,
					end: ERUPTION_TELEGRAPH + ERUPTION_ACTIVE
				},
				{
					keys: new Set(waves.ring.map((t) => `${t.x},${t.y}`)),
					start: ringStart,
					end: ringStart + ERUPTION_ACTIVE
				}
			];
		};
		let tiles = 0;
		let fair = 0;
		let oldFair = 0;
		for (let y = 0; y < grid.height; y += 1) {
			for (let x = 0; x < grid.width; x += 1) {
				if (!grid.isPlayerWalkable(x, y) || grid.isTeleport(x, y)) {
					continue;
				}
				tiles += 1;
				if (canOutlast(grid, { x, y }, threats({ x, y }), 6)) {
					fair += 1;
				}
				const rings = distanceRings(grid, { x, y }, ERUPTION_RADIUS);
				const keys = (d: number) =>
					new Set(
						rings
							.filter((_, i) => i % 2 === d)
							.flat()
							.map((t) => `${t.x},${t.y}`)
					);
				const old = [
					{ keys: keys(0), start: 1.0, end: 1.3 },
					{ keys: keys(1), start: 1.65, end: 1.95 }
				];
				if (canOutlast(grid, { x, y }, old, 6)) {
					oldFair += 1;
				}
			}
		}
		expect(fair).toBe(tiles);
		// the old waves left a way out only by stopping on a few corners (8% of tiles)
		expect(oldFair / tiles).toBeLessThan(0.15);
	});

	it('seals are aimed at the junction the player reaches as they burn, and hit', () => {
		vi.spyOn(Math, 'random').mockImplementation(seededRandom(3));
		const { grid, player, boss } = makeWorld();
		skipIntro(boss, player);
		enterPhase(boss, player, 2);
		walk(player, pathTo(grid, player.tile, { x: 3, y: 24 }));
		player.setDesiredDirection('RIGHT');
		player.update(STEP);
		const { arena } = boss as unknown as { arena: DoomArena };
		const seals = pickSeals(sealContext(grid, player, boss, arena), 3);
		expect(seals.length).toBeGreaterThanOrEqual(2);
		// the first seal lies on the row ahead, where a player running on arrives in time
		const aim = seals[0];
		expect(aim.y).toBe(24);
		expect(aim.x).toBeGreaterThan(player.tile.x + 1);
		arena.queueSeals(seals);
		let hit = false;
		for (let t = 0; t < SEAL_TELEGRAPH + 0.1; t += STEP) {
			player.update(STEP);
			arena.update(STEP, player, {
				phase: boss.phase,
				transitioning: false,
				position: boss.position,
				echoSpeed: 1
			});
			hit = boss.consumeHazardHit() || hit;
		}
		expect(hit).toBe(true);
	});

	it('pull slows only running away, corruption spares pickups', () => {
		const { grid, player, boss, progress, events } = makeWorld();
		const { arena } = boss as unknown as { arena: DoomArena };
		arena.startPull(3);
		// player spawn is below the boss: running DOWN is running away
		player.setDesiredDirection('DOWN');
		player.update(0.05);
		if (player.facing === 'DOWN') {
			expect(boss.playerSpeedFactor(player)).toBeLessThan(1);
		}
		player.setDesiredDirection('UP');
		player.update(0.2);
		arena.startPull(0);
		(arena as unknown as { corruptionValue: number }).corruptionValue = 1;
		const ability = new DoomAbilityService(grid, boss, progress, new ScoreModel(), events);
		for (const pickup of ability.pickupList) {
			expect(boss.isCorrupted(pickup.tile.x, pickup.tile.y)).toBe(false);
		}
		expect(boss.isCorrupted(12, 12)).toBe(false);
	});

	it('seals lock intersections without cutting the player off', () => {
		vi.spyOn(Math, 'random').mockImplementation(seededRandom(6));
		const { grid, player, boss } = makeWorld();
		skipIntro(boss, player);
		enterPhase(boss, player, 2);
		const { arena } = boss as unknown as { arena: DoomArena };
		const seals = pickSeals(sealContext(grid, player, boss, arena), 3);
		expect(seals.length).toBeGreaterThanOrEqual(2);
		arena.queueSeals(seals, 0.1);
		for (let i = 0; i < 12; i += 1) {
			boss.update(STEP, player);
		}
		const locked = boss.voidCellList.filter((c) => c.kind === 'seal');
		expect(locked.length).toBeGreaterThan(0);
		// every tile the player may walk on is still reachable from the player
		const seen = new Set<string>([`${player.tile.x},${player.tile.y}`]);
		const queue = [player.tile];
		for (let head = 0; head < queue.length; head += 1) {
			for (const n of grid.walkableNeighbors(queue[head].x, queue[head].y)) {
				const key = `${n.x},${n.y}`;
				if (!seen.has(key) && grid.isPlayerWalkable(n.x, n.y)) {
					seen.add(key);
					queue.push(n);
				}
			}
		}
		let walkable = 0;
		for (let y = 0; y < grid.height; y += 1) {
			for (let x = 0; x < grid.width; x += 1) {
				if (grid.isPlayerWalkable(x, y)) {
					walkable += 1;
				}
			}
		}
		expect(seen.size).toBe(walkable);
		// Expire this cast without running the attack picker, which can cast another seal.
		arena.tick(8);
		expect(boss.voidCellList.filter((c) => c.kind === 'seal').length).toBe(0);
	});

	it('leaves no slow tiles and no void behind when he falls', () => {
		const { grid, player, boss } = makeWorld();
		skipIntro(boss, player);
		enterPhase(boss, player, 3);
		const { arena } = boss as unknown as { arena: DoomArena };
		(arena as unknown as { corruptionValue: number }).corruptionValue = 0.7;
		arena.placeTrailVoid({ x: 8, y: 2 }, player, 3);
		expect(boss.corruption).toBeGreaterThan(0);
		boss.debugKill();
		boss.update(STEP, player);
		expect(boss.defeated).toBe(true);
		expect(boss.corruption).toBe(0);
		expect(boss.voidCellList).toHaveLength(0);
		for (let y = 0; y < grid.height; y += 1) {
			for (let x = 0; x < grid.width; x += 1) {
				expect(boss.isCorrupted(x, y)).toBe(false);
				expect(grid.isVoidBlocked(x, y)).toBe(false);
			}
		}
	});
});

describe('the tar', () => {
	it('never lies on a teleport nor at its mouth', () => {
		const grid = new GridService(new GridModel(GRID_DOOM));
		const arena = new DoomArena(grid);
		(arena as unknown as { corruptionValue: number }).corruptionValue = 1;
		let teleports = 0;
		for (let y = 0; y < grid.height; y += 1) {
			for (let x = 0; x < grid.width; x += 1) {
				if (!grid.isTeleport(x, y)) {
					continue;
				}
				teleports += 1;
				for (const [dx, dy] of [
					[0, 0],
					[1, 0],
					[-1, 0],
					[0, 1],
					[0, -1]
				]) {
					expect(arena.isCorrupted(x + dx, y + dy), `${x + dx},${y + dy}`).toBe(false);
				}
			}
		}
		expect(teleports).toBeGreaterThan(0);
	});
});
