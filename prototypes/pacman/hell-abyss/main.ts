import { createScene } from '../hell-spawn-reference/main';
import { bakeAbyss } from './abyss';

const view = document.querySelector('canvas')!;
createScene(view).draw({ t: 0, y: 13.5, gate: 0, intro: 0, bossLight: false }, {
	interior(c, { offsetX, offsetY, tileSize: tile }) {
		const x = offsetX + 10 * tile;
		const y = offsetY + 12 * tile;
		const interior = bakeAbyss(c.canvas, tile);
		c.drawImage(interior, x, y, 5 * tile, 3 * tile);
	},
	boss() {}
});
