export const REFERENCES = {
	spring: ['scene-reference-spring', 'Весна'],
	summer: ['scene-reference-summer', 'Лето'],
	autumn: ['scene-reference-autumn', 'Осень'],
	winter: ['scene-reference-winter', 'Зима'],
	hell: ['hell-reference-scene', 'Ад'],
	boss: ['hell-reference-boss', 'Босс ада'],
	attacks: ['hell-reference-attacks', 'Атаки босса'],
	arcade: ['scene-reference-arcade', 'Секретный уровень'],
	station: ['scene-reference-station', 'Станция B-7'],
	fxWeapons: ['hell-reference-fx-weapons', 'VFX Ада · оружие'],
	fxBoss: ['hell-reference-fx-boss', 'VFX Ада · босс и бой'],
	fxWorld: ['hell-reference-fx-world', 'VFX Ада · окружение и переходы']
} as const;

export type Reference = keyof typeof REFERENCES;
export type Choice<K extends string> = readonly [key: K, label: string];

export function referenceNavigation(active: Reference, nav: HTMLElement): void {
	for (const [key, [path, title]] of Object.entries(REFERENCES)) {
		const link = document.createElement('a');
		link.href = `${path}.html`;
		link.textContent = title;
		if (key === active) link.setAttribute('aria-current', 'page');
		nav.append(link);
	}
}

export function referenceButtons<K extends string>(
	container: HTMLElement,
	group: string,
	choices: readonly Choice<K>[],
	initial: K,
	change: (key: K) => void
): void {
	container.replaceChildren();
	container.setAttribute('role', 'group');
	container.setAttribute('aria-label', group);
	for (const [key, text] of choices) {
		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = text;
		button.dataset.state = key;
		button.setAttribute('aria-pressed', String(key === initial));
		button.onclick = () => {
			if (button.getAttribute('aria-pressed') === 'true') return;
			for (const peer of container.children)
				peer.setAttribute('aria-pressed', String(peer === button));
			change(key);
		};
		container.append(button);
	}
}
