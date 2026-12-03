// The corridor fuel is a coal bead. Its brighter paint is blended along the hero's approach.
import { TAU, type Ctx } from './fleshPaint';

export function drawFuelCell(c: Ctx, x: number, y: number, tile: number, quiet = false): void {
	c.save();
	c.translate(x, y);
	c.scale(tile, tile);
	c.fillStyle = 'rgba(8,1,4,.55)';
	c.beginPath();
	c.ellipse(0, 0.055, 0.092, 0.042, 0, 0, TAU);
	c.fill();

	const heat = c.createRadialGradient(0, 0, 0.02, 0, 0, 0.13);
	heat.addColorStop(0, quiet ? 'rgba(255,156,64,.42)' : 'rgba(255,185,76,.73)');
	heat.addColorStop(1, 'rgba(255,100,40,0)');
	c.fillStyle = heat;
	c.beginPath();
	c.arc(0, 0, 0.13, 0, TAU);
	c.fill();

	c.fillStyle = '#160508';
	c.beginPath();
	c.arc(0, 0, 0.084, 0, TAU);
	c.fill();
	const ember = c.createRadialGradient(-0.02, -0.02, 0.008, 0, 0, 0.064);
	ember.addColorStop(0, quiet ? '#fff2bd' : '#fff9da');
	ember.addColorStop(0.52, quiet ? '#e88d3a' : '#ffba56');
	ember.addColorStop(1, quiet ? '#6e1c1c' : '#9d3522');
	c.fillStyle = ember;
	c.beginPath();
	c.arc(0, 0, 0.064, 0, TAU);
	c.fill();
	c.restore();
}

let cache: { size: number; quiet: HTMLCanvasElement; lit: HTMLCanvasElement } | undefined;

export function fuelSprites(tilePixels: number) {
	const size = Math.max(4, Math.round(tilePixels * 2));
	if (cache?.size !== size) {
		const bake = (quiet: boolean) => {
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = size;
			drawFuelCell(canvas.getContext('2d')!, size / 2, size / 2, size, quiet);
			return canvas;
		};
		cache = { size, quiet: bake(true), lit: bake(false) };
	}
	return cache;
}

export function fuelLight(ahead: number): number {
	return ahead < 0 ? 0 : Math.max(0, Math.min(1, (3.3 - ahead) / 1.1));
}
