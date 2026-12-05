import { smoothstep } from '../common/trailRibbon';
import { inkDroplet } from './doomPhantomFx';
import { lightGlow } from './hellGhost';

type Ctx = CanvasRenderingContext2D;
const INK = '#110206';
const TAU = Math.PI * 2;
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const easeOutCubic = (value: number): number => 1 - (1 - clamp01(value)) ** 3;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function hash2(x: number, y: number): number {
	const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
	return value - Math.floor(value);
}

function drawInkSpark(
	ctx: Ctx,
	x: number,
	y: number,
	angle: number,
	length: number,
	width: number,
	color: string,
	alpha: number
): void {
	inkDroplet(ctx, x, y, angle, length, width, color, INK, alpha);
}

/** A tile by its column and row. */
export interface Tile {
	readonly c: number;
	readonly r: number;
}

const easeInCubic = (value: number): number => clamp01(value) ** 3;
function easeOutBack(value: number): number {
	const u = value - 1;
	return 1 + 2.70158 * u ** 3 + 1.70158 * u ** 2;
}

function clipTile(ctx: Ctx, x: number, y: number, tile: number, inset: number): void {
	const pad = tile * inset;
	ctx.beginPath();
	ctx.rect(x + pad, y + pad, tile - 2 * pad, tile - 2 * pad);
	ctx.clip();
}

export function block(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	t: number,
	alpha = 1,
	age = 0.44,
	rem = 3
): void {
	if (rem <= 0) return;
	const tx = x / tile;
	const cx = x + tile * 0.5;
	const cy = y + tile * 0.5;

	// Deployment slam (0..0.22s) and retraction (last 0.42s)
	const slamP = clamp01(age / 0.2);
	const warnFlicker = rem < 1.35 ? 0.52 + 0.48 * Math.sin(t * 28 + tx * 2.1) : 1;
	const retractP = rem < 0.34 ? clamp01(1 - rem / 0.34) : 0;

	// Jaw closure amount: 0 = open into floor sides, 1 = slammed shut & locked
	const shut = retractP > 0 ? 1 - easeInCubic(retractP) : easeOutCubic(slamP);
	const impactAge = age - 0.18;
	const impactFlash = impactAge >= 0 && impactAge < 0.24 ? Math.pow(1 - impactAge / 0.24, 2) : 0;

	ctx.save();
	// The hatch itself stays on its tile.
	ctx.globalAlpha *= alpha;
	clipTile(ctx, x, y, tile, 0.034);

	const pad = tile * 0.045;
	const innerW = tile - pad * 2;
	const innerH = tile - pad * 2;
	const ix = x + pad,
		iy = y + pad;

	// 1. Recessed dark furnace pit visible inside tile while jaws slide shut/open
	ctx.fillStyle = '#090206';
	ctx.beginPath();
	ctx.roundRect(ix, iy, innerW, innerH, tile * 0.08);
	ctx.fill();
	const pitHeat = 0.45 + 0.55 * impactFlash;
	lightGlow(ctx, cx, cy, tile * 0.44, '255,86,28', pitHeat * (1 - shut * 0.45));

	// 2. Two heavy split armor jaws slamming horizontally from left & right!
	const jawW = innerW * 0.5 * shut;
	const bevelH = tile * 0.08;

	const drawJaw = (side: -1 | 1) => {
		if (jawW < 1) return;
		const jx = side < 0 ? ix : ix + innerW - jawW;
		const seamX = side < 0 ? jx + jawW : jx;

		ctx.save();
		ctx.beginPath();
		ctx.roundRect(
			jx,
			iy,
			jawW,
			innerH,
			side < 0 ? [tile * 0.08, 0, 0, tile * 0.08] : [0, tile * 0.08, tile * 0.08, 0]
		);
		ctx.clip();

		// Dark obsidian-crimson armor steel (distinctly darker/warmer than grey maze walls!)
		const ag = ctx.createLinearGradient(0, iy, 0, iy + innerH);
		ag.addColorStop(0, '#442b33');
		ag.addColorStop(0.55, '#26171d');
		ag.addColorStop(1, '#140b10');
		ctx.fillStyle = ag;
		ctx.fillRect(jx, iy, jawW, innerH);

		// Top metallic highlight bevel + bottom deep shadow (gives 3D raised plate depth!)
		ctx.fillStyle = 'rgba(255,212,188,0.22)';
		ctx.fillRect(jx, iy, jawW, bevelH);
		ctx.fillStyle = 'rgba(6,1,3,0.72)';
		ctx.fillRect(jx, iy + innerH - bevelH * 1.15, jawW, bevelH * 1.15);

		// Diagonal molten hazard chevrons on outer edge (instantly screams "DANGEROUS OBSTACLE"!)
		ctx.fillStyle = `rgba(218,74,34,${(0.32 * warnFlicker).toFixed(3)})`;
		const stripeBand = tile * 0.14;
		const bandX = side < 0 ? ix : ix + innerW - stripeBand;
		ctx.save();
		ctx.beginPath();
		ctx.rect(bandX, iy + bevelH, stripeBand, innerH - bevelH * 2);
		ctx.clip();
		for (let s = -innerH; s < innerH * 2; s += tile * 0.18) {
			ctx.beginPath();
			ctx.moveTo(bandX - tile * 0.1, iy + s);
			ctx.lineTo(bandX + stripeBand + tile * 0.1, iy + s + tile * 0.14);
			ctx.lineTo(bandX + stripeBand + tile * 0.1, iy + s + tile * 0.22);
			ctx.lineTo(bandX - tile * 0.1, iy + s + tile * 0.08);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();

		// Heavy diagonal reinforcing rib + bolts
		ctx.strokeStyle = '#110206';
		ctx.lineWidth = Math.max(1.5, tile * 0.055);
		ctx.beginPath();
		ctx.moveTo(side < 0 ? jx + tile * 0.09 : jx + jawW - tile * 0.09, iy + tile * 0.16);
		ctx.lineTo(seamX + side * tile * 0.07, cy);
		ctx.lineTo(side < 0 ? jx + tile * 0.09 : jx + jawW - tile * 0.09, iy + innerH - tile * 0.16);
		ctx.stroke();

		// Heated glowing inner lip facing the center lock-seam
		ctx.fillStyle = `rgba(255,${Math.round(126 + 100 * impactFlash)},42,${Math.min(1, (0.65 + 0.35 * impactFlash) * warnFlicker).toFixed(3)})`;
		ctx.fillRect(
			side < 0 ? seamX - tile * 0.032 : seamX,
			iy + tile * 0.05,
			tile * 0.032,
			innerH - tile * 0.1
		);

		ctx.restore();

		// Bold ink contour around each jaw
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(1.8, tile * 0.056);
		ctx.beginPath();
		ctx.roundRect(
			jx,
			iy,
			jawW,
			innerH,
			side < 0 ? [tile * 0.08, 0, 0, tile * 0.08] : [0, tile * 0.08, tile * 0.08, 0]
		);
		ctx.stroke();
	};
	drawJaw(-1);
	drawJaw(1);

	// 3. Hot glowing outer perimeter seam (separates hatch sharply from dark floor & grey walls!)
	const edgePulse = (0.72 + 0.28 * Math.sin(t * 4.5 + tx * 1.4)) * warnFlicker;
	ctx.strokeStyle = `rgba(255,96,38,${Math.min(1, 0.72 * edgePulse * shut).toFixed(3)})`;
	ctx.lineWidth = Math.max(1.3, tile * 0.036);
	ctx.beginPath();
	ctx.roundRect(
		ix + tile * 0.015,
		iy + tile * 0.015,
		innerW - tile * 0.03,
		innerH - tile * 0.03,
		tile * 0.07
	);
	ctx.stroke();

	// 4. Central interlocking furnace core (appears as jaws slam shut)
	if (shut > 0.65) {
		const cSc = smoothstep(0.65, 1.0, shut);
		const coreR = tile * 0.165 * cSc;
		ctx.fillStyle = INK;
		ctx.beginPath();
		ctx.arc(cx, cy, coreR + tile * 0.042, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#3b242a';
		ctx.beginPath();
		ctx.arc(cx, cy, coreR + tile * 0.014, 0, TAU);
		ctx.fill();
		ctx.fillStyle = rem < 1.35 ? '#ffd46a' : '#ff6428';
		const parentAlpha = ctx.globalAlpha;
		ctx.globalAlpha *= warnFlicker;
		ctx.beginPath();
		ctx.arc(cx, cy, coreR * 0.78, 0, TAU);
		ctx.fill();
		ctx.fillStyle = '#fff5cc';
		ctx.beginPath();
		ctx.arc(cx, cy, coreR * 0.36, 0, TAU);
		ctx.fill();
		ctx.globalAlpha = parentAlpha;
	}

	// 5. Metallic slam spark burst down the center seam right on impact!
	if (impactFlash > 0.02) {
		lightGlow(ctx, cx, cy, tile * 0.62, '255,212,110', 0.85 * impactFlash);
		const u = impactAge / 0.24;
		for (let i = 0; i < 6; i++) {
			const side = i % 2 === 0 ? 1 : -1;
			const ang =
				(side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + (hash2(i + tx * 7, 3.3) - 0.5) * 0.75;
			const d = tile * (0.06 + 0.36 * easeOutCubic(u));
			drawInkSpark(
				ctx,
				cx + Math.cos(ang) * d,
				cy + Math.sin(ang) * d,
				ang,
				tile * 0.13 * impactFlash,
				tile * 0.04,
				'#fff4b8',
				impactFlash
			);
		}
	}

	ctx.restore();

	// Soft warm glow allowed to gently kiss nearby walls
	if (shut > 0.2) {
		lightGlow(ctx, cx, cy, tile * 0.68, '255,84,32', 0.26 * shut * warnFlicker * alpha);
	}
}

export function sealWarn(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	progress: number,
	time: number
): void {
	drawSeal(ctx, x, y, tile, time, progress, 1, 0, 0);
}

export function sealLocked(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	time: number,
	alpha = 1,
	age = 0.44,
	remaining = 3
): void {
	drawSeal(ctx, x, y, tile, time, null, alpha, age, remaining);
}

function drawSeal(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	t: number,
	progress: number | null,
	alpha: number,
	activeAge: number,
	rem: number
): void {
	const isTele = progress !== null;
	const tx = x / tile;
	const ty = y / tile;
	const cx = x + tile * 0.5;
	const cy = y + tile * 0.5;
	const flicker = !isTele && rem < 1.1 ? 0.48 + 0.52 * Math.sin(t * 32 + tx * 3) : 1;
	const fadeOut = !isTele && rem < 0.35 ? clamp01(rem / 0.35) : 1;

	ctx.save();
	// Only the light outside this clip reaches the surrounding floor.
	ctx.globalAlpha *= alpha;
	clipTile(ctx, x, y, tile, 0.032);

	const cornerOff = tile * 0.345;
	const corners = [
		[cx - cornerOff, cy - cornerOff],
		[cx + cornerOff, cy - cornerOff],
		[cx + cornerOff, cy + cornerOff],
		[cx - cornerOff, cy + cornerOff]
	];

	if (isTele) {
		const p = clamp01(progress);
		const climax = p > 0.78 ? 0.72 + 0.28 * Math.sin(t * 48) : 1;

		// 1. Dark ritual scorching circle expanding inside tile
		const rOuter = tile * 0.415;
		ctx.fillStyle = `rgba(12,2,6,${(0.45 + 0.35 * p).toFixed(3)})`;
		ctx.beginPath();
		ctx.arc(cx, cy, rOuter * (0.4 + 0.6 * easeOutCubic(p)), 0, TAU);
		ctx.fill();

		// 2. Carving occult rune circle & progressive pentagram
		ctx.save();
		ctx.translate(cx, cy);
		ctx.rotate(t * 0.75);
		const ringR = tile * 0.34;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(2.2, tile * 0.075);
		ctx.beginPath();
		ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.03, p));
		ctx.stroke();
		ctx.strokeStyle = `rgba(255,${Math.round(140 + 84 * p)},54,${Math.min(1, (0.75 + 0.25 * p) * climax).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.3, tile * 0.036);
		ctx.stroke();

		// Progressive 5-pointed star carving with bright spark at drawing head
		const pts = [];
		for (let i = 0; i <= 5; i++) {
			const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
			pts.push([Math.cos(a) * ringR * 0.88, Math.sin(a) * ringR * 0.88]);
		}
		const segs = p * 5;
		let tipX = pts[0][0],
			tipY = pts[0][1];
		ctx.beginPath();
		ctx.moveTo(pts[0][0], pts[0][1]);
		for (let i = 1; i <= 5; i++) {
			const f = clamp01(segs - (i - 1));
			if (f <= 0) break;
			tipX = lerp(pts[i - 1][0], pts[i][0], f);
			tipY = lerp(pts[i - 1][1], pts[i][1], f);
			ctx.lineTo(tipX, tipY);
		}
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(2, tile * 0.064);
		ctx.stroke();
		ctx.strokeStyle = `rgba(255,240,178,${Math.min(1, 0.92 * climax).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.1, tile * 0.028);
		ctx.stroke();
		if (p < 0.99) lightGlow(ctx, tipX, tipY, tile * 0.22, '255,232,148', 0.95);
		ctx.restore();

		// 3. Corner pylon sockets heating up & previewing the square impassable perimeter
		ctx.strokeStyle = `rgba(255,134,48,${(0.35 + 0.5 * p * climax).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.032);
		ctx.strokeRect(cx - cornerOff, cy - cornerOff, cornerOff * 2, cornerOff * 2);

		const pySc = smoothstep(0.3, 1.0, p);
		for (const [px, py] of corners) {
			const pr = tile * (0.05 + 0.045 * pySc);
			ctx.fillStyle = INK;
			ctx.beginPath();
			ctx.arc(px, py, pr + tile * 0.02, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#3a222c';
			ctx.beginPath();
			ctx.arc(px, py, pr, 0, TAU);
			ctx.fill();
			ctx.fillStyle = `rgba(255,196,82,${(0.85 * p).toFixed(3)})`;
			ctx.beginPath();
			ctx.arc(px, py, pr * 0.48, 0, TAU);
			ctx.fill();
		}
	} else if (fadeOut > 0.01) {
		const pop = easeOutBack(clamp01(activeAge / 0.22));
		const slamFlash = activeAge < 0.26 ? Math.pow(1 - activeAge / 0.26, 2) : 0;
		const lift = tile * 0.075 * Math.min(1.08, pop) * fadeOut;

		ctx.globalAlpha *= fadeOut;

		// 1. RAISED 3D OBSIDIAN RUNES BLOCK (clearly reads as solid impassable geometry, NOT a flat decal!)
		const bx = x + tile * 0.065,
			by = y + tile * 0.065,
			bw = tile * 0.87,
			bh = tile * 0.87;
		// Cast base shadow
		ctx.fillStyle = 'rgba(4,1,3,0.85)';
		ctx.beginPath();
		ctx.roundRect(bx, by + tile * 0.03, bw, bh, tile * 0.1);
		ctx.fill();

		// Front vertical stone/iron skirt (creates unmistakable 3D raised height!)
		ctx.fillStyle = '#1c0b12';
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(1.8, tile * 0.052);
		ctx.beginPath();
		ctx.roundRect(bx, by, bw, bh, tile * 0.09);
		ctx.fill();
		ctx.stroke();

		// Top raised plinth face shifted slightly upward by `lift`
		const topY = by - lift * 0.45;
		const topH = bh - lift * 0.55;
		const pg = ctx.createLinearGradient(bx, topY, bx, topY + topH);
		pg.addColorStop(0, '#361822');
		pg.addColorStop(0.55, '#1e0b14');
		pg.addColorStop(1, '#12050a');
		ctx.fillStyle = pg;
		ctx.beginPath();
		ctx.roundRect(bx + tile * 0.02, topY, bw - tile * 0.04, topH, tile * 0.08);
		ctx.fill();
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(1.6, tile * 0.046);
		ctx.stroke();

		// Glowing crimson rim bevel along top edge of plinth
		ctx.strokeStyle = `rgba(255,104,58,${Math.min(1, 0.72 * flicker).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.2, tile * 0.028);
		ctx.beginPath();
		ctx.roundRect(
			bx + tile * 0.045,
			topY + tile * 0.025,
			bw - tile * 0.09,
			topH - tile * 0.05,
			tile * 0.06
		);
		ctx.stroke();

		// 2. BLAZING PENTAGRAM INSIDE THE RAISED PLINTH
		const pcy = topY + topH * 0.5;
		ctx.save();
		ctx.translate(cx, pcy);
		ctx.rotate(t * 0.45);
		const pr = tile * 0.27;
		ctx.strokeStyle = `rgba(255,74,46,${(0.9 * flicker).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.4, tile * 0.04);
		ctx.lineJoin = 'round';
		ctx.beginPath();
		ctx.arc(0, 0, pr, 0, TAU);
		ctx.stroke();
		ctx.beginPath();
		for (let i = 0; i <= 5; i++) {
			const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
			const px = Math.cos(a) * pr * 0.9,
				py = Math.sin(a) * pr * 0.9;
			if (i === 0) ctx.moveTo(px, py);
			else ctx.lineTo(px, py);
		}
		ctx.stroke();
		ctx.strokeStyle = `rgba(255,228,176,${(0.92 * flicker).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.1, tile * 0.026);
		ctx.stroke();
		ctx.restore();

		// 3. IMPASSABLE FIERY ENERGY BARRIER WALLS CONNECTING ALL 4 CORNER PYLONS!
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		const raisedCorners = corners.map(([px, py]) => [px, py - lift * 0.45]);
		// Translucent glowing barrier curtain along each edge
		for (let i = 0; i < 4; i++) {
			const a = raisedCorners[i],
				b = raisedCorners[(i + 1) % 4];
			const wave = Math.sin(t * 18 + i * 1.9 + tx) * tile * 0.022;
			const mx = (a[0] + b[0]) * 0.5 + (i % 2 === 1 ? wave : 0);
			const my = (a[1] + b[1]) * 0.5 + (i % 2 === 0 ? wave : 0);

			// Outer crimson laser rail
			ctx.strokeStyle = `rgba(255,76,38,${Math.min(1, 0.85 * flicker).toFixed(3)})`;
			ctx.lineWidth = Math.max(2.4, tile * 0.088);
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(a[0], a[1]);
			ctx.quadraticCurveTo(mx, my, b[0], b[1]);
			ctx.stroke();

			// White-gold sizzling core arc
			ctx.strokeStyle = `rgba(255,244,194,${Math.min(1, 0.96 * flicker).toFixed(3)})`;
			ctx.lineWidth = Math.max(1.1, tile * 0.03);
			ctx.stroke();
		}
		ctx.restore();

		// 4. FOUR RAISED CORNER OBELISK PYLONS (anchors the impassable cage!)
		for (const [px, py] of corners) {
			const pw = tile * 0.145,
				ph = tile * 0.145;
			const topPy = py - lift * 0.72;
			// Pylon body
			ctx.fillStyle = '#4e3a42';
			ctx.strokeStyle = INK;
			ctx.lineWidth = Math.max(1.6, tile * 0.044);
			ctx.beginPath();
			ctx.roundRect(px - pw * 0.5, topPy - ph * 0.45, pw, ph + lift * 0.65, tile * 0.03);
			ctx.fill();
			ctx.stroke();
			// Pylon glowing rune cap
			ctx.fillStyle = '#ff7234';
			ctx.beginPath();
			ctx.roundRect(px - pw * 0.34, topPy - ph * 0.3, pw * 0.68, ph * 0.6, tile * 0.02);
			ctx.fill();
			ctx.fillStyle = '#fff6cc';
			ctx.beginPath();
			ctx.arc(px, topPy, pw * 0.18, 0, TAU);
			ctx.fill();
		}

		// 5. Rising arcane embers inside the barrier cage + activation flash
		{
			for (let i = 0; i < 4; i++) {
				const ph = (t * 1.4 + hash2(i + tx * 5, ty * 7)) % 1;
				const sx = cx + (hash2(i * 3 + tx, 2.1) - 0.5) * tile * 0.48;
				const sy = cy + tile * 0.22 - ph * tile * 0.48;
				drawInkSpark(
					ctx,
					sx,
					sy,
					-Math.PI / 2,
					tile * 0.09 * (1 - ph * 0.4),
					tile * 0.03,
					'#ffe48a',
					Math.sin(ph * Math.PI) * flicker
				);
			}
		}
		if (slamFlash > 0.02) {
			lightGlow(ctx, cx, cy, tile * 0.62, '255,220,126', 0.9 * slamFlash);
		}
	}

	ctx.restore();

	// Soft ambient glow allowed to kiss adjacent corridor walls
	if (isTele) {
		lightGlow(ctx, cx, cy, tile * 0.75, '255,148,48', 0.25 * progress * alpha);
	} else if (fadeOut > 0.02) {
		lightGlow(ctx, cx, cy, tile * 0.92, '255,74,38', 0.38 * flicker * fadeOut * alpha);
	}
}
