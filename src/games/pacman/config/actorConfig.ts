/** Two actors touch when their centers are within half a tile (squared distance, tiles²). */
export const ACTOR_CONTACT_DISTANCE_SQ = 0.25;

/** The hero eats a dot or an energizer once his centre is this close to it (tiles). */
export const EAT_REACH = 0.3;

/**
 * A turn pressed this close (tiles) before a junction's centre cuts the corner: the hero
 * takes the new heading at once and runs the corner on the diagonal (the arcade's cornering;
 * the ghosts cannot).
 */
export const CORNER_WINDOW = 0.4;

/** The seasonal Pac-Man energizer, in ordinary game seconds. */
export const BLITZ_TIME = {
	playerRate: 1.25,
	mazeRate: 0.6,
	tagHitStop: 0.045,
	snapSeconds: 0.22,
	coolingSeconds: 1
} as const;
