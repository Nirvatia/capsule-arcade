import { GRID_01 } from '../../../src/games/pacman/config/mazes/grid_01';
import { drawCuteGhost } from '../../../src/games/pacman/render/actors/cuteGhost';
import { FRUIT_BODY_RATIO, MelonHero, OrangeHero } from '../../../src/games/pacman/render/actors/hero/FruitHero';
import { MeadowWorld } from '../../../src/games/pacman/render/seasons/meadow/MeadowWorld';
import { summerTheme } from '../../../src/games/pacman/render/seasons/summer/summerTheme';
import { BrightMelon, BrightOrange, PicnicMelon, SunnyOrange } from './summerFruitArt';

const pairs = [
	{ label: 'Сейчас', orange: OrangeHero, melon: MelonHero },
	{ label: 'Глаз и шлейф', orange: BrightOrange, melon: BrightMelon },
	{ label: 'Новые фрукты', orange: SunnyOrange, melon: PicnicMelon }
];
const row = 18.5;
const orangeX = 8.5;
const melonX = 18.5;

export function summerComparison(view: HTMLCanvasElement): void {
	const ctx = view.getContext('2d')!;
	const backdrop = document.createElement('canvas');
	const bg = backdrop.getContext('2d')!;
	const world = new MeadowWorld(GRID_01, summerTheme);
	world.setLairGate(0);
	let pair = pairs[0];
	let power = true;
	let paintedPower: boolean | undefined;
	const nav = document.createElement('nav');
	nav.setAttribute('aria-label', 'Летнее сравнение');
	nav.style.cssText = 'position:fixed;top:12px;left:12px;display:flex;flex-wrap:wrap;gap:6px;padding:5px;border-radius:8px;background:#282719;font:14px system-ui';
	document.body.append(nav);
	const controls: { button: HTMLButtonElement; selected: () => boolean }[] = [];

	function add(label: string, selected: () => boolean, choose: () => void) {
		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = label;
		button.style.cssText = 'font:inherit;border:0;border-radius:4px;padding:6px 10px;cursor:pointer';
		button.onclick = () => {
			choose();
			render();
		};
		nav.append(button);
		controls.push({ button, selected });
	}

	for (const choice of pairs) add(choice.label, () => pair === choice, () => { pair = choice; });
	add('Бафф', () => power, () => { power = true; });
	add('Спокойный', () => !power, () => { power = false; });

	function render() {
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const w = view.clientWidth;
		const h = view.clientHeight;
		const width = Math.round(w * dpr);
		const height = Math.round(h * dpr);
		if (backdrop.width !== width || backdrop.height !== height || paintedPower === undefined) {
			backdrop.width = view.width = width;
			backdrop.height = view.height = height;
			world.resize(w, h, dpr);
			paintedPower = undefined;
		}
		const { offsetX, offsetY, tileSize: tile } = world.layout;
		const xAt = (x: number) => offsetX + x * tile;
		const yAt = (y: number) => offsetY + y * tile;
		if (paintedPower !== power) {
			bg.setTransform(dpr, 0, 0, dpr, 0, 0);
			bg.clearRect(0, 0, w, h);
			world.drawWorld(bg);
			world.drawMood(bg);
			world.drawFood(bg, (x, y) => y === Math.floor(row) && ((x >= 4 && x <= 8) || (x >= 14 && x <= 18)));
			for (const [x, kind] of [[11.5, 'BLINKY'], [21.5, 'PINKY']] as const) {
				drawCuteGhost(bg, xAt(x), yAt(row), tile / 25 * 0.78, {
					shape: 'turtle', kind, state: power ? 'scared' : 'normal',
					flashing: false, white: false, lookX: -1, lookY: 0, time: 0.7, step: 4
				});
			}
			paintedPower = power;
		}
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, width, height);
		ctx.drawImage(backdrop, 0, 0);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		for (const [hero, x] of [[new pair.orange(), orangeX], [new pair.melon(), melonX]] as const) {
			hero.setRadius(tile * FRUIT_BODY_RATIO);
			// Sample a fixed approach so even the powered wake is identical on every replay.
			for (let i = 0; i <= 42; i++) {
				hero.update(1 / 60, {
					x: xAt(x - (42 - i) * 0.092), y: yAt(row), angle: 0, look: 0,
					moving: true, power, ending: false, season: 'summer'
				});
			}
			hero.draw(ctx);
		}
		view.dataset.crops = JSON.stringify([orangeX, melonX].map((x) =>
			[xAt(x - 2.45), yAt(row - 1.35), tile * 4.65, tile * 2.7].map(Math.round)
		));
		for (const { button, selected } of controls) {
			button.setAttribute('aria-pressed', String(selected()));
			button.style.background = selected() ? '#f8db93' : '#383525';
			button.style.color = selected() ? '#281900' : '#fff3da';
		}
	}

	window.addEventListener('resize', render);
	render();
}
