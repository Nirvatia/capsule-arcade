// The selected hero skin's cached HUD and menu portraits. The Pac-Man route runs in the browser.
import type { HeroSeason } from '../../../render/actors/hero/heroSeasons';
import { heroIcon } from './heroIcon';

const cache = new Map<string, string>();

/** The hero's icon baked into a data URL for the world's art. */
export function heroPortrait(ms: boolean, world: HeroSeason | 'station' | 'arcade'): string {
	const updatedArt = world !== 'station' && world !== 'arcade';
	const key = `${ms}:${updatedArt}`;
	const hit = cache.get(key);
	if (hit) return hit;
	const url = heroIcon(ms, updatedArt);
	cache.set(key, url);
	return url;
}

/** The baked hero as an SVG image centred at the origin, `size` units across. */
export function heroImageArt(ms: boolean, season: HeroSeason | 'station', size = 75): string {
	const url = heroPortrait(ms, season);
	return `<image href="${url}" x="${-size / 2}" y="${-size / 2}" width="${size}" height="${size}"/>`;
}
