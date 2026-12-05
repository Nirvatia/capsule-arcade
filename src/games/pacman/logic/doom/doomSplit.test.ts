import { GRID_DOOM } from '../../config/mazes/doom';
import { GridModel } from '../maze/GridModel';
import { GridService } from '../maze/GridService';
import { DronePack } from '../actors/DronePack';
import { seededRandom } from '../../engine/seededRandom';
import {
	INTRO_DURATION,
	RUSH_DAMAGE,
	SPLIT_FORM_STUN,
	SPLIT_GHOST_DAMAGE,
	SPLIT_WINDOW_MUL
} from './DoomBalance';
import { STEP, aimAtBoss, eat, eatGhosts, fight, finishSplit, toSplit } from './doomTestWorld';
import { describe, expect, it } from 'vitest';

describe('Hell split', () => {
	it('lights the energizers only during the split', () => {
		const f = fight();
		expect(f.progress.isCollected(2, 2)).toBe(true);
		toSplit(f);
		expect(f.progress.isCollected(2, 2)).toBe(false);
		finishSplit(f);
		expect(f.progress.isCollected(2, 2)).toBe(true);
	});

	it('in the split he eats as in plain Pac-Man, whatever is in hand', () => {
		const f = fight();
		toSplit(f);
		const left = f.progress.remainingDots;
		eat(f, 5);
		expect(f.progress.remainingDots).toBe(left - 5);
	});

	it('freezes the boss, refills the food and runs plain Pac-Man', () => {
		const f = fight();
		f.run(INTRO_DURATION + 0.1);
		f.doom.debugGiveWeapon('bfg');
		for (let x = 0; x < 6; x += 1) {
			f.progress.collectAt(x + 2, 8);
		}
		const before = f.grid.dotCount - f.progress.remainingDots;
		expect(before).toBeGreaterThan(0);
		const split = toSplit(f);
		expect(f.doom.bossFrozen).toBe(true);
		expect(f.progress.remainingDots).toBe(f.grid.dotCount);
		expect(split.core).toEqual(f.boss.tile);
		const at = { ...f.boss.position };
		f.run(3);
		expect(f.boss.position).toEqual(at);
		expect(split.ghosts.length).toBeGreaterThan(0);
	});

	it('no ghost eaten: the boss forms neither stunned nor hurt', () => {
		const f = fight();
		toSplit(f);
		const hp = f.boss.hp;
		finishSplit(f);
		expect(f.boss.hp).toBe(hp);
		expect(f.boss.isStunned).toBe(false);
	});

	it('some eaten: no stun, SPLIT_GHOST_DAMAGE each', () => {
		const f = fight();
		toSplit(f);
		const hp = f.boss.hp;
		eatGhosts(f, 2);
		finishSplit(f);
		expect(f.boss.hp).toBe(hp - 2 * SPLIT_GHOST_DAMAGE);
		expect(f.boss.isStunned).toBe(false);
	});

	it('all four eaten: it ends at once and the boss forms stunned, unhurt', () => {
		const f = fight();
		toSplit(f);
		const hp = f.boss.hp;
		eatGhosts(f, 4);
		expect(f.doom.split.stage).toBe('merge');
		finishSplit(f);
		expect(f.boss.hp).toBe(hp);
		expect(f.boss.isStunned).toBe(true);
	});

	it('all four eaten: his last weapon comes back to him charged', () => {
		const f = fight();
		f.doom.debugGiveWeapon('plasma');
		toSplit(f);
		eatGhosts(f, 4);
		finishSplit(f);
		expect(f.doom.armed).toBe('plasma');
		expect(f.doom.food).toBe(1);
		expect(f.doom.capacity).toBe(1);
	});

	it('all four eaten: a weapon spent before the split comes back too', () => {
		const f = fight();
		f.doom.debugGiveWeapon('bfg');
		f.doom.debugGiveWeapon('food');
		f.player.setDesiredDirection('UP');
		f.run(0.2);
		expect(f.doom.fire(f.player)).toBe('bfg');
		f.run(1);
		expect(f.doom.armed).toBe('');
		toSplit(f);
		eatGhosts(f, 4);
		finishSplit(f);
		expect(f.doom.armed).toBe('bfg');
		expect(f.doom.bfgReady).toBe(true);
	});

	it('all four eaten with nothing ever held: the berserk, charged', () => {
		const f = fight();
		toSplit(f);
		eatGhosts(f, 4);
		finishSplit(f);
		expect(f.doom.armed).toBe('berserk');
		expect(f.doom.food).toBe(1);
	});

	it('fewer eaten: nothing is given', () => {
		const f = fight();
		toSplit(f);
		eatGhosts(f, 3);
		finishSplit(f);
		expect(f.doom.armed).toBe('');
	});

	it('reports each ghost eaten and his forming for their effects; the stun timer runs down', () => {
		const f = fight();
		toSplit(f);
		f.doom.consumeFx();
		eatGhosts(f, 4);
		finishSplit(f);
		const kinds = f.doom.consumeFx().map((e) => `${e.kind}:${e.detail ?? ''}`);
		expect(kinds.filter((k) => k.startsWith('ghost-eaten'))).toEqual([
			'ghost-eaten:200',
			'ghost-eaten:400',
			'ghost-eaten:800',
			'ghost-eaten:1600'
		]);
		expect(kinds).toContain('split-form:');
		const left = f.boss.stunLeft;
		expect(left).toBeGreaterThan(0.9);
		f.run(1);
		expect(f.boss.stunLeft).toBeLessThan(left);
	});

	it('all four eaten: the rush hits SPLIT_WINDOW_MUL times harder until the stun wears off', () => {
		const f = fight();
		toSplit(f);
		eatGhosts(f, 4);
		finishSplit(f);
		expect(f.doom.splitWindow).toBe(true);
		aimAtBoss(f);
		f.doom.debugGiveWeapon('berserk');
		f.doom.debugGiveWeapon('food');
		f.run(0.05);
		const hp = f.boss.hp;
		expect(f.doom.fire(f.player)).toBe('rush');
		f.run(0.6);
		expect(f.boss.hp).toBe(hp - RUSH_DAMAGE * SPLIT_WINDOW_MUL);
		f.run(SPLIT_FORM_STUN);
		expect(f.boss.isStunned).toBe(false);
		expect(f.doom.splitWindow).toBe(false);
	});

	it('the weapons are off while it runs', () => {
		const f = fight();
		f.doom.debugGiveWeapon('berserk');
		toSplit(f);
		expect(f.doom.fire(f.player)).toBeNull();
		expect(f.doom.armed).toBe('berserk');
	});
});

describe("the split's ghosts", () => {
	it('a frightened one turns at random at a junction, not always away from the hero', () => {
		const grid = new GridService(new GridModel(GRID_DOOM));
		const junction = { x: 5, y: 6 };
		const hero = { x: 5, y: 10 };
		const world = { hero, ahead2: hero, ahead4: hero, speedMul: 1, shut: () => false };
		const ways = new Set<string>();

		for (let seed = 1; seed <= 24; seed += 1) {
			const pack = new DronePack(grid, [junction], seededRandom(seed), 1);
			pack.classic = true;
			pack.hack(1);
			pack.update(STEP, world);
			const ghost = pack.list[0];
			ways.add(ghost.dx + ',' + ghost.dy);
		}
		expect(ways.size).toBeGreaterThan(1);
	});

	it('the shy one chases a nearby hero in classic mode', () => {
		const grid = new GridService(new GridModel(GRID_DOOM));
		const home = { x: 2, y: 6 };
		const hero = { x: 8, y: 6 };
		const world = { hero, ahead2: hero, ahead4: hero, speedMul: 1, shut: () => false };

		const nextTile = (classic: boolean) => {
			const pack = new DronePack(grid, [home], seededRandom(5), 4, 0);
			pack.classic = classic;
			for (let i = 0; i < 4; i += 1) pack.callExtra();
			pack.update(STEP, world);
			pack.update(STEP, world);
			const shy = pack.list[3];
			return { x: shy.tx, y: shy.ty };
		};
		expect(nextTile(true)).toEqual({ x: 3, y: 6 });
		expect(nextTile(false)).not.toEqual(nextTile(true));
	});
});
