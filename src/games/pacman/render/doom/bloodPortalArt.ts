import type { GridPoint } from '../../logic/maze/GridModel';
import type { GridService } from '../../logic/maze/GridService';
import { isCorridorTile } from '../../logic/doom/DoomGraph';
import { easeIn, easeOut } from '../actors/hero/Hero';
import { cjDropShape } from '../actors/hero/vesselHero';
import { rng } from './fleshNoise';
import { TAU, type Ctx } from './fleshPaint';

type Project = (tile: number) => number;
type PoolSpec = ReturnType<typeof createBloodPoolSpec>;
export interface BloodPoolState {
	readonly open: number;
	readonly slosh: number;
	readonly heat: number;
	readonly boil: number;
	readonly stain: number;
	readonly splash: number;
	readonly ripple: number;
	readonly flash: number;
	readonly crownPower: number;
	readonly light: number;
}

/** Recess the waterline from walls while continuing seamlessly onto adjoining floor. */
function clipBloodFloor(
	c: Ctx,
	grid: GridService,
	tileX: number,
	tileY: number,
	tile: number,
	toX: Project,
	toY: Project
): void {
	const x = Math.floor(tileX);
	const y = Math.floor(tileY);
	const inset = tile * 0.045;
	c.beginPath();
	for (let row = y - 1; row <= y + 1; row++) {
		for (let col = x - 1; col <= x + 1; col++) {
			if (!isCorridorTile(grid, col, row)) continue;
			const l = isCorridorTile(grid, col - 1, row) ? 0 : inset;
			const r = isCorridorTile(grid, col + 1, row) ? 0 : inset;
			const t = isCorridorTile(grid, col, row - 1) ? 0 : inset;
			const b = isCorridorTile(grid, col, row + 1) ? 0 : inset;
			c.rect(toX(col) + l, toY(row) + t, tile - l - r, tile - t - b);
		}
	}
	c.clip();
}

/** Vertical center offset of the blood pool inside its tile (right beneath the boss's feet). */
export const POOL_Y_OFF = 0.1;
/**
 * Deterministic organic blood-pool geometry (matching the background blood lakes in bakeFlesh),
 * boiling surface blisters, splash crown spikes, parabolic cel-shaded drops, and shake-off droplets.
 */
export function createBloodPoolSpec(seed: number) {
	const r = rng(seed);
	const f1 = r() * TAU;
	const f2 = r() * TAU;
	const f3 = r() * TAU;
	const N = 40;
	// Base organic lobe radii (40 points around the oval)
	const base = [];
	for (let i = 0; i < N; i += 1) {
		const a = (i / N) * TAU;
		const lobe =
			1 + 0.11 * Math.sin(a * 2 + f1) + 0.075 * Math.sin(a * 3 + f2) + 0.04 * Math.sin(a * 5 + f3);
		base.push({ a, lobe });
	}
	// Boiling blisters on the pool surface
	const bubbles = [];
	for (let i = 0; i < 9; i += 1) {
		const a = r() * TAU;
		const d = 0.08 + r() * 0.28;
		bubbles.push({
			x: Math.cos(a) * d * 1.32,
			y: Math.sin(a) * d * 0.82,
			maxR: 0.052 + r() * 0.055,
			speed: 1.5 + r() * 1.25,
			phase: r(),
			hot: i % 3 === 0
		});
	}
	// Satellite tiny droplets left behind when the pool retracts
	const satDrops = [];
	for (let i = 0; i < 6; i += 1) {
		const a = r() * TAU;
		const d = 0.36 + r() * 0.2;
		satDrops.push({
			x: Math.cos(a) * d * 1.2,
			y: Math.sin(a) * d * 0.8,
			rx: 0.035 + r() * 0.035,
			ry: 0.022 + r() * 0.022,
			rot: r() * Math.PI
		});
	}
	// Splash crown prongs around the rim (for entry cannonball & exit breach)
	const crownCount = 11;
	const crown = [];
	for (let i = 0; i < crownCount; i += 1) {
		const u = i / (crownCount - 1); // 0..1 across front/sides
		const a = Math.PI * 0.06 + u * Math.PI * 0.88;
		crown.push({
			a,
			h: 0.34 + r() * 0.34 + Math.sin(u * Math.PI) * 0.16,
			lean: (u - 0.5) * 0.45 + (r() - 0.5) * 0.16,
			w: 0.075 + r() * 0.035
		});
	}
	// Parabolic cel-shaded blood drops & hot ember droplets blasted out on splash
	const drops = [];
	for (let i = 0; i < 20; i += 1) {
		const a = (i / 20) * TAU + (r() - 0.5) * 0.32;
		const spread = 0.28 + r() * 0.45;
		drops.push({
			vx: Math.cos(a) * spread,
			vy: Math.sin(a) * spread * 0.62,
			lift: 0.62 + r() * 0.82,
			size: 0.038 + r() * 0.038,
			delay: r() * 0.07,
			life: 0.44 + r() * 0.34,
			ember: i % 4 === 0,
			big: i % 5 === 0
		});
	}
	// Shake-off droplets flung horizontally from the boss after landing
	const shakeDrops = [];
	for (let i = 0; i < 12; i += 1) {
		const side = i % 2 === 0 ? 1 : -1;
		shakeDrops.push({
			x0: side * (0.16 + r() * 0.16),
			y0: -0.28 + r() * 0.44,
			vx: side * (0.45 + r() * 0.62),
			vy: -0.22 + r() * 0.26,
			size: 0.032 + r() * 0.026,
			delay: (i / 12) * 0.22,
			life: 0.34 + r() * 0.2
		});
	}
	return { base, bubbles, satDrops, crown, drops, shakeDrops, f1 };
}
/** Computes live sloshing points of the blood pool contour in normalized tile units. */
function poolContourPoints(spec: PoolSpec, open: number, slosh: number, t: number) {
	const rx = 0.45 * open;
	const ry = 0.29 * open;
	const wobbleAmp = 0.035 + 0.11 * slosh;
	const out = [];
	for (let i = 0; i < spec.base.length; i += 1) {
		const b = spec.base[i];
		const wave =
			1 +
			wobbleAmp * Math.sin(b.a * 3 - t * 9.5 + spec.f1) +
			wobbleAmp * 0.55 * Math.cos(b.a * 5 + t * 13);
		const r = b.lobe * wave;
		out.push({
			x: Math.cos(b.a) * rx * r,
			y: Math.sin(b.a) * ry * r
		});
	}
	return out;
}
function traceClosed(c: Ctx, pts: readonly GridPoint[], scale = 1): void {
	if (!pts.length) return;
	c.beginPath();
	c.moveTo(pts[0].x * scale, pts[0].y * scale);
	for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x * scale, pts[i].y * scale);
	c.closePath();
}
/** Clips everything ABOVE the pool's curved front meniscus so the boss physically sinks into the blood. */
export function clipAbovePoolFrontLip(
	c: Ctx,
	cx: number,
	cy: number,
	tile: number,
	spec: PoolSpec,
	open: number,
	slosh: number,
	t: number
): void {
	const pts = poolContourPoints(spec, Math.max(0.1, open), slosh, t);
	const half = pts.length >> 1;
	c.beginPath();
	c.moveTo(cx - tile * 2.5, cy - tile * 3.5);
	c.lineTo(cx + tile * 2.5, cy - tile * 3.5);
	c.lineTo(cx + tile * 2.5, cy + pts[0].y * tile);
	c.lineTo(cx + pts[0].x * tile, cy + pts[0].y * tile);
	for (let i = 1; i <= half; i += 1) {
		c.lineTo(cx + pts[i].x * tile, cy + pts[i].y * tile);
	}
	c.lineTo(cx - tile * 2.5, cy + pts[half].y * tile);
	c.closePath();
	c.clip();
}
/**
 * Layer A (PRE-NIGHT): The viscous blood pool itself — exact material language of bakeFlesh's
 * background blood lakes (dark pit rim, #4c0a10 body, deep #2a0409->#5c0b12 abyss gradient,
 * wet reddish edge, curved specular gloss streaks, expanding ripples, and fading damp stain).
 */
export function drawBloodPoolBase(
	c: Ctx,
	tileX: number,
	tileY: number,
	tile: number,
	spec: PoolSpec,
	state: BloodPoolState,
	t: number,
	toX: Project,
	toY: Project,
	grid: GridService
): void {
	const { open, slosh, heat, stain } = state;
	if (open <= 0.005 && stain <= 0.005) return;
	const cx = toX(tileX);
	const cy = toY(tileY) + POOL_Y_OFF * tile;
	c.save();
	clipBloodFloor(c, grid, tileX, tileY, tile, toX, toY);
	c.translate(cx, cy);
	c.scale(tile, tile);
	// 1. Wet dark bloodstain soaking into the fleshy floor (lingers briefly after closing)
	const stainA = Math.max(open * 0.58, stain * 0.65);
	if (stainA > 0.01) {
		const sPts = poolContourPoints(spec, Math.max(open * 1.08, 0.55 * (0.5 + 0.5 * stain)), 0, 0);
		c.save();
		c.globalCompositeOperation = 'multiply';
		c.globalAlpha = stainA;
		traceClosed(c, sPts, 1.18);
		const sg = c.createRadialGradient(0, 0, 0.1, 0, 0, 0.68);
		sg.addColorStop(0, 'rgba(28,2,8,.92)');
		sg.addColorStop(0.65, 'rgba(52,6,12,.55)');
		sg.addColorStop(1, 'rgba(52,6,12,0)');
		c.fillStyle = sg;
		c.fill();
		c.restore();
		// Small lingering satellite blood droplets around the stain
		if (stain > 0.04 || open > 0.35) {
			const da = Math.max(stain * 0.85, open * 0.6);
			c.save();
			c.globalAlpha = da;
			for (const d of spec.satDrops) {
				c.fillStyle = '#12030a';
				c.beginPath();
				c.ellipse(d.x, d.y, d.rx * 1.25, d.ry * 1.25, d.rot, 0, TAU);
				c.fill();
				c.fillStyle = '#5a0b12';
				c.beginPath();
				c.ellipse(d.x, d.y, d.rx, d.ry, d.rot, 0, TAU);
				c.fill();
				c.fillStyle = 'rgba(255,220,210,.32)';
				c.beginPath();
				c.ellipse(d.x - d.rx * 0.28, d.y - d.ry * 0.22, d.rx * 0.35, d.ry * 0.25, d.rot, 0, TAU);
				c.fill();
			}
			c.restore();
		}
	}
	if (open > 0.01) {
		const pts = poolContourPoints(spec, open, slosh, t);
		// 2. Dark pit outline rim (matches bakeFlesh #12030a blood lake border)
		traceClosed(c, pts, 1.07);
		c.fillStyle = '#12030a';
		c.fill();
		// 3. Outer viscous blood bank (#4c0a10)
		traceClosed(c, pts, 1);
		c.fillStyle = '#4c0a10';
		c.fill();
		// 4. Deep vortex interior (#140105 -> #3d060c -> #5c0b12)
		const pg = c.createRadialGradient(-0.08 * open, -0.06 * open, 0.02 * open, 0, 0, 0.58 * open);
		pg.addColorStop(0, '#140105');
		pg.addColorStop(0.45, '#2e040a');
		pg.addColorStop(0.82, '#4c0810');
		pg.addColorStop(1, '#660e16');
		traceClosed(c, pts, 0.93);
		c.fillStyle = pg;
		c.fill();
		// 5. Recessed furnace heat glowing up from deep inside the blood vortex
		if (heat > 0.02) {
			c.save();
			traceClosed(c, pts, 0.9);
			c.clip();
			const swirl = Math.sin(t * 7 + spec.f1) * 0.04 * open;
			const hg = c.createRadialGradient(swirl, 0.03 * open, 0.01, 0, 0.02 * open, 0.42 * open);
			hg.addColorStop(0, `rgba(255,146,54,${(0.7 * heat).toFixed(3)})`);
			hg.addColorStop(0.45, `rgba(196,34,18,${(0.5 * heat).toFixed(3)})`);
			hg.addColorStop(1, 'rgba(40,4,10,0)');
			c.fillStyle = hg;
			c.fillRect(-0.7, -0.5, 1.4, 1);
			c.restore();
		}
		// 6. Wet reddish meniscus rim stroke (exact bakeFlesh rgba(210,90,90,.5))
		traceClosed(c, pts, 1);
		c.strokeStyle = 'rgba(210,90,90,.55)';
		c.lineWidth = 0.028;
		c.stroke();
		// 7. Expanding surface ripples inside the pool (matches FleshLive pools)
		c.save();
		traceClosed(c, pts, 0.94);
		c.clip();
		c.strokeStyle = 'rgba(235,120,115,.55)';
		c.lineWidth = 0.018;
		for (let k = 0; k < 2; k += 1) {
			const u = (t * (1.1 + slosh * 0.8) + k * 0.5 + spec.f1) % 1;
			c.globalAlpha = 0.48 * (1 - u);
			c.beginPath();
			c.ellipse(0, 0, 0.44 * open * u, 0.27 * open * u, 0, 0, TAU);
			c.stroke();
		}
		c.restore();
		// 8. Wet glossy liquid specular highlights (top-left & bottom-right, exact bakeFlesh style)
		const glossShift = Math.sin(t * 8 + spec.f1) * 0.018 * (1 + slosh * 2);
		c.lineCap = 'round';
		c.strokeStyle = 'rgba(255,225,215,.36)';
		c.lineWidth = 0.038 * (0.6 + 0.4 * open);
		c.beginPath();
		c.ellipse(-0.15 * open, -0.1 * open + glossShift, 0.23 * open, 0.095 * open, -0.24, 3.45, 4.55);
		c.stroke();
		c.strokeStyle = 'rgba(255,225,215,.22)';
		c.lineWidth = 0.024 * (0.6 + 0.4 * open);
		c.beginPath();
		c.ellipse(0.14 * open, 0.11 * open - glossShift, 0.13 * open, 0.052 * open, -0.2, 0.2, 1.45);
		c.stroke();
	}
	c.restore();
}
/** Draws one cel-shaded boiling blister bubble on the blood surface. */
function drawBoilBubble(
	c: Ctx,
	b: PoolSpec['bubbles'][number],
	boil: number,
	t: number,
	open: number
): void {
	const u = (t * b.speed + b.phase) % 1;
	const px = b.x * open;
	const py = b.y * open;
	if (u < 0.78) {
		// Swelling glossy dome
		const grow = easeOut(u / 0.78);
		const r = b.maxR * grow * (0.7 + 0.3 * open);
		if (r < 0.012) return;
		c.save();
		c.translate(px, py);
		// Soft hot halo for incandescent bubbles
		if (b.hot) {
			c.save();
			c.globalCompositeOperation = 'lighter';
			const hg = c.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
			hg.addColorStop(0, `rgba(255,148,58,${(0.5 * boil * grow).toFixed(3)})`);
			hg.addColorStop(1, 'rgba(255,80,20,0)');
			c.fillStyle = hg;
			c.beginPath();
			c.arc(0, 0, r * 2.2, 0, TAU);
			c.fill();
			c.restore();
		}
		// Dark cel outline
		c.fillStyle = '#1a0406';
		c.beginPath();
		c.arc(0, 0, r * 1.18, 0, TAU);
		c.fill();
		// Glossy crimson/ember dome
		const bg = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
		if (b.hot) {
			bg.addColorStop(0, '#ffe49e');
			bg.addColorStop(0.55, '#ff6828');
			bg.addColorStop(1, '#6c0a14');
		} else {
			bg.addColorStop(0, '#ff5858');
			bg.addColorStop(0.55, '#b61022');
			bg.addColorStop(1, '#3c040c');
		}
		c.fillStyle = bg;
		c.beginPath();
		c.arc(0, 0, r, 0, TAU);
		c.fill();
		// Crisp cel specular dot
		c.fillStyle = 'rgba(255,244,236,.9)';
		c.beginPath();
		c.ellipse(-r * 0.32, -r * 0.34, r * 0.28, r * 0.16, -0.6, 0, TAU);
		c.fill();
		c.restore();
	} else {
		// Popping burst ring!
		const p = (u - 0.78) / 0.22;
		const a = (1 - p) * boil;
		const r = b.maxR * (1 + p * 1.15) * (0.7 + 0.3 * open);
		c.save();
		c.translate(px, py);
		c.strokeStyle = b.hot
			? `rgba(255,212,126,${(0.9 * a).toFixed(3)})`
			: `rgba(255,140,130,${(0.8 * a).toFixed(3)})`;
		c.lineWidth = 0.022 * (1 - p * 0.6);
		c.beginPath();
		c.ellipse(0, 0, r * 1.2, r * 0.8, 0, 0, TAU);
		c.stroke();
		c.restore();
	}
}
/**
 * Layer C1 (POST-NIGHT, BEHIND BOSS): Thin glowing orange perimeter cord (matching WALL.cord),
 * boiling heat glow in the center, cel-shaded boiling bubbles, and concentric splash shockwaves.
 */
export function drawBloodPoolEmissiveBack(
	c: Ctx,
	tileX: number,
	tileY: number,
	tile: number,
	spec: PoolSpec,
	state: BloodPoolState,
	t: number,
	toX: Project,
	toY: Project,
	grid: GridService
): void {
	const { open, slosh, heat, boil, ripple, flash } = state;
	if (open <= 0.005 && ripple <= 0 && flash <= 0) return;
	const cx = toX(tileX);
	const cy = toY(tileY) + POOL_Y_OFF * tile;
	const pulse = 0.84 + 0.16 * Math.sin(t * 14 + tileX);
	c.save();
	clipBloodFloor(c, grid, tileX, tileY, tile, toX, toY);
	c.translate(cx, cy);
	c.scale(tile, tile);
	if (open > 0.01) {
		const pts = poolContourPoints(spec, open, slosh, t);
		const half = pts.length >> 1;
		// 1. Back half of the seared orange-amber cord rimming the pool (keeps it crisp in night)
		c.save();
		c.globalCompositeOperation = 'lighter';
		c.beginPath();
		c.moveTo(pts[half].x, pts[half].y);
		for (let i = half + 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
		c.lineTo(pts[0].x, pts[0].y);
		c.lineJoin = 'round';
		c.lineCap = 'round';
		c.strokeStyle = `rgba(255,112,48,${(0.72 * heat * pulse).toFixed(3)})`;
		c.lineWidth = 0.044;
		c.stroke();
		c.strokeStyle = `rgba(255,224,146,${(0.68 * heat * pulse).toFixed(3)})`;
		c.lineWidth = 0.016;
		c.stroke();
		// Subtle furnace bloom boiling in the vortex core
		const cg = c.createRadialGradient(0, 0.02 * open, 0, 0, 0.02 * open, 0.42 * open);
		cg.addColorStop(0, `rgba(255,152,62,${(0.42 * heat * pulse).toFixed(3)})`);
		cg.addColorStop(0.55, `rgba(220,46,24,${(0.24 * heat).toFixed(3)})`);
		cg.addColorStop(1, 'rgba(180,20,16,0)');
		c.fillStyle = cg;
		c.beginPath();
		c.ellipse(0, 0, 0.44 * open, 0.28 * open, 0, 0, TAU);
		c.fill();
		c.restore();
		// 2. Boiling cel-shaded blood blisters across the surface
		if (boil > 0.04) {
			c.save();
			c.globalAlpha = Math.min(1, boil);
			for (const b of spec.bubbles) drawBoilBubble(c, b, boil, t, open);
			c.restore();
		}
	}
	// 3. Impact / breach expanding glossy blood & heat ripple ring
	if (ripple > 0 && ripple < 1) {
		const e = easeOut(ripple);
		const a = (1 - ripple) * (1 - ripple);
		c.save();
		c.strokeStyle = `rgba(220,42,54,${(0.75 * a).toFixed(3)})`;
		c.lineWidth = 0.052 * (1 - ripple * 0.55);
		c.beginPath();
		c.ellipse(0, 0, 0.42 + 0.62 * e, 0.27 + 0.4 * e, 0, 0, TAU);
		c.stroke();
		c.globalCompositeOperation = 'lighter';
		c.strokeStyle = `rgba(255,176,88,${(0.8 * a).toFixed(3)})`;
		c.lineWidth = 0.022 * (1 - ripple * 0.5);
		c.stroke();
		c.restore();
	}
	// 4. Crisp hot splash flash at the exact frame of entry/exit
	if (flash > 0.01) {
		c.save();
		c.globalCompositeOperation = 'lighter';
		const fg = c.createRadialGradient(0, 0, 0, 0, 0, 0.78);
		fg.addColorStop(0, `rgba(255,226,158,${(0.7 * flash).toFixed(3)})`);
		fg.addColorStop(0.45, `rgba(255,96,42,${(0.42 * flash).toFixed(3)})`);
		fg.addColorStop(1, 'rgba(200,24,20,0)');
		c.fillStyle = fg;
		c.beginPath();
		c.ellipse(0, 0, 0.82, 0.54, 0, 0, TAU);
		c.fill();
		c.restore();
	}
	c.restore();
}
/** Draws one glossy cel-shaded blood drop (matching CinnabarHero's cjDropShape language). */
function drawBloodDrop(
	c: Ctx,
	px: number,
	py: number,
	vx: number,
	vy: number,
	sz: number,
	isEmber: boolean,
	alpha: number
): void {
	const ang = Math.atan2(vy, vx);
	c.save();
	c.translate(px, py);
	c.globalAlpha = alpha;
	if (isEmber) {
		c.globalCompositeOperation = 'lighter';
		const g = c.createRadialGradient(0, 0, 0, 0, 0, sz * 2.2);
		g.addColorStop(0, 'rgba(255,196,88,.85)');
		g.addColorStop(1, 'rgba(255,90,28,0)');
		c.fillStyle = g;
		c.beginPath();
		c.arc(0, 0, sz * 2.2, 0, TAU);
		c.fill();
		c.globalCompositeOperation = 'source-over';
		c.rotate(ang);
		cjDropShape(c, sz * 1.15, sz * 0.62);
		c.fillStyle = '#ffe68a';
		c.fill();
		c.strokeStyle = '#1a0406';
		c.lineWidth = Math.max(0.014, sz * 0.28);
		c.stroke();
	} else {
		c.rotate(ang);
		cjDropShape(c, sz * 1.28, sz * 0.66);
		c.fillStyle = '#d8142c';
		c.fill();
		c.strokeStyle = '#1a0406';
		c.lineWidth = Math.max(0.016, sz * 0.32);
		c.lineJoin = 'round';
		c.stroke();
		// Crisp cartoon gloss highlight on the droplet
		c.fillStyle = 'rgba(255,232,226,.82)';
		c.beginPath();
		c.ellipse(sz * 0.18, -sz * 0.18, sz * 0.34, sz * 0.13, -0.2, 0, TAU);
		c.fill();
	}
	c.restore();
}
/**
 * Layer C2 (POST-BOSS): Front pool meniscus + seared cord that cleanly overlaps the boss,
 * dramatic cel-shaded crimson liquid splash crown, and parabolic blood/ember droplets.
 */
export function drawBloodPoolFrontAndSplash(
	c: Ctx,
	tileX: number,
	tileY: number,
	tile: number,
	spec: PoolSpec,
	state: BloodPoolState,
	t: number,
	toX: Project,
	toY: Project,
	grid: GridService
): void {
	const { open, slosh, heat, splash, crownPower } = state;
	if (open <= 0.005 && splash <= 0) return;
	const cx = toX(tileX);
	const cy = toY(tileY) + POOL_Y_OFF * tile;
	const pulse = 0.84 + 0.16 * Math.sin(t * 14 + tileX);
	c.save();
	c.save();
	clipBloodFloor(c, grid, tileX, tileY, tile, toX, toY);
	c.translate(cx, cy);
	c.scale(tile, tile);
	// 1. Front liquid meniscus lip + seared orange cord (overlaps sinking/emerging boss!)
	if (open > 0.02) {
		const pts = poolContourPoints(spec, open, slosh, t);
		const half = pts.length >> 1;
		// Dark crisp foreground outline
		c.beginPath();
		c.moveTo(pts[0].x, pts[0].y);
		for (let i = 1; i <= half; i += 1) c.lineTo(pts[i].x, pts[i].y);
		c.strokeStyle = '#12030a';
		c.lineWidth = 0.062;
		c.lineCap = 'round';
		c.lineJoin = 'round';
		c.stroke();
		// Viscous wet crimson rim
		c.strokeStyle = '#7a121c';
		c.lineWidth = 0.034;
		c.stroke();
		// Thin glowing orange cord tracing the front edge (matches WALL.cord)
		c.save();
		c.globalCompositeOperation = 'lighter';
		c.strokeStyle = `rgba(255,118,52,${(0.86 * heat * pulse).toFixed(3)})`;
		c.lineWidth = 0.036;
		c.stroke();
		c.strokeStyle = `rgba(255,230,158,${(0.82 * heat * pulse).toFixed(3)})`;
		c.lineWidth = 0.015;
		c.stroke();
		c.restore();
	}
	c.restore();
	c.translate(cx, cy);
	c.scale(tile, tile);
	// 2. Cel-shaded crimson liquid splash crown erupting around the front rim!
	if (splash > 0 && splash < 0.58 && crownPower > 0) {
		const cu = splash / 0.58;
		// Snappy rise, graceful liquid collapse
		const rise = cu < 0.26 ? easeOut(cu / 0.26) : 1 - easeIn((cu - 0.26) / 0.74);
		const spread = 0.86 + 0.38 * easeOut(cu);
		const hScale = rise * crownPower;
		if (hScale > 0.04) {
			const rx = 0.44 * spread;
			const ry = 0.27 * spread;
			c.save();
			c.beginPath();
			// Base curve along the front meniscus
			const first = spec.crown[0];
			c.moveTo(Math.cos(first.a) * rx, Math.sin(first.a) * ry);
			for (let i = 0; i < spec.crown.length; i += 1) {
				const pr = spec.crown[i];
				const bx = Math.cos(pr.a) * rx;
				const by = Math.sin(pr.a) * ry;
				const tipX = bx + pr.lean * hScale * 0.75;
				const tipY = by - pr.h * hScale;
				const nxt = spec.crown[Math.min(spec.crown.length - 1, i + 1)];
				const midX = (bx + Math.cos(nxt.a) * rx) * 0.5;
				const midY = (by + Math.sin(nxt.a) * ry) * 0.5 - pr.h * hScale * 0.28;
				c.quadraticCurveTo(bx + pr.lean * hScale * 0.25, by - pr.h * hScale * 0.55, tipX, tipY);
				if (i < spec.crown.length - 1) {
					c.quadraticCurveTo(tipX + (midX - tipX) * 0.45, tipY + (midY - tipY) * 0.45, midX, midY);
				}
			}
			const last = spec.crown[spec.crown.length - 1];
			c.lineTo(Math.cos(last.a) * rx, Math.sin(last.a) * ry);
			// Close smoothly along front arc
			for (let i = spec.crown.length - 2; i >= 0; i -= 1) {
				const pr = spec.crown[i];
				c.lineTo(Math.cos(pr.a) * rx * 0.92, Math.sin(pr.a) * ry * 0.92 + 0.02);
			}
			c.closePath();
			// Cel-shaded liquid crimson fill
			const cg = c.createLinearGradient(0, -0.65 * hScale, 0, 0.26);
			cg.addColorStop(0, '#ff4c44');
			cg.addColorStop(0.45, '#cc1428');
			cg.addColorStop(1, '#540610');
			c.fillStyle = cg;
			c.fill();
			// Crisp specular streaks on upper prongs
			c.save();
			c.clip();
			c.fillStyle = 'rgba(255,214,196,.42)';
			c.fillRect(-0.6, -0.8 * hScale, 1.2, 0.16 * hScale);
			c.restore();
			// Bold dark cartoon ink line
			c.strokeStyle = '#140408';
			c.lineWidth = 0.034;
			c.lineJoin = 'round';
			c.stroke();
			c.restore();
		}
	}
	// 3. Flying cel-shaded glossy blood drops & hot ember droplets
	if (splash > 0 && splash < 1) {
		for (const d of spec.drops) {
			const u = (splash - d.delay) / d.life;
			if (u <= 0 || u >= 1) continue;
			const a = Math.min(1, (1 - u) * 3.5);
			const px = d.vx * Math.pow(u, 0.82);
			const py = d.vy * Math.pow(u, 0.82) - d.lift * (u - 0.78 * u * u);
			// Velocity tangent for proper teardrop orientation along the arc
			const tvx = d.vx * 0.82;
			const tvy = d.vy * 0.82 - d.lift * (1 - 1.56 * u);
			const sz = d.size * (d.big ? 1.2 : 1) * (1 - u * 0.35);
			drawBloodDrop(c, px, py, tvx, tvy, sz, d.ember, a);
		}
	}
	c.restore();
}
/** Comical-brutal shake-off droplets flung sideways off the boss right after landing. */
export function drawShakeOffDrops(
	c: Ctx,
	cx: number,
	cy: number,
	tile: number,
	spec: PoolSpec,
	shakeProgress: number
): void {
	if (shakeProgress <= 0 || shakeProgress >= 1) return;
	c.save();
	c.translate(cx, cy);
	c.scale(tile, tile);
	for (const d of spec.shakeDrops) {
		const u = (shakeProgress - d.delay) / d.life;
		if (u <= 0 || u >= 1) continue;
		const a = Math.min(1, (1 - u) * 3);
		const px = d.x0 + d.vx * u;
		const py = d.y0 + d.vy * u + 0.72 * u * u;
		const tvx = d.vx;
		const tvy = d.vy + 1.44 * u;
		drawBloodDrop(c, px, py, tvx, tvy, d.size * (1 - u * 0.3), false, a);
	}
	c.restore();
}
