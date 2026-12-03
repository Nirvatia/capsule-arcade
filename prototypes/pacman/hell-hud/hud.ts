import { flushSync, mount, unmount } from 'svelte';
import type { HudMode } from '../../../src/games/pacman/config/hudLayout';
import type { HudSnapshot } from '../../../src/games/pacman/ui/hud/hudSnapshot';
import { lang } from '../../../src/games/pacman/ui/i18n';
import BossHud from '../../../src/games/pacman/ui/hud/season/BossHud.svelte';

const target = document.querySelector<HTMLElement>('#hud')!;
let instance: ReturnType<typeof mount> | undefined;
lang.set('ru');

export function showHud(snap: HudSnapshot, mode: HudMode, scale: number) {
	flushSync(() => {
		if (instance) void unmount(instance);
		instance = mount(BossHud, { target, props: { snap, mode, scale, onpause() {}, onfire() {} } });
	});
}
