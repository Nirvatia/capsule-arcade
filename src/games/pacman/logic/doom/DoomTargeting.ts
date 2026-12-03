import type { GridService } from '../maze/GridService';
import type { GridPoint } from '../maze/GridModel';
import type { PlayerService } from '../actors/PlayerService';
import type { DoomDirection } from './DoomGraph';
import {
	adjacentTile,
	bfsDistanceFrom,
	doomTileKey,
	isCorridorTile,
	oppositeDirection
} from './DoomGraph';
import { tileDistance } from './DoomAttackCore';
import type { DoomSegment } from './DoomHazards';
import { distanceRings, straightSegment } from './DoomHazards';
import {
	BLINK_DEST_MAX_DIST,
	BLINK_DEST_MIN_DIST,
	RIFT_MIN_LENGTH,
	SEAL_MAX_DIST,
	SEAL_MIN_DIST,
	SEAL_TELEGRAPH,
	SPLIT_MIN_END_DIST,
	SPLIT_MIN_LENGTH
} from './DoomBalance';

/**
 * Where the boss's attacks land: tiles and corridors picked around the player. Pure
 * functions of the grid and the actors (the seal and blink picks use `Math.random`).
 */

/** The tile the player stands on. */
export function playerTileOf(player: PlayerService): GridPoint {
	const pos = player.position;
	return { x: Math.floor(pos.x), y: Math.floor(pos.y) };
}

export function segmentKeys(segment: DoomSegment): Set<string> {
	return new Set(segment.tiles.map(doomTileKey));
}

/** The player's heading axis first, then the other one. */
function axesFor(facing: DoomDirection | null): ['x' | 'y', 'x' | 'y'] {
	return facing === 'UP' || facing === 'DOWN' ? ['y', 'x'] : ['x', 'y'];
}

/** The corridor the player runs along (falls back to the other axis). */
export function riftSegment(
	grid: GridService,
	facing: DoomDirection | null,
	playerTile: GridPoint
): DoomSegment | null {
	for (const axis of axesFor(facing)) {
		const segment = straightSegment(grid, playerTile, axis);
		if (segment.tiles.length >= RIFT_MIN_LENGTH) {
			return segment;
		}
	}
	return null;
}

/** A long corridor with the player well inside it, so both ends can close in. */
export function splitSegmentFor(
	grid: GridService,
	facing: DoomDirection | null,
	playerTile: GridPoint
): DoomSegment | null {
	for (const axis of axesFor(facing)) {
		const segment = straightSegment(grid, playerTile, axis);
		const n = segment.tiles.length;
		if (n < SPLIT_MIN_LENGTH) {
			continue;
		}
		const i = segment.tiles.findIndex((t) => t.x === playerTile.x && t.y === playerTile.y);
		if (i >= SPLIT_MIN_END_DIST && n - 1 - i >= SPLIT_MIN_END_DIST) {
			return segment;
		}
	}
	return null;
}

/**
 * Where the player is going: straight on along the heading, and at a corner or a
 * junction the turn the player has asked for, else the first way that is not back.
 * Element 0 is the player's tile.
 */
export function predictPlayerPath(
	grid: GridService,
	player: PlayerService,
	from: GridPoint,
	length: number
): GridPoint[] {
	const path: GridPoint[] = [from];
	let dir: DoomDirection | null = player.facing ?? player.desired;
	if (!dir) {
		return path;
	}
	const open = (tile: GridPoint, d: DoomDirection): boolean => {
		const n = adjacentTile(tile, d);
		return grid.isPlayerWalkable(n.x, n.y) && !grid.isTeleport(n.x, n.y);
	};
	const order: readonly DoomDirection[] = ['UP', 'LEFT', 'DOWN', 'RIGHT'];
	let tile = from;
	while (path.length <= length) {
		const wanted = player.desired;
		const back = oppositeDirection(dir);
		if (path.length > 1 && wanted && wanted !== back && wanted !== dir && open(tile, wanted)) {
			dir = wanted;
		} else if (!open(tile, dir)) {
			const turn = order.find((d) => d !== back && open(tile, d));
			if (!turn) {
				break;
			}
			dir = turn;
		}
		tile = adjacentTile(tile, dir);
		path.push(tile);
	}
	return path;
}

export interface SealPickContext {
	readonly grid: GridService;
	readonly player: PlayerService;
	readonly playerTile: GridPoint;
	readonly bossTile: GridPoint;
	readonly playerSpeed: number;
	readonly protectedTileKeys: ReadonlySet<string>;
}

/**
 * Seals aimed at the player's way: the tile the player reaches just as the seals burn
 * (a junction when one is near that point), the next junction past it, then other
 * junctions around, spread apart.
 */
export function pickSeals(ctx: SealPickContext, count: number): GridPoint[] {
	if (count <= 0) {
		return [];
	}
	const { grid, playerTile, bossTile } = ctx;
	const usable = (tile: GridPoint): boolean =>
		!ctx.protectedTileKeys.has(doomTileKey(tile)) &&
		!grid.isVoidBlocked(tile.x, tile.y) &&
		!grid.isTeleport(tile.x, tile.y) &&
		!(tile.x === bossTile.x && tile.y === bossTile.y);
	const picked: GridPoint[] = [];
	const take = (tile: GridPoint | undefined): void => {
		if (
			tile &&
			picked.length < count &&
			usable(tile) &&
			picked.every((p) => tileDistance(p, tile) >= 3)
		) {
			picked.push(tile);
		}
	};
	const path = predictPlayerPath(grid, ctx.player, playerTile, SEAL_MAX_DIST + 4);
	const aim = Math.round(SEAL_TELEGRAPH * ctx.playerSpeed);
	const isJunction = (tile: GridPoint): boolean => grid.exitsCount(tile.x, tile.y) >= 3;
	let best = -1;
	let bestScore = Infinity;
	for (let d = SEAL_MIN_DIST; d < Math.min(path.length, SEAL_MAX_DIST + 1); d += 1) {
		// a junction within a tile of the aim point wins over a plain corridor tile
		const score = Math.abs(d - aim) - (isJunction(path[d]) ? 1.5 : 0);
		if (usable(path[d]) && score < bestScore) {
			best = d;
			bestScore = score;
		}
	}
	if (best >= 0) {
		take(path[best]);
		take(path.slice(best + 1).find(isJunction));
	}
	const rings = distanceRings(grid, playerTile, SEAL_MAX_DIST);
	const candidates: GridPoint[] = [];
	for (let d = SEAL_MIN_DIST; d < rings.length; d += 1) {
		candidates.push(...rings[d].filter(isJunction));
	}
	for (let i = candidates.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[candidates[i], candidates[j]] = [candidates[j], candidates[i]];
	}
	for (const tile of candidates) {
		take(tile);
	}
	return picked;
}

/**
 * Ambush pursuit: when the player is not close, head for the intersection the player
 * is running into instead of the player's current tile.
 */
export function chaseTargetTile(
	grid: GridService,
	bossTile: GridPoint,
	player: PlayerService
): GridPoint {
	const playerTile = playerTileOf(player);
	const facing = player.facing;
	if (!facing || tileDistance(bossTile, playerTile) <= 4) {
		return playerTile;
	}
	let tile = playerTile;
	for (let step = 0; step < 6; step += 1) {
		const next = adjacentTile(tile, facing);
		if (!grid.isWalkable(next.x, next.y)) {
			break;
		}
		tile = next;
		if (grid.exitsCount(tile.x, tile.y) >= 3) {
			return tile;
		}
	}
	return tile;
}

const BLINK_DIRECTIONS = ['UP', 'DOWN', 'LEFT', 'RIGHT'] as const;

function isBlinkFloor(grid: GridService, tile: GridPoint): boolean {
	return isCorridorTile(grid, tile.x, tile.y) && !grid.isVoidBlocked(tile.x, tile.y);
}

/** Leave in a straight leap across two or three cells of open corridor. */
export function findBlinkEntrance(
	grid: GridService,
	bossTile: GridPoint,
	facing: DoomDirection | null
): GridPoint | null {
	let best: GridPoint | null = null;
	let distance = 1;
	const directions = facing
		? [facing, ...BLINK_DIRECTIONS.filter((dir) => dir !== facing)]
		: BLINK_DIRECTIONS;
	for (const direction of directions) {
		let tile = bossTile;
		for (let step = 1; step <= 3; step++) {
			tile = adjacentTile(tile, direction);
			if (!isBlinkFloor(grid, tile)) break;
			if (step > distance) {
				best = tile;
				distance = step;
			}
		}
	}
	return best;
}

/** At most one bend from the player's heading or its reverse, at a true path distance of 6–8. */
export function findBlinkTarget(
	grid: GridService,
	entrance: GridPoint,
	playerTile: GridPoint,
	facing: DoomDirection | null,
	projectedTile: GridPoint = playerTile
): GridPoint | null {
	if (!facing) return null;
	const distances = bfsDistanceFrom(grid, playerTile);
	const entranceKey = doomTileKey(entrance);
	const candidates = new Map<string, GridPoint>();
	let bestDistance = BLINK_DEST_MIN_DIST;
	const offer = (tile: GridPoint, steps: number): void => {
		const key = doomTileKey(tile);
		if (key === entranceKey || steps < bestDistance || distances.get(key) !== steps) return;
		if (steps > bestDistance) {
			candidates.clear();
			bestDistance = steps;
		}
		candidates.set(key, tile);
	};
	const reverse = oppositeDirection(facing);
	const turns = BLINK_DIRECTIONS.filter((dir) => dir !== facing && dir !== reverse);
	for (const direction of [facing, reverse]) {
		let tile = playerTile;
		for (let step = 1; step <= BLINK_DEST_MAX_DIST; step++) {
			tile = adjacentTile(tile, direction);
			if (!isBlinkFloor(grid, tile)) break;
			offer(tile, step);
			for (const turn of turns) {
				let branch = tile;
				for (let bent = step + 1; bent <= BLINK_DEST_MAX_DIST; bent++) {
					branch = adjacentTile(branch, turn);
					if (!isBlinkFloor(grid, branch)) break;
					offer(branch, bent);
				}
			}
		}
	}
	let pool = [...candidates.values()];
	if (pool.length > 1 && doomTileKey(projectedTile) !== doomTileKey(playerTile)) {
		const projectedDistances = bfsDistanceFrom(grid, projectedTile);
		let best = Infinity;
		const preferred: GridPoint[] = [];
		for (const tile of pool) {
			const d = projectedDistances.get(doomTileKey(tile));
			if (d === undefined) continue;
			// Aim for a usable interception after the tell, leaving space for the player to react.
			const score = Math.abs(d - BLINK_DEST_MIN_DIST) + Math.max(0, 4 - d) * 2;
			if (score > best) continue;
			if (score < best) preferred.length = 0;
			best = score;
			preferred.push(tile);
		}
		if (preferred.length > 0) pool = preferred;
	}
	return pool[Math.floor(Math.random() * pool.length)] ?? null;
}

/** True when `from` and `to` share a row or column with open tiles all the way between. */
export function seesAlongLine(grid: GridService, from: GridPoint, to: GridPoint): boolean {
	if (from.x !== to.x && from.y !== to.y) {
		return false;
	}
	const stepX = Math.sign(to.x - from.x);
	const stepY = Math.sign(to.y - from.y);
	let x = from.x + stepX;
	let y = from.y + stepY;
	while (x !== to.x || y !== to.y) {
		if (!grid.isInside(x, y) || !grid.isWalkable(x, y)) {
			return false;
		}
		x += stepX;
		y += stepY;
	}
	return true;
}

/** True when blocking `candidate` leaves every player-walkable tile reachable. */
export function keepsPlayerGraphConnected(
	grid: GridService,
	candidate: GridPoint,
	playerTile: GridPoint
): boolean {
	if (!grid.isPlayerWalkable(playerTile.x, playerTile.y)) {
		return false;
	}
	let total = 0;
	for (let y = 0; y < grid.height; y += 1) {
		for (let x = 0; x < grid.width; x += 1) {
			if ((x !== candidate.x || y !== candidate.y) && grid.isPlayerWalkable(x, y)) {
				total += 1;
			}
		}
	}
	const visited = new Set<string>();
	const queue: GridPoint[] = [playerTile];
	visited.add(`${playerTile.x},${playerTile.y}`);
	let head = 0;
	while (head < queue.length) {
		const current = queue[head];
		head += 1;
		for (const neighbor of grid.walkableNeighbors(current.x, current.y)) {
			if (neighbor.x === candidate.x && neighbor.y === candidate.y) {
				continue;
			}
			if (!grid.isPlayerWalkable(neighbor.x, neighbor.y)) {
				continue;
			}
			const key = `${neighbor.x},${neighbor.y}`;
			if (!visited.has(key)) {
				visited.add(key);
				queue.push(neighbor);
			}
		}
	}
	return visited.size >= total;
}

export function aheadTile(
	tile: GridPoint,
	direction: DoomDirection | null,
	steps: number
): GridPoint {
	if (!direction) {
		return tile;
	}
	let result = tile;
	for (let i = 0; i < steps; i += 1) {
		result = adjacentTile(result, direction);
	}
	return result;
}

/** The maze corner (two tiles in from the edge) closest to `from`. */
export function nearestCorner(grid: GridService, from: GridPoint): GridPoint {
	const corners: GridPoint[] = [
		{ x: 2, y: 2 },
		{ x: 2, y: grid.height - 3 },
		{ x: grid.width - 3, y: 2 },
		{ x: grid.width - 3, y: grid.height - 3 }
	];
	let best = corners[0];
	let bestDist = Number.POSITIVE_INFINITY;
	for (const corner of corners) {
		const d = tileDistance(corner, from);
		if (d < bestDist) {
			bestDist = d;
			best = corner;
		}
	}
	return best;
}
