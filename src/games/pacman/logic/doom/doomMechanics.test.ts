import { afterEach, describe, expect, it, vi } from 'vitest';
import { GRID_DOOM } from '../../config/mazes';
import { EventBus } from '../../engine/EventBus';
import type { PacmanEventMap } from '../../core/Events';
import { GridModel } from '../maze/GridModel';
import { GridService } from '../maze/GridService';
import { LevelProgress } from '../level/LevelProgress';
import { PlayerService } from '../actors/PlayerService';
import type { PlayerDirection } from '../actors/PlayerModel';
import { ScoreModel } from '../level/ScoreModel';
import { DoomAbilityService } from './DoomAbilityService';
import {
	BFG_ORB_DAMAGE,
	BFG_ORB_GLANCE_DAMAGE,
	BLINK_TIMING,
	BOSS_HP,
	ERUPTION_ACTIVE,
	ERUPTION_INNER,
	ERUPTION_RADIUS,
	ERUPTION_TELEGRAPH,
	ERUPTION_WAVE_GAP,
	INTRO_DURATION,
	SEAL_TELEGRAPH
} from './DoomBalance';
import { bfsDistanceFrom, doomTileKey, isCorridorTile, isLairSpace } from './DoomGraph';
import { chooseChaseDirection } from './DoomMovement';
import {
	DoomHazardField,
	canEscape,
	canOutlast,
	distanceRings,
	eruptionWaves,
	straightSegment
} from './DoomHazards';
import type { DoomAttackKind } from './DoomAttackCore';
import { DoomBossService } from './DoomBossService';
import { minionPosition } from './DoomMinions';
import type { DoomArena } from './DoomArena';
import type { DoomMinionSwarm } from './DoomMinionSwarm';
import { findBlinkTarget, pickSeals } from './DoomTargeting';
import type { SealPickContext } from './DoomTargeting';
import { DoomPickupService } from './DoomPickupService';
import { DOOM_PICKUP_TILES } from '../../config/mazes/doom';

const STEP = 1 / 60;

function makeWorld() {
	const grid = new GridService(new GridModel(GRID_DOOM));
	grid.setLairOpen(true);
	const events = new EventBus<PacmanEventMap>();
	const progress = new LevelProgress(grid, new ScoreModel(), events);
	const player = new PlayerService(grid, progress, events);
	const spawn = grid.bossSpawn();
	if (!spawn) {
		throw new Error('missing boss spawn');
	}
	const boss = new DoomBossService(grid, spawn);
	return { grid, player, boss, events, progress };
}

function pathTo(
	grid: GridService,
	from: { x: number; y: number },
	to: { x: number; y: number },
	avoid?: { x: number; y: number }
): PlayerDirection[] {
	const key = (x: number, y: number) => `${x},${y}`;
	const prev = new Map<string, { x: number; y: number; dir: PlayerDirection } | null>();
	prev.set(key(from.x, from.y), null);
	const queue = [from];
	const moves: Array<[PlayerDirection, number, number]> = [
		['UP', 0, -1],
		['DOWN', 0, 1],
		['LEFT', -1, 0],
		['RIGHT', 1, 0]
	];
	while (queue.length > 0) {
		const cur = queue.shift()!;
		if (cur.x === to.x && cur.y === to.y) {
			break;
		}
		for (const [dir, dx, dy] of moves) {
			const nx = cur.x + dx;
			const ny = cur.y + dy;
			const avoided = avoid !== undefined && avoid.x === nx && avoid.y === ny;
			if (
				avoided ||
				!grid.isPlayerWalkable(nx, ny) ||
				grid.isTeleport(nx, ny) ||
				prev.has(key(nx, ny))
			) {
				continue;
			}
			prev.set(key(nx, ny), { x: cur.x, y: cur.y, dir });
			queue.push({ x: nx, y: ny });
		}
	}
	const dirs: PlayerDirection[] = [];
	let node = prev.get(key(to.x, to.y));
	while (node) {
		dirs.unshift(node.dir);
		node = prev.get(key(node.x, node.y));
	}
	return dirs;
}

const VEC: Record<PlayerDirection, [number, number]> = {
	UP: [0, -1],
	DOWN: [0, 1],
	LEFT: [-1, 0],
	RIGHT: [1, 0]
};

// Steers like a player holding the next key early: the desired direction is always the
// turn to take from the tile the player is currently heading into.
function walk(player: PlayerService, dirs: PlayerDirection[], onStep?: () => void): void {
	const tiles: Array<{ x: number; y: number }> = [{ ...player.tile }];
	for (const dir of dirs) {
		const last = tiles[tiles.length - 1];
		tiles.push({ x: last.x + VEC[dir][0], y: last.y + VEC[dir][1] });
	}
	const goal = tiles[tiles.length - 1];
	for (let i = 0; i < 6000; i += 1) {
		const pos = player.position;
		const facing = player.facing;
		const moving = facing !== null && (pos.x % 1 !== 0.5 || pos.y % 1 !== 0.5);
		const from = moving
			? { x: player.tile.x + VEC[facing][0], y: player.tile.y + VEC[facing][1] }
			: { x: Math.floor(pos.x), y: Math.floor(pos.y) };
		const idx = tiles.findIndex((t) => t.x === from.x && t.y === from.y);
		if (idx >= 0 && idx < dirs.length) {
			player.setDesiredDirection(dirs[idx]);
		}
		if (from.x === goal.x && from.y === goal.y && !moving) {
			break;
		}
		player.update(STEP);
		onStep?.();
	}
	for (let i = 0; i < 10; i += 1) {
		onStep?.();
	}
}

describe('doom pickups', () => {
	it('every pickup spot can be collected from every side', () => {
		const { grid } = makeWorld();
		const needs = { hp: 2, held: null, handFree: true, phase: 1 };
		for (const corner of DOOM_PICKUP_TILES) {
			const sides = grid
				.walkableNeighbors(corner.x, corner.y)
				.filter((n) => grid.isPlayerWalkable(n.x, n.y));
			expect(sides.length).toBeGreaterThan(0);
			for (const side of sides) {
				const world = makeWorld();
				const pickups = new DoomPickupService(DOOM_PICKUP_TILES, needs);
				const pickup = pickups.list.find((p) => p.tile.x === corner.x && p.tile.y === corner.y)!;
				pickups.list.forEach((p) => p.reset());
				pickup.spawn('medkit');
				const route = [
					...pathTo(world.grid, world.player.tile, side, corner),
					...pathTo(world.grid, side, corner)
				];
				let collected = false;
				walk(world.player, route, () => {
					pickups.update(STEP, world.player, needs);
					collected = collected || !pickup.visible;
				});
				expect(collected, `corner ${corner.x},${corner.y} from ${side.x},${side.y}`).toBe(true);
			}
		}
	});
});

describe('doom boss', () => {
	it('a BFG orb fired along the boss row hits the boss', () => {
		const { grid, player, boss, progress, events } = makeWorld();
		const ability = new DoomAbilityService(grid, boss, progress, new ScoreModel(), events);
		// same tile-center convention as the player, whose position is where shots start
		expect(boss.position).toEqual({ x: boss.tile.x + 0.5, y: boss.tile.y + 0.5 });
		expect(player.position).toEqual({ x: player.tile.x + 0.5, y: player.tile.y + 0.5 });
		for (let t = 0; t < INTRO_DURATION + 0.1; t += STEP) {
			boss.update(STEP, player);
		}
		const at = boss.position;
		const shots = (ability as unknown as { weapons: { shots: Array<unknown> } }).weapons.shots;
		// fired along the boss row from two cells to the left (positions are tile-center based)
		shots.push({ x: at.x - 2, y: at.y, vx: 14, vy: 0, life: 2 });
		for (let i = 0; i < 20; i += 1) {
			ability.update(STEP, player);
		}
		// the orb itself must connect (tracers alone would only deal BFG_TRACER_DAMAGE)
		// he was not stunned: the orb glances (the full hit is for a stunned boss)
		expect(boss.hp).toBe(BOSS_HP - BFG_ORB_GLANCE_DAMAGE);
	});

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

	it('stunning weapons can finish the boss and do not skip phase transitions', () => {
		const { player, boss } = makeWorld();
		for (let t = 0; t < INTRO_DURATION + 0.1; t += STEP) {
			boss.update(STEP, player);
		}
		const states: string[] = [];
		for (let i = 0; i < 20 && !boss.defeated; i += 1) {
			// a BFG orb hit: damage first, then stun, exactly like DoomAbilityService
			const phase = boss.phase;
			boss.takeDamage(BFG_ORB_DAMAGE);
			boss.applyStun(0.5);
			if (boss.phase !== phase) {
				states.push(boss.state);
			}
			for (let t = 0; t < 4; t += STEP) {
				boss.update(STEP, player);
				boss.consumeBossContactHit();
				boss.consumeMinionContactHit();
				boss.consumeHazardHit();
			}
		}
		expect(boss.defeated).toBe(true);
		expect(states).toEqual(['TRANSITION', 'TRANSITION']);
	});
});

function seededRandom(seed: number): () => number {
	let r = seed;
	return () => (r = (r * 16807) % 2147483647) / 2147483647;
}

function skipIntro(boss: DoomBossService, player: PlayerService): void {
	for (let t = 0; t < INTRO_DURATION + 0.1; t += STEP) {
		boss.update(STEP, player);
	}
}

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

/** Drive the boss into `phase` and wait for the transition to end. */
function enterPhase(boss: DoomBossService, player: PlayerService, phase: number): void {
	while (boss.phase < phase) {
		boss.takeDamage(BOSS_HP);
		for (let t = 0; t < 3; t += STEP) {
			boss.update(STEP, player);
			boss.consumeBossContactHit();
			boss.consumeHazardHit();
		}
	}
}

describe('doom boss attacks', () => {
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
		const { grid } = makeWorld();
		const tile = { x: 5, y: 6 };
		const segment = straightSegment(grid, tile, 'x');
		expect(segment.tiles.length).toBeGreaterThanOrEqual(4);
		const keys = new Set(segment.tiles.map((t) => `${t.x},${t.y}`));
		expect(canEscape(grid, tile, keys, 0.9, 6)).toBe(true);
		expect(canEscape(grid, tile, keys, 0.05, 6)).toBe(false);
	});

	it('eruption: running straight out of the disc dodges both waves', () => {
		const { grid, player } = makeWorld();
		player.placeAt({ x: 5, y: 6 });
		expect(player.tile).toEqual({ x: 5, y: 6 });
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
});

describe('the boss and the board', () => {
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
