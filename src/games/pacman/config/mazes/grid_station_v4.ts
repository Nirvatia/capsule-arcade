import { parseMaze } from './parseMaze';

// The station v4's maze, a candidate (DESIGN.md §7a; awaits the owner), drawn by the owner's maze
// rules (DESIGN.md §4, "The maze rules"; a first candidate broke them): mirrored left to right,
// walls one tile thick (blocks at most 2 x 2), corridors one tile wide, no dead ends, no one-tile
// pillars, the lair where the scene draws it with its door on the row 10, the fruit under it, the
// hero's start at the bottom middle, the power cells in the corners, long runs along the top and
// the bottom, the side tunnels 0A on the row 13 in the void's pockets, 259 food. The station's
// places sit on the axis: the hatch EX in the top hull, the console CN on the bottom run. Its
// vents lead straight across in a mirrored pair of pairs, top to bottom: 0C down the column 6, 0D
// down the column 18.
export const GRID_STATION_V4 = parseMaze('grid_station_v4', [
	'ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES',
	'ES WL WL WL WL WL 0C WL WL WL WL WL EX WL WL WL WL WL 0D WL WL WL WL WL ES',
	'ES WL EU DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT EU WL ES',
	'ES WL DT WL WL WL DT WL DT WL WL WL DT WL WL WL DT WL DT WL WL WL DT WL ES',
	'ES WL DT WL WL WL DT WL DT WL WL WL DT WL WL WL DT WL DT WL WL WL DT WL ES',
	'ES WL DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT WL ES',
	'ES WL DT WL DT WL WL WL DT WL DT WL WL WL DT WL DT WL WL WL DT WL DT WL ES',
	'ES WL DT WL DT DT DT WL DT WL DT DT DT DT DT WL DT WL DT DT DT WL DT WL ES',
	'ES WL DT WL WL WL DT WL DT WL WL WL DT WL WL WL DT WL DT WL WL WL DT WL ES',
	'ES WL DT DT DT WL DT WL DT WL WL WL DT WL WL WL DT WL DT WL DT DT DT WL ES',
	'ES WL WL WL DT WL DT WL DT DT DT DT DT DT DT DT DT WL DT WL DT WL WL WL ES',
	'ES ES ES WL DT WL DT WL DT WL WL LE LE LE WL WL DT WL DT WL DT WL ES ES ES',
	'ES WL WL WL DT WL DT WL DT WL LT LT LT LT LT WL DT WL DT WL DT WL WL WL ES',
	'ES 0A DT DT DT DT DT WL DT WL BY IY LT PY CE WL DT WL DT DT DT DT DT 0A ES',
	'ES WL WL WL DT WL DT WL DT WL LT LT LT LT LT WL DT WL DT WL DT WL WL WL ES',
	'ES ES ES WL DT WL DT WL DT WL WL WL WL WL WL WL DT WL DT WL DT WL ES ES ES',
	'ES WL WL WL DT WL DT DT DT DT DT DT FT DT DT DT DT DT DT WL DT WL WL WL ES',
	'ES WL DT DT DT DT DT WL WL WL DT WL WL WL DT WL WL WL DT DT DT DT DT WL ES',
	'ES WL DT WL WL WL DT WL DT DT DT DT WL DT DT DT DT WL DT WL WL WL DT WL ES',
	'ES WL DT WL DT DT DT WL DT WL WL DT DT DT WL WL DT WL DT DT DT WL DT WL ES',
	'ES WL DT WL DT WL DT DT DT DT DT WL PM WL DT DT DT DT DT WL DT WL DT WL ES',
	'ES WL DT DT DT WL DT WL DT WL DT WL DT WL DT WL DT WL DT WL DT DT DT WL ES',
	'ES WL DT WL WL WL DT WL DT WL DT DT DT DT DT WL DT WL DT WL WL WL DT WL ES',
	'ES WL DT WL WL WL DT WL DT WL DT WL WL WL DT WL DT WL DT WL WL WL DT WL ES',
	'ES WL EU DT DT DT DT DT DT DT DT DT CN DT DT DT DT DT DT DT DT DT EU WL ES',
	'ES WL WL WL WL WL 0C WL WL WL WL WL WL WL WL WL WL WL 0D WL WL WL WL WL ES',
	'ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES'
]);
