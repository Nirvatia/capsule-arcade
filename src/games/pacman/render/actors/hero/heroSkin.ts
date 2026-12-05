// The Rebels are the default. The dev panel can still select the earlier looks.
export type HeroSkin = 'rebel' | 'fruit' | 'vessel';

const KEY = 'pacman:hero-skin';

export function readHeroSkin(): HeroSkin {
	try {
		const skin = localStorage.getItem(KEY);
		return skin === 'fruit' || skin === 'vessel' ? skin : 'rebel';
	} catch {
		return 'rebel';
	}
}

export function writeHeroSkin(skin: HeroSkin): void {
	try {
		localStorage.setItem(KEY, skin);
	} catch {
		// storage blocked: the choice lasts until the page is closed, by the caller
	}
}
