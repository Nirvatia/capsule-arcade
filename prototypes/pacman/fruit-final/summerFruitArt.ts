import { MelonHero, OrangeHero } from '../../../src/games/pacman/render/actors/hero/FruitHero';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, tilt = 0) {
	c.beginPath();
	c.ellipse(x, y, rx, ry, tilt, 0, TAU);
	c.fillStyle = color;
	c.fill();
}

function stroke(c: Ctx, color: string | CanvasGradient, width: number) {
	c.strokeStyle = color;
	c.lineWidth = width;
	c.lineCap = 'round';
	c.stroke();
}

function sorbet(
	c: Ctx, points: readonly { x: number; y: number; nx: number; ny: number }[],
	r: number, color: string, edge: string
) {
	if (points.length < 5) return;
	const head = points[0];
	const tail = points[points.length - 1];
	const ribbon = (width: number, offset: number) => {
		c.beginPath();
		for (const side of [1, -1]) {
			for (let i = 0; i < points.length; i++) {
				const j = side === 1 ? i : points.length - 1 - i;
				const p = points[j];
				const u = j / (points.length - 1);
				const taper = (1 - u) * Math.min(1, 0.45 + u * 7);
				const w = (side * width + offset) * taper;
				const x = p.x + p.nx * w, y = p.y + p.ny * w;
				if (side === 1 && i === 0) c.moveTo(x, y);
				else c.lineTo(x, y);
			}
		}
		c.closePath();
	};
	if (Math.hypot(head.x - tail.x, head.y - tail.y) < r * 0.5) return;
	c.save();
	ribbon(r * 0.62, 0);
	c.fillStyle = edge;
	c.fill();
	const syrup = c.createLinearGradient(head.x, head.y, tail.x, tail.y);
	syrup.addColorStop(0, '#fff5c8');
	syrup.addColorStop(0.35, color);
	syrup.addColorStop(1, color);
	ribbon(r * 0.43, 0);
	c.fillStyle = syrup;
	c.fill();
	ribbon(r * 0.09, -r * 0.19);
	c.fillStyle = '#fff8dc';
	c.fill();
	const bead = points[Math.floor(points.length * 0.65)];
	oval(c, bead.x - bead.nx * r * 0.58, bead.y - bead.ny * r * 0.58, r * 0.12, r * 0.12, edge);
	oval(c, bead.x - bead.nx * r * 0.58, bead.y - bead.ny * r * 0.58, r * 0.07, r * 0.07, '#fff8dc');
	c.restore();
}

export class BrightOrange extends OrangeHero {
	protected override drawTrail(c: Ctx) {
		if (this.power < 0.35) return super.drawTrail(c);
		if (!this.ball) sorbet(c, this.wake.points(this.time, {
			life: 0.23, width: this.r, capHead: 0, capTail: 0, color: () => '#fff'
		})[0] ?? [], this.r, '#ffb31b', '#a34013');
	}

	protected override paintEye(c: Ctx, x: number, y: number, r: number) {
		const open = this.blink < 0 ? 1 : Math.max(0.15, 1 - Math.sin(Math.PI * this.blink / 0.13));
		oval(c, x, y, r * 0.94, r * 1.24 * open, '#65260c', 0.22);
		oval(c, x + r * 0.04, y - r * 0.04, r * 0.73, r * open, '#fff8dc', 0.22);
		oval(c, x + r * 0.28, y - r * 0.14, r * 0.36, r * 0.57 * open, '#381b19', 0.22);
		oval(c, x + r * 0.31, y - r * 0.36, r * 0.14, r * 0.14 * open, '#ffffff');
	}

	protected override paintBrow(c: Ctx, x: number, y: number, r: number) {
		c.beginPath();
		c.moveTo(x - r * 0.9, y - r * 1.3);
		c.quadraticCurveTo(x - r * 0.15, y - r * 2.1, x + r * 0.68, y - r * 1.55);
		stroke(c, '#65260c', r * 0.35);
	}
}

export class BrightMelon extends MelonHero {
	protected override drawTrail(c: Ctx) {
		if (this.power < 0.35) return super.drawTrail(c);
		if (!this.ball) sorbet(c, this.wake.points(this.time, {
			life: 0.23, width: this.r, capHead: 0, capTail: 0, color: () => '#fff'
		})[0] ?? [], this.r, '#ff5481', '#6d2451');
	}
}

export class SunnyOrange extends BrightOrange {
	protected override decorate(c: Ctx, r: number) {
		const peel = c.createLinearGradient(-r * 0.4, -r, r * 0.5, r);
		peel.addColorStop(0, '#ffe552');
		peel.addColorStop(0.52, '#ff9e14');
		peel.addColorStop(1, '#e95a12');
		c.fillStyle = peel;
		c.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
		oval(c, -r * 0.44, r * 0.15, r * 0.25, r * 0.15, '#f0601d', -0.3);
		c.beginPath();
		c.arc(0, 0, r * 0.76, 3.45, 4.65);
		stroke(c, '#fff4a8', r * 0.11);
		for (const [x, y] of [[-0.60, 0.22], [-0.47, 0.27], [-0.56, 0.36]]) {
			oval(c, x * r, y * r, r * 0.043, r * 0.043, '#a63b12');
		}
	}

	protected override drawWorn(c: Ctx, r: number) {
		oval(c, -r * 0.6, -r * 0.84, r * 0.39, r * 0.16, '#19532c', -0.48);
		oval(c, -r * 0.59, -r * 0.88, r * 0.3, r * 0.08, '#8bd740', -0.48);
		this.paintEye(c, r * 0.23, -r * 0.4, r * 0.22);
		this.paintBrow(c, r * 0.23, -r * 0.4, r * 0.22);
	}
}

export class PicnicMelon extends BrightMelon {
	protected override drawWorn(c: Ctx, r: number, p: number) {
		c.save();
		c.translate(-r * 0.62, -r * 0.68);
		c.rotate(-0.45);
		for (const side of [-1, 1]) {
			c.beginPath();
			c.moveTo(0, 0);
			c.bezierCurveTo(side * r * 0.32, -r * 0.45, side * r * 0.53, -r * 0.34, side * r * 0.39, -r * 0.1);
			c.quadraticCurveTo(side * r * 0.31, r * 0.09, 0, 0);
			c.fillStyle = '#ffe288';
			c.fill();
			stroke(c, '#53344a', r * 0.11);
		}
		oval(c, 0, -r * 0.05, r * 0.12, r * 0.12, '#a7365c');
		c.restore();
		this.paintEye(c, r * 0.24, -r * 0.38, r * 0.22, p, true);
	}

	protected override decorate(c: Ctx, r: number) {
		const flesh = c.createLinearGradient(-r * 0.4, -r, r * 0.3, r);
		flesh.addColorStop(0, '#ffacb7');
		flesh.addColorStop(0.5, '#ff526e');
		flesh.addColorStop(1, '#d42952');
		c.fillStyle = '#287b4b';
		c.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
		for (const a of [1.35, 1.85, 2.35, 2.85, 3.35]) {
			const x = Math.cos(a), y = Math.sin(a);
			c.beginPath();
			c.moveTo(x * r * 0.69, y * r * 0.69);
			c.lineTo(x * r * 1.1, y * r * 1.1);
			stroke(c, '#76c761', r * 0.17);
		}
		oval(c, r * 0.1, -r * 0.12, r * 0.93, r * 0.9, '#e9ffad');
		c.beginPath();
		c.ellipse(r * 0.17, -r * 0.19, r * 0.88, r * 0.83, 0, 0, TAU);
		c.fillStyle = flesh;
		c.fill();
		for (const [x, y, a] of [[-0.44, -0.16, -0.95], [-0.37, 0.23, 0.9], [-0.04, 0.44, 0.35], [0.26, 0.5, -0.4]]) {
			oval(c, x * r, y * r, r * 0.08, r * 0.125, '#402036', a);
		}
	}
}
