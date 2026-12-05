import { DOOM_PICKUP_TILES, GRID_DOOM } from '../../config/mazes/doom';
import type { PacmanEventMap } from '../../core/Events';
import { EventBus } from '../../engine/EventBus';
import { PlayerService } from '../actors/PlayerService';
import { LevelProgress } from '../level/LevelProgress';
import { ScoreModel } from '../level/ScoreModel';
import { GridModel } from '../maze/GridModel';
import { GridService } from '../maze/GridService';
import { MEDKIT_WAIT_MAX, PLAYER_MAX_HP, WEAPON_WAIT_MAX } from './DoomBalance';
import { DoomPickupService } from './DoomPickupService';
import type { DoomPickupNeeds } from './DoomPickupService';
import { STEP, fight, makeWorld, pathTo, walk } from './doomTestWorld';
import { describe, expect, it } from 'vitest';

describe('doom pickups', () => {
	it('keeps the dot under a weapon available to charge it', () => {
		const { doom, progress, player } = fight();
		const pickup = doom.pickupList.find((item) => item.visible);
		expect.assert(pickup);
		const { x, y } = pickup.tile;
		player.placeAt(pickup.tile);

		progress.collectAt(x, y);
		expect(progress.isCollected(x, y)).toBe(false);
		doom.update(STEP, player);
		expect(doom.armed).not.toBe('');
		expect(pickup.visible).toBe(false);
		expect(progress.isCollected(x, y)).toBe(false);

		progress.collectAt(x, y);
		doom.update(STEP, player);
		expect(progress.isCollected(x, y)).toBe(true);
		expect(doom.food).toBeGreaterThan(0);
	});

	it('every pickup spot can be collected from every side', () => {
		const { grid } = makeWorld();
		const needs = { hp: 2, held: null, handFree: true, phase: 1 };
		for (const corner of DOOM_PICKUP_TILES) {
			const sides = grid
				.walkableNeighbors(corner.x, corner.y)
				.filter((n) => grid.isPlayerWalkable(n.x, n.y));
			expect(sides.length).toBeGreaterThan(0);
			for (const side of sides) {
				const world = makeWorld();
				const pickups = new DoomPickupService(DOOM_PICKUP_TILES, needs);
				const pickup = pickups.list.find((p) => p.tile.x === corner.x && p.tile.y === corner.y)!;
				pickups.list.forEach((p) => p.reset());
				pickup.spawn('medkit');
				const route = [
					...pathTo(world.grid, world.player.tile, side, corner),
					...pathTo(world.grid, side, corner)
				];
				let collected = false;
				walk(world.player, route, () => {
					pickups.update(STEP, world.player, needs);
					collected = collected || !pickup.visible;
				});
				expect(collected, `corner ${corner.x},${corner.y} from ${side.x},${side.y}`).toBe(true);
			}
		}
	});
});

describe('the pickups', () => {
	const full = { hp: PLAYER_MAX_HP, held: null, handFree: true, phase: 1 } as const;
	const still = new PlayerService(
		new GridService(new GridModel(GRID_DOOM)),
		new LevelProgress(
			new GridService(new GridModel(GRID_DOOM)),
			new ScoreModel(),
			new EventBus<PacmanEventMap>()
		),
		new EventBus<PacmanEventMap>()
	);
	const lying = (pickups: DoomPickupService) =>
		pickups.list.map((p) => p.kind).filter((k) => k !== null);
	const wait = (pickups: DoomPickupService, seconds: number, needs: DoomPickupNeeds) => {
		for (let t = 0; t < seconds; t += STEP) {
			pickups.update(STEP, still, needs);
		}
	};

	it('a new weapon replaces the one in hand; the same one is not taken', () => {
		const pickups = new DoomPickupService(DOOM_PICKUP_TILES, { ...full, held: 'plasma' });
		expect(pickups.isCollectible('berserk', { ...full, held: 'plasma' })).toBe(true);
		expect(pickups.isCollectible('plasma', { ...full, held: 'plasma' })).toBe(false);
		expect(pickups.isCollectible('bfg', { ...full, held: 'plasma', handFree: false })).toBe(false);
	});

	it('bring the medkit only to a hurt hero, after its wait', () => {
		const pickups = new DoomPickupService(DOOM_PICKUP_TILES, full);
		wait(pickups, MEDKIT_WAIT_MAX + 1, { ...full, held: 'berserk' });
		expect(lying(pickups)).not.toContain('medkit');
		wait(pickups, MEDKIT_WAIT_MAX + 1, { ...full, hp: 1, held: 'berserk' });
		expect(lying(pickups)).toContain('medkit');
		expect(pickups.isCollectible('medkit', full)).toBe(false);
	});

	it('one weapon at a time: none comes while one is held or lies', () => {
		const pickups = new DoomPickupService(DOOM_PICKUP_TILES, full);
		expect(lying(pickups)).toHaveLength(1);
		wait(pickups, 30, full);
		expect(lying(pickups)).toHaveLength(1);
		pickups.list.forEach((p) => p.reset());
		wait(pickups, 30, { ...full, held: 'bfg' });
		expect(lying(pickups)).toHaveLength(0);
		wait(pickups, WEAPON_WAIT_MAX + 0.1, full);
		expect(lying(pickups)).toHaveLength(1);
	});

	it('the heavy gun is rare in the first phase and the likeliest in the last', () => {
		let i = 0;
		const sweep = () => ((i += 1) % 1000) / 1000;
		const pickups = new DoomPickupService(DOOM_PICKUP_TILES, { ...full, held: 'bfg' }, sweep);
		const count = (phase: number) => {
			const n = { berserk: 0, plasma: 0, bfg: 0, medkit: 0 };
			for (let k = 0; k < 1000; k += 1) {
				n[pickups.drawWeapon(phase)] += 1;
			}
			return n;
		};
		const first = count(1);
		const last = count(3);
		expect(first.bfg).toBeLessThan(first.plasma);
		expect(first.plasma).toBeLessThan(first.berserk);
		expect(last.bfg).toBeGreaterThan(last.plasma);
		expect(last.bfg).toBeGreaterThan(last.berserk);
	});
});
