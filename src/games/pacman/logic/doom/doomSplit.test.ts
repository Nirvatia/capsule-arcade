import { GRID_DOOM } from '../../config/mazes/doom';
import type { PlayerDirection } from '../actors/PlayerModel';
import { GridModel } from '../maze/GridModel';
import { GridService } from '../maze/GridService';
import { DronePack } from '../net/DronePack';
import { zoneRng } from '../zone/zoneRng';
import {
	BOSS_HP,
	INTRO_DURATION,
	PHASE_THRESHOLDS,
	RUSH_DAMAGE,
	SPLIT_FORM_STUN,
	SPLIT_GHOST_DAMAGE,
	SPLIT_WINDOW_MUL
} from './DoomBalance';
import { STEP, eat, fight, finishSplit, toSplit } from './doomTestWorld';
import type { Fight } from './doomTestWorld';
import { describe, expect, it } from 'vitest';

/** Frightens the four and eats `count` of them, each led apart to a corner first. */
function eatGhosts(f: Fight, count: number): void {
	const pack = (f.doom.split as unknown as { pack: DronePack }).pack;
	f.run(2);
	pack.hack(30);
	f.tick();
	const corners = [
		{ x: 2, y: 5 },
		{ x: 22, y: 5 },
		{ x: 2, y: 21 },
		{ x: 22, y: 21 }
	];
	for (let i = 0; i < count; i += 1) {
		const d = pack.list[i];
		expect(d.state).toBe('fright');
		const at = corners[i];
		Object.assign(d, {
			fx: at.x,
			fy: at.y,
			tx: at.x,
			ty: at.y,
			p: 0,
			x: at.x + 0.5,
			y: at.y + 0.5
		});
		f.player.placeAt(at);
		f.doom.update(STEP, f.player);
	}
	expect(f.doom.split.eaten).toBe(count);
}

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
		f.boss.takeDamage(BOSS_HP - PHASE_THRESHOLDS[0]);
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

	it('all four eaten: in his stun the rush and the Sting hit SPLIT_WINDOW_MUL times harder', () => {
		const f = fight();
		toSplit(f);
		eatGhosts(f, 4);
		finishSplit(f);
		expect(f.doom.splitWindow).toBe(true);
		const b = f.boss.tile;
		const ways: Array<[PlayerDirection, number, number]> = [
			['RIGHT', -1, 0],
			['LEFT', 1, 0],
			['DOWN', 0, -1],
			['UP', 0, 1]
		];
		const way = ways.find(([, dx, dy]) =>
			[1, 2, 3].every((k) => f.grid.isPlayerWalkable(b.x + dx * k, b.y + dy * k))
		);
		expect(way).toBeDefined();
		const [dir, dx, dy] = way!;
		f.player.placeAt({ x: b.x + dx * 3, y: b.y + dy * 3 });
		f.player.setDesiredDirection(dir);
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
		const f = fight();
		const pack = (f.doom.split as unknown as { pack: DronePack }).pack;
		pack.update(STEP, {
			hero: { x: 12, y: 21 },
			ahead2: { x: 12, y: 21 },
			ahead4: { x: 12, y: 21 },
			speedMul: 1,
			shut: () => false
		});
		pack.hack(30);
		const d = pack.list[0];
		const aim = (pack as unknown as { aim: (d: unknown, w: unknown) => void }).aim.bind(pack);
		const ways = new Set<string>();
		for (let k = 0; k < 24; k += 1) {
			Object.assign(d, { state: 'fright', fx: 5, fy: 5, dx: 0, dy: 0 });
			aim(d, { shut: () => false });
			ways.add(`${d.dx},${d.dy}`);
		}
		expect(ways.size).toBeGreaterThan(1);
	});

	it('the shy one does not retreat to its corner near the hero', () => {
		const pack = new DronePack(
			new GridService(new GridModel(GRID_DOOM)),
			[{ x: 2, y: 2 }],
			zoneRng(5),
			4
		);
		pack.classic = true;
		const mapFor = (pack as unknown as { mapFor: (d: unknown, h: unknown) => unknown }).mapFor.bind(
			pack
		);
		const shy = pack.list[3];
		const heroMap = (pack as unknown as { heroMap: unknown }).heroMap;
		expect(mapFor(shy, { x: 5, y: 5 })).toBe(heroMap);
	});
});
