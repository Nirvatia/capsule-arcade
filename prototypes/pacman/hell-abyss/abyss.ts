const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, x: number) => a + (b - a) * x;

function smooth(a: number, b: number, x: number) {
	const u = clamp((x - a) / (b - a));
	return u * u * (3 - 2 * u);
}

/** Tilt and compress the inset contours so their concentric folds disappear into the near wall. */
function profile(x: number, y: number) {
	const u = (x - 2.46 + 0.23 * (y - 1.5)) / 2.1;
	const v = (y - 1.57 - 0.1 * (x - 2.5)) / 1.09;
	const angle = Math.atan2(v, u);
	const edge = 1 + 0.12 * Math.sin(3 * angle + 0.7)
		+ 0.075 * Math.cos(5 * angle - 0.5) + 0.043 * Math.sin(9 * angle + 0.3)
		+ 0.022 * Math.cos(16 * angle + 0.6);
	const depth = 1 - Math.hypot(u, v) / edge;
	const fold = depth + 0.057 * Math.sin(angle * 4 + depth * 15);
	const lip = Math.exp(-((depth - 0.008) ** 2) / 0.0031);
	const ribs = Math.sin(fold * 43) * (0.50 + 0.31 * Math.cos(angle * 2 - 0.5));
	const height = lip * (0.1 + 0.08 * Math.sin(angle * 3 + 0.3))
		- 1.2 * smooth(0, 0.73, depth) + ribs * 0.063 * smooth(0.06, 0.28, depth)
		* (1 - smooth(0.72, 0.96, depth));
	return { depth, height, angle, fold };
}

/** Sample the game's own tissue from beside the maze, then light a recessed height field over it. */
export function bakeAbyss(scene: HTMLCanvasElement, tile: number): HTMLCanvasElement {
	const art = document.createElement('canvas');
	const w = art.width = Math.round(5 * tile * 3);
	const h = art.height = Math.round(3 * tile * 3);
	const c = art.getContext('2d', { willReadFrequently: true })!;
	c.drawImage(scene, 90, 352, 244, 154, 0, 0, w, h);
	const image = c.getImageData(0, 0, w, h);
	const rgb = image.data;
	const fields = new Float32Array(w * h * 4);
	for (let j = 0; j < h; j++) {
		for (let i = 0; i < w; i++) {
			const { depth, height, angle, fold } = profile(i * 5 / w, j * 3 / h);
			fields.set([depth, height, angle, fold], 4 * (j * w + i));
		}
	}

	for (let j = 1; j < h - 1; j++) {
		for (let i = 1; i < w - 1; i++) {
			const k = 4 * (j * w + i);
			const x = 5 * i / w;
			const y = 3 * j / h;
			const d = fields[k];
			const angle = fields[k + 2];
			const fold = fields[k + 3];
			const dx = (fields[k + 5] - fields[k - 3]) * w / 10;
			const dy = (fields[k + 4 * w + 1] - fields[k - 4 * w + 1]) * h / 6;
			const slope = (0.45 * dx + 0.58 * dy + 0.68) / Math.hypot(1, dx, dy);
			const rim = Math.exp(-((d - 0.018) ** 2) / 0.006);
			const inner = smooth(0.02, 0.75, d);
			const folds = (Math.sin(fold * 43) + 1) * 0.5;
			const sheen = Math.max(0, slope) ** 4 * rim * 39;
			const reflected = Math.max(0, slope) * (0.73 + 0.27 * Math.sin(angle + 0.9));

			// A muted opening deep under the near rim. Its reflected red reveals the lower folds.
			const plumeX = (x - 3.04 + 0.23 * Math.sin(y * 4)) / 1.3;
			const plumeY = (y - 1.84 - 0.22 * Math.sin(x * 2.3)) / 0.57;
			const ember = Math.exp(-1.6 * (plumeX * plumeX + plumeY * plumeY)) * smooth(0.12, 0.49, d);
			const texture = (0.45 * rgb[k] + 0.4 * rgb[k + 1] + 0.15 * rgb[k + 2] - 25) * 0.76;
			const coarse = Math.sin(x * 29 + Math.sin(y * 14) * 2) * Math.sin(y * 37 + x * 3);
			const detail = (texture + coarse * 4) * mix(0.74, 0.18, inner);
			const floor = 30 + detail + reflected * 21 - inner * 25;
			const bounce = ember * (0.48 + 0.52 * folds);
			rgb[k] = floor + rim * 30 + sheen + bounce * 72;
			rgb[k + 1] = floor * 0.59 + rim * 14 + sheen * 0.60 + bounce * 16;
			rgb[k + 2] = floor * 0.66 + rim * 13 + sheen * 0.48 + bounce * 18;

			// The intact tissue at the doorway blends into the game floor.
			const corners = Math.min(x, 5 - x) + Math.min(y, 3 - y);
			const edgeFade = smooth(0.09, 0.33, corners);
			rgb[k + 3] = 255 * edgeFade;
		}
	}
	c.putImageData(image, 0, 0);
	return art;
}
