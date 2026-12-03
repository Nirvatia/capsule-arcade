// The vessels are the default. The dev panel can save either look and reload the game's views.
export type HeroSkin = 'fruit' | 'vessel';

const KEY = 'pacman:hero-skin';

export function readHeroSkin(): HeroSkin {
	try {
		return localStorage.getItem(KEY) === 'fruit' ? 'fruit' : 'vessel';
	} catch {
		return 'vessel';
	}
}

export function writeHeroSkin(skin: HeroSkin): void {
	try {
		localStorage.setItem(KEY, skin);
	} catch {
		// storage blocked: the choice lasts until the page is closed, by the caller
	}
}
