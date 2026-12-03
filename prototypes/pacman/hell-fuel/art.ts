type Ctx = CanvasRenderingContext2D;

function shape(c: Ctx, fill: string, points: readonly (readonly [number, number])[]) {
	c.beginPath();
	c.moveTo(...points[0]);
	for (const point of points.slice(1)) c.lineTo(...point);
	c.closePath();
	c.fillStyle = fill;
	c.fill();
}

function base(c: Ctx, x: number, y: number, tile: number) {
	c.save();
	c.translate(x, y);
	c.scale(tile, tile);
	c.beginPath();
	c.ellipse(0, 0.091, 0.153, 0.047, 0, 0, Math.PI * 2);
	c.fillStyle = '#190c13a8';
	c.fill();
}

export function tooth(c: Ctx, x: number, y: number, tile: number) {
	base(c, x, y, tile);
	c.rotate(0.39);
	shape(c, '#32191a', [
		[-0.111, 0.1], [-0.117, 0.005], [-0.071, -0.096], [0.034, -0.165],
		[0.104, -0.157], [0.101, -0.042], [0.069, 0.115], [-0.048, 0.133]
	]);
	shape(c, '#b89971', [
		[-0.096, 0.046], [-0.086, -0.026], [-0.051, -0.088], [0.071, -0.145],
		[0.064, -0.055], [0.040, 0.067]
	]);
	shape(c, '#ffe2a0', [[-0.082, -0.009], [-0.049, -0.074], [0.071, -0.145], [0.002, -0.07], [-0.038, 0.037]]);
	shape(c, '#e57335', [[-0.049, 0.062], [-0.017, -0.005], [0.050, -0.08], [0.04, 0.019], [-0.003, 0.065]]);
	shape(c, '#756671', [[-0.106, 0.046], [0.055, 0.039], [0.056, 0.093], [-0.073, 0.108]]);
	c.restore();
}

export function ember(c: Ctx, x: number, y: number, tile: number) {
	base(c, x, y, tile);
	shape(c, '#25141b', [
		[-0.135, 0.012], [-0.081, -0.115], [0.064, -0.129], [0.13, -0.072],
		[0.143, 0.012], [0.084, 0.099], [-0.077, 0.105]
	]);
	shape(c, '#ad3c43', [[-0.104, 0.015], [-0.043, -0.091], [0.059, -0.106], [0.101, -0.039], [0.115, 0.028], [0.039, 0.076]]);
	shape(c, '#f17957', [[-0.065, 0.014], [-0.024, -0.07], [0.052, -0.084], [0.075, -0.039], [0.03, -0.025], [-0.009, 0.057]]);
	shape(c, '#dcc09c', [[-0.106, 0.0], [-0.066, 0.048], [-0.029, 0.060], [0.036, 0.041], [0.094, 0.054], [0.062, 0.09], [-0.066, 0.09]]);
	c.restore();
}
