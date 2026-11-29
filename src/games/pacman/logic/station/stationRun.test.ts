import { describe, expect, it } from 'vitest';
import { EventBus } from '../../engine/EventBus';
import type { PacmanEventMap } from '../../core/Events';
import { buildLevelSession } from '../level/LevelSession';
import { stationSeason } from '../level/SeasonCatalog';
import { RUN_TUNE } from './StationRun';
import { stationLayout } from './stationLayout';
import { GRID_STATION } from '../../config/mazes';

function level() {
	const session = buildLevelSession({
		events: new EventBus<PacmanEventMap>(),
		level: 5,
		profile: 'pacman',
		season: stationSeason(),
		hell: false,
		station: true,
		secret: false,
		godMode: false
	});
	const run = session.stationRun;
	if (!run) throw new Error('the station level has no station run');
	return { session, run };
}

/** A hunter on the hero's tile. */
function touch(s: ReturnType<typeof level>): void {
	const g = s.session.ghosts.list[0];
	g.setState('active');
	s.session.ghosts.thawAll();
	g.teleportTo({
		x: Math.floor(s.session.player.position.x),
		y: Math.floor(s.session.player.position.y)
	});
}

describe('the station level', () => {
	it('plays by the squad and the escape', () => {
		const { session } = level();
		expect(session.stationRun).not.toBeNull();
	});

	it('takes one HP a touch, no restart: he stays put, safe a moment; at none the level is taken', () => {
		const s = level();
		const { player } = s.session;
		player.placeAt({ x: 4, y: 24 });
		for (let hp = RUN_TUNE.hp - 1; hp >= 0; hp -= 1) {
			const at = { ...player.position };
			touch(s);
			s.run.update(1 / 60, false);
			expect(s.run.hp).toBe(hp);
			expect(s.run.safe).toBeGreaterThan(0);
			// no restart: he is where he was hit
			expect(Math.hypot(player.position.x - at.x, player.position.y - at.y)).toBeLessThan(0.5);
			if (hp === 0) break;
			// still safe: another touch costs nothing
			touch(s);
			s.run.update(1 / 60, false);
			expect(s.run.hp).toBe(hp);
			for (let t = 0; t <= RUN_TUNE.safe; t += 1 / 60) {
				s.session.ghosts.list.forEach((g) => s.session.ghosts.freeze(g.kind, 1));
				s.run.update(1 / 60, false);
			}
		}
		expect(s.run.end).toBe('taken');
	});

	it('reads its console, exit and breakout doors from the matrix; none come out by the exit', () => {
		const layout = stationLayout(GRID_STATION);
		expect(layout.console).toEqual({ x: 12, y: 22 });
		expect(layout.hatch).toEqual({ x: 4, y: 1 });
		// the containment's door first, then the vents' and the side tunnels' mouths
		expect(layout.doors[0]).toEqual({ x: 12, y: 10 });
		expect(layout.doors).toEqual(
			expect.arrayContaining([
				{ x: 8, y: 2 },
				{ x: 16, y: 24 },
				{ x: 2, y: 11 },
				{ x: 22, y: 18 }
			])
		);
		for (const d of layout.doors)
			expect(Math.abs(d.x - layout.hatch.x) + Math.abs(d.y - layout.hatch.y)).toBeGreaterThan(1);
		// the shafts run top to bottom; the escape's breakouts leave their mouths out
		expect(layout.shafts).toEqual(
			expect.arrayContaining([
				{ x: 8, y: 1 },
				{ x: 16, y: 1 },
				{ x: 8, y: 25 },
				{ x: 16, y: 25 }
			])
		);
		expect(layout.rushDoors).toEqual([
			{ x: 12, y: 10 },
			{ x: 2, y: 11 },
			{ x: 22, y: 11 },
			{ x: 2, y: 18 },
			{ x: 22, y: 18 }
		]);
	});

	it('keeps the shafts shut in act I, opens them at the breach, slams them one by one at the alarm', () => {
		const s = level();
		const { progress, season, grid, player } = s.session;
		const shaft = s.run.layout.shafts[0];
		// act I: they lead into the shut top deck
		expect(s.run.act).toBe(1);
		expect(grid.isPlayerWalkable(shaft.x, shaft.y)).toBe(false);
		expect(grid.teleportDestination(shaft.x, shaft.y)).toBeUndefined();
		const rows = season.grid;
		for (let y = 0; y < rows.length; y += 1)
			for (let x = 0; x < rows[y].length; x += 1) if (rows[y][x] === 'DT') progress.collectAt(x, y);
		s.run.update(1 / 60, false);
		expect(s.run.act).toBe(2);
		expect(grid.isPlayerWalkable(shaft.x, shaft.y)).toBe(true);
		expect(grid.teleportDestination(shaft.x, shaft.y)).toBeDefined();
		player.placeAt(s.run.layout.relay);
		s.run.update(1 / 60, false);
		expect(s.run.escape.state).toBe('armed');
		// they slam one by one: none yet, then all within a couple of seconds
		expect(s.run.shaftShut(0).k).toBe(0);
		for (let t = 0; t < 2.5; t += 1 / 60) {
			s.session.ghosts.list.forEach((g) => s.session.ghosts.freeze(g.kind, 1));
			s.run.update(1 / 60, false);
		}
		for (const p of s.run.layout.shafts) {
			expect(grid.isPlayerWalkable(p.x, p.y)).toBe(false);
			expect(grid.isGhostWalkable(p.x, p.y, false)).toBe(false);
			expect(grid.isTeleport(p.x, p.y)).toBe(false);
			expect(grid.teleportDestination(p.x, p.y)).toBeUndefined();
		}
		// the side tunnels stay open
		expect(grid.teleportDestination(1, 11)).toEqual({ x: 23, y: 11 });
	});

	it('keeps the exit shut until the escape, then opens it to the hero alone; the cells go out', () => {
		const s = level();
		const { progress, player, season, grid } = s.session;
		const { hatch } = s.run.layout;
		expect(grid.isPlayerWalkable(hatch.x, hatch.y)).toBe(false);
		expect(grid.isTeleport(hatch.x, hatch.y)).toBe(false);
		const rows = season.grid;
		for (let y = 0; y < rows.length; y += 1)
			for (let x = 0; x < rows[y].length; x += 1) if (rows[y][x] === 'DT') progress.collectAt(x, y);
		s.run.update(1 / 60, false);
		// the breach came with the food; the relay brings act III, and the hatch may arm
		player.placeAt(s.run.layout.relay);
		s.run.update(1 / 60, false);
		expect(s.run.act).toBe(3);
		const cells = (): number =>
			rows.flatMap((row, y) => row.filter((t, x) => t === 'EU' && !progress.isCollected(x, y)))
				.length;
		expect(cells()).toBeGreaterThan(0);
		player.placeAt(s.run.layout.console);
		for (let t = 0; t < 1; t += 1 / 60) {
			s.session.ghosts.list.forEach((g) => s.session.ghosts.freeze(g.kind, 1));
			s.run.update(1 / 60, false);
		}
		expect(s.run.escape.state).toBe('running');
		expect(grid.isPlayerWalkable(hatch.x, hatch.y)).toBe(true);
		expect(grid.isGhostWalkable(hatch.x, hatch.y, false)).toBe(false);
		expect(cells()).toBe(0);
		expect(s.run.escape.route.at(-1)).toEqual(hatch);
	});

	it('is won through the hatch in the escape', () => {
		const s = level();
		const { progress, player, season } = s.session;
		const rows = season.grid;
		for (let y = 0; y < rows.length; y += 1)
			for (let x = 0; x < rows[y].length; x += 1) if (rows[y][x] === 'DT') progress.collectAt(x, y);
		s.run.update(1 / 60, false);
		// the breach came with the food; the relay brings act III, and the hatch may arm
		player.placeAt(s.run.layout.relay);
		s.run.update(1 / 60, false);
		expect(s.run.act).toBe(3);
		expect(s.run.escape.charge).toBe(1);
		player.placeAt(s.run.layout.console);
		for (let t = 0; t < 1; t += 1 / 60) {
			s.session.ghosts.list.forEach((g) => s.session.ghosts.freeze(g.kind, 1));
			s.run.update(1 / 60, false);
		}
		expect(s.run.escape.state).toBe('running');
		player.placeAt(s.run.layout.hatch);
		s.run.update(1 / 60, false);
		expect(s.run.end).toBe('out');
	});
});

describe('the vibration in the escape', () => {
	/** The run in the escape, the hero at the console, the squad let out; `leave` food not eaten. */
	function escaping(leave = 0) {
		const s = level();
		const { progress, player, season } = s.session;
		const rows = season.grid;
		for (let t = 0; t < 12; t += 1 / 60) s.session.ghosts.update(1 / 60);
		const food: Array<[number, number]> = [];
		for (let y = 0; y < rows.length; y += 1)
			for (let x = 0; x < rows[y].length; x += 1) if (rows[y][x] === 'DT') food.push([x, y]);
		for (const [x, y] of food.slice(0, food.length - leave)) progress.collectAt(x, y);
		s.run.update(1 / 60, false);
		player.placeAt(s.run.layout.relay);
		s.run.update(1 / 60, false);
		player.placeAt(s.run.layout.console);
		for (let t = 0; t < 8 && s.run.escape.state !== 'running'; t += 1 / 60)
			s.run.update(1 / 60, false);
		for (let t = 0; t < 3; t += 1 / 60) {
			player.placeAt(s.run.layout.console);
			s.run.update(1 / 60, false);
		}
		expect(s.run.escape.state).toBe('running');
		return s;
	}

	it('runs along the corridors from him and stuns whom it reaches, shorter the farther', () => {
		const s = escaping();
		const { player, ghosts } = s.session;
		player.placeAt(s.run.layout.console);
		const hero = { x: Math.floor(player.position.x), y: Math.floor(player.position.y) };
		// one of the squad a few steps down a corridor, one far off; a breakout at his side
		const near = ghosts.list[0];
		const far = ghosts.list[1];
		const W = s.session.season.grid[0].length;
		expect(s.run.sendWave()).toBe(true);
		const field = s.run.wave!.field;
		const at = (d: number) => {
			for (let i = 0; i < field.length; i++)
				if (field[i] === d) return { x: i % W, y: Math.floor(i / W) };
			throw new Error(`no tile ${d} steps away`);
		};
		ghosts.thawAll();
		near.setState('enraged');
		far.setState('enraged');
		near.teleportTo(at(3));
		far.teleportTo(at(24));
		const runner = { id: 77, x: hero.x, y: hero.y, nx: hero.x, ny: hero.y, t: 0, stun: 0 };
		s.run.rush.runners.push(runner);
		expect(s.run.waves).toBe(RUN_TUNE.waves - 1);
		// one at a time
		expect(s.run.sendWave()).toBe(false);
		s.run.update(1 / 60, false);
		expect(runner.stun).toBeGreaterThan(RUN_TUNE.waveStun * 0.9);
		for (let t = 0; t < 2.2; t += 1 / 60) {
			player.placeAt(s.run.layout.console);
			near.teleportTo(at(3));
			far.teleportTo(at(24));
			s.run.update(1 / 60, false);
			if (s.run.dazed.has(near.kind) && s.run.dazed.has(far.kind)) break;
		}
		expect(s.run.dazed.get(near.kind)).toBeGreaterThan(s.run.dazed.get(far.kind)!);
		expect(ghosts.frozenFor(near.kind)).toBeGreaterThan(0);
		expect(ghosts.frozenFor(far.kind)).toBeGreaterThan(0);
		// it dies out at its reach
		for (let t = 0; t < 3; t += 1 / 60) s.run.update(1 / 60, false);
		expect(s.run.wave).toBeNull();
	});

	it('gives two waves an escape and one more for every few food eaten in it', () => {
		const s = escaping(RUN_TUNE.waveFood + 2);
		expect(s.run.waves).toBe(RUN_TUNE.waves);
		// the food left: eat waveFood of it
		const { progress, season } = s.session;
		const rows = season.grid;
		let eaten = 0;
		for (let y = 0; y < rows.length && eaten < RUN_TUNE.waveFood; y += 1)
			for (let x = 0; x < rows[y].length && eaten < RUN_TUNE.waveFood; x += 1)
				if (rows[y][x] === 'DT' && !progress.isCollected(x, y)) {
					progress.collectAt(x, y);
					eaten += 1;
				}
		expect(eaten).toBe(RUN_TUNE.waveFood);
		s.run.update(1 / 60, false);
		expect(s.run.waves).toBe(RUN_TUNE.waves + 1);
	});
});

describe('the acts', () => {
	/** Eats `share` of the food (the dots, in reading order). */
	function eat(s: ReturnType<typeof level>, share: number): void {
		const { progress, season } = s.session;
		const rows = season.grid;
		const food: Array<[number, number]> = [];
		for (let y = 0; y < rows.length; y += 1)
			for (let x = 0; x < rows[y].length; x += 1) if (rows[y][x] === 'DT') food.push([x, y]);
		// from the bottom up: the top deck's food is out of reach in act I
		food.reverse();
		for (const [x, y] of food.slice(0, Math.ceil(food.length * share))) progress.collectAt(x, y);
	}

	it('places the top deck bulkheads at the row-7 junctions and the relay at its far end', () => {
		const layout = stationLayout(GRID_STATION);
		expect(layout.bulkheads).toEqual([
			{ x: 2, y: 6 },
			{ x: 8, y: 6 },
			{ x: 16, y: 6 },
			{ x: 22, y: 6 }
		]);
		expect(layout.relay.y).toBeGreaterThanOrEqual(2);
		expect(layout.relay.y).toBeLessThan(6);
		// far from the hatch, on the other side
		expect(layout.relay.x).toBeGreaterThan(18);
	});

	it('act I: the top deck shut, one loose, the rest held, only the vent, the infection low', () => {
		const s = level();
		const { grid, ghosts } = s.session;
		expect(s.run.act).toBe(1);
		for (const b of s.run.layout.bulkheads) {
			expect(grid.isPlayerWalkable(b.x, b.y)).toBe(false);
			expect(grid.isGhostWalkable(b.x, b.y, false)).toBe(false);
		}
		for (let t = 0; t < 30; t += 1 / 60) s.run.update(1 / 60, false);
		const out = ghosts.list.filter((g) => g.state !== 'lair');
		expect(out.length).toBe(1);
		expect(s.run.squad.allowed).toEqual(new Set(['vent']));
		expect(s.run.infection).toBeLessThanOrEqual(RUN_TUNE.act1Cap + 1e-9);
		expect(s.run.goal()).toBeNull();
	});

	it('the breach: at a share of the food the bulkheads open and the squad comes out', () => {
		const s = level();
		const { grid, ghosts } = s.session;
		eat(s, RUN_TUNE.breachFood - 0.05);
		s.run.update(1 / 60, false);
		expect(s.run.act).toBe(1);
		eat(s, RUN_TUNE.breachFood + 0.01);
		s.run.update(1 / 60, false);
		expect(s.run.act).toBe(2);
		for (const b of s.run.layout.bulkheads) expect(grid.isPlayerWalkable(b.x, b.y)).toBe(true);
		for (let t = 0; t < 6; t += 1 / 60) s.run.update(1 / 60, false);
		expect(ghosts.list.filter((g) => g.state === 'lair').length).toBe(0);
		expect(s.run.infection).toBeGreaterThanOrEqual(RUN_TUNE.act2Floor - 1e-9);
		expect(s.run.goal()).toBe('relay');
	});

	it('the breach comes with the time too', () => {
		const s = level();
		for (let t = 0; t < RUN_TUNE.breachTime + 1 && s.run.act === 1; t += 1 / 30) {
			s.session.ghosts.list.forEach((g) => s.session.ghosts.freeze(g.kind, 1));
			s.run.update(1 / 30, false);
		}
		expect(s.run.act).toBe(2);
	});

	it('the hatch arms only once the relay is on (act III)', () => {
		const s = level();
		const { player } = s.session;
		eat(s, 1);
		s.run.update(1 / 60, false);
		expect(s.run.act).toBe(2);
		for (let t = 0; t < 1; t += 1 / 60) s.run.update(1 / 60, false);
		expect(s.run.escape.state).toBe('charging');
		player.placeAt(s.run.layout.relay);
		s.run.update(1 / 60, false);
		expect(s.run.act).toBe(3);
		expect(s.run.squad.allowed).toBeNull();
		expect(s.run.escape.state).toBe('armed');
		expect(s.run.goal()).toBe('console');
		// the infection climbs to act III's floor over a few seconds
		for (let t = 0; t < 3; t += 1 / 60) {
			s.session.ghosts.list.forEach((g) => s.session.ghosts.freeze(g.kind, 1));
			s.run.update(1 / 60, false);
		}
		expect(s.run.infection).toBeGreaterThanOrEqual(RUN_TUNE.act3Floor - 1e-9);
	});
});
