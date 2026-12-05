import type { PacmanFx } from '../../core/Events';
import type { GhostKind } from '../../logic/actors/GhostModel';
import type { FxRecipe, FxStyle } from './fxTypes';

export const GHOST_TINT: Record<GhostKind, number> = {
	BLINKY: 0xff4d4d,
	PINKY: 0xff9de2,
	INKY: 0x59f0ff,
	CLYDE: 0xffb14d
};
export const GOLD = 0xffd84a;
export const WHITE = 0xffffff;
const ECHO_BLUE = 0x7fd0ff;
const HURT_RED = 0xff4a3a;

/** Shockwaves linger a little longer than a plain ring would. */
const WAVE_STRETCH = 1.15;

function wave(
	x: number,
	y: number,
	tint: number,
	radius: number,
	life: number,
	delay = 0,
	weak = false
): FxRecipe['rings'][number] {
	return { x, y, tint, radius, life: life * WAVE_STRETCH, delay, weak };
}

const NONE: FxRecipe = {
	rings: [],
	flashes: [],
	gathers: [],
	bursts: [],
	popups: [],
	streaks: []
};

/** The effect of a gameplay moment, in the season's style. Pure: no state, no drawing. */
export function recipeFor(fx: PacmanFx, style: FxStyle): FxRecipe {
	switch (fx.kind) {
		case 'blitz-tag':
		case 'blitz-snap':
		case 'blitz-detonate':
		case 'kira-charm':
			return NONE;
		case 'ghost-eaten': {
			const tint = GHOST_TINT[fx.ghost];
			return {
				...NONE,
				flashes: [{ x: fx.x, y: fx.y, life: 0.18 }],
				rings: [
					wave(fx.x, fx.y, tint, 1.6, 0.4),
					wave(fx.x, fx.y, style.accent, 1.1, 0.35, 0.06, true)
				],
				bursts: [{ x: fx.x, y: fx.y, tint, count: 12, speed: 5.5, particle: null }],
				popups: [{ x: fx.x, y: fx.y, text: `+${fx.points}`, tint: style.accent }],
				kick: 0.55
			};
		}
		case 'energizer':
			// the rage strikes (the play stops for a beat under it): a white flash, a shockwave
			// and a second one, a burst, the screen's edge lit, a hard kick
			return {
				...NONE,
				flashes: [{ x: fx.x, y: fx.y, life: 0.22 }],
				rings: [
					wave(fx.x, fx.y, style.accent, 4.2, 0.5),
					wave(fx.x, fx.y, GOLD, 3.0, 0.45, 0.12, true),
					wave(fx.x, fx.y, WHITE, 2.0, 0.3)
				],
				bursts: [
					{ x: fx.x, y: fx.y, tint: style.accent, count: 12, speed: 5, particle: style.particle },
					{ x: fx.x, y: fx.y, tint: GOLD, count: 8, speed: 6.5, particle: null }
				],
				pulse: { tint: style.accent, strength: 0.75 },
				kick: 0.85
			};
		case 'fruit':
			return {
				...NONE,
				rings: [wave(fx.x, fx.y, style.accent, 1.3, 0.35)],
				bursts: [
					{ x: fx.x, y: fx.y, tint: style.accent, count: 10, speed: 3.5, particle: style.particle }
				],
				popups: [{ x: fx.x, y: fx.y, text: `+${fx.points}`, tint: style.accent }]
			};
		case 'egg':
			return {
				...NONE,
				rings: [wave(fx.x, fx.y, GOLD, 2.4, 0.5)],
				bursts: [{ x: fx.x, y: fx.y, tint: GOLD, count: 16, speed: 4.5, particle: null }],
				popups: [{ x: fx.x, y: fx.y, text: `+${fx.points}`, tint: GOLD }],
				pulse: { tint: GOLD, strength: 0.6 },
				kick: 0.35
			};
		case 'extra-life':
			return {
				...NONE,
				rings: [wave(fx.x, fx.y, GOLD, 1.8, 0.5)],
				popups: [{ x: fx.x, y: fx.y, text: '1UP', tint: GOLD }],
				pulse: { tint: GOLD, strength: 0.4 }
			};
		case 'teleport':
			// into the tunnel: the season's particles gather into the pad and flash; out of it: a
			// ring goes out, a burst of them and a flash of light
			return {
				...NONE,
				gathers: [{ x: fx.x, y: fx.y, tint: style.accent, count: 10, particle: style.particle }],
				flashes: [
					{ x: fx.x, y: fx.y, life: 0.16 },
					{ x: fx.tx, y: fx.ty, life: 0.2 }
				],
				rings: [
					wave(fx.x, fx.y, WHITE, 0.9, 0.25),
					wave(fx.tx, fx.ty, style.accent, 2.4, 0.45),
					wave(fx.tx, fx.ty, WHITE, 1.6, 0.35, 0.05, true)
				],
				bursts: [
					{ x: fx.tx, y: fx.ty, tint: style.accent, count: 10, speed: 4, particle: style.particle }
				]
			};
		case 'echo-pop':
			// a clone caught by a ghost: a small blue ring and a puff of blue sparks
			return {
				...NONE,
				flashes: [{ x: fx.x, y: fx.y, life: 0.12 }],
				rings: [wave(fx.x, fx.y, ECHO_BLUE, 1.0, 0.3)],
				bursts: [{ x: fx.x, y: fx.y, tint: ECHO_BLUE, count: 7, speed: 3.5, particle: null }]
			};
		case 'ability-take':
			return {
				...NONE,
				flashes: [{ x: fx.x, y: fx.y, life: 0.16 }],
				rings: [wave(fx.x, fx.y, WHITE, 1.4, 0.35), wave(fx.x, fx.y, GOLD, 2.2, 0.45, 0.05, true)],
				bursts: [{ x: fx.x, y: fx.y, tint: GOLD, count: 8, speed: 3, particle: null }]
			};
		case 'ability-fizzle':
			return {
				...NONE,
				bursts: [{ x: fx.x, y: fx.y, tint: 0x9aa4b0, count: 5, speed: 1.6, particle: null }]
			};
		case 'mask':
			// the turn's own puff and flash are the mask's art (`abilityArt`): only a soft light here
			return { ...NONE, flashes: [{ x: fx.x, y: fx.y, life: 0.12 }] };
		case 'shock':
			// the lightning is the shock's art (`abilityArt`): a kick of the screen and the light
			return {
				...NONE,
				flashes: fx.links.map((l) => ({ x: l.x1, y: l.y1, life: 0.14 })),
				kick: 0.25
			};
		case 'hit':
			// the station's touch: a red flash and shockwave, sparks thrown off him, a hard kick
			return {
				...NONE,
				flashes: [{ x: fx.x, y: fx.y, life: 0.16 }],
				rings: [
					wave(fx.x, fx.y, HURT_RED, 2.2, 0.4),
					wave(fx.x, fx.y, WHITE, 1.2, 0.25, 0.05, true)
				],
				bursts: [{ x: fx.x, y: fx.y, tint: HURT_RED, count: 14, speed: 6, particle: null }],
				pulse: { tint: HURT_RED, strength: 0.6 },
				kick: 0.8
			};
		case 'near-miss':
			return {
				...NONE,
				streaks: [
					{
						x0: fx.gx,
						y0: fx.gy,
						x1: fx.x,
						y1: fx.y,
						tint: GHOST_TINT[fx.ghost],
						life: 0.4
					}
				],
				bursts: [{ x: fx.x, y: fx.y, tint: WHITE, count: 4, speed: 2.5, particle: null }],
				kick: 0.18
			};
	}
}
