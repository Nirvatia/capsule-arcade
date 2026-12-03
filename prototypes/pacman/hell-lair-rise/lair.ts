type Ctx = CanvasRenderingContext2D;
type Point = readonly [number, number];

export const rise = (from: number, to: number, t: number) => {
	const u = Math.max(0, Math.min(1, (t - from) / (to - from)));
	return u * u * (3 - 2 * u);
};

function polygon(c: Ctx, points: readonly Point[], fill: string | CanvasGradient) {
	c.beginPath();
	c.moveTo(...points[0]);
	for (const point of points.slice(1)) c.lineTo(...point);
	c.closePath();
	c.fillStyle = fill;
	c.fill();
}

function line(c: Ctx, points: readonly Point[], color: string, width: number) {
	c.beginPath();
	c.moveTo(...points[0]);
	for (const point of points.slice(1)) c.lineTo(...point);
	c.lineCap = 'round';
	c.lineJoin = 'round';
	c.lineWidth = width;
	c.strokeStyle = color;
	c.stroke();
}

const bevel: Point[] = [[0.08, 0.19], [0.37, 0.09], [4.63, 0.09], [4.92, 0.19],
	[4.92, 2.58], [4.55, 2.91], [0.45, 2.91], [0.08, 2.58]];
const throat: Point[] = [[0.38, 0.48], [0.85, 0.25], [4.15, 0.25], [4.62, 0.48],
	[4.60, 2.45], [4.22, 2.73], [0.78, 2.73], [0.4, 2.45]];
const bottom: Point[] = [[1.14, 0.98], [1.71, 0.69], [3.29, 0.69], [3.86, 0.98],
	[3.71, 2.27], [3.29, 2.51], [1.71, 2.51], [1.29, 2.27]];

function heat(t: number) {
	return rise(0.35, 1.35, t) * (1 - 0.68 * rise(2.16, 3.42, t));
}

/** Lower ribs follow the sloping rock walls. The near ribs appear later as a foreground layer. */
function rib(c: Ctx, x: number, y: number, width: number, angle: number, face: string) {
	c.save();
	c.translate(x, y);
	c.rotate(angle);
	c.scale(width, width);
	c.beginPath();
	c.moveTo(0, -0.17);
	c.bezierCurveTo(0.30, -0.30, 0.58, -0.27, 0.82, -0.05);
	c.quadraticCurveTo(0.91, 0.065, 0.94, 0.15);
	c.quadraticCurveTo(0.56, -0.035, 0.34, 0.07);
	c.quadraticCurveTo(0.16, 0.12, 0, 0.24);
	c.closePath();
	c.lineWidth = 0.075;
	c.strokeStyle = '#231319';
	c.stroke();
	const bone = c.createLinearGradient(0, -0.24, 0.3, 0.25);
	bone.addColorStop(0, face);
	bone.addColorStop(0.5, '#855343');
	bone.addColorStop(1, '#482628');
	c.fillStyle = bone;
	c.fill();
	c.restore();
}

export function drawShaft(c: Ctx, t: number) {
	c.save();
	c.beginPath();
	c.roundRect(0.02, 0.02, 4.96, 2.96, 0.15);
	c.clip();
	c.fillStyle = '#392126';
	c.fillRect(0, 0, 5, 3);

	const stone = c.createLinearGradient(0, 0, 0.8, 3);
	stone.addColorStop(0, '#9b624c');
	stone.addColorStop(0.35, '#633d3a');
	stone.addColorStop(1, '#2b171d');
	polygon(c, bevel, stone);
	polygon(c, throat, '#29151b');
	for (let i = 0; i < throat.length; i++) {
		const j = (i + 1) % throat.length;
		polygon(c, [throat[i], throat[j], bottom[j], bottom[i]], [
			'#3c2326', '#50302c', '#643730', '#4c2827', '#301a20', '#3e2324', '#452b2b', '#523532'
		][i]);
	}
	polygon(c, bottom, '#1e1218');
	line(c, [throat[0], throat[1], throat[2], throat[3]], '#dca57a', 0.033);
	line(c, [bottom[7], bottom[0], bottom[1], bottom[2], bottom[3]], '#28181c', 0.095);
	line(c, [bottom[7], bottom[6], bottom[5], bottom[4], bottom[3]], '#845043', 0.038);
	for (const side of [-1, 1]) {
		c.save();
		c.translate(2.5, 0);
		c.scale(side, 1);
		rib(c, -2.04, 0.79, 0.92, 0.53, '#b9886a');
		rib(c, -2.04, 1.12, 0.99, 0.44, '#a4765e');
		rib(c, -1.99, 1.94, 1.07, 0.19, '#885847');
		rib(c, -1.85, 2.31, 1.02, -0.13, '#986753');
		c.restore();
	}

	// Lower heat travels through the fault; the surrounding maze stays at its original value.
	const fire = heat(t);
	const glow = c.createRadialGradient(2.48, 1.98, 0.015, 2.48, 1.98, 1.5);
	glow.addColorStop(0, `rgba(232,87,24,${0.27 + fire * 0.54})`);
	glow.addColorStop(0.52, `rgba(180,45,20,${0.07 + fire * 0.37})`);
	glow.addColorStop(1, 'rgba(136,31,20,0)');
	c.fillStyle = glow;
	c.fillRect(0.4, 0.4, 4.2, 2.45);
	const fault: Point[] = [[1.41, 2.29], [1.86, 2.12], [2.05, 2.16], [2.53, 1.97],
		[2.71, 2.05], [3.05, 1.92], [3.46, 1.86]];
	line(c, fault, '#863428', 0.09);
	c.globalAlpha = 0.17 + fire * 0.76;
	line(c, fault, '#f97934', 0.034);
	c.globalAlpha = 1;

	// The iron landing is flush with the gate. Its front edge casts a shadow down the shaft.
	polygon(c, [[1.61, 0], [3.39, 0], [3.2, 0.95], [1.8, 0.95]], '#180e16');
	polygon(c, [[1.63, 0], [3.37, 0], [3.16, 0.73], [1.84, 0.73]], '#62504c');
	polygon(c, [[1.84, 0.73], [3.16, 0.73], [3.2, 0.89], [1.8, 0.89]], '#36252a');
	line(c, [[1.86, 0.72], [3.14, 0.72]], '#cc9775', 0.046);
	for (const x of [1.89, 3.11]) {
		c.fillStyle = '#b98c74';
		c.fillRect(x - 0.038, 0.39, 0.075, 0.075);
	}

	// Glints appear in the depths before the real face clears the cross-ribs.
	const eyes = rise(0.73, 1.14, t) * (1 - rise(1.37, 1.54, t));
	c.globalAlpha = eyes;
	const eyeY = 1.79 + 0.21 * (1 - rise(1.05, 1.49, t));
	polygon(c, [[2.24, eyeY - 0.056], [2.43, eyeY], [2.32, eyeY + 0.041]], '#ffe79d');
	polygon(c, [[2.76, eyeY - 0.056], [2.57, eyeY], [2.68, eyeY + 0.041]], '#ffe79d');
	c.restore();
}

export function lipAt(t: number) {
	return 1.59 + 0.24 * rise(1.38, 1.94, t) - 0.24 * rise(2.4, 3.34, t);
}

export function drawForeground(c: Ctx, t: number) {
	const spread = rise(1.43, 2.0, t) * (1 - rise(2.41, 3.3, t));
	const y = lipAt(t);
	for (const side of [-1, 1]) {
		c.save();
		c.translate(2.5, 0);
		c.scale(side, 1);
		rib(c, -2.24, y, 2.29 - spread * 0.39, -0.05 + spread * 0.14, '#e1ab79');
		c.restore();
	}
	// The boss lands hard. Hot chips move outward, cool, and drop back into the hole.
	const elapsed = t - 2.17;
	if (elapsed < 0 || elapsed > 0.78) return;
	for (let i = 0; i < 13; i++) {
		const angle = i * 2.39996;
		const speed = 0.52 + (i % 5) * 0.25;
		const x = 2.5 + Math.cos(angle) * (0.24 + elapsed * speed);
		const yChip = 0.79 + Math.sin(angle) * elapsed * speed * 0.55 + elapsed * elapsed * 1.72;
		c.save();
		c.translate(x, yChip);
		c.rotate(angle + elapsed * 7);
		c.globalAlpha = 1 - elapsed / 0.78;
		c.fillStyle = i % 4 === 0 ? '#f6bd76' : '#a95b43';
		c.fillRect(-0.035, -0.028, 0.07 + (i % 3) * 0.027, 0.048);
		c.restore();
	}
}
