import { MelonHero, OrangeHero } from '../../../src/games/pacman/render/actors/hero/FruitHero';

type Ctx = CanvasRenderingContext2D;
const tau = 2 * Math.PI;

function disc(c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) {
	c.beginPath();
	c.arc(x, y, r, 0, tau);
	c.fillStyle = fill;
	c.fill();
}

export class CutOrange extends OrangeHero {
	protected decorate(c: Ctx, r: number, power: number) {
		super.decorate(c, r, power);
		c.save();
		c.scale(r, r);
		disc(c, 0, 0, 0.84, '#ffe6ad');
		const flesh = c.createLinearGradient(-0.65, -0.55, 0.6, 0.55);
		flesh.addColorStop(0, '#fff392');
		flesh.addColorStop(0.44, '#ffd531');
		flesh.addColorStop(0.56, '#ffab13');
		flesh.addColorStop(1, '#e95c0b');
		for (let i = 0; i < 8; i++) {
			const start = 0.2 + i * tau / 8;
			c.beginPath();
			c.arc(0, 0, 0.77, start + 0.035, start + tau / 8 - 0.035);
			c.arc(0, 0, 0.09, start + tau / 8 - 0.035, start + 0.035, true);
			c.closePath();
			c.fillStyle = flesh;
			c.fill();
		}
		c.restore();
	}
}

export class CutMelon extends MelonHero {
	protected decorate(c: Ctx, r: number, power: number) {
		super.decorate(c, r, power);
		c.save();
		c.scale(r, r);
		disc(c, -0.035, -0.035, 0.86, '#dff49e');
		const juice = c.createLinearGradient(-0.55, -0.55, 0.55, 0.6);
		juice.addColorStop(0, '#ff9caf');
		juice.addColorStop(0.48, '#ff6588');
		juice.addColorStop(1, '#de2654');
		disc(c, 0.075, 0.06, 0.73, juice);
		for (const [x, y, tilt] of [[-0.42, -0.18, 2], [-0.31, 0.33, 0.7], [0.09, 0.53, -0.2], [0.26, -0.37, 0.5]]) {
			c.save();
			c.translate(x, y);
			c.rotate(tilt);
			c.beginPath();
			c.moveTo(0, -0.125);
			c.bezierCurveTo(0.16, 0.09, 0, 0.21, -0.075, 0.08);
			c.quadraticCurveTo(-0.1, 0.02, 0, -0.125);
			c.fillStyle = '#391627';
			c.fill();
			c.restore();
		}
		c.restore();
	}
}
