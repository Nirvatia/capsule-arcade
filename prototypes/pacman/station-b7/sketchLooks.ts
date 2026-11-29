// Sketches for the squad of the lacquer-and-lime station (the owner, 2026-11-29: the drop, the
// lantern, the tick and the octopus read as stickers with no motion and little expression). The
// idea to sketch: the creature is the world's two materials turned inside out, a living light
// inside a black lacquer shell, its face cut into the shell so the light pours out of it (a
// jack-o'-lantern of the hive), its light on the floor before it. Static: ten silhouettes and
// faces at game scale for the owner's pick; the motion (the light sloshing, the shell squashing,
// its light in the walls' lacquer, glowing footprints) comes after the pick.
type Ctx = CanvasRenderingContext2D;
type RGB = readonly [number, number, number];

export const SKETCH_NAMES = [
	'Тыква',
	'Яйцо',
	'Шлем-визор',
	'Череп',
	'Капля',
	'Трещина',
	'Колокол',
	'Кокон',
	'Маска-щит',
	'Пасть'
] as const;

const css = (c: RGB, k = 1, a = 1) => {
	const m = (v: number) => Math.round(k >= 1 ? v + (255 - v) * (k - 1) : v * k);
	return `rgba(${m(c[0])}, ${m(c[1])}, ${m(c[2])}, ${a})`;
};

/** Each sketch's shell outline, local to the tile `S` (inside a 0.44 radius). */
function shell(c: Ctx, S: number, i: number): void {
	const p = (x: number, y: number) => [x * S, y * S] as const;
	c.beginPath();
	switch (i) {
		case 0: // the pumpkin: wide and squat, a stub on top
			c.ellipse(0, S * 0.04, S * 0.37, S * 0.3, 0, 0, Math.PI * 2);
			c.moveTo(...p(-0.04, -0.25));
			c.quadraticCurveTo(...p(0.02, -0.4), ...p(0.08, -0.36));
			c.lineTo(...p(0.05, -0.24));
			break;
		case 1: // the egg: tall
			c.ellipse(0, S * 0.02, S * 0.27, S * 0.38, 0, 0, Math.PI * 2);
			break;
		case 2: // the helmet: a pointed crown, straight sides, a flat jaw
			c.moveTo(...p(0, -0.42));
			c.quadraticCurveTo(...p(0.33, -0.32), ...p(0.32, 0.05));
			c.lineTo(...p(0.26, 0.36));
			c.lineTo(...p(-0.26, 0.36));
			c.lineTo(...p(-0.32, 0.05));
			c.quadraticCurveTo(...p(-0.33, -0.32), ...p(0, -0.42));
			break;
		case 3: // the skull: a round cranium, cheek notches, a jaw
			c.arc(0, -S * 0.06, S * 0.32, Math.PI * 0.82, Math.PI * 2.18);
			c.lineTo(...p(0.2, 0.2));
			c.lineTo(...p(0.16, 0.37));
			c.lineTo(...p(-0.16, 0.37));
			c.lineTo(...p(-0.2, 0.2));
			c.closePath();
			break;
		case 4: // the drop: a point on top
			c.moveTo(...p(0, -0.43));
			c.bezierCurveTo(...p(0.12, -0.25), ...p(0.33, -0.08), ...p(0.32, 0.12));
			c.arc(0, S * 0.12, S * 0.32, 0, Math.PI);
			c.bezierCurveTo(...p(-0.33, -0.08), ...p(-0.12, -0.25), ...p(0, -0.43));
			break;
		case 5: // the cracked carapace: a dome
			c.arc(0, S * 0.08, S * 0.35, Math.PI, 0);
			c.quadraticCurveTo(...p(0.36, 0.34), ...p(0, 0.35));
			c.quadraticCurveTo(...p(-0.36, 0.34), ...p(-0.35, 0.08));
			break;
		case 6: // the bell: a dome, a wavy hem
			c.moveTo(...p(-0.32, 0.3));
			c.lineTo(...p(-0.3, -0.05));
			c.arc(0, -S * 0.08, S * 0.3, Math.PI, 0);
			c.lineTo(...p(0.32, 0.3));
			for (let k = 0; k < 4; k++) {
				const x0 = 0.32 - k * 0.16;
				c.quadraticCurveTo(...p(x0 - 0.08, 0.42), ...p(x0 - 0.16, 0.3));
			}
			break;
		case 7: // the cocoon: tall, pinched at both ends
			c.moveTo(...p(0, -0.43));
			c.bezierCurveTo(...p(0.3, -0.36), ...p(0.32, 0.3), ...p(0, 0.41));
			c.bezierCurveTo(...p(-0.32, 0.3), ...p(-0.3, -0.36), ...p(0, -0.43));
			break;
		case 8: // the shield mask: broad brow, a pointed chin
			c.moveTo(...p(-0.34, -0.3));
			c.quadraticCurveTo(...p(0, -0.42), ...p(0.34, -0.3));
			c.quadraticCurveTo(...p(0.34, 0.12), ...p(0, 0.42));
			c.quadraticCurveTo(...p(-0.34, 0.12), ...p(-0.34, -0.3));
			break;
		default: // the maw: a blob that is mostly mouth
			c.ellipse(0, S * 0.03, S * 0.36, S * 0.33, 0, 0, Math.PI * 2);
	}
}

/** Each sketch's face: the holes cut in the shell, the light pouring out of them. */
function face(c: Ctx, S: number, i: number): void {
	const p = (x: number, y: number) => [x * S, y * S] as const;
	const tri = (x: number, y: number, w: number, h: number, down = false) => {
		c.moveTo(...p(x - w, down ? y - h : y + h));
		c.lineTo(...p(x + w, down ? y - h : y + h));
		c.lineTo(...p(x, down ? y + h : y - h));
		c.closePath();
	};
	const ell = (x: number, y: number, rx: number, ry: number, rot = 0) => {
		c.moveTo(...p(x + rx, y));
		c.ellipse(x * S, y * S, rx * S, ry * S, rot, 0, Math.PI * 2);
	};
	const grin = (y: number, w: number, h: number, teeth: number) => {
		c.moveTo(...p(-w, y));
		for (let k = 0; k <= teeth * 2; k++) c.lineTo(...p(-w + (k / (teeth * 2)) * w * 2, y + (k % 2 ? -h * 0.45 : 0)));
		c.quadraticCurveTo(...p(0, y + h * 1.6), ...p(-w, y));
	};
	c.beginPath();
	switch (i) {
		case 0:
			tri(-0.14, -0.05, 0.08, 0.07);
			tri(0.14, -0.05, 0.08, 0.07);
			grin(0.1, 0.22, 0.1, 3);
			break;
		case 1: // slanted slits, a small round mouth
			ell(-0.11, -0.08, 0.09, 0.03, 0.4);
			ell(0.11, -0.08, 0.09, 0.03, -0.4);
			ell(0, 0.13, 0.045, 0.055);
			break;
		case 2: // one wide visor slit, a stern mouth slit
			c.moveTo(...p(-0.25, -0.1));
			c.lineTo(...p(0.25, -0.1));
			c.lineTo(...p(0.2, -0.02));
			c.lineTo(...p(-0.2, -0.02));
			c.closePath();
			c.rect(-0.08 * S, 0.17 * S, 0.16 * S, 0.035 * S);
			break;
		case 3: // round sockets, a nose, a row of teeth
			ell(-0.13, -0.07, 0.085, 0.09);
			ell(0.13, -0.07, 0.085, 0.09);
			tri(0, 0.08, 0.035, 0.04, true);
			for (let k = -2; k <= 2; k++) c.rect((k * 0.055 - 0.02) * S, 0.21 * S, 0.04 * S, 0.06 * S);
			break;
		case 4: // big round eyes, a crescent smile
			ell(-0.12, 0.04, 0.085, 0.095);
			ell(0.12, 0.04, 0.085, 0.095);
			c.moveTo(...p(-0.12, 0.2));
			c.quadraticCurveTo(...p(0, 0.32), ...p(0.12, 0.2));
			c.quadraticCurveTo(...p(0, 0.26), ...p(-0.12, 0.2));
			break;
		case 5: // the light through the seam down the back, two eyes
			c.moveTo(...p(0, -0.27));
			c.lineTo(...p(0.03, -0.12));
			c.lineTo(...p(-0.02, 0.0));
			c.lineTo(...p(0.025, 0.14));
			c.lineTo(...p(0, 0.34));
			c.lineTo(...p(-0.025, 0.14));
			c.lineTo(...p(0.0, 0.0));
			c.lineTo(...p(-0.04, -0.12));
			c.closePath();
			ell(-0.15, 0.12, 0.05, 0.05);
			ell(0.15, 0.12, 0.05, 0.05);
			break;
		case 6: // smiling eyes (arches), an open O
			c.moveTo(...p(-0.2, -0.05));
			c.quadraticCurveTo(...p(-0.12, -0.17), ...p(-0.04, -0.05));
			c.quadraticCurveTo(...p(-0.12, -0.11), ...p(-0.2, -0.05));
			c.moveTo(...p(0.04, -0.05));
			c.quadraticCurveTo(...p(0.12, -0.17), ...p(0.2, -0.05));
			c.quadraticCurveTo(...p(0.12, -0.11), ...p(0.04, -0.05));
			ell(0, 0.12, 0.07, 0.08);
			break;
		case 7: // the cracks make the face
			c.moveTo(...p(-0.2, -0.12));
			c.lineTo(...p(-0.08, -0.06));
			c.lineTo(...p(-0.14, -0.03));
			c.lineTo(...p(-0.04, 0.0));
			c.lineTo(...p(-0.16, 0.0));
			c.closePath();
			c.moveTo(...p(0.2, -0.12));
			c.lineTo(...p(0.08, -0.06));
			c.lineTo(...p(0.14, -0.03));
			c.lineTo(...p(0.04, 0.0));
			c.lineTo(...p(0.16, 0.0));
			c.closePath();
			c.moveTo(...p(-0.12, 0.16));
			c.lineTo(...p(-0.04, 0.12));
			c.lineTo(...p(0.0, 0.2));
			c.lineTo(...p(0.05, 0.12));
			c.lineTo(...p(0.13, 0.17));
			c.lineTo(...p(0.05, 0.16));
			c.lineTo(...p(0.0, 0.24));
			c.lineTo(...p(-0.05, 0.16));
			c.closePath();
			break;
		case 8: // angry almonds, a third eye on the brow
			c.moveTo(...p(-0.24, -0.1));
			c.quadraticCurveTo(...p(-0.14, -0.04), ...p(-0.04, 0.0));
			c.quadraticCurveTo(...p(-0.16, 0.06), ...p(-0.24, -0.1));
			c.moveTo(...p(0.24, -0.1));
			c.quadraticCurveTo(...p(0.14, -0.04), ...p(0.04, 0.0));
			c.quadraticCurveTo(...p(0.16, 0.06), ...p(0.24, -0.1));
			ell(0, -0.23, 0.035, 0.05);
			break;
		default: // tiny eyes high, a huge toothy mouth
			ell(-0.1, -0.17, 0.045, 0.04);
			ell(0.1, -0.17, 0.045, 0.04);
			c.moveTo(...p(-0.27, -0.02));
			for (let k = 0; k <= 10; k++) c.lineTo(...p(-0.27 + k * 0.054, -0.02 + (k % 2 ? 0.07 : 0)));
			c.quadraticCurveTo(...p(0.2, 0.3), ...p(0, 0.3));
			c.quadraticCurveTo(...p(-0.2, 0.3), ...p(-0.27, -0.02));
	}
}

/** One sketch at (x, y), tile `S`, its light `col`: the light on the floor, the lacquer shell
 *  (the room's key light from the top left, an inner light leaking at its lower rim), the face's
 *  holes pouring light. */
export function drawSketch(c: Ctx, x: number, y: number, S: number, i: number, col: RGB): void {
	c.save();
	c.translate(x, y);
	// its light on the floor before it and a contact shadow
	c.save();
	c.globalCompositeOperation = 'lighter';
	const pool = c.createRadialGradient(0, S * 0.3, 0, 0, S * 0.3, S * 0.55);
	pool.addColorStop(0, css(col, 1, 0.42));
	pool.addColorStop(1, css(col, 1, 0));
	c.fillStyle = pool;
	c.fillRect(-S * 0.6, -S * 0.3, S * 1.2, S * 1.2);
	c.restore();
	c.fillStyle = 'rgba(0, 0, 0, 0.45)';
	c.beginPath();
	c.ellipse(0, S * 0.38, S * 0.26, S * 0.055, 0, 0, Math.PI * 2);
	c.fill();
	// the lacquer shell
	shell(c, S, i);
	const g = c.createRadialGradient(-S * 0.12, -S * 0.16, S * 0.02, 0, 0, S * 0.45);
	g.addColorStop(0, 'rgb(62, 66, 78)');
	g.addColorStop(0.45, 'rgb(22, 23, 30)');
	g.addColorStop(1, 'rgb(7, 7, 10)');
	c.fillStyle = g;
	c.fill();
	// the inner light leaking at the lower rim (the shell is thin there)
	c.save();
	shell(c, S, i);
	c.clip();
	const leak = c.createRadialGradient(S * 0.06, S * 0.34, S * 0.05, S * 0.06, S * 0.34, S * 0.4);
	leak.addColorStop(0, css(col, 0.9, 0.55));
	leak.addColorStop(1, css(col, 0.9, 0));
	c.fillStyle = leak;
	c.fillRect(-S * 0.5, -S * 0.5, S, S);
	c.restore();
	shell(c, S, i);
	c.strokeStyle = 'rgb(3, 3, 5)';
	c.lineWidth = S * 0.035;
	c.lineJoin = 'round';
	c.stroke();
	// the lacquer's highlight
	c.strokeStyle = 'rgba(240, 244, 255, 0.75)';
	c.lineWidth = S * 0.03;
	c.lineCap = 'round';
	c.beginPath();
	c.arc(-S * 0.02, -S * 0.02, S * 0.27, Math.PI * 1.13, Math.PI * 1.4);
	c.stroke();
	// the face: the light's glow round the holes, then the holes themselves, white-hot inside
	c.save();
	c.globalCompositeOperation = 'lighter';
	c.shadowColor = css(col, 1, 0.9);
	c.shadowBlur = S * 0.18;
	face(c, S, i);
	c.fillStyle = css(col, 1, 0.9);
	c.fill();
	c.restore();
	face(c, S, i);
	const fg = c.createRadialGradient(0, S * 0.02, 0, 0, S * 0.02, S * 0.34);
	fg.addColorStop(0, css(col, 1.75));
	fg.addColorStop(0.6, css(col, 1.25));
	fg.addColorStop(1, css(col, 1));
	c.fillStyle = fg;
	c.fill();
	c.restore();
}
