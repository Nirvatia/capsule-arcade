import { parseMaze } from './parseMaze';

// The station v4's maze, a candidate (DESIGN.md §7a, the first block; awaits the owner): drawn by
// zones with a character, asymmetric, so the escape is a journey across the station:
//   the hangar (top)      two long straights, the hatch EX in the top-left pocket;
//   the lab ring (middle) a ring round the lair, its door opening on the ring's top;
//   the crew quarters     a spine at x=4 with four cabins, dead-end pockets two deep (the
//   (left)                ambush's place);
//   the reactor (right)   a ring round a block, three ways in;
//   the labs (bottom)     rooms with two doors each, the console CN at the bottom, the hero's start.
// Vents lead straight across: 0C down the column 18 (top to bottom), 0D across the row 7; the
// side tunnels 0A on the row 13. Dead ends only at the cabins and a power cell's pocket; no
// one-tile pillars, no 2x2 open floor. The lair stays where the scene draws it.
export const GRID_STATION_V4 = parseMaze('grid_station_v4', [
	'ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES',
	'ES WL WL WL EX WL WL WL WL WL WL WL WL WL WL WL WL WL 0C WL WL WL WL WL ES',
	'ES WL EU DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT EU WL ES',
	'ES WL DT WL WL WL WL WL DT WL WL WL WL WL WL WL DT WL WL WL WL WL DT WL ES',
	'ES WL DT WL WL WL WL WL DT WL WL WL WL WL WL WL DT WL WL WL WL WL DT WL ES',
	'ES WL DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT DT WL ES',
	'ES WL WL WL DT WL WL WL WL WL WL WL DT WL WL WL DT WL WL WL WL WL DT WL ES',
	'ES 0D DT DT DT WL WL WL WL WL WL WL DT WL WL WL DT WL WL WL WL WL DT 0D ES',
	'ES WL WL WL DT DT DT WL WL WL WL WL DT WL WL WL DT DT DT DT DT DT DT WL ES',
	'ES WL WL WL DT WL WL WL WL WL WL WL DT WL WL WL WL WL WL DT WL WL DT WL ES',
	'ES WL DT DT DT WL WL WL DT DT DT DT DT DT DT DT DT WL WL DT DT DT DT WL ES',
	'ES WL WL WL DT WL WL WL DT WL WL LE LE LE WL WL DT WL WL WL WL WL DT WL ES',
	'ES WL WL WL DT WL WL WL DT WL LT LT LT LT LT WL DT WL WL WL WL WL DT WL ES',
	'ES 0A DT DT DT DT DT DT DT WL BY IY LT PY CE WL DT WL WL WL WL WL DT 0A ES',
	'ES WL WL WL DT WL WL WL DT WL LT LT LT LT LT WL DT WL WL WL WL WL DT WL ES',
	'ES WL WL WL DT WL WL WL DT WL WL WL WL WL WL WL DT WL WL DT DT DT DT WL ES',
	'ES WL WL WL DT DT DT WL DT WL WL WL WL WL WL WL DT WL WL DT WL WL DT WL ES',
	'ES WL WL WL DT WL WL WL DT DT DT DT FT DT DT DT DT DT DT DT DT DT DT WL ES',
	'ES WL WL WL DT WL WL WL DT WL WL WL DT WL WL WL DT WL WL WL WL WL DT WL ES',
	'ES WL WL WL DT WL WL WL DT WL WL WL DT WL WL WL DT WL WL WL WL WL DT WL ES',
	'ES WL DT DT DT WL WL WL DT DT DT DT PM DT DT DT DT DT DT DT DT DT DT WL ES',
	'ES WL WL WL DT WL WL WL DT WL WL WL WL WL WL WL DT WL WL WL WL WL DT WL ES',
	'ES WL WL WL DT DT DT DT DT DT DT DT DT WL WL WL DT WL WL WL WL WL DT WL ES',
	'ES WL WL WL DT WL WL WL DT WL WL WL DT WL WL WL DT WL WL WL WL WL DT WL ES',
	'ES WL EU DT DT DT DT DT DT DT DT DT CN DT DT DT DT DT DT DT DT DT EU WL ES',
	'ES WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL WL 0C WL WL WL WL WL ES',
	'ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES ES'
]);
