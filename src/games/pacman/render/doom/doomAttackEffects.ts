import { doomTileKey } from '../../logic/doom/DoomGraph';
import type { GridPoint } from '../../logic/maze/GridModel';
import type { GridService } from '../../logic/maze/GridService';
import { smoothstep } from '../common/trailRibbon';
import type { GridLayout } from '../maze/GridView';
import { TAU } from './fleshPaint';

type Ctx = CanvasRenderingContext2D;

export interface AttackStage {
	readonly mode: 'warn' | 'blast' | 'cool';
	readonly progress: number;
}

export interface CrossArm {
	readonly end: GridPoint;
	readonly dx: number;
	readonly dy: number;
}

const clamp = (value: number, min: number, max: number): number =>
	Math.max(min, Math.min(max, value));
const clamp01 = (value: number): number => clamp(value, 0, 1);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOutCubic = (value: number): number => 1 - (1 - clamp01(value)) ** 3;
const easeInCubic = (value: number): number => clamp01(value) ** 3;

function hash2(x: number, y: number): number {
	const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
	return value - Math.floor(value);
}

function clipTiles(
	ctx: Ctx,
	tiles: readonly GridPoint[],
	grid: GridService,
	layout: GridLayout
): void {
	const { offsetX, offsetY, tileSize: tile } = layout;
	const pad = tile * 0.048;
	ctx.beginPath();
	for (const { x, y } of tiles) {
		const left = grid.isWalkable(x - 1, y) ? 0 : pad;
		const right = grid.isWalkable(x + 1, y) ? 0 : pad;
		const top = grid.isWalkable(x, y - 1) ? 0 : pad;
		const bottom = grid.isWalkable(x, y + 1) ? 0 : pad;
		ctx.rect(
			offsetX + x * tile + left,
			offsetY + y * tile + top,
			tile - left - right,
			tile - top - bottom
		);
	}
	ctx.clip();
}

function drawAddGlow(
	ctx: Ctx,
	x: number,
	y: number,
	radius: number,
	rgb: string,
	alpha: number
): void {
	if (radius <= 0 || alpha <= 0.005) return;
	const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
	const strength = Math.min(1, alpha);
	gradient.addColorStop(0, `rgba(${rgb},${strength})`);
	gradient.addColorStop(0.4, `rgba(${rgb},${strength * 0.4})`);
	gradient.addColorStop(1, `rgba(${rgb},0)`);
	ctx.save();
	ctx.globalCompositeOperation = 'lighter';
	ctx.fillStyle = gradient;
	ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
	ctx.restore();
}

// Precompute jagged fault-line spine along a corridor segment [from -> to]
function makeCrackSpine(lenPx: number, tile: number, seed: number) {
	const steps = Math.max(6, Math.round(lenPx / (tile * 0.24)));
	const pts = [];
	for (let i = 0; i <= steps; i++) {
		const u = i / steps;
		const endPin = Math.sin(u * Math.PI);
		const jag =
			(hash2(i * 19.3 + seed * 7, seed * 31.1) - 0.5) * tile * 0.26 * (0.35 + 0.65 * endPin);
		pts.push({ x: u * lenPx, y: jag });
	}
	return pts;
}

// Helper: ink-outlined teardrop spark/magma fleck
function drawInkSpark(
	ctx: Ctx,
	x: number,
	y: number,
	ang: number,
	len: number,
	wid: number,
	colCore: string,
	alpha: number
) {
	if (alpha <= 0.02 || len <= 0.5) return;
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(ang);
	ctx.globalAlpha *= alpha;
	ctx.beginPath();
	ctx.moveTo(len, 0);
	ctx.quadraticCurveTo(len * 0.2, -wid, -len * 0.7, 0);
	ctx.quadraticCurveTo(len * 0.2, wid, len, 0);
	ctx.closePath();
	ctx.fillStyle = colCore;
	ctx.fill();
	ctx.strokeStyle = '#140307';
	ctx.lineWidth = Math.max(0.8, wid * 0.45);
	ctx.stroke();
	ctx.restore();
}

/* --- 6A. NEW RIFT (РАЗЛОМ — ТРЕСКАЮЩИЙСЯ ПОЛ + НАПРАВЛЕННЫЙ ПОТОК МАГМЫ) --- */
export function drawRift(
	ctx: Ctx,
	tiles: readonly GridPoint[],
	axis: 'x' | 'y',
	from: GridPoint,
	grid: GridService,
	layout: GridLayout,
	t: number,
	stage: AttackStage
): void {
	const first = tiles[0];
	const last = tiles.at(-1);
	if (!first || !last) return;
	const fromFirst = Math.abs(first.x - from.x) + Math.abs(first.y - from.y);
	const fromLast = Math.abs(last.x - from.x) + Math.abs(last.y - from.y);
	const dir = fromFirst <= fromLast ? 1 : -1;
	const start = dir === 1 ? first : last;
	const end = dir === 1 ? last : first;
	const { offsetX: ox, offsetY: oy, tileSize: tile } = layout;
	const dirX = axis === 'x' ? dir : 0;
	const dirY = axis === 'y' ? dir : 0;
	const ang = Math.atan2(dirY, dirX);
	const xStart = ox + (start.x + 0.5 - dirX * 0.44) * tile;
	const yStart = oy + (start.y + 0.5 - dirY * 0.44) * tile;
	const xEnd = ox + (end.x + 0.5 + dirX * 0.44) * tile;
	const yEnd = oy + (end.y + 0.5 + dirY * 0.44) * tile;
	const totalLen = Math.hypot(xEnd - xStart, yEnd - yStart);
	const spine = makeCrackSpine(totalLen, tile, 11.7);
	const { mode, progress } = stage;

	ctx.save();
	// Clip the solid effect to the affected tiles before painting wall bounce.
	clipTiles(ctx, tiles, grid, layout);

	if (mode === 'warn') {
		const p = progress;
		const grow = easeOutCubic(clamp01(p / 0.58)); // crack races swiftly down the corridor
		const pressure = smoothstep(0.42, 1.0, p);
		const climax = p > 0.78 ? 0.72 + 0.28 * Math.sin(t * 58) : 1;

		ctx.save();
		ctx.translate(xStart, yStart);
		ctx.rotate(ang);

		// 1. Sub-grate glowing heat bed (defines exact corridor danger width cleanly!)
		const bedLen = totalLen * Math.min(1, grow * 1.06);
		const heatGrad = ctx.createLinearGradient(0, -tile * 0.44, 0, tile * 0.44);
		const edgeA = (0.14 + 0.24 * p) * climax;
		const midA = (0.28 + 0.48 * p) * climax;
		heatGrad.addColorStop(0, 'rgba(180,24,14,0)');
		heatGrad.addColorStop(0.16, `rgba(220,52,22,${edgeA.toFixed(3)})`);
		heatGrad.addColorStop(
			0.5,
			`rgba(255,${Math.round(112 + 100 * pressure)},${Math.round(32 + 54 * pressure)},${midA.toFixed(3)})`
		);
		heatGrad.addColorStop(0.84, `rgba(220,52,22,${edgeA.toFixed(3)})`);
		heatGrad.addColorStop(1, 'rgba(180,24,14,0)');
		ctx.fillStyle = heatGrad;
		ctx.fillRect(0, -tile * 0.44, bedLen, tile * 0.88);

		// Crisp scorched danger rails along top & bottom corridor inner edges (clearly marks hitbox width!)
		const railAlpha = (0.45 + 0.5 * p) * climax;
		ctx.strokeStyle = `rgba(18,3,6,${(0.75 * p).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.8, tile * 0.055);
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(0, side * tile * 0.425);
			ctx.lineTo(bedLen, side * tile * 0.425);
			ctx.stroke();
		}
		ctx.strokeStyle = `rgba(255,${Math.round(138 + 90 * pressure)},${Math.round(48 + 70 * pressure)},${Math.min(1, railAlpha).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.1, tile * 0.026);
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(0, side * tile * 0.415);
			ctx.lineTo(bedLen, side * tile * 0.415);
			ctx.stroke();
		}

		// 2. Jagged fault-line fissure tearing open along the targeted corridor
		const traceSpine = (maxX: number, widthOffset: number) => {
			ctx.beginPath();
			let lastPt = spine[0];
			for (let i = 0; i < spine.length; i++) {
				const pt = spine[i];
				if (pt.x > maxX) {
					if (i > 0) {
						const prev = spine[i - 1];
						const f = (maxX - prev.x) / Math.max(1, pt.x - prev.x);
						lastPt = { x: maxX, y: lerp(prev.y, pt.y, f) };
						ctx.lineTo(lastPt.x, lastPt.y + widthOffset);
					}
					break;
				}
				lastPt = pt;
				if (i === 0) ctx.moveTo(pt.x, pt.y + widthOffset);
				else ctx.lineTo(pt.x, pt.y + widthOffset);
			}
			return lastPt;
		};

		const curLen = totalLen * grow;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';

		// Outer basalt fracture rim (#110206)
		const crackW = tile * (0.09 + 0.14 * pressure);
		traceSpine(curLen, 0);
		ctx.strokeStyle = '#100206';
		ctx.lineWidth = crackW + tile * 0.075;
		ctx.stroke();

		// Molten magma lining
		ctx.strokeStyle = `rgba(255,${Math.round(92 + 86 * pressure)},24,${Math.min(1, 0.85 + 0.15 * pressure).toFixed(3)})`;
		ctx.lineWidth = crackW;
		ctx.stroke();

		// White-hot pressure core inside crack
		ctx.strokeStyle = `rgba(255,248,205,${Math.min(1, (0.42 + 0.58 * pressure) * climax).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.2, crackW * (0.36 + 0.24 * pressure));
		ctx.stroke();

		// Secondary splinter fractures branching toward corridor edges
		for (let i = 1; i < spine.length - 1; i += 2) {
			const pt = spine[i];
			if (pt.x > curLen) break;
			const localP = clamp01((curLen - pt.x) / (tile * 1.4));
			const side = i % 4 === 1 ? 1 : -1;
			const bLen = tile * (0.18 + 0.16 * pressure) * localP;
			const bx1 = pt.x + tile * 0.12 * localP,
				by1 = pt.y + side * bLen * 0.55;
			const bx2 = pt.x + tile * 0.22 * localP,
				by2 = clamp(pt.y + side * bLen, -tile * 0.4, tile * 0.4);
			ctx.strokeStyle = '#120206';
			ctx.lineWidth = Math.max(1.6, tile * 0.055);
			ctx.beginPath();
			ctx.moveTo(pt.x, pt.y);
			ctx.lineTo(bx1, by1);
			ctx.lineTo(bx2, by2);
			ctx.stroke();
			ctx.strokeStyle = `rgba(255,156,56,${(0.75 * localP).toFixed(3)})`;
			ctx.lineWidth = Math.max(0.9, tile * 0.022);
			ctx.stroke();
		}

		// 3. Directional pressure chevrons pulsing from boss down the fissure
		ctx.globalCompositeOperation = 'lighter';
		for (let k = 0; k < 3; k++) {
			const ph = (t * 2.2 + k / 3) % 1;
			const cx = ph * curLen;
			const ca = Math.sin(ph * Math.PI) * (0.45 + 0.45 * pressure);
			ctx.strokeStyle = `rgba(255,222,126,${Math.min(1, ca).toFixed(3)})`;
			ctx.lineWidth = Math.max(1.4, tile * 0.042);
			ctx.beginPath();
			ctx.moveTo(cx - tile * 0.18, -tile * 0.22);
			ctx.lineTo(cx + tile * 0.06, 0);
			ctx.lineTo(cx - tile * 0.18, tile * 0.22);
			ctx.stroke();
		}

		// 4. Tip spark at racing crack head + rising heat embers
		if (grow < 0.99) {
			const tip = traceSpine(curLen, 0);
			drawAddGlow(ctx, tip.x, tip.y, tile * 0.36, '255,180,72', 0.85);
		}
		ctx.globalCompositeOperation = 'source-over';
		for (let i = 0; i < 12; i++) {
			const ph = (t * 1.9 + hash2(i, 3.1)) % 1;
			const ex = hash2(i, 9.7) * curLen;
			const ey = (hash2(i, 4.2) - 0.5) * tile * 0.55 - ph * tile * 0.14;
			const ea = Math.sin(ph * Math.PI) * (0.55 + 0.45 * pressure);
			drawInkSpark(
				ctx,
				ex,
				ey,
				-0.35 + (hash2(i, 2.3) - 0.5) * 0.4,
				tile * 0.08 * (1 - ph * 0.4),
				tile * 0.032,
				'#ffe082',
				ea
			);
		}
		ctx.restore();
	} else if (mode === 'blast') {
		const u = progress;
		const env = u < 0.14 ? easeOutCubic(u / 0.14) : Math.pow(1 - (u - 0.14) / 0.86, 0.72);
		const jetFront = u < 0.12 ? easeOutCubic(u / 0.12) : 1; // rapid jet punch-out from the start of the lane
		const jetLen = totalLen * jetFront;
		const halfW = tile * (0.43 * (0.72 + 0.28 * env));

		ctx.save();
		ctx.translate(xStart, yStart);
		ctx.rotate(ang);

		// Build turbulent magma-stream polygon
		const segs = 22;
		const traceStream = (wScale: number, amp: number, phaseShift: number) => {
			ctx.beginPath();
			ctx.moveTo(-tile * 0.15, -halfW * wScale * 0.72);
			for (let i = 0; i <= segs; i++) {
				const f = i / segs,
					x = f * jetLen;
				const wave =
					Math.sin(f * 18 - t * 44 + phaseShift) * tile * amp +
					Math.cos(f * 31 - t * 62) * tile * amp * 0.45;
				const taper = f > 0.88 ? 1 - ((f - 0.88) / 0.12) * 0.35 : 1;
				ctx.lineTo(x, clamp(-halfW * wScale * taper + wave, -tile * 0.445, tile * 0.445));
			}
			ctx.lineTo(jetLen + tile * 0.08, 0);
			for (let i = segs; i >= 0; i--) {
				const f = i / segs,
					x = f * jetLen;
				const wave =
					Math.sin(f * 19 - t * 46 + phaseShift + 2.1) * tile * amp +
					Math.cos(f * 29 - t * 58) * tile * amp * 0.45;
				const taper = f > 0.88 ? 1 - ((f - 0.88) / 0.12) * 0.35 : 1;
				ctx.lineTo(x, clamp(halfW * wScale * taper + wave, -tile * 0.445, tile * 0.445));
			}
			ctx.closePath();
		};

		// 1. Dark ink outer silhouette (#110206) — iconic graphic readability!
		traceStream(1.06, 0.036, 0);
		ctx.fillStyle = `rgba(17,2,6,${Math.min(1, env * 1.15).toFixed(3)})`;
		ctx.fill();

		// 2. Crimson-scarlet molten body
		traceStream(0.95, 0.034, 0.4);
		const bodyGrad = ctx.createLinearGradient(0, -halfW, 0, halfW);
		bodyGrad.addColorStop(0, '#9e1018');
		bodyGrad.addColorStop(0.24, '#f04218');
		bodyGrad.addColorStop(0.5, '#ffaa34');
		bodyGrad.addColorStop(0.76, '#f04218');
		bodyGrad.addColorStop(1, '#9e1018');
		ctx.fillStyle = bodyGrad;
		ctx.globalAlpha = Math.min(1, env * 1.15);
		ctx.fill();

		// 3. Incandescent amber inner torrent
		ctx.globalCompositeOperation = 'lighter';
		traceStream(0.62, 0.045, 1.8);
		ctx.fillStyle = `rgba(255,186,66,${Math.min(1, 0.82 * env).toFixed(3)})`;
		ctx.fill();

		// 4. White-hot crackling spine
		traceStream(0.27, 0.035, 3.2);
		ctx.fillStyle = `rgba(255,252,226,${Math.min(1, 0.96 * env).toFixed(3)})`;
		ctx.fill();

		// 5. High-velocity molten streaks shooting down the corridor
		ctx.strokeStyle = `rgba(255,244,200,${Math.min(1, 0.85 * env).toFixed(3)})`;
		ctx.lineCap = 'round';
		for (let i = 0; i < 8; i++) {
			const f = (t * 5.2 + hash2(i, 2.7)) % 1;
			const sx = f * jetLen * 0.88;
			const sy = (hash2(i, 7.1) - 0.5) * halfW * 1.35;
			const sl = tile * (0.45 + hash2(i, 5.5) * 0.55);
			ctx.lineWidth = Math.max(1.2, tile * 0.032 * env);
			ctx.beginPath();
			ctx.moveTo(sx, sy);
			ctx.lineTo(Math.min(jetLen, sx + sl), sy);
			ctx.stroke();
		}

		// 6. Muzzle flare where the magma enters the corridor
		drawAddGlow(ctx, tile * 0.08, 0, tile * 0.85 * env, '255,212,110', 0.9 * env);

		// 7. Ink-outlined magma droplets flying forward
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = 1;
		for (let i = 0; i < 14; i++) {
			const df = (u * 2.2 + hash2(i, 8.3)) % 1;
			const px = df * jetLen;
			const side = i % 2 === 0 ? 1 : -1;
			const py = side * (halfW * 0.5 + hash2(i, 1.9) * tile * 0.25);
			drawInkSpark(
				ctx,
				px,
				clamp(py, -tile * 0.42, tile * 0.42),
				side * 0.14,
				tile * 0.14 * env,
				tile * 0.044 * env,
				i % 3 === 0 ? '#fff6be' : '#ff7c28',
				env
			);
		}
		ctx.restore();
	} else if (mode === 'cool') {
		const cu = progress;
		const coolEnv = (1 - cu) * (1 - cu);
		const emberHeat = Math.max(0, 1 - cu * 1.65);

		ctx.save();
		ctx.translate(xStart, yStart);
		ctx.rotate(ang);
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';

		// Charred floor burn along the fissure
		ctx.fillStyle = `rgba(10,2,4,${(0.42 * coolEnv).toFixed(3)})`;
		ctx.fillRect(0, -tile * 0.34, totalLen, tile * 0.68);

		// Jagged cooling basalt crack with fading orange magma deep inside
		ctx.beginPath();
		spine.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
		ctx.strokeStyle = `rgba(14,2,5,${(0.88 * coolEnv).toFixed(3)})`;
		ctx.lineWidth = tile * 0.15;
		ctx.stroke();

		if (emberHeat > 0.02) {
			ctx.strokeStyle = `rgba(255,108,34,${(0.85 * emberHeat).toFixed(3)})`;
			ctx.lineWidth = tile * 0.065 * emberHeat;
			ctx.stroke();
			ctx.strokeStyle = `rgba(255,226,136,${(0.7 * emberHeat * emberHeat).toFixed(3)})`;
			ctx.lineWidth = tile * 0.024 * emberHeat;
			ctx.stroke();
		}
		ctx.restore();

		// Rising cooling steam wisps in world space (always rises upward on screen)
		for (let i = 0; i < 6; i++) {
			const ph = (cu * 1.4 + hash2(i, 4.9) * 0.5) % 1;
			const dist = hash2(i, 8.1) * totalLen;
			const sx = xStart + dirX * dist + (hash2(i, 2.2) - 0.5) * tile * 0.22;
			const sy = yStart + dirY * dist + (hash2(i, 6.4) - 0.5) * tile * 0.18 - ph * tile * 0.24;
			const sr = tile * (0.12 + 0.16 * ph);
			const sa = Math.sin(ph * Math.PI) * 0.24 * coolEnv;
			const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
			sg.addColorStop(0, `rgba(220,204,198,${sa.toFixed(3)})`);
			sg.addColorStop(1, 'rgba(220,204,198,0)');
			ctx.fillStyle = sg;
			ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
		}
	}

	ctx.restore();

	// Soft ambient bounce light on adjacent walls during the rift blast
	if (mode === 'blast') {
		const u = progress;
		const env = u < 0.14 ? easeOutCubic(u / 0.14) : Math.pow(1 - (u - 0.14) / 0.86, 0.72);
		const midX = (xStart + xEnd) * 0.5,
			midY = (yStart + yEnd) * 0.5;
		drawAddGlow(ctx, xStart, yStart, tile * 1.35, '255,176,68', 0.42 * env);
		drawAddGlow(ctx, midX, midY, tile * 1.9, '255,108,34', 0.34 * env);
	}
}

export function drawCross(
	ctx: Ctx,
	center: GridPoint,
	arms: readonly CrossArm[],
	allTiles: readonly GridPoint[],
	grid: GridService,
	layout: GridLayout,
	t: number,
	stage: AttackStage
): void {
	const { offsetX: ox, offsetY: oy, tileSize: tile } = layout;
	const cx = ox + (center.x + 0.5) * tile;
	const cy = oy + (center.y + 0.5) * tile;
	const { mode, progress } = stage;

	// Precompute geometry for each of the 4 corridor arms starting from the center hub
	const armData = arms.map((arm, idx) => {
		const ex = ox + (arm.end.x + 0.5 + arm.dx * 0.44) * tile;
		const ey = oy + (arm.end.y + 0.5 + arm.dy * 0.44) * tile;
		const len = Math.hypot(ex - cx, ey - cy);
		const ang = Math.atan2(arm.dy, arm.dx);
		return { ...arm, ex, ey, len, ang, idx };
	});

	ctx.save();
	clipTiles(ctx, allTiles, grid, layout);

	if (mode === 'warn') {
		const p = progress;
		const pressure = smoothstep(0.35, 1.0, p);
		const climax = p > 0.78 ? 0.72 + 0.28 * Math.sin(t * 58) : 1;

		// 1. Four converging energy channels pulling inward toward the boss
		for (const a of armData) {
			ctx.save();
			ctx.translate(cx, cy);
			ctx.rotate(a.ang);

			const chGrad = ctx.createLinearGradient(0, -tile * 0.43, 0, tile * 0.43);
			const edgeA = (0.14 + 0.22 * p) * climax;
			const midA = (0.24 + 0.44 * p) * climax;
			chGrad.addColorStop(0, 'rgba(170,22,16,0)');
			chGrad.addColorStop(0.18, `rgba(215,48,22,${edgeA.toFixed(3)})`);
			chGrad.addColorStop(
				0.5,
				`rgba(255,${Math.round(118 + 94 * pressure)},${Math.round(36 + 64 * pressure)},${midA.toFixed(3)})`
			);
			chGrad.addColorStop(0.82, `rgba(215,48,22,${edgeA.toFixed(3)})`);
			chGrad.addColorStop(1, 'rgba(170,22,16,0)');
			ctx.fillStyle = chGrad;
			ctx.fillRect(0, -tile * 0.43, a.len, tile * 0.86);

			// Crisp scorched side rails showing exact corridor hitbox
			ctx.strokeStyle = `rgba(18,3,6,${(0.72 * p).toFixed(3)})`;
			ctx.lineWidth = Math.max(1.8, tile * 0.052);
			for (const side of [-1, 1]) {
				ctx.beginPath();
				ctx.moveTo(tile * 0.32, side * tile * 0.42);
				ctx.lineTo(a.len, side * tile * 0.42);
				ctx.stroke();
			}
			ctx.strokeStyle = `rgba(255,${Math.round(146 + 86 * pressure)},${Math.round(52 + 76 * pressure)},${Math.min(1, (0.45 + 0.5 * p) * climax).toFixed(3)})`;
			ctx.lineWidth = Math.max(1.1, tile * 0.025);
			for (const side of [-1, 1]) {
				ctx.beginPath();
				ctx.moveTo(tile * 0.32, side * tile * 0.41);
				ctx.lineTo(a.len, side * tile * 0.41);
				ctx.stroke();
			}

			// Central glowing conduit line feeding into the hub
			ctx.strokeStyle = '#120206';
			ctx.lineWidth = tile * (0.075 + 0.04 * pressure);
			ctx.beginPath();
			ctx.moveTo(tile * 0.25, 0);
			ctx.lineTo(a.len, 0);
			ctx.stroke();
			ctx.strokeStyle = `rgba(255,${Math.round(126 + 96 * pressure)},44,${Math.min(1, 0.65 + 0.35 * pressure).toFixed(3)})`;
			ctx.lineWidth = tile * (0.032 + 0.025 * pressure);
			ctx.stroke();

			// Inward-streaming energy chevrons siphoning toward the central boss node
			ctx.globalCompositeOperation = 'lighter';
			for (let k = 0; k < 3; k++) {
				const ph = 1 - ((t * 2.1 + k / 3) % 1);
				const px = tile * 0.35 + ph * Math.max(0, a.len - tile * 0.45);
				const ca = Math.sin(ph * Math.PI) * (0.5 + 0.48 * pressure);
				ctx.strokeStyle = `rgba(255,228,136,${Math.min(1, ca).toFixed(3)})`;
				ctx.lineWidth = Math.max(1.4, tile * 0.044);
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				ctx.beginPath();
				ctx.moveTo(px + tile * 0.16, -tile * 0.2);
				ctx.lineTo(px - tile * 0.05, 0);
				ctx.lineTo(px + tile * 0.16, tile * 0.2);
				ctx.stroke();
			}
			ctx.restore();
		}

		// 2. Central charging fire node directly under the boss
		ctx.save();
		ctx.translate(cx, cy);
		const nodeR = tile * (0.34 + 0.12 * pressure);
		ctx.fillStyle = '#110206';
		ctx.beginPath();
		ctx.arc(0, 0, nodeR + tile * 0.055, 0, TAU);
		ctx.fill();
		const ng = ctx.createRadialGradient(0, 0, 0, 0, 0, nodeR);
		ng.addColorStop(
			0,
			`rgba(255,252,222,${Math.min(1, (0.65 + 0.35 * pressure) * climax).toFixed(3)})`
		);
		ng.addColorStop(0.55, `rgba(255,142,42,${Math.min(1, 0.75 + 0.25 * pressure).toFixed(3)})`);
		ng.addColorStop(1, 'rgba(130,14,18,0.85)');
		ctx.fillStyle = ng;
		ctx.beginPath();
		ctx.arc(0, 0, nodeR, 0, TAU);
		ctx.fill();

		// Rotating inner charge arcs
		ctx.strokeStyle = `rgba(255,238,176,${Math.min(1, (0.55 + 0.45 * pressure) * climax).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.4, tile * 0.036);
		ctx.lineCap = 'round';
		for (let i = 0; i < 4; i++) {
			const a0 = t * (3.2 + 3.5 * pressure) + (i * Math.PI) / 2;
			ctx.beginPath();
			ctx.arc(0, 0, nodeR * 0.82, a0, a0 + 0.82);
			ctx.stroke();
		}
		ctx.restore();
	} else if (mode === 'blast') {
		const u = progress;
		const env = u < 0.14 ? easeOutCubic(u / 0.14) : Math.pow(1 - (u - 0.14) / 0.86, 0.72);
		const reach = u < 0.11 ? easeOutCubic(u / 0.11) : 1;
		const halfW = tile * (0.43 * (0.72 + 0.28 * env));

		// Helper to trace one tapered turbulent arm from the center hub
		const traceArm = (a: (typeof armData)[number], wScale: number, amp: number) => {
			const len = a.len * reach,
				segs = 14;
			ctx.save();
			ctx.translate(cx, cy);
			ctx.rotate(a.ang);
			ctx.beginPath();
			ctx.moveTo(0, -halfW * wScale);
			for (let i = 1; i <= segs; i++) {
				const f = i / segs,
					x = f * len;
				const wave = Math.sin(f * 15 - t * 48 + a.idx * 1.7) * tile * amp;
				const taper = f > 0.86 ? 1 - ((f - 0.86) / 0.14) * 0.3 : 1;
				ctx.lineTo(x, clamp(-halfW * wScale * taper + wave, -tile * 0.445, tile * 0.445));
			}
			ctx.lineTo(len + tile * 0.06, 0);
			for (let i = segs; i >= 1; i--) {
				const f = i / segs,
					x = f * len;
				const wave = Math.sin(f * 16 - t * 44 + a.idx * 2.3 + 1.8) * tile * amp;
				const taper = f > 0.86 ? 1 - ((f - 0.86) / 0.14) * 0.3 : 1;
				ctx.lineTo(x, clamp(halfW * wScale * taper + wave, -tile * 0.445, tile * 0.445));
			}
			ctx.lineTo(0, halfW * wScale);
			ctx.closePath();
			ctx.fill();
			ctx.restore();
		};

		// Pass 1: Unified dark ink outer silhouette across center hub + all 4 arms
		ctx.fillStyle = `rgba(17,2,6,${Math.min(1, env * 1.18).toFixed(3)})`;
		ctx.beginPath();
		ctx.arc(cx, cy, halfW * 1.15, 0, TAU);
		ctx.fill();
		for (const a of armData) traceArm(a, 1.07, 0.032);

		// Pass 2: Seamless molten crimson-orange cross body
		ctx.fillStyle = '#e83e16';
		ctx.globalAlpha = Math.min(1, env * 1.15);
		ctx.beginPath();
		ctx.arc(cx, cy, halfW * 1.04, 0, TAU);
		ctx.fill();
		for (const a of armData) traceArm(a, 0.94, 0.03);

		// Pass 3: Incandescent amber & white-hot core + traveling shock arcs
		ctx.globalCompositeOperation = 'lighter';
		ctx.fillStyle = `rgba(255,186,62,${Math.min(1, 0.84 * env).toFixed(3)})`;
		ctx.beginPath();
		ctx.arc(cx, cy, halfW * 0.86, 0, TAU);
		ctx.fill();
		for (const a of armData) traceArm(a, 0.6, 0.04);

		ctx.fillStyle = `rgba(255,252,226,${Math.min(1, 0.96 * env).toFixed(3)})`;
		ctx.beginPath();
		ctx.arc(cx, cy, halfW * 0.56, 0, TAU);
		ctx.fill();
		for (const a of armData) traceArm(a, 0.26, 0.028);

		// Outward shockwave arcs racing down every arm simultaneously
		for (const a of armData) {
			ctx.save();
			ctx.translate(cx, cy);
			ctx.rotate(a.ang);
			const len = a.len * reach;
			for (let k = 0; k < 2; k++) {
				const sf = (u * 2.4 + k * 0.42) % 1;
				const sx = sf * len;
				ctx.strokeStyle = `rgba(255,248,214,${((1 - sf) * env * 0.88).toFixed(3)})`;
				ctx.lineWidth = Math.max(1.5, tile * 0.048 * env);
				ctx.lineCap = 'round';
				ctx.beginPath();
				ctx.arc(sx - tile * 0.14, 0, halfW * 0.78, -0.78, 0.78);
				ctx.stroke();
			}
			ctx.restore();
		}

		// Pass 4: Ink-outlined sparks bursting along the 4 beams
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = 1;
		for (const a of armData) {
			const len = a.len * reach;
			for (let i = 0; i < 6; i++) {
				const df = (u * 2.1 + hash2(i + a.idx * 11, 6.3)) % 1;
				const side = i % 2 === 0 ? 1 : -1;
				const px = cx + a.dx * (df * len) - a.dy * (side * halfW * 0.65);
				const py = cy + a.dy * (df * len) + a.dx * (side * halfW * 0.65);
				drawInkSpark(
					ctx,
					px,
					py,
					a.ang + side * 0.18,
					tile * 0.13 * env,
					tile * 0.04 * env,
					i % 2 === 0 ? '#fff6be' : '#ff822e',
					env
				);
			}
		}
	} else if (mode === 'cool') {
		const cu = progress;
		const coolEnv = (1 - cu) * (1 - cu);
		const emberHeat = Math.max(0, 1 - cu * 1.6);

		// Unified scorched cross imprint
		ctx.fillStyle = `rgba(10,2,4,${(0.45 * coolEnv).toFixed(3)})`;
		ctx.beginPath();
		ctx.arc(cx, cy, tile * 0.44, 0, TAU);
		ctx.fill();
		for (const a of armData) {
			ctx.save();
			ctx.translate(cx, cy);
			ctx.rotate(a.ang);
			ctx.fillRect(0, -tile * 0.34, a.len, tile * 0.68);
			ctx.restore();
		}

		// Cooling glowing ember hub + fading glowing streaks along each arm
		if (emberHeat > 0.02) {
			ctx.lineCap = 'round';
			for (const a of armData) {
				ctx.strokeStyle = `rgba(255,104,34,${(0.8 * emberHeat).toFixed(3)})`;
				ctx.lineWidth = tile * 0.068 * emberHeat;
				ctx.beginPath();
				ctx.moveTo(cx, cy);
				ctx.lineTo(a.ex, a.ey);
				ctx.stroke();
				ctx.strokeStyle = `rgba(255,224,132,${(0.65 * emberHeat * emberHeat).toFixed(3)})`;
				ctx.lineWidth = tile * 0.025 * emberHeat;
				ctx.stroke();
			}
			drawAddGlow(ctx, cx, cy, tile * 0.56, '255,148,48', 0.62 * emberHeat);
		}

		// Rising steam wisps in world space
		for (let i = 0; armData.length && i < 6; i++) {
			const a = armData[i % armData.length];
			const ph = (cu * 1.5 + hash2(i, 3.7) * 0.5) % 1;
			const d = hash2(i, 9.2) * a.len;
			const sx = cx + a.dx * d + (hash2(i, 1.4) - 0.5) * tile * 0.2;
			const sy = cy + a.dy * d - ph * tile * 0.25;
			const sr = tile * (0.12 + 0.15 * ph);
			const sa = Math.sin(ph * Math.PI) * 0.22 * coolEnv;
			const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
			sg.addColorStop(0, `rgba(220,204,198,${sa.toFixed(3)})`);
			sg.addColorStop(1, 'rgba(220,204,198,0)');
			ctx.fillStyle = sg;
			ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
		}
	}

	ctx.restore();

	// Soft ambient light bleed allowed onto adjacent corridor walls
	if (mode === 'warn') {
		const p = progress;
		drawAddGlow(ctx, cx, cy, tile * 1.35, '255,126,38', 0.28 * p);
	} else if (mode === 'blast') {
		const u = progress;
		const env = u < 0.14 ? easeOutCubic(u / 0.14) : Math.pow(1 - (u - 0.14) / 0.86, 0.72);
		drawAddGlow(ctx, cx, cy, tile * 2.4, '255,148,44', 0.52 * env);
	}
}

export function drawEruption(
	ctx: Ctx,
	tiles: readonly GridPoint[],
	epicenter: GridPoint,
	grid: GridService,
	layout: GridLayout,
	t: number,
	stage: AttackStage,
	isOuter: boolean
): void {
	if (!tiles.length) return;
	const { mode, progress } = stage;
	const { offsetX: ox, offsetY: oy, tileSize: tile } = layout;
	const cx = ox + (epicenter.x + 0.5) * tile;
	const cy = oy + (epicenter.y + 0.5) * tile;
	const tileSet = new Set(tiles.map(doomTileKey));

	// Helper: fills a seamlessly merged silhouette across adjacent wave tiles (zero internal grid seams!)
	const fillMergedZone = (inset: number, fillStyle: string) => {
		ctx.fillStyle = fillStyle;
		ctx.beginPath();
		const bridge = tile * 0.08;
		for (const tl of tiles) {
			const hasL = tileSet.has(`${tl.x - 1},${tl.y}`);
			const hasR = tileSet.has(`${tl.x + 1},${tl.y}`);
			const hasT = tileSet.has(`${tl.x},${tl.y - 1}`);
			const hasB = tileSet.has(`${tl.x},${tl.y + 1}`);
			const x0 = ox + tl.x * tile + (hasL ? -bridge : inset);
			const y0 = oy + tl.y * tile + (hasT ? -bridge : inset);
			const x1 = ox + (tl.x + 1) * tile + (hasR ? bridge : -inset);
			const y1 = oy + (tl.y + 1) * tile + (hasB ? bridge : -inset);
			const rTL = !hasL && !hasT ? tile * 0.16 : 0;
			const rTR = !hasR && !hasT ? tile * 0.16 : 0;
			const rBR = !hasR && !hasB ? tile * 0.16 : 0;
			const rBL = !hasL && !hasB ? tile * 0.16 : 0;
			ctx.roundRect(x0, y0, x1 - x0, y1 - y0, [rTL, rTR, rBR, rBL]);
		}
		ctx.fill();
	};

	ctx.save();
	clipTiles(ctx, tiles, grid, layout);

	if (mode === 'warn') {
		// Inner wave heats up immediately to amber-gold; outer wave smolders crimson first, then flares up
		const p = progress;
		const heat = isOuter ? smoothstep(0.32, 1.0, p) : smoothstep(0.05, 1.0, p);
		const climax = p > 0.78 ? 0.72 + 0.28 * Math.sin(t * 54) : 1;

		// 1. Unified dark ink perimeter + molten volcanic bed (zero per-tile strokeRect!)
		fillMergedZone(tile * 0.015, `rgba(16,2,6,${(0.75 + 0.22 * p).toFixed(3)})`);
		const rimCol = isOuter
			? `rgba(${Math.round(146 + 109 * heat)},${Math.round(22 + 84 * heat)},${Math.round(28 + 16 * heat)},${Math.min(1, (0.55 + 0.42 * p) * climax).toFixed(3)})`
			: `rgba(255,${Math.round(112 + 108 * heat)},${Math.round(32 + 64 * heat)},${Math.min(1, (0.65 + 0.35 * p) * climax).toFixed(3)})`;
		fillMergedZone(tile * 0.055, rimCol);

		const coreCol = isOuter
			? `rgba(${Math.round(48 + 70 * heat)},${Math.round(6 + 18 * heat)},${Math.round(14 + 6 * heat)},0.88)`
			: `rgba(${Math.round(64 + 86 * heat)},${Math.round(10 + 30 * heat)},12,0.82)`;
		fillMergedZone(tile * 0.105, coreCol);

		// 2. Organic glowing volcanic fissures & boiling lava bubbles inside each tile
		ctx.lineCap = 'round';
		for (const tl of tiles) {
			const tx = ox + (tl.x + 0.5) * tile,
				ty = oy + (tl.y + 0.5) * tile;
			const sd = hash2(tl.x * 19.1 + (isOuter ? 7 : 1), tl.y * 37.3);

			// Internal magma glow pool
			const rg = ctx.createRadialGradient(tx, ty, 0, tx, ty, tile * 0.46);
			const gAlpha = (isOuter ? 0.28 + 0.55 * heat : 0.45 + 0.52 * heat) * climax;
			rg.addColorStop(
				0,
				isOuter
					? `rgba(255,${Math.round(78 + 122 * heat)},${Math.round(46 + 68 * heat)},${Math.min(1, gAlpha).toFixed(3)})`
					: `rgba(255,${Math.round(180 + 70 * heat)},${Math.round(68 + 132 * heat)},${Math.min(1, gAlpha).toFixed(3)})`
			);
			rg.addColorStop(1, 'rgba(180,20,12,0)');
			ctx.fillStyle = rg;
			ctx.beginPath();
			ctx.arc(tx, ty, tile * 0.46, 0, TAU);
			ctx.fill();

			// 3-way volcanic crack branching organically from tile center
			for (let b = 0; b < 3; b++) {
				const a = sd * TAU + b * (TAU / 3) + (hash2(tl.x + b, tl.y) - 0.5) * 0.45;
				const len = tile * (0.22 + 0.18 * heat);
				const mx = tx + Math.cos(a + 0.24) * len * 0.55,
					my = ty + Math.sin(a + 0.24) * len * 0.55;
				const ex = tx + Math.cos(a) * len,
					ey = ty + Math.sin(a) * len;
				ctx.strokeStyle = '#120206';
				ctx.lineWidth = Math.max(1.8, tile * 0.068);
				ctx.beginPath();
				ctx.moveTo(tx, ty);
				ctx.lineTo(mx, my);
				ctx.lineTo(ex, ey);
				ctx.stroke();
				ctx.strokeStyle = isOuter
					? `rgba(255,${Math.round(92 + 126 * heat)},${Math.round(38 + 64 * heat)},${Math.min(1, 0.65 + 0.35 * heat).toFixed(3)})`
					: `rgba(255,${Math.round(196 + 56 * heat)},${Math.round(88 + 120 * heat)},${Math.min(1, 0.78 + 0.22 * heat).toFixed(3)})`;
				ctx.lineWidth = Math.max(1, tile * (0.026 + 0.018 * heat));
				ctx.stroke();
			}

			// Boiling magma bubble popping on the crust
			const bp = (t * (1.8 + sd * 0.9) + sd * 5.7) % 1;
			const bx = tx + (sd - 0.5) * tile * 0.36,
				by = ty + (hash2(tl.y, tl.x) - 0.5) * tile * 0.36;
			if (bp < 0.72) {
				const br = tile * (0.03 + 0.055 * easeOutCubic(bp / 0.72)) * (0.55 + 0.45 * heat);
				ctx.fillStyle = '#140206';
				ctx.beginPath();
				ctx.arc(bx, by, br * 1.25, 0, TAU);
				ctx.fill();
				ctx.fillStyle = isOuter && heat < 0.5 ? '#df2c26' : '#ff9c34';
				ctx.beginPath();
				ctx.arc(bx, by, br, 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#fff5cc';
				ctx.beginPath();
				ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.32, 0, TAU);
				ctx.fill();
			} else {
				const rp = (bp - 0.72) / 0.28;
				ctx.strokeStyle = `rgba(255,198,108,${((1 - rp) * 0.65).toFixed(3)})`;
				ctx.lineWidth = Math.max(0.9, tile * 0.02);
				ctx.beginPath();
				ctx.arc(bx, by, tile * (0.06 + rp * 0.07), 0, TAU);
				ctx.stroke();
			}
		}

		// 3. Converging pressure ring showing exact detonation timing
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		const rStart = tile * (isOuter ? 3.45 : 2.15),
			rEnd = tile * (isOuter ? 1.85 : 0.45);
		const ringR = lerp(rStart, rEnd, easeInCubic(p));
		ctx.strokeStyle = isOuter
			? `rgba(255,${Math.round(86 + 114 * heat)},64,${Math.min(1, (0.45 + 0.5 * heat) * climax).toFixed(3)})`
			: `rgba(255,232,142,${Math.min(1, (0.55 + 0.45 * heat) * climax).toFixed(3)})`;
		ctx.lineWidth = Math.max(1.8, tile * (0.05 + 0.03 * heat));
		ctx.beginPath();
		ctx.arc(cx, cy, ringR, 0, TAU);
		ctx.stroke();
		ctx.restore();
	} else if (mode === 'blast') {
		const env =
			progress < 0.16
				? easeOutCubic(progress / 0.16)
				: Math.pow(1 - (progress - 0.16) / 0.84, 0.72);

		// 1. Unified volcanic detonation fill (smooth across all tiles, no grid boxes!)
		fillMergedZone(tile * 0.01, `rgba(17,2,6,${Math.min(1, env * 1.15).toFixed(3)})`);
		fillMergedZone(
			tile * 0.048,
			isOuter
				? `rgba(224,48,22,${Math.min(1, env * 1.12).toFixed(3)})`
				: `rgba(255,104,24,${Math.min(1, env * 1.15).toFixed(3)})`
		);

		// 2. Incandescent volcanic plume wash centered on eruption core
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		const plumeR = tile * (isOuter ? 3.5 : 2.35);
		const pg = ctx.createRadialGradient(cx, cy, 0, cx, cy, plumeR);
		pg.addColorStop(0, `rgba(255,254,232,${Math.min(1, 0.96 * env).toFixed(3)})`);
		pg.addColorStop(0.45, `rgba(255,192,72,${Math.min(1, 0.86 * env).toFixed(3)})`);
		pg.addColorStop(0.85, `rgba(255,86,24,${Math.min(1, 0.65 * env).toFixed(3)})`);
		pg.addColorStop(1, 'rgba(220,30,10,0)');
		ctx.fillStyle = pg;
		ctx.fillRect(cx - plumeR, cy - plumeR, plumeR * 2, plumeR * 2);

		// Expanding volcanic shockwave ring
		const shockR =
			tile * (isOuter ? 1.4 + 2.1 * easeOutCubic(progress) : 0.5 + 1.9 * easeOutCubic(progress));
		ctx.strokeStyle = `rgba(255,248,210,${Math.min(1, 0.92 * env).toFixed(3)})`;
		ctx.lineWidth = Math.max(2, tile * 0.11 * env);
		ctx.beginPath();
		ctx.arc(cx, cy, shockR, 0, TAU);
		ctx.stroke();
		ctx.restore();

		// 3. Erupting ink-outlined lava cinders flying out of the volcanic zone
		for (const tl of tiles) {
			const tx = ox + (tl.x + 0.5) * tile,
				ty = oy + (tl.y + 0.5) * tile;
			for (let k = 0; k < 2; k++) {
				const sd = hash2(tl.x * 13 + k * 7, tl.y * 23);
				const a = sd * TAU;
				const dist = tile * (0.08 + 0.34 * easeOutCubic(progress));
				const sx = tx + Math.cos(a) * dist;
				const sy = ty + Math.sin(a) * dist - tile * 0.16 * Math.sin(progress * Math.PI);
				drawInkSpark(
					ctx,
					sx,
					sy,
					a,
					tile * 0.13 * env,
					tile * 0.044 * env,
					k === 0 ? '#fff6be' : '#ff7224',
					env
				);
			}
		}
	} else if (mode === 'cool') {
		const coolEnv = (1 - progress) * (1 - progress);
		const emberHeat = Math.max(0, 1 - progress * 1.65);

		// Unified charred volcanic caldera crust
		fillMergedZone(tile * 0.06, `rgba(10,2,4,${(0.46 * coolEnv).toFixed(3)})`);

		if (emberHeat > 0.02) {
			ctx.lineCap = 'round';
			for (const tl of tiles) {
				const tx = ox + (tl.x + 0.5) * tile,
					ty = oy + (tl.y + 0.5) * tile;
				const sd = hash2(tl.x * 19.1 + (isOuter ? 7 : 1), tl.y * 37.3);
				for (let b = 0; b < 2; b++) {
					const a = sd * TAU + b * 2.2;
					const len = tile * 0.28;
					ctx.strokeStyle = `rgba(255,102,32,${(0.75 * emberHeat).toFixed(3)})`;
					ctx.lineWidth = Math.max(1, tile * 0.042 * emberHeat);
					ctx.beginPath();
					ctx.moveTo(tx, ty);
					ctx.lineTo(tx + Math.cos(a) * len, ty + Math.sin(a) * len);
					ctx.stroke();
				}
			}
		}

		// Rising caldera steam
		for (let i = 0; i < tiles.length; i += 2) {
			const tl = tiles[i];
			const ph = (progress * 1.45 + hash2(tl.x, tl.y) * 0.6) % 1;
			const sx = ox + (tl.x + 0.5) * tile + (hash2(tl.y, tl.x) - 0.5) * tile * 0.22;
			const sy = oy + (tl.y + 0.5) * tile - ph * tile * 0.26;
			const sr = tile * (0.14 + 0.16 * ph);
			const sa = Math.sin(ph * Math.PI) * 0.22 * coolEnv;
			const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
			sg.addColorStop(0, `rgba(220,204,198,${sa.toFixed(3)})`);
			sg.addColorStop(1, 'rgba(220,204,198,0)');
			ctx.fillStyle = sg;
			ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
		}
	}

	ctx.restore();

	// Soft ambient glow allowed to gently light walls on eruption peak
	if (mode === 'blast') {
		const env =
			progress < 0.16
				? easeOutCubic(progress / 0.16)
				: Math.pow(1 - (progress - 0.16) / 0.84, 0.72);
		drawAddGlow(ctx, cx, cy, tile * (isOuter ? 2.6 : 1.75), '255,118,36', 0.42 * env);
	}
}
