import { GRID_DOOM } from '../../config/mazes/doom';
import type { PacmanEventMap } from '../../core/Events';
import { EventBus } from '../../engine/EventBus';
import type { PlayerDirection } from '../actors/PlayerModel';
import { PlayerService } from '../actors/PlayerService';
import { LevelProgress } from '../level/LevelProgress';
import { ScoreModel } from '../level/ScoreModel';
import { GridModel } from '../maze/GridModel';
import { GridService } from '../maze/GridService';
import { DoomAbilityService } from './DoomAbilityService';
import { BOSS_HP, INTRO_DURATION, PHASE_THRESHOLDS, SPLIT_PACMAN } from './DoomBalance';
import { DoomBossService } from './DoomBossService';
import type { DoomSplitService } from './DoomSplitService';
import { expect } from 'vitest';

export const STEP = 1 / 60;

export function makeWorld(maze = GRID_DOOM) {
	const grid = new GridService(new GridModel(maze));
	grid.setLairOpen(true);
	const events = new EventBus<PacmanEventMap>();
	const score = new ScoreModel();
	const progress = new LevelProgress(grid, score, events);
	const player = new PlayerService(grid, progress, events);
	const spawn = grid.bossSpawn();
	if (!spawn) {
		throw new Error('missing boss spawn');
	}
	const boss = new DoomBossService(grid, spawn);
	return { grid, player, boss, events, progress, score };
}

export function pathTo(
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
export function walk(player: PlayerService, dirs: PlayerDirection[], onStep?: () => void): void {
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

export function seededRandom(seed: number): () => number {
	let r = seed;
	return () => (r = (r * 16807) % 2147483647) / 2147483647;
}

export function skipIntro(boss: DoomBossService, player: PlayerService): void {
	for (let t = 0; t < INTRO_DURATION + 0.1; t += STEP) {
		boss.update(STEP, player);
	}
}

/** Drive the boss into `phase` and wait for the transition to end. */
export function enterPhase(boss: DoomBossService, player: PlayerService, phase: number): void {
	while (boss.phase < phase) {
		boss.takeDamage(BOSS_HP);
		for (let t = 0; t < 3; t += STEP) {
			boss.update(STEP, player);
			boss.consumeBossContactHit();
			boss.consumeHazardHit();
		}
	}
}

export function fight() {
	const { grid, progress, player, boss, score, events } = makeWorld();
	player.reset();
	const doom = new DoomAbilityService(grid, boss, progress, score, events);
	doom.setGodMode(true);
	/** One frame the way `PlayingState` runs it. */
	const tick = (held = false): void => {
		player.update(STEP);
		if (!doom.bossFrozen) {
			boss.update(STEP, player);
		}
		doom.update(STEP, player, held);
	};
	const run = (seconds: number, held = false): void => {
		for (let t = 0; t < seconds; t += STEP) {
			tick(held);
		}
	};
	return { grid, progress, player, boss, doom, score, tick, run };
}

export type Fight = ReturnType<typeof fight>;

/** Brings the boss to his first threshold and runs until the split's Pac-Man part has begun. */
export function toSplit(f: Fight): DoomSplitService {
	f.run(INTRO_DURATION + 0.1);
	f.boss.takeDamage(BOSS_HP - PHASE_THRESHOLDS[0]);
	for (let i = 0; i < 60 * 6 && f.doom.split.stage !== 'pacman'; i += 1) {
		f.tick();
	}
	expect(f.doom.split.stage).toBe('pacman');
	return f.doom.split;
}

/** Runs until the split is over (the boss has formed on the core). */
export function finishSplit(f: Fight): void {
	f.player.placeAt({ x: 2, y: 2 });
	for (let i = 0; i < 60 * (SPLIT_PACMAN + 5) && f.doom.split.stage !== 'off'; i += 1) {
		f.tick();
	}
	expect(f.doom.split.stage).toBe('off');
}

/** Eats `count` pieces of food (the meter counts what was eaten). */
export function eat(f: Fight, count: number): void {
	let eaten = 0;
	for (let y = 0; y < f.grid.height && eaten < count; y += 1) {
		for (let x = 0; x < f.grid.width && eaten < count; x += 1) {
			if (f.grid.isDot(x, y) && !f.progress.isCollected(x, y)) {
				f.progress.collectAt(x, y);
				eaten += 1;
			}
		}
	}
	// the meter takes it in on the next update; the hero stays where he is
	f.doom.update(STEP, f.player);
}
