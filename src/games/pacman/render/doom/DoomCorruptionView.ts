import type { DoomBossService } from '../../logic/doom/DoomBossService';
import type { GridService } from '../../logic/maze/GridService';
import { smoothstep } from '../common/trailRibbon';
import type { GridLayout } from '../maze/GridView';
import type { Tile } from './attackArt';
import { TAU } from './fleshPaint';

type Point = { x: number; y: number };
type Walkable = Pick<GridService, 'isWalkable'>;

const COVER = 0.95;
const IDLE = 0.7;
const key = (x: number, y: number): string => `${x},${y}`;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function hash2(x: number, y: number): number {
	const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
	return value - Math.floor(value);
}

// Precompute organic contour points for a corrupted tile based on its 4 neighbors
function buildTileBlobPath(
	ctx: Path2D,
	cell: Tile,
	corrSet: Set<string>,
	grid: Walkable,
	ox: number,
	oy: number,
	tile: number,
	expand: number
) {
	const cx = ox + (cell.c + 0.5) * tile;
	const cy = oy + (cell.r + 0.5) * tile;
	const seed = hash2(cell.c * 13.7 + 1.3, cell.r * 29.1 + 4.7);

	// Neighbor status: 'corr' (fuse smoothly), 'floor' (organic scalloped edge), 'wall' (respect clean gap)
	const stateOf = (dx: number, dy: number) => {
		const nx = cell.c + dx,
			ny = cell.r + dy;
		if (!grid.isWalkable(nx, ny)) return 'wall';
		return corrSet.has(key(nx, ny)) ? 'corr' : 'floor';
	};
	const nN = stateOf(0, -1),
		nS = stateOf(0, 1),
		nW = stateOf(-1, 0),
		nE = stateOf(1, 0);

	const N = 24;
	const pts: [number, number][] = [];
	const baseR = tile * (0.37 * COVER) + expand;
	const maxWallR = tile * 0.445 + Math.min(0, expand); // keeps ink outline cleanly off walls!

	for (let i = 0; i < N; i++) {
		const ang = (i / N) * TAU;
		const cs = Math.cos(ang),
			sn = Math.sin(ang);

		// Directional reach: fuse seamlessly toward connected corrupted tiles, tuck back from walls
		const ax = Math.abs(cs),
			ay = Math.abs(sn);
		const hState = cs >= 0 ? nE : nW;
		const vState = sn >= 0 ? nS : nN;

		// Compute organic lobe modulation
		const wobble = 0.08 * Math.sin(ang * 3 + seed * TAU) + 0.055 * Math.cos(ang * 5 - seed * 11.3);

		let r = baseR * (1 + wobble);

		// Bridge across seams to neighboring corrupted tiles
		if (hState === 'corr' && ax > 0.45) {
			const bridge = smoothstep(0.45, 0.92, ax);
			const seamDist = (tile * 0.54 + Math.max(0, expand)) / Math.max(0.5, ax);
			r = lerp(r, Math.min(tile * 0.62, seamDist), bridge);
		}
		if (vState === 'corr' && ay > 0.45) {
			const bridge = smoothstep(0.45, 0.92, ay);
			const seamDist = (tile * 0.54 + Math.max(0, expand)) / Math.max(0.5, ay);
			r = lerp(r, Math.min(tile * 0.62, seamDist), bridge);
		}

		// Clamp cleanly away from wall sides so geometry NEVER touches walls
		let px = cx + cs * r;
		let py = cy + sn * r;
		if (hState === 'wall') {
			const limX =
				cx + Math.sign(cs) * (maxWallR - Math.abs(Math.sin(ang * 3 + seed * 7)) * tile * 0.03);
			if (cs > 0) px = Math.min(px, limX);
			else px = Math.max(px, limX);
		}
		if (vState === 'wall') {
			const limY =
				cy + Math.sign(sn) * (maxWallR - Math.abs(Math.cos(ang * 3 + seed * 5)) * tile * 0.03);
			if (sn > 0) py = Math.min(py, limY);
			else py = Math.max(py, limY);
		}
		// Also cap free floor side within tile + tiny natural lip (never spills across whole neighbor)
		if (hState === 'floor') {
			const limX = cx + Math.sign(cs) * tile * (0.455 * Math.min(1.06, COVER + 0.06));
			if (cs > 0) px = Math.min(px, limX);
			else px = Math.max(px, limX);
		}
		if (vState === 'floor') {
			const limY = cy + Math.sign(sn) * tile * (0.455 * Math.min(1.06, COVER + 0.06));
			if (sn > 0) py = Math.min(py, limY);
			else py = Math.max(py, limY);
		}
		pts.push([px, py]);
	}

	// Smooth closed quadratic spline
	const mid = (a: [number, number], b: [number, number]) => [
		(a[0] + b[0]) * 0.5,
		(a[1] + b[1]) * 0.5
	];
	const m0 = mid(pts[N - 1], pts[0]);
	ctx.moveTo(m0[0], m0[1]);
	for (let i = 0; i < N; i++) {
		const next = pts[(i + 1) % N];
		const mn = mid(pts[i], next);
		ctx.quadraticCurveTo(pts[i][0], pts[i][1], mn[0], mn[1]);
	}
	ctx.closePath();
}

function corridorClip(cells: Tile[], grid: Walkable, ox: number, oy: number, tile: number): Path2D {
	const clip = new Path2D();
	const wallPad = tile * 0.048;
	for (const { c, r } of cells) {
		const left = grid.isWalkable(c - 1, r) ? 0 : wallPad;
		const right = grid.isWalkable(c + 1, r) ? 0 : wallPad;
		const top = grid.isWalkable(c, r - 1) ? 0 : wallPad;
		const bottom = grid.isWalkable(c, r + 1) ? 0 : wallPad;
		clip.rect(ox + c * tile + left, oy + r * tile + top, tile - left - right, tile - top - bottom);
	}
	return clip;
}

// A claw rises from the mire and curls toward the hero.
function drawReactiveMireHand(
	ctx: CanvasRenderingContext2D,
	bx: number,
	by: number,
	tx: number,
	ty: number,
	tile: number,
	emerge: number,
	grip: number,
	seed: number
) {
	if (emerge <= 0.03) return;
	const dx = tx - bx,
		dy = ty - by;
	const dist = Math.hypot(dx, dy) || 1;
	const maxReach = tile * 0.44 * emerge;
	const reach = Math.min(dist * 0.78, maxReach);
	const ang = Math.atan2(dy, dx);
	const px = -Math.sin(ang),
		py = Math.cos(ang);
	const bend = Math.sin(seed * 19 + emerge * 3) * tile * 0.055 * (1 - grip * 0.5);

	const hx = bx + Math.cos(ang) * reach + px * bend * 0.5;
	const hy = by + Math.sin(ang) * reach + py * bend * 0.5;
	const mx = (bx + hx) * 0.5 + px * bend;
	const my = (by + hy) * 0.5 + py * bend;

	ctx.save();
	ctx.globalAlpha *= smoothstep(0.03, 0.25, emerge);

	// Dark fissure pocket where the arm emerges from the sludge
	ctx.fillStyle = '#0c0105';
	ctx.beginPath();
	ctx.ellipse(bx, by, tile * 0.085 * emerge, tile * 0.055 * emerge, ang + Math.PI / 2, 0, TAU);
	ctx.fill();
	ctx.strokeStyle = 'rgba(220,56,42,0.55)';
	ctx.lineWidth = Math.max(0.9, tile * 0.018);
	ctx.stroke();

	// A dark outline keeps the wet arm legible against the mire.
	const armW = tile * (0.068 + 0.02 * emerge);
	ctx.lineCap = 'round';
	ctx.strokeStyle = '#120207';
	ctx.lineWidth = armW + tile * 0.048;
	ctx.beginPath();
	ctx.moveTo(bx, by);
	ctx.quadraticCurveTo(mx, my, hx, hy);
	ctx.stroke();

	const armGrad = ctx.createLinearGradient(bx, by, hx, hy);
	armGrad.addColorStop(0, '#3a0812');
	armGrad.addColorStop(0.5, '#7c2b30');
	armGrad.addColorStop(1, '#c47b6c');
	ctx.strokeStyle = armGrad;
	ctx.lineWidth = armW;
	ctx.stroke();

	// Glossy specular ridge along forearm
	ctx.strokeStyle = 'rgba(255,212,196,0.34)';
	ctx.lineWidth = Math.max(0.8, tile * 0.018);
	ctx.beginPath();
	ctx.moveTo(bx, by);
	ctx.quadraticCurveTo(mx - px * tile * 0.015, my - py * tile * 0.015, hx, hy);
	ctx.stroke();

	// Clawed palm + 3 crisp curling fingers
	ctx.save();
	ctx.translate(hx, hy);
	ctx.rotate(ang);
	const handSc = 0.65 + 0.35 * emerge;
	for (let f = -1; f <= 1; f++) {
		const spread = f * (0.44 - grip * 0.24);
		const fLen = tile * (f === 0 ? 0.135 : 0.115) * handSc;
		const curl = -f * grip * 0.22;
		const fx1 = Math.cos(spread) * fLen * 0.55;
		const fy1 = Math.sin(spread) * fLen * 0.55;
		const fx2 = Math.cos(spread + curl) * fLen;
		const fy2 = Math.sin(spread + curl) * fLen;
		ctx.strokeStyle = '#120207';
		ctx.lineWidth = tile * 0.052 * handSc;
		ctx.beginPath();
		ctx.moveTo(0, 0);
		ctx.quadraticCurveTo(fx1, fy1, fx2, fy2);
		ctx.stroke();
		ctx.strokeStyle = '#d49a86';
		ctx.lineWidth = tile * 0.026 * handSc;
		ctx.stroke();
	}
	// Palm knuckle
	ctx.fillStyle = '#9c4a46';
	ctx.strokeStyle = '#120207';
	ctx.lineWidth = Math.max(1, tile * 0.024);
	ctx.beginPath();
	ctx.ellipse(0, 0, tile * 0.058 * handSc, tile * 0.052 * handSc, 0, 0, TAU);
	ctx.fill();
	ctx.stroke();
	ctx.fillStyle = 'rgba(255,224,210,0.45)';
	ctx.beginPath();
	ctx.ellipse(
		-tile * 0.014,
		-tile * 0.014,
		tile * 0.022 * handSc,
		tile * 0.012 * handSc,
		-0.4,
		0,
		TAU
	);
	ctx.fill();
	ctx.restore();
	ctx.restore();
}

// Viscous sticky blood-strand stretching between mire & hero
function drawStickyStrand(
	ctx: CanvasRenderingContext2D,
	ax: number,
	ay: number,
	bx: number,
	by: number,
	tile: number,
	strength: number,
	time: number,
	seed: number
) {
	if (strength <= 0.04) return;
	const dx = bx - ax,
		dy = by - ay,
		dist = Math.hypot(dx, dy);
	if (dist < 2) return;
	const nx = -dy / dist,
		ny = dx / dist;
	const sag = (Math.sin(time * 6 + seed * 12) * 0.03 + 0.04) * tile * (1 - strength * 0.4);
	const mx = (ax + bx) * 0.5 + nx * sag;
	const my = (ay + by) * 0.5 + ny * sag;
	const baseW = tile * (0.048 + 0.025 * strength);
	const midW = tile * (0.014 + 0.014 * strength);

	ctx.save();
	ctx.globalAlpha *= smoothstep(0.04, 0.25, strength);

	const traceStrand = (pad: number) => {
		ctx.beginPath();
		ctx.moveTo(ax + nx * (baseW + pad), ay + ny * (baseW + pad));
		ctx.quadraticCurveTo(
			mx + nx * (midW + pad),
			my + ny * (midW + pad),
			bx + nx * (baseW * 0.55 + pad),
			by + ny * (baseW * 0.55 + pad)
		);
		ctx.lineTo(bx - nx * (baseW * 0.55 + pad), by - ny * (baseW * 0.55 + pad));
		ctx.quadraticCurveTo(
			mx - nx * (midW + pad),
			my - ny * (midW + pad),
			ax - nx * (baseW + pad),
			ay - ny * (baseW + pad)
		);
		ctx.closePath();
	};
	traceStrand(tile * 0.016);
	ctx.fillStyle = '#120208';
	ctx.fill();
	traceStrand(0);
	const sg = ctx.createLinearGradient(ax, ay, bx, by);
	sg.addColorStop(0, '#5a0c18');
	sg.addColorStop(0.5, '#b81a2c');
	sg.addColorStop(1, '#781020');
	ctx.fillStyle = sg;
	ctx.fill();

	// Wet glint line along strand
	ctx.strokeStyle = 'rgba(255,216,208,0.55)';
	ctx.lineWidth = Math.max(0.8, tile * 0.012);
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(ax, ay);
	ctx.quadraticCurveTo(mx - nx * tile * 0.01, my - ny * tile * 0.01, bx, by);
	ctx.stroke();
	ctx.restore();
}

export class DoomCorruptionView {
	private geometry: {
		grid: Walkable;
		amount: number;
		layout: GridLayout;
		cells: Tile[];
		corrSet: Set<string>;
		clip: Path2D;
		contours: Path2D[];
	} | null = null;

	draw(
		ctx: CanvasRenderingContext2D,
		boss: DoomBossService,
		grid: GridService,
		layout: GridLayout,
		time: number,
		hero: Point | null
	): void {
		const amount = boss.corruption;
		if (amount <= 0) {
			this.geometry = null;
			return;
		}

		const { offsetX: ox, offsetY: oy, tileSize: tile } = layout;
		let geometry = this.geometry;
		if (
			!geometry ||
			geometry.grid !== grid ||
			geometry.amount !== amount ||
			geometry.layout.offsetX !== ox ||
			geometry.layout.offsetY !== oy ||
			geometry.layout.tileSize !== tile
		) {
			const cells: Tile[] = [];
			const corrSet = new Set<string>();
			for (let r = 0; r < grid.height; r++) {
				for (let c = 0; c < grid.width; c++) {
					if (!boss.isCorrupted(c, r)) continue;
					cells.push({ c, r });
					corrSet.add(key(c, r));
				}
			}
			// The formation grows every tick, but its outline changes only when a tile joins it.
			const sameTiles =
				geometry?.grid === grid &&
				geometry.layout.offsetX === ox &&
				geometry.layout.offsetY === oy &&
				geometry.layout.tileSize === tile &&
				cells.length === geometry.cells.length &&
				cells.every(({ c, r }) => geometry?.corrSet.has(key(c, r)));
			if (sameTiles && geometry) {
				geometry.amount = amount;
			} else {
				const contours = [0.055, 0.032, 0, -0.048].map((inset) => {
					const path = new Path2D();
					for (const cell of cells)
						buildTileBlobPath(path, cell, corrSet, grid, ox, oy, tile, tile * inset);
					return path;
				});
				geometry = {
					grid,
					amount,
					layout,
					cells,
					corrSet,
					clip: corridorClip(cells, grid, ox, oy, tile),
					contours
				};
				this.geometry = geometry;
			}
		}

		const { cells, corrSet, clip, contours } = geometry;
		if (!cells.length) return;
		const meta = cells.map((cell) => {
			const cx = cell.c + 0.5;
			const cy = cell.r + 0.5;
			const dist = hero ? Math.hypot(hero.x - cx, hero.y - cy) : Infinity;
			return {
				cell,
				px: ox + cx * tile,
				py: oy + cy * tile,
				dist,
				wake: smoothstep(2.25, 0.85, dist),
				grab: smoothstep(1.38, 0.42, dist),
				seed: hash2(cell.c * 17.3 + 2.1, cell.r * 31.7 + 5.9)
			};
		});

		ctx.save();
		ctx.clip(clip);
		ctx.save();
		ctx.globalCompositeOperation = 'multiply';
		ctx.globalAlpha *= 0.55;
		ctx.fillStyle = '#1c0208';
		ctx.fill(contours[0]);
		ctx.restore();

		ctx.fillStyle = '#100207';
		ctx.fill(contours[1]);
		ctx.fillStyle = '#520b16';
		ctx.fill(contours[2]);
		ctx.fillStyle = '#1b0308';
		ctx.fill(contours[3]);

		// Wet highlights, bubbles and veins.
		for (const m of meta) {
			const { px, py, wake, grab, seed, cell } = m;

			// Subtle deep crimson internal sheen
			const cg = ctx.createRadialGradient(
				px - tile * 0.07,
				py - tile * 0.07,
				tile * 0.02,
				px,
				py,
				tile * 0.42 * COVER
			);
			const hot = wake * 0.55 + Math.min(1, grab) * 0.45;
			cg.addColorStop(
				0,
				`rgba(${Math.round(58 + 110 * hot)},${Math.round(6 + 24 * hot)},${Math.round(14 + 10 * hot)},${(0.45 + 0.35 * hot).toFixed(3)})`
			);
			cg.addColorStop(0.65, `rgba(42,5,12,${(0.28 + 0.2 * wake).toFixed(3)})`);
			cg.addColorStop(1, 'rgba(18,2,6,0)');
			ctx.fillStyle = cg;
			ctx.beginPath();
			ctx.arc(px, py, tile * 0.42 * COVER, 0, TAU);
			ctx.fill();

			// Calm wet meniscus highlight arc (only along outer top/left exposed edges -> reads as glossy liquid)
			const upFree = !corrSet.has(key(cell.c, cell.r - 1));
			const lfFree = !corrSet.has(key(cell.c - 1, cell.r));
			if (upFree || lfFree) {
				ctx.strokeStyle = `rgba(255,214,204,${(0.18 + 0.14 * wake).toFixed(3)})`;
				ctx.lineWidth = Math.max(1, tile * 0.026);
				ctx.lineCap = 'round';
				const a0 = upFree && lfFree ? 3.25 : upFree ? 3.85 : 2.65;
				const a1 = upFree && lfFree ? 4.45 : upFree ? 5.15 : 3.65;
				ctx.beginPath();
				ctx.ellipse(px, py, tile * 0.28 * COVER, tile * 0.24 * COVER, 0, a0, a1);
				ctx.stroke();
			}

			// Subtle dark-red tendrils/veins inside tile: quiet in idle, pulsing warm crimson on wake
			const veinAlpha = 0.16 * IDLE + 0.58 * wake;
			if (veinAlpha > 0.04) {
				ctx.save();
				ctx.strokeStyle =
					wake > 0.15
						? `rgba(235,66,46,${Math.min(0.85, veinAlpha).toFixed(3)})`
						: `rgba(130,22,30,${Math.min(0.42, veinAlpha).toFixed(3)})`;
				ctx.lineWidth = Math.max(0.9, tile * (0.018 + 0.012 * wake));
				ctx.lineCap = 'round';
				const a0 = seed * TAU;
				for (let k = 0; k < 2; k++) {
					const a = a0 + k * 2.4;
					const r1 = tile * 0.11,
						r2 = tile * (0.24 + 0.06 * wake) * COVER;
					ctx.beginPath();
					ctx.moveTo(px + Math.cos(a) * r1 * 0.4, py + Math.sin(a) * r1 * 0.4);
					ctx.quadraticCurveTo(
						px + Math.cos(a + 0.45) * r2 * 0.65,
						py + Math.sin(a + 0.45) * r2 * 0.65,
						px + Math.cos(a + 0.15) * r2,
						py + Math.sin(a + 0.15) * r2
					);
					ctx.stroke();
				}
				ctx.restore();
			}

			// Sparse bubbles animate even while the mire is idle.
			if (seed < 0.38) {
				const spd = 0.42 + seed * 0.35;
				const ph = (time * spd + seed * 7.3) % 1;
				const bx = px + Math.cos(seed * 23) * tile * 0.16 * COVER;
				const by = py + Math.sin(seed * 37) * tile * 0.14 * COVER;
				if (ph < 0.78) {
					const r = tile * (0.025 + 0.036 * (1 - (1 - ph / 0.78) ** 3)) * IDLE;
					ctx.fillStyle = '#120206';
					ctx.beginPath();
					ctx.arc(bx, by, r * 1.25, 0, TAU);
					ctx.fill();
					ctx.fillStyle = wake > 0.25 ? '#c4242e' : '#6c101c';
					ctx.beginPath();
					ctx.arc(bx, by, r, 0, TAU);
					ctx.fill();
					ctx.fillStyle = 'rgba(255,226,216,0.68)';
					ctx.beginPath();
					ctx.arc(bx - r * 0.32, by - r * 0.32, r * 0.28, 0, TAU);
					ctx.fill();
				} else {
					const rp = (ph - 0.78) / 0.22;
					ctx.strokeStyle = `rgba(215,96,96,${((1 - rp) * 0.48 * IDLE).toFixed(3)})`;
					ctx.lineWidth = Math.max(0.8, tile * 0.016);
					ctx.beginPath();
					ctx.arc(bx, by, tile * (0.045 + rp * 0.055), 0, TAU);
					ctx.stroke();
				}
			}

			// Reactive ripple ring when hero approaches
			if (wake > 0.08) {
				const rp = (time * 1.35 + seed * 3) % 1;
				ctx.strokeStyle = `rgba(245,96,68,${(wake * (1 - rp) * 0.55).toFixed(3)})`;
				ctx.lineWidth = Math.max(1, tile * 0.02);
				ctx.beginPath();
				ctx.ellipse(px, py, tile * (0.14 + rp * 0.26), tile * (0.11 + rp * 0.21), 0, 0, TAU);
				ctx.stroke();
			}

			// Tiny satellite droplet on uncorrupted floor boundary (echoes Омут крови)
			if (seed > 0.52) {
				for (const [dx, dy] of [
					[1, 0],
					[-1, 0],
					[0, 1],
					[0, -1]
				]) {
					const nx = cell.c + dx,
						ny = cell.r + dy;
					if (grid.isWalkable(nx, ny) && !corrSet.has(key(nx, ny))) {
						const sx = px + dx * tile * 0.41 + (seed - 0.75) * tile * 0.14;
						const sy = py + dy * tile * 0.41 + (hash2(cell.c, cell.r) - 0.5) * tile * 0.14;
						const dr = tile * (0.032 + (seed - 0.52) * 0.03);
						ctx.fillStyle = '#100207';
						ctx.beginPath();
						ctx.arc(sx, sy, dr * 1.35, 0, TAU);
						ctx.fill();
						ctx.fillStyle = '#540c16';
						ctx.beginPath();
						ctx.arc(sx, sy, dr, 0, TAU);
						ctx.fill();
						break;
					}
				}
			}
		}

		// Only nearby tiles reach toward the hero.
		if (hero) {
			const heroPx = ox + hero.x * tile;
			const heroPy = oy + hero.y * tile + tile * 0.14;

			// Active viscous ripple right under hero's feet when standing on corrupted tile
			const hc = Math.floor(hero.x),
				hr = Math.floor(hero.y);
			if (corrSet.has(key(hc, hr))) {
				for (let k = 0; k < 2; k++) {
					const rp = (time * 1.9 + k * 0.5) % 1;
					ctx.strokeStyle = `rgba(255,112,78,${((1 - rp) * 0.65).toFixed(3)})`;
					ctx.lineWidth = Math.max(1.2, tile * 0.028 * (1 - rp * 0.5));
					ctx.beginPath();
					ctx.ellipse(
						heroPx,
						heroPy + tile * 0.05,
						tile * (0.14 + rp * 0.34),
						tile * (0.09 + rp * 0.22),
						0,
						0,
						TAU
					);
					ctx.stroke();
				}
			}

			// Reactive sticky strands & emerging hands per nearby tile
			for (const m of meta) {
				if (m.grab <= 0.02) continue;
				const { px, py, grab, seed } = m;
				const angToHero = Math.atan2(heroPy - py, heroPx - px);
				const perpX = -Math.sin(angToHero),
					perpY = Math.cos(angToHero);

				for (const off of [-tile * 0.095, tile * 0.095]) {
					drawStickyStrand(
						ctx,
						px + perpX * off + Math.cos(angToHero) * tile * 0.06,
						py + perpY * off + Math.sin(angToHero) * tile * 0.06,
						heroPx + perpX * off * 0.48,
						heroPy + perpY * off * 0.35,
						tile,
						grab,
						time,
						seed + off / tile
					);
				}

				const sides = m.dist < 0.95 ? [-1, 1] : [seed > 0.5 ? 1 : -1];
				for (const [index, side] of sides.entries()) {
					drawReactiveMireHand(
						ctx,
						px + perpX * side * tile * 0.17 - Math.cos(angToHero) * tile * 0.06,
						py + perpY * side * tile * 0.17 - Math.sin(angToHero) * tile * 0.06,
						heroPx + perpX * side * tile * 0.14,
						heroPy + perpY * side * tile * 0.1,
						tile,
						Math.min(1, grab * 1.08 - index * 0.12),
						smoothstep(0.35, 1, grab),
						seed + index * 1.7
					);
				}
			}
		}

		ctx.restore();
	}

	drawCling(ctx: CanvasRenderingContext2D, hero: Point, layout: GridLayout, time: number): void {
		const geometry = this.geometry;
		if (!geometry?.corrSet.has(key(Math.floor(hero.x), Math.floor(hero.y)))) return;
		const { offsetX, offsetY, tileSize: tile } = layout;
		const x = offsetX + hero.x * tile;
		const y = offsetY + (hero.y + 0.22) * tile;
		ctx.save();
		ctx.clip(geometry.clip);
		for (let i = 0; i < 3; i++) {
			const angle = Math.PI * (-0.85 + i * 0.35) + Math.sin(time * 5 + i) * 0.12;
			const dx = Math.cos(angle) * tile;
			drawStickyStrand(
				ctx,
				x + dx * 0.24,
				y + (Math.sin(angle) * 0.11 + 0.08) * tile,
				x + dx * 0.11,
				y - tile * 0.04,
				tile * 0.85,
				0.72,
				time,
				i * 1.3
			);
		}
		ctx.restore();
	}
}
