/**
 * The station's own shapes for its HUD (the same cel style as `seasonArt`, in steel): the shelf
 * the hero's hearts sit on, and the vibration in the dial.
 */
import type { SeasonTheme } from './seasonThemes';

/** A steel shelf with two rivets. */
export function stationRailArt(t: SeasonTheme, x: number, y: number, w: number): string {
	let s = `<rect x="${x}" y="${y}" width="${w}" height="14" rx="3" fill="${t.ink}"/>`;
	s += `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="10" rx="2" fill="${t.light}"/>`;
	s += `<rect x="${x + 2}" y="${y + 7}" width="${w - 4}" height="5" rx="1.5" fill="${t.shade}" opacity=".6"/>`;
	for (const kx of [x + 7, x + w - 7]) {
		s += `<circle cx="${kx}" cy="${y + 7}" r="2.4" fill="${t.shade}" stroke="${t.ink}" stroke-width="1.2"/>`;
	}
	return s;
}

/** The vibration: a core and its wave's three arcs going out both ways, about 60 units across. */
export const WAVE_ART =
	'<path d="M-12-12a17 17 0 0 0 0 24M12-12a17 17 0 0 1 0 24" fill="none" stroke="#ece2ff" stroke-width="3.4" stroke-linecap="round"/><path d="M-19-19a27 27 0 0 0 0 38M19-19a27 27 0 0 1 0 38" fill="none" stroke="#d6c4ff" stroke-width="3" stroke-linecap="round" opacity=".7"/><path d="M-25-25a36 36 0 0 0 0 50M25-25a36 36 0 0 1 0 50" fill="none" stroke="#b496ff" stroke-width="2.6" stroke-linecap="round" opacity=".4"/><circle r="6" fill="#f6f2ff" stroke="#0b1110" stroke-width="3"/>';
