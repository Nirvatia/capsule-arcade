/**
 * The hell's own shapes for the boss-level HUD (the same cel style as `seasonArt`, in bone, flesh
 * and ember): the hero's hearts and their bone rail. The numbers and fills are the component's.
 */
import type { SeasonTheme } from './seasonThemes';

const BONE = '#e8d9bd';
const BONE_SHADE = '#8c7a5c';

/** A heart drawn at the origin, about 40 units across. */
export function heartArt(full: boolean): string {
	if (!full) {
		return '<path d="M0 18 C-26 2 -20 -18 -8 -16 C-3 -15 0 -10 0 -8 C0 -10 3 -15 8 -16 C20 -18 26 2 0 18 Z" fill="#1a0a0e" stroke="#16060a" stroke-width="3.4" stroke-linejoin="round"/><path d="M0 12 C-18 0 -14 -12 -6 -11 C-2 -10 0 -6 0 -5 C0 -6 2 -10 6 -11 C14 -12 18 0 0 12Z" fill="none" stroke="#5a2a2e" stroke-width="2" opacity=".8"/>';
	}
	return '<path d="M0 18 C-26 2 -20 -18 -8 -16 C-3 -15 0 -10 0 -8 C0 -10 3 -15 8 -16 C20 -18 26 2 0 18 Z" fill="#c8242a" stroke="#16060a" stroke-width="3.4" stroke-linejoin="round"/><path d="M-12 -10 q4 -5 8 -3" fill="none" stroke="#ff9a8a" stroke-width="3" stroke-linecap="round" opacity=".8"/>';
}

/** A short bone rail the hearts rest on. */
export function railArt(t: SeasonTheme, x: number, y: number, w: number): string {
	let s = `<rect x="${x}" y="${y}" width="${w}" height="16" rx="8" fill="${t.ink}"/>`;
	s += `<rect x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="11" rx="5.5" fill="${BONE}"/>`;
	s += `<rect x="${x + 2.5}" y="${y + 8}" width="${w - 5}" height="5.5" rx="2.7" fill="${BONE_SHADE}" opacity=".55"/>`;
	for (const kx of [x + 4, x + w - 4]) {
		s += `<circle cx="${kx}" cy="${y + 8}" r="9" fill="${BONE}" stroke="${t.ink}" stroke-width="3"/>`;
	}
	return s;
}
