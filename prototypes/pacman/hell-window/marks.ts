type Ctx = CanvasRenderingContext2D;

/** The boss reforms low and wide, with only the ribs around the core. */
export function exposedBoss(c: Ctx, x: number, y: number, s: number, t: number) {
	c.save();
	c.translate(x, y + s * (0.09 + Math.sin(t * 5) * 0.02));
	c.scale(s, s);
	c.lineJoin = 'round';
	c.beginPath();
	c.ellipse(0, 0.25, 0.58, 0.12, 0, 0, Math.PI * 2);
	c.fillStyle = '#211216aa';
	c.fill();
	c.beginPath();
	c.moveTo(0, -0.31);
	c.quadraticCurveTo(-0.2, -0.31, -0.32, -0.15);
	c.quadraticCurveTo(-0.53, -0.14, -0.61, -0.36);
	c.quadraticCurveTo(-0.68, -0.04, -0.43, 0.08);
	c.lineTo(-0.51, 0.25);
	c.lineTo(-0.27, 0.21);
	c.lineTo(-0.16, 0.32);
	c.lineTo(0, 0.26);
	c.lineTo(0.16, 0.32);
	c.lineTo(0.27, 0.21);
	c.lineTo(0.51, 0.25);
	c.lineTo(0.43, 0.08);
	c.quadraticCurveTo(0.68, -0.04, 0.61, -0.36);
	c.quadraticCurveTo(0.53, -0.14, 0.32, -0.15);
	c.quadraticCurveTo(0.2, -0.31, 0, -0.31);
	c.closePath();
	const bone = c.createLinearGradient(0, -0.32, 0, 0.31);
	bone.addColorStop(0, '#fff3d4');
	bone.addColorStop(0.55, '#e9d2a7');
	bone.addColorStop(1, '#a6856b');
	c.fillStyle = bone;
	c.fill();
	c.lineWidth = 0.055;
	c.strokeStyle = '#391c21';
	c.stroke();

	c.beginPath();
	c.ellipse(0, 0.035, 0.24, 0.21, 0, 0, Math.PI * 2);
	c.fillStyle = '#3a2023';
	c.fill();
	c.beginPath();
	c.ellipse(0, 0.045, 0.105, 0.11, 0.32, 0, Math.PI * 2);
	c.fillStyle = '#be4d3e';
	c.fill();
	c.strokeStyle = '#f0d7aa';
	c.lineWidth = 0.045;
	c.lineCap = 'round';
	for (const side of [-1, 1]) {
		for (const rib of [-0.07, 0.075]) {
			c.beginPath();
			c.moveTo(side * 0.23, rib - 0.065);
			c.quadraticCurveTo(side * 0.19, rib + 0.03, side * 0.105, rib + 0.055);
			c.stroke();
		}
	}
	c.restore();
}

