import type { Ctx } from './fleshPaint';
import { clipTo, fbm, rng, type Rng } from './fleshNoise';

interface Geometry {
	readonly rows: number;
	readonly cols: number;
	readonly T: number;
	readonly LX: number;
	readonly LY: number;
	readonly LW: number;
	readonly LH: number;
	readonly innerM: HTMLCanvasElement;
	readonly frameM: HTMLCanvasElement;
	readonly ventMask: HTMLCanvasElement;
	readonly detailScale: 1 | 2;
	isWall(col: number, row: number): boolean;
	tx(col: number): number;
	ty(row: number): number;
	layer(scale?: 1 | 2): { cv: HTMLCanvasElement; x: Ctx };
	paintRust(ctx: Ctx, x: number, y: number, rng: Rng): void;
}

/** Recessed furnace vents, steel collars and tread plates, clipped to the maze wall mask. */
export function paintFoundryWalls(tp: Ctx, ex: Ctx, sh: Geometry): void {
	const { rows, cols, T, LX, LY, LW, LH, isWall, innerM, frameM, tx, ty, paintRust } = sh;
	const r = rng(307);

	// 1. Outer raised armored frame surface (bright cool gunmetal so islands pop sharply off crimson floor)
	const frameCv = sh.layer(sh.detailScale);
	const fc = frameCv.x;
	const fg = fc.createLinearGradient(tx(0), ty(0), tx(cols), ty(rows));
	fg.addColorStop(0, '#665f65');
	fg.addColorStop(0.5, '#554f55');
	fg.addColorStop(1, '#454046');
	fc.fillStyle = fg;
	fc.fillRect(LX, LY, LW, LH);

	// Subtle directional brushed-steel sheen & weld panel joints along the outer collar
	for (let rr = 0; rr < rows; rr += 1)
		for (let c = 0; c < cols; c += 1) {
			if (!isWall(c, rr)) continue;
			const X = tx(c);
			const Y = ty(rr);
			const v = (r() - 0.5) * 0.09;
			fc.fillStyle =
				v > 0 ? `rgba(255,248,242,${v.toFixed(3)})` : `rgba(8,4,10,${(-v * 1.3).toFixed(3)})`;
			fc.fillRect(X, Y, T, T);
			// Clean expansion joint notches between adjacent connected tiles
			fc.strokeStyle = 'rgba(12,5,8,.52)';
			fc.lineWidth = 1.4;
			if (isWall(c + 1, rr)) {
				fc.beginPath();
				fc.moveTo(X + T, Y);
				fc.lineTo(X + T, Y + T);
				fc.stroke();
				fc.strokeStyle = 'rgba(255,244,232,.14)';
				fc.beginPath();
				fc.moveTo(X + T + 1.2, Y);
				fc.lineTo(X + T + 1.2, Y + T);
				fc.stroke();
			}
			if (isWall(c, rr + 1)) {
				fc.strokeStyle = 'rgba(12,5,8,.52)';
				fc.beginPath();
				fc.moveTo(X, Y + T);
				fc.lineTo(X + T, Y + T);
				fc.stroke();
			}
		}

	// 2. Recessed dark industrial inner deck bay (`innerM`)
	const bayCv = sh.layer(sh.detailScale);
	const bc = bayCv.x;
	const bg = bc.createLinearGradient(tx(0), ty(0), tx(cols), ty(rows));
	bg.addColorStop(0, '#433d43');
	bg.addColorStop(0.5, '#383238');
	bg.addColorStop(1, '#2d282e');
	bc.fillStyle = bg;
	bc.fillRect(LX, LY, LW, LH);

	// Crisp diagonal industrial tread-plate ribs inside recessed bays
	bc.save();
	bc.lineCap = 'round';
	const step = 8;
	const x0All = tx(0) - 40;
	const y0All = ty(0) - 40;
	const span = Math.max(cols, rows) * T + 120;
	for (let d = -span; d < span * 2; d += step) {
		bc.strokeStyle = 'rgba(10,4,8,.34)';
		bc.lineWidth = 1.6;
		bc.beginPath();
		bc.moveTo(x0All + d, y0All);
		bc.lineTo(x0All + d - span, y0All + span);
		bc.stroke();
		bc.strokeStyle = 'rgba(230,226,238,.09)';
		bc.lineWidth = 1.0;
		bc.beginPath();
		bc.moveTo(x0All + d - 1.3, y0All);
		bc.lineTo(x0All + d - span - 1.3, y0All + span);
		bc.stroke();
	}
	bc.restore();

	// Recessed glowing furnace exhaust vents on 2x2 hubs & selected long horizontal segments
	const ventEmis = sh.layer();
	const vx = ventEmis.x;
	const usedVent = new Set();
	const drawVent = (x: number, y: number, w: number, h: number, glowing: boolean) => {
		bc.fillStyle = '#100308';
		bc.beginPath();
		bc.roundRect(x, y, w, h, 2.5);
		bc.fill();
		if (glowing) {
			const vg = bc.createRadialGradient(
				x + w / 2,
				y + h / 2,
				1,
				x + w / 2,
				y + h / 2,
				Math.max(w, h) * 0.65
			);
			vg.addColorStop(0, 'rgba(255,130,44,.65)');
			vg.addColorStop(1, 'rgba(120,24,12,.15)');
			bc.fillStyle = vg;
			bc.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
			vx.fillStyle = 'rgba(255,112,42,.52)';
			vx.fillRect(x + 2, y + 2, w - 4, h - 4);
		}
		// Heavy horizontal steel louver slats cutting across the furnace glow
		const slats = Math.max(2, Math.floor((h - 4) / 4.2));
		for (let s = 0; s < slats; s += 1) {
			const sy = y + 2.5 + s * ((h - 5) / Math.max(1, slats - 1));
			bc.fillStyle = '#484248';
			bc.fillRect(x + 1, sy - 1, w - 2, 2.1);
			bc.fillStyle = 'rgba(255,240,225,.24)';
			bc.fillRect(x + 1, sy - 1, w - 2, 0.7);
			if (glowing) {
				vx.clearRect(x, sy - 1.1, w, 2.2);
			}
		}
		bc.strokeStyle = 'rgba(10,3,6,.85)';
		bc.lineWidth = 1.4;
		bc.strokeRect(x, y, w, h);
	};

	// Place centered furnace vents on 2x2 blocks
	for (let rr = 1; rr < rows - 2; rr += 1)
		for (let c = 1; c < cols - 2; c += 1) {
			if (isWall(c, rr) && isWall(c + 1, rr) && isWall(c, rr + 1) && isWall(c + 1, rr + 1)) {
				const k0 = `${c},${rr}`;
				if (usedVent.has(k0) || usedVent.has(`${c + 1},${rr}`) || usedVent.has(`${c},${rr + 1}`))
					continue;
				usedVent.add(k0);
				usedVent.add(`${c + 1},${rr}`);
				usedVent.add(`${c},${rr + 1}`);
				usedVent.add(`${c + 1},${rr + 1}`);
				drawVent(tx(c) + 14, ty(rr) + 16, 36, 32, r() < 0.72);
			}
		}
	// Place slim armored slit vents on long horizontal walls
	for (let rr = 1; rr < rows - 1; rr += 1)
		for (let c = 2; c < cols - 2; c += 3) {
			if (!isWall(c, rr) || usedVent.has(`${c},${rr}`)) continue;
			if (isWall(c - 1, rr) && isWall(c + 1, rr) && !isWall(c, rr - 1) && !isWall(c, rr + 1)) {
				drawVent(tx(c) + 5, ty(rr) + 10, 22, 12, r() < 0.55);
			}
		}

	// Compose raised outer frame + sunken inner bay
	tp.drawImage(clipTo(frameCv.cv, frameM), LX, LY, LW, LH);
	tp.drawImage(clipTo(bayCv.cv, innerM), LX, LY, LW, LH);
	ex.drawImage(clipTo(ventEmis.cv, sh.ventMask), LX, LY);

	// Heavy machined hex bolts ONLY at convex outer corners (clean industrial grammar, no rivet noise!)
	const bolt = (bx: number, by: number) => {
		tp.fillStyle = 'rgba(10,3,6,.78)';
		tp.beginPath();
		tp.arc(bx + 0.6, by + 0.8, 2.5, 0, Math.PI * 2);
		tp.fill();
		tp.fillStyle = '#8a838a';
		tp.beginPath();
		tp.arc(bx, by, 1.9, 0, Math.PI * 2);
		tp.fill();
		tp.fillStyle = 'rgba(255,244,235,.55)';
		tp.beginPath();
		tp.arc(bx - 0.5, by - 0.5, 0.85, 0, Math.PI * 2);
		tp.fill();
	};
	for (let rr = 0; rr < rows; rr += 1)
		for (let c = 0; c < cols; c += 1) {
			if (!isWall(c, rr)) continue;
			const X = tx(c);
			const Y = ty(rr);
			const nU = isWall(c, rr - 1);
			const nD = isWall(c, rr + 1);
			const nL = isWall(c - 1, rr);
			const nR = isWall(c + 1, rr);
			if (!nU && !nL) bolt(X + 6.5, Y + 6.5);
			if (!nU && !nR) bolt(X + T - 6.5, Y + 6.5);
			if (!nD && !nL) bolt(X + 6.5, Y + T - 6.5);
			if (!nD && !nR) bolt(X + T - 6.5, Y + T - 6.5);
		}

	// Subtle heat-scorch & oil/soot weathering so bunkers feel welded into Hell
	const rw = rng(319);
	for (let rr = 0; rr < rows; rr += 1)
		for (let c = 0; c < cols; c += 1) {
			if (!isWall(c, rr)) continue;
			const cx = tx(c) + T / 2;
			const cy = ty(rr) + T / 2;
			const k = (fbm(cx / 80 + 3, cy / 80) - 0.5) * 0.24;
			const g2 = tp.createRadialGradient(cx, cy, 0, cx, cy, T * 1.2);
			const col = k > 0 ? '235,224,218' : '14,6,10';
			g2.addColorStop(0, `rgba(${col},${Math.min(0.32, Math.abs(k)).toFixed(3)})`);
			g2.addColorStop(1, `rgba(${col},0)`);
			tp.fillStyle = g2;
			tp.fillRect(cx - T * 1.2, cy - T * 1.2, T * 2.4, T * 2.4);
			if (rw() < 0.18) paintRust(tp, tx(c), ty(rr), rw);
		}

	// 4 outer corner amber industrial hazard beacon plates
	for (const p of [
		[1, 1],
		[cols - 2, 1],
		[1, rows - 2],
		[cols - 2, rows - 2]
	]) {
		if (!isWall(p[0], p[1])) continue;
		const cx = tx(p[0]) + T / 2;
		const cy = ty(p[1]) + T / 2;
		tp.fillStyle = '#16070a';
		tp.fillRect(cx - 8, cy - 8, 16, 16);
		tp.strokeStyle = '#887e84';
		tp.lineWidth = 1.6;
		tp.strokeRect(cx - 7, cy - 7, 14, 14);
		ex.fillStyle = '#ffb04a';
		ex.fillRect(cx - 4, cy - 4, 8, 8);
	}
}
