// The station's props where the maze puts them (`stationProps`, the owner's picks of 2026-11-29):
// the food and the power cells on their tiles, the vents' and the side tunnels' mouths in the hull,
// the exit hatch, the console, the quarantine beacons on the containment's four corners. Drawn in
// stage space by `B7World`: the bodies under the light, the glows over it.
import type { createB7Scene } from './b7Scene';
import {
	drawBeacon,
	drawBulkhead,
	drawCell,
	drawConsole,
	drawContainment,
	drawFood,
	drawHatch,
	drawPort,
	drawRelay,
	type BeaconMode,
	type ConsoleState,
	type HatchState,
	type Pass,
	type RelayState,
	type Side
} from '../stationProps';
import { stationLayout } from '../../../logic/station/stationLayout';

type Scene = ReturnType<typeof createB7Scene>;
type Rows = readonly (readonly string[])[];
const LAIR = new Set(['LE', 'LT', 'BY', 'IY', 'PY', 'CE', 'DB']);

/** What the props show this frame (the level's state). */
export interface PropsState {
	/** 0..1: the beacons wake (amber) from a third on. */
	infection: number;
	/** The alarm: the beacons red. */
	alarm: boolean;
	hatch: HatchState;
	console: ConsoleState;
	/** A shaft's shutter (its index among the shafts): 0 open .. 1 shut, and the time since it
	 *  landed (s; -1 not yet). */
	shut: (i: number) => { k: number; since: number };
	/** The food and the cells still there. */
	present: (x: number, y: number) => boolean;
	/** The hatch and the console shown (off in the level's preview). */
	show: boolean;
	/** The acts: the time since the breach (s; -1 before it: the bulkheads and the glass hold);
	 *  the relay's state and the time since it closed (s; -1). */
	breach: number;
	relay: RelayState;
	relaySince: number;
	/** The hero's mouth (tiles) and heading: the food just ahead leans into it and shrinks. */
	attract: { x: number; y: number; angle: number } | null;
}

/** How far ahead of his mouth the food is pulled in, tiles (the seasons' reach). */
const SUCK_REACH = 0.9;

export const IDLE_PROPS: PropsState = {
	infection: 0,
	alarm: false,
	hatch: 'shut',
	console: 'idle',
	shut: () => ({ k: 0, since: -1 }),
	present: () => true,
	show: true,
	breach: -1,
	relay: 'dormant',
	relaySince: -1,
	attract: null
};

interface Port {
	x: number;
	y: number;
	side: Side;
	letter: string;
	/** Its index among the shafts (top and bottom wall), or -1 for a side tunnel. */
	shaft: number;
}

export class B7Props {
	private readonly food: Array<[number, number]> = [];
	private readonly cells: Array<[number, number]> = [];
	private readonly ports: Port[] = [];
	private readonly hatch: { x: number; y: number; side: Side } | null = null;
	private readonly console: { x: number; y: number } | null = null;
	private readonly beacons: Array<[number, number]> = [];
	private readonly bulkheads: ReadonlyArray<{ x: number; y: number }>;
	private readonly relay: { x: number; y: number };
	/** The containment's glass: the lair's exit run (tiles, its left and right edges) and row. */
	private readonly glass: { x0: number; x1: number; y: number } | null = null;

	constructor(
		private readonly scene: Scene,
		rows: Rows
	) {
		const H = rows.length;
		const W = rows[0].length;
		const at = (x: number, y: number) => rows[y]?.[x] ?? 'ES';
		const sideOf = (x: number, y: number): Side | null =>
			y === 1 ? 'top' : y === H - 2 ? 'bottom' : x === 1 ? 'left' : x === W - 2 ? 'right' : null;
		let lx0 = W;
		let ly0 = H;
		let lx1 = -1;
		let ly1 = -1;
		let shafts = 0;
		for (let y = 0; y < H; y++)
			for (let x = 0; x < W; x++) {
				const tk = at(x, y);
				if (tk === 'DT') this.food.push([x, y]);
				else if (tk === 'EU') this.cells.push([x, y]);
				else if (tk === 'EX') this.hatch = { x, y, side: sideOf(x, y) ?? 'top' };
				else if (tk === 'CN') this.console = { x, y };
				else if (/^0[A-Z]$/.test(tk)) {
					const side = sideOf(x, y);
					if (side) {
						const shaft = side === 'top' || side === 'bottom' ? shafts++ : -1;
						this.ports.push({ x, y, side, letter: tk[1], shaft });
					}
				}
				if (LAIR.has(tk)) {
					lx0 = Math.min(lx0, x);
					ly0 = Math.min(ly0, y);
					lx1 = Math.max(lx1, x);
					ly1 = Math.max(ly1, y);
				}
			}
		const layout = stationLayout(rows);
		this.bulkheads = layout.bulkheads;
		this.relay = layout.relay;
		for (let y = 0; y < H && !this.glass; y++) {
			const xs: number[] = [];
			for (let x = 0; x < W; x++) if (at(x, y) === 'LE') xs.push(x);
			if (xs.length) this.glass = { x0: Math.min(...xs), x1: Math.max(...xs) + 1, y };
		}
		if (lx1 >= 0)
			for (const [x, y] of [
				[lx0 - 1, ly0],
				[lx1 + 1, ly0],
				[lx0 - 1, ly1 + 1],
				[lx1 + 1, ly1 + 1]
			])
				if (at(x, y) === 'WL') this.beacons.push([x, y]);
	}

	/** The props' bodies (`body`, under the light) or their glows (`glow`, over it), stage space. */
	draw(c: CanvasRenderingContext2D, pass: Pass, time: number, st: PropsState): void {
		const { TILE: S, tcx, tcy } = this.scene;
		const mode: BeaconMode = st.alarm ? 'red' : st.infection >= 0.35 ? 'amber' : 'off';
		for (const p of this.ports) {
			const sh = p.shaft >= 0 ? st.shut(p.shaft) : { k: 0, since: -1 };
			drawPort(c, tcx(p.x), tcy(p.y), S, time, p.side, p.letter, sh.k, sh.since, pass);
		}
		if (st.show && this.hatch)
			drawHatch(c, tcx(this.hatch.x), tcy(this.hatch.y), S, time, this.hatch.side, st.hatch, pass);
		if (st.show && this.console)
			drawConsole(c, tcx(this.console.x), tcy(this.console.y), S, time, st.console, pass);
		this.beacons.forEach(([x, y], i) =>
			drawBeacon(c, tcx(x), tcy(y), S, time, mode, pass, i * 1.7)
		);
		for (const b of this.bulkheads) drawBulkhead(c, tcx(b.x), tcy(b.y), S, time, st.breach, pass);
		drawRelay(c, tcx(this.relay.x), tcy(this.relay.y), S, time, st.relay, st.relaySince, pass);
		if (this.glass) {
			const { tx } = this.scene;
			const g = this.glass;
			drawContainment(c, tx(g.x0), tx(g.x1), tcy(g.y), S, time, st.breach, pass);
		}
		// the food just ahead of his mouth leans into it and shrinks (the seasons' suck)
		const at = st.attract;
		const ax = at ? this.scene.MAZE_X + at.x * S : 0;
		const ay = at ? this.scene.MAZE_Y + at.y * S : 0;
		const ux = at ? Math.cos(at.angle) : 0;
		const uy = at ? Math.sin(at.angle) : 0;
		for (const [x, y] of this.food) {
			if (!st.present(x, y)) continue;
			let px = tcx(x);
			let py = tcy(y);
			let k = 0;
			if (at) {
				const dx = px - ax;
				const dy = py - ay;
				const ahead = (dx * ux + dy * uy) / S;
				const side = Math.abs(dx * uy - dy * ux) / S;
				if (ahead > -0.2 && ahead < SUCK_REACH && side < 0.45) {
					k = 1 - Math.max(0, ahead) / SUCK_REACH;
					const pull = 0.45 * k * k;
					px -= dx * pull;
					py -= dy * pull;
				}
			}
			if (k > 0) {
				const sc = 1 - 0.35 * k * k;
				c.save();
				c.translate(px, py);
				c.scale(sc, sc);
				drawFood(c, 0, 0, S, time, pass);
				c.restore();
			} else drawFood(c, px, py, S, time, pass);
		}
		this.cells.forEach(([x, y], i) => {
			if (st.present(x, y)) drawCell(c, tcx(x), tcy(y), S, time, pass, i * 2.3);
		});
	}
}
