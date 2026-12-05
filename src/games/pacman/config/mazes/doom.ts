import type { GridMatrix, TileType } from '../gridConfig';
import { GRID_DOOM as GRID_DOOM_DRAWN } from './grid_doom';

/**
 * The hell's four pickup spots: the middle of the outer sides, away from the corners (the
 * corners' energizers are the split's) and the lair (DESIGN §7 "The fight, redesigned").
 */
export const DOOM_PICKUP_TILES: ReadonlyArray<{ readonly x: number; readonly y: number }> = [
	{ x: 12, y: 2 },
	{ x: 19, y: 12 },
	{ x: 12, y: 24 },
	{ x: 5, y: 12 }
];

/** Marks the lair's centre as Blinky's spawn. Pickups are placed over the authored maze. */
export function buildDoomGrid(drawn: GridMatrix): GridMatrix {
	return drawn.map((row) =>
		row.map((token, c): TileType =>
			token === 'LT' && row[c - 1] === 'IY' && row[c + 1] === 'PY' ? 'DB' : token
		)
	);
}

export const GRID_DOOM = buildDoomGrid(GRID_DOOM_DRAWN);
