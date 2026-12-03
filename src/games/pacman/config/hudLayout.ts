/**
 * Where the season HUD stands. On a landscape screen the margins on both sides of the maze hold
 * it (`side`); a taller screen has no margins to speak of, so the HUD is two bands, one above
 * the maze and one below it (`stack`), and the maze sits between them. The art is drawn for a
 * fixed size and scales with the screen (`scale`); the bands' share of the screen is `top` and
 * `bottom` in css px, which the board placement leaves free.
 */
import {
	BOARD_HEIGHT_SHARE,
	BOARD_WIDTH_SHARE,
	MAZE_WALLS_ASPECT,
	LARGE_BOARD_HEIGHT_SHARE
} from './boardConfig';

export type HudMode = 'side' | 'stack';

export interface HudLayout {
	readonly mode: HudMode;
	/** The art's scale: 1 is the size it is drawn at. */
	readonly scale: number;
	/** The bands the board leaves free above and below it, css px (0 in `side`). */
	readonly top: number;
	readonly bottom: number;
}

/** From this aspect (width / height) up the margins hold the HUD. */
export const HUD_SIDE_MIN_ASPECT = 1.25;

/** The side HUD is drawn for a 720 px high screen and needs 254 units across at each side. */
export const HUD_SIDE_HEIGHT = 720;
export const HUD_SIDE_WIDTH = 254;
const HUD_SIDE_MIN_SCALE = 0.55;

/** The stacked HUD is drawn for a 400 px wide, 800 px high screen: two bands of 176 units. */
export const HUD_STACK_WIDTH = 400;
export const HUD_STACK_HEIGHT = 800;
export const HUD_STACK_BAND = 176;

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** The boss's bar above the maze: 72 units in a side layout, 56 above the stacked band. */
export const HUD_BOSS_BAR_SIDE = 72;
export const HUD_BOSS_BAR_STACK = 56;

export function hudLayoutFor(
	width: number,
	height: number,
	heightShare = BOARD_HEIGHT_SHARE
): HudLayout {
	if (!(width > 0) || !(height > 0)) {
		return { mode: 'side', scale: 1, top: 0, bottom: 0 };
	}
	if (width / height >= HUD_SIDE_MIN_ASPECT) {
		const wallsH = heightShare * height;
		const wallsW = Math.min(wallsH * MAZE_WALLS_ASPECT, BOARD_WIDTH_SHARE * width);
		const margin = (width - wallsW) / 2;
		const scale = clamp(
			Math.min(height / HUD_SIDE_HEIGHT, margin / HUD_SIDE_WIDTH),
			HUD_SIDE_MIN_SCALE,
			1.8
		);
		return { mode: 'side', scale, top: 0, bottom: 0 };
	}
	const scale = clamp(Math.min(width / HUD_STACK_WIDTH, height / HUD_STACK_HEIGHT), 0.6, 1.6);
	return { mode: 'stack', scale, top: HUD_STACK_BAND * scale, bottom: HUD_STACK_BAND * scale };
}

export function largeBoardHudLayoutFor(
	width: number,
	height: number
): HudLayout & { heightShare: number } {
	const heightShare =
		height > 0 && width / height >= HUD_SIDE_MIN_ASPECT
			? clamp(
					(width - 2 * HUD_SIDE_WIDTH * HUD_SIDE_MIN_SCALE) / (height * MAZE_WALLS_ASPECT),
					BOARD_HEIGHT_SHARE,
					LARGE_BOARD_HEIGHT_SHARE
				)
			: LARGE_BOARD_HEIGHT_SHARE;
	return { ...hudLayoutFor(width, height, heightShare), heightShare };
}

/**
 * The Station HUD keeps an objective band above the maze.
 */
export function bossHudLayoutFor(width: number, height: number): HudLayout {
	const base = hudLayoutFor(width, height);
	const bar = base.mode === 'side' ? HUD_BOSS_BAR_SIDE : HUD_BOSS_BAR_STACK;
	return { ...base, top: base.top + bar * base.scale };
}
