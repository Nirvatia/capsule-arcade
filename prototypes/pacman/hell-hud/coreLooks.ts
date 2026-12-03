import { core } from '../../../src/games/pacman/render/doom/bossArt';
import { bloom, cel, linear, shadow } from '../../../src/games/pacman/render/doom/fleshPaint';

type Ctx = CanvasRenderingContext2D;
type Core = (c: Ctx, x: number, y: number, tile: number, time: number) => void;

function finish(c: Ctx, fill: string | CanvasGradient, ink = '#220d14', width = 0.046) {
	c.fillStyle = fill;
	c.fill();
	stroke(c, ink, width);
}

function stroke(c: Ctx, color: string, width: number) {
	c.strokeStyle = color;
	c.lineWidth = width;
	c.lineCap = 'round';
	c.lineJoin = 'round';
	c.stroke();
}

function begin(c: Ctx, x: number, y: number, tile: number, heat: number) {
	shadow(c, x, y + tile * 0.19, tile * 0.35, tile * 0.12, 0.66);
	bloom(c, x, y, tile * 0.68, '236,63,29', heat);
	c.save();
	c.translate(x, y);
	c.scale(tile, tile);
}

function previousCore(c: Ctx, x: number, y: number, S: number, t: number): void {
	const beat = 1 + 0.12 * Math.max(0, Math.sin(t * 5)) ** 3;
	bloom(c, x, y, S * 1.1, '255,70,40', 0.55 + 0.35 * (beat - 1) * 8);
	// the ribs behind
	for (const s of [-1, 1]) {
		for (let k = 0; k < 3; k += 1) {
			const yy = y - S * 0.22 + k * S * 0.2;
			c.beginPath();
			c.moveTo(x + s * S * 0.04, yy - S * 0.06);
			c.quadraticCurveTo(x + s * S * 0.5, yy - S * 0.1, x + s * S * 0.38, yy + S * 0.12);
			c.lineWidth = Math.max(2, S * 0.07);
			c.strokeStyle = '#2a0a08';
			c.lineCap = 'round';
			c.stroke();
			c.lineWidth = Math.max(1.2, S * 0.045);
			c.strokeStyle = '#e2cba2';
			c.stroke();
		}
	}
	// the heart
	c.save();
	c.translate(x, y + S * 0.02);
	c.scale(beat, beat);
	const heart = (): void => {
		c.beginPath();
		c.moveTo(0, S * 0.3);
		c.bezierCurveTo(-S * 0.42, S * 0.04, -S * 0.3, -S * 0.32, 0, -S * 0.13);
		c.bezierCurveTo(S * 0.3, -S * 0.32, S * 0.42, S * 0.04, 0, S * 0.3);
		c.closePath();
	};
	cel(c, heart, { light: '#ff9a7a', mid: '#c0241e', shade: '#4a0408' }, 0, 0, S * 0.3, S, 1);
	c.strokeStyle = 'rgba(60,0,10,.7)';
	c.lineWidth = Math.max(1, S * 0.02);
	c.beginPath();
	c.moveTo(-S * 0.08, -S * 0.08);
	c.quadraticCurveTo(-S * 0.02, S * 0.02, -S * 0.06, S * 0.12);
	c.moveTo(S * 0.06, -S * 0.1);
	c.quadraticCurveTo(S * 0.1, 0, S * 0.03, S * 0.1);
	c.stroke();
	c.restore();
}

const brazier: Core = (c, x, y, tile, time) => {
	begin(c, x, y, tile, 0.19);
	// Thick iron walls and three bone feet keep the white flame grounded.
	c.beginPath();
	c.moveTo(-0.382, 0.005);
	c.quadraticCurveTo(0, -0.268, 0.382, 0.005);
	c.lineTo(0.287, 0.242);
	c.lineTo(0.069, 0.345);
	c.lineTo(-0.265, 0.27);
	c.closePath();
	finish(c, linear(c, -0.26, -0.13, 0.28, 0.32, ['#a2846f', '#6b4545', '#352333']));
	c.beginPath();
	c.ellipse(0, 0.008, 0.32, 0.142, 0, 0, Math.PI * 2);
	finish(c, '#51232d', '#cd9c72', 0.035);
	for (const [px, py, angle] of [[-0.276, 0.158, 0.5], [0.07, 0.293, -0.18], [0.299, 0.147, -0.53]]) {
		c.save();
		c.translate(px, py);
		c.rotate(angle);
		c.beginPath();
		c.roundRect(-0.049, -0.024, 0.098, 0.125, 0.031);
		finish(c, '#d3b18d', '#3f2228', 0.03);
		c.restore();
	}

	const flicker = 0.023 * Math.sin(time * 13);
	c.beginPath();
	c.moveTo(0.06, -0.452 + flicker);
	c.bezierCurveTo(0.079, -0.302, 0.281, -0.159, 0.177, -0.055);
	c.quadraticCurveTo(0.06, 0.106, -0.135, 0.004);
	c.bezierCurveTo(-0.222, -0.063, -0.183, -0.213, -0.091, -0.259);
	c.quadraticCurveTo(-0.099, -0.184, -0.044, -0.166);
	c.quadraticCurveTo(0.046, -0.261, 0.06, -0.452 + flicker);
	c.closePath();
	finish(c, linear(c, 0.04, -0.46, 0, 0.063, ['#fff0c1', '#fff4da', '#f59a51']), '#854331', 0.04);
	c.restore();
};

const shards: Core = (c, x, y, tile, time) => {
	const beat = Math.max(0, Math.sin(time * 5)) ** 4;
	begin(c, x, y, tile, 0.13 + beat * 0.09);
	c.rotate(-0.19);
	// Four cut faces meet around a hot seam, echoing the ghosts coming back together.
	const tones = [
		['#f5dfb8', '#b98a78', '#6e4a4b'],
		['#dbc0a0', '#a17a72', '#65404a'],
		['#c69c7e', '#935f59', '#633b42'],
		['#eee0c5', '#ab8479', '#714954']
	];
	for (const [i, colors] of tones.entries()) {
		c.save();
		c.rotate(i * Math.PI / 2);
		c.translate(0, beat * -0.018);
		c.beginPath();
		c.moveTo(-0.36, -0.168);
		c.lineTo(-0.23, -0.417 + i * 0.012);
		c.lineTo(0.06, -0.441 + i * 0.018);
		c.lineTo(0.229, -0.29);
		c.lineTo(0.099, -0.184);
		c.lineTo(0.034, -0.066);
		c.lineTo(-0.133, -0.12);
		c.closePath();
		finish(c, linear(c, -0.22, -0.42, 0.1, -0.08, colors));
		c.beginPath();
		c.moveTo(-0.28, -0.222);
		c.lineTo(-0.146, -0.303);
		c.lineTo(0.137, -0.282);
		stroke(c, i === 0 || i === 3 ? '#f5ddbd' : '#bc9580', 0.029);
		c.restore();
	}
	c.beginPath();
	c.moveTo(-0.062, -0.067);
	c.lineTo(0.07, -0.018);
	c.lineTo(0.018, 0.065);
	c.lineTo(-0.069, 0.017);
	c.closePath();
	finish(c, '#ffb269', '#6e3032', 0.047);
	c.restore();
};

export const coreLooks: Record<string, Core> = {
	current: previousCore,
	heart: core,
	brazier,
	shards
};
