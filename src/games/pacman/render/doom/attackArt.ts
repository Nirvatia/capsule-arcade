// Seals and void cells are temporary floor obstacles, drawn in screen pixels.
type Ctx = CanvasRenderingContext2D;

/** A tile by its column and row. */
export interface Tile {
	readonly c: number;
	readonly r: number;
}

const INK = '#14080a';

/** A temporary wall: an iron shutter with braces, rivets and a dim sigil. */
export function block(ctx: Ctx, x: number, y: number, s: number, t: number, fade = 1): void {
	ctx.save();
	ctx.globalAlpha = fade;
	const m = s * 0.06;
	const g = ctx.createLinearGradient(x, y, x, y + s);
	g.addColorStop(0, '#4a4044');
	g.addColorStop(1, '#241c20');
	ctx.fillStyle = g;
	ctx.strokeStyle = INK;
	ctx.lineWidth = Math.max(1.6, s * 0.09);
	ctx.lineJoin = 'round';
	ctx.beginPath();
	ctx.roundRect(x + m, y + m, s - 2 * m, s - 2 * m, s * 0.06);
	ctx.fill();
	ctx.stroke();
	ctx.fillStyle = 'rgba(255,236,214,.18)';
	ctx.fillRect(x + m * 1.6, y + m * 1.6, s - 3.2 * m, s * 0.07);
	ctx.strokeStyle = 'rgba(8,3,4,.8)';
	ctx.lineWidth = Math.max(1.4, s * 0.1);
	ctx.beginPath();
	ctx.moveTo(x + s * 0.2, y + s * 0.2);
	ctx.lineTo(x + s * 0.8, y + s * 0.8);
	ctx.moveTo(x + s * 0.8, y + s * 0.2);
	ctx.lineTo(x + s * 0.2, y + s * 0.8);
	ctx.stroke();
	ctx.strokeStyle = 'rgba(150,138,144,.85)';
	ctx.lineWidth = Math.max(1, s * 0.045);
	ctx.stroke();
	for (const [rx, ry] of [
		[0.17, 0.17],
		[0.83, 0.17],
		[0.17, 0.83],
		[0.83, 0.83]
	]) {
		ctx.fillStyle = INK;
		ctx.beginPath();
		ctx.arc(x + s * rx, y + s * ry, s * 0.05, 0, Math.PI * 2);
		ctx.fill();
	}
	// the sigil: a dim ring of red light, so it reads as made by the boss and not as a wall of the maze
	const cx = x + s / 2;
	const cy = y + s / 2;
	const pulse = 0.6 + 0.4 * Math.sin(t * 3 + x * 0.1);
	ctx.fillStyle = INK;
	ctx.beginPath();
	ctx.arc(cx, cy, s * 0.15, 0, Math.PI * 2);
	ctx.fill();
	ctx.strokeStyle = `rgba(255,70,50,${0.6 + 0.4 * pulse})`;
	ctx.lineWidth = Math.max(1.2, s * 0.05);
	ctx.beginPath();
	ctx.arc(cx, cy, s * 0.15, 0, Math.PI * 2);
	ctx.stroke();
	ctx.restore();
}

/**
 * The seal's glyph, as before a ring and a pentagram that turn, but outlined in ink and lit pale
 * on a dark disc, so it parts from the red floor. `p` 0..1: how far the warning has come (the ring
 * closes, the pentagram is drawn stroke by stroke); 1 for a locked seal.
 */
export function sigil(
	ctx: Ctx,
	cx: number,
	cy: number,
	r: number,
	t: number,
	p: number,
	fade = 1
): void {
	ctx.save();
	ctx.globalAlpha = fade;
	ctx.translate(cx, cy);
	ctx.fillStyle = `rgba(14,4,8,${0.55 + 0.35 * p})`;
	ctx.beginPath();
	ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
	ctx.fill();
	ctx.rotate(t * 0.8);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	const locked = p >= 1;
	const ring = (): void => {
		ctx.beginPath();
		ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, p));
		ctx.stroke();
	};
	ctx.strokeStyle = INK;
	ctx.lineWidth = Math.max(2, r * 0.26);
	ring();
	ctx.strokeStyle = locked ? '#ff4a3a' : '#ffc84a';
	ctx.lineWidth = Math.max(1.2, r * 0.13);
	ring();
	// ticks on the ring
	ctx.strokeStyle = locked ? '#ff7a6a' : '#ffe08a';
	ctx.lineWidth = Math.max(1, r * 0.07);
	for (let i = 0; i < 10; i += 1) {
		if (i / 10 > p) break;
		const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
		ctx.beginPath();
		ctx.moveTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2);
		ctx.lineTo(Math.cos(a) * r * 1.38, Math.sin(a) * r * 1.38);
		ctx.stroke();
	}
	// the pentagram, one stroke after another as the warning comes
	const star: Array<[number, number]> = [];
	for (let i = 0; i <= 5; i += 1) {
		const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
		star.push([Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9]);
	}
	const strokes = locked ? 5 : p * 5;
	if (!locked) {
		// the whole star dimly first, so the warning reads as a seal from the start
		ctx.globalAlpha = fade * 0.3;
		ctx.strokeStyle = '#ffe08a';
		ctx.lineWidth = Math.max(1, r * 0.06);
		ctx.beginPath();
		star.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
		ctx.stroke();
		ctx.globalAlpha = fade;
	}
	const draw = (): void => {
		ctx.beginPath();
		ctx.moveTo(star[0][0], star[0][1]);
		for (let i = 1; i <= 5; i += 1) {
			const f = Math.max(0, Math.min(1, strokes - (i - 1)));
			if (f <= 0) break;
			ctx.lineTo(
				star[i - 1][0] + (star[i][0] - star[i - 1][0]) * f,
				star[i - 1][1] + (star[i][1] - star[i - 1][1]) * f
			);
		}
		ctx.stroke();
	};
	ctx.strokeStyle = INK;
	ctx.lineWidth = Math.max(2, r * 0.22);
	draw();
	ctx.strokeStyle = locked ? '#ffe0d8' : '#fff0c0';
	ctx.lineWidth = Math.max(1.2, r * 0.1);
	draw();
	ctx.restore();
}

/** A seal about to burn: the tile darkens, the glyph is drawn and the ring closes. */
export function sealWarn(ctx: Ctx, x: number, y: number, s: number, p: number, t: number): void {
	const flicker = p > 0.8 ? 0.65 + 0.35 * Math.sin(t * 40) : 1;
	ctx.save();
	ctx.fillStyle = `rgba(20,4,8,${0.35 + 0.35 * p})`;
	ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
	ctx.strokeStyle = `rgba(255,200,70,${0.75 * flicker})`;
	ctx.lineWidth = Math.max(1.2, s * 0.05);
	ctx.setLineDash([s * 0.18, s * 0.12]);
	ctx.lineDashOffset = -t * s * 0.5;
	ctx.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3);
	ctx.restore();
	sigil(ctx, x + s / 2, y + s / 2, s * 0.3, t, p, flicker);
}

/** A locked seal: a dark plate with the whole glyph lit. */
export function sealLocked(ctx: Ctx, x: number, y: number, s: number, t: number, fade = 1): void {
	ctx.save();
	ctx.globalAlpha = fade;
	ctx.fillStyle = '#10050a';
	ctx.fillRect(x, y, s, s);
	ctx.strokeStyle = 'rgba(255,74,58,.55)';
	ctx.lineWidth = Math.max(1.2, s * 0.05);
	ctx.strokeRect(x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88);
	ctx.restore();
	sigil(ctx, x + s / 2, y + s / 2, s * 0.32, t, 1, fade);
}
