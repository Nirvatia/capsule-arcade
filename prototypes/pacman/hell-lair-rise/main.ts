import { createScene } from '../hell-spawn-reference/main';
import { drawForeground, drawShaft, lipAt, rise } from './lair';

const canvas = document.querySelector('canvas')!;
const scene = createScene(canvas);
const slider = document.querySelector<HTMLInputElement>('#time')!;
const replay = document.querySelector<HTMLButtonElement>('#replay')!;
const duration = 3.86;
slider.max = String(duration);

function render(t: number) {
	const ascent = rise(1.13, 2.16, t);
	const landing = rise(2.15, 2.24, t) * (1 - rise(2.25, 2.49, t));
	const gate = rise(2.39, 2.85, t) * (1 - 0.13 * rise(3.66, 3.86, t));
	const advance = rise(2.57, 3.79, t);
	const y = 14.14 - 1.36 * ascent + 0.10 * landing - 2.25 * advance;
	const opacity = rise(1.26, 1.56, t);
	slider.value = String(t);

	scene.draw({ t, y, gate, intro: 1, alpha: opacity }, {
		interior(c, layout) {
			const { tileSize: tile, offsetX, offsetY } = layout;
			c.save();
			c.translate(offsetX + 10 * tile, offsetY + 12 * tile);
			c.scale(tile, tile);
			drawShaft(c, t);
			c.restore();
		},
		boss(c, layout, frame, drawCurrent) {
			const { tileSize: tile, offsetX, offsetY } = layout;
			if (opacity > 0) {
				c.save();
				if (t < 2.17) {
					const edge = offsetY + (12 + lipAt(t)) * tile;
					c.beginPath();
					c.rect(0, 0, c.canvas.width, edge);
					c.clip();
				}
				const x = offsetX + 12.5 * tile;
				const py = offsetY + frame.y * tile;
				const size = 0.78 + 0.22 * ascent;
				c.translate(x, py);
				c.scale(size * (1 + landing * 0.17), size * (1 - landing * 0.23));
				c.translate(-x, -py);
				drawCurrent();
				c.restore();
			}
			c.save();
			c.translate(offsetX + 10 * tile, offsetY + 12 * tile);
			c.scale(tile, tile);
			drawForeground(c, t);
			c.restore();
		}
	});
}

let frame = 0;
replay.onclick = () => {
	cancelAnimationFrame(frame);
	render(0);
	let start: number | undefined;
	const tick = (now: number) => {
		start ??= now;
		const t = Math.min(duration, (now - start) / 1000);
		render(t);
		if (t < duration) frame = requestAnimationFrame(tick);
	};
	frame = requestAnimationFrame(tick);
};
slider.oninput = () => {
	cancelAnimationFrame(frame);
	render(slider.valueAsNumber);
};
replay.click();
