import type { PlayerDirection } from '../actors/PlayerModel';
import { ScoreModel } from '../level/ScoreModel';
import { DoomAbilityService } from './DoomAbilityService';
import {
	BERSERK_HASTE,
	BERSERK_SPEED_MUL,
	BFG_ORB_DAMAGE,
	BFG_ORB_GLANCE_DAMAGE,
	BOSS_HP,
	FOOD_PER_SEGMENT,
	INTRO_DURATION,
	MAW_COST,
	RUSH_COOLDOWN,
	RUSH_COST,
	RUSH_COUNTER_MUL,
	RUSH_DAMAGE,
	SPLIT_WINDOW_MUL,
	STING_DAMAGE
} from './DoomBalance';
import { STEP, eat, fight, makeWorld } from './doomTestWorld';
import type { Fight } from './doomTestWorld';
import { describe, expect, it } from 'vitest';

describe('Hell weapon charge and damage', () => {
	it('a BFG orb fired along the boss row hits the boss', () => {
		const { grid, player, boss, progress, events } = makeWorld();
		const ability = new DoomAbilityService(grid, boss, progress, new ScoreModel(), events);
		// same tile-center convention as the player, whose position is where shots start
		expect(boss.position).toEqual({ x: boss.tile.x + 0.5, y: boss.tile.y + 0.5 });
		expect(player.position).toEqual({ x: player.tile.x + 0.5, y: player.tile.y + 0.5 });
		for (let t = 0; t < INTRO_DURATION + 0.1; t += STEP) {
			boss.update(STEP, player);
		}
		const at = boss.position;
		const shots = (ability as unknown as { weapons: { shots: Array<unknown> } }).weapons.shots;
		// fired along the boss row from two cells to the left (positions are tile-center based)
		shots.push({ x: at.x - 2, y: at.y, vx: 14, vy: 0, life: 2 });
		for (let i = 0; i < 20; i += 1) {
			ability.update(STEP, player);
		}
		// the orb itself must connect (tracers alone would only deal BFG_TRACER_DAMAGE)
		// he was not stunned: the orb glances (the full hit is for a stunned boss)
		expect(boss.hp).toBe(BOSS_HP - BFG_ORB_GLANCE_DAMAGE);
	});

	it('stunning weapons can finish the boss and do not skip phase transitions', () => {
		const { player, boss } = makeWorld();
		for (let t = 0; t < INTRO_DURATION + 0.1; t += STEP) {
			boss.update(STEP, player);
		}
		const states: string[] = [];
		for (let i = 0; i < 20 && !boss.defeated; i += 1) {
			// a BFG orb hit: damage first, then stun, exactly like DoomAbilityService
			const phase = boss.phase;
			boss.takeDamage(BFG_ORB_DAMAGE);
			boss.applyStun(0.5);
			if (boss.phase !== phase) {
				states.push(boss.state);
			}
			for (let t = 0; t < 4; t += STEP) {
				boss.update(STEP, player);
				boss.consumeBossContactHit();
				boss.consumeMinionContactHit();
				boss.consumeHazardHit();
			}
		}
		expect(boss.defeated).toBe(true);
		expect(states).toEqual(['TRANSITION', 'TRANSITION']);
	});

	it('the Maw fires only on a full meter and empties it', () => {
		const f = fight();
		f.doom.debugGiveWeapon('bfg');
		f.player.setDesiredDirection('UP');
		f.run(0.2);
		eat(f, MAW_COST - 1 - Math.round(f.doom.food * MAW_COST));
		expect(f.doom.bfgReady).toBe(false);
		expect(f.doom.fire(f.player)).toBeNull();
		eat(f, 1);
		expect(f.doom.food).toBe(1);
		expect(f.doom.fire(f.player)).toBe('bfg');
		f.run(1);
		expect(f.doom.food).toBe(0);
		// one shot spends the Maw: it leaves the hand
		expect(f.doom.armed).toBe('');
	});

	it('he does not eat into a full meter, nor empty-handed: the food waits on the map', () => {
		const f = fight();
		f.run(INTRO_DURATION + 0.1);
		const left = f.progress.remainingDots;
		eat(f, 5);
		expect(f.progress.remainingDots).toBe(left);
		f.doom.debugGiveWeapon('plasma');
		eat(f, MAW_COST + 5);
		expect(f.progress.remainingDots).toBe(left - MAW_COST);
		expect(f.doom.food).toBe(1);
	});
});

describe('the hand', () => {
	/** The hero three tiles left of the boss on one row, facing him; the boss held still. */
	function lineUp(f: Fight, dir: PlayerDirection = 'RIGHT'): void {
		// wait for the boss to stand with three of the hero's tiles free on his left
		const freeLeft = (): boolean => {
			const b = f.boss.tile;
			return [1, 2, 3].every((k) => f.grid.isPlayerWalkable(b.x - k, b.y));
		};
		f.run(INTRO_DURATION + 0.1);
		for (let i = 0; i < 60 * 20 && !(freeLeft() && !f.boss.isMoving); i += 1) {
			f.tick();
		}
		expect(freeLeft()).toBe(true);
		f.boss.applyStun(10);
		const b = f.boss.tile;
		f.player.placeAt({ x: b.x - 3, y: b.y });
		f.player.setDesiredDirection(dir);
		f.run(0.05);
	}

	it('the berserk will not rush without a charged segment', () => {
		const f = fight();
		lineUp(f);
		f.doom.debugGiveWeapon('berserk');
		f.tick();
		eat(f, RUSH_COST - 1);
		const hp = f.boss.hp;
		expect(f.doom.fire(f.player)).toBeNull();
		f.run(0.6);
		expect(f.boss.hp).toBe(hp);
		eat(f, 1);
		expect(f.doom.fire(f.player)).toBe('rush');
	});

	it('a rush burns out its segment for good: three rushes spend the berserk', () => {
		const f = fight();
		lineUp(f);
		f.doom.debugGiveWeapon('berserk');
		f.doom.debugGiveWeapon('food');
		f.tick();
		const hp = f.boss.hp;
		expect(f.doom.counterWindow).toBe(false);
		expect(f.doom.fire(f.player)).toBe('rush');
		f.run(0.6);
		expect(f.boss.hp).toBe(hp - RUSH_DAMAGE);
		expect(f.doom.fire(f.player)).toBeNull();
		f.run(RUSH_COOLDOWN);
		// the burnt segment does not come back: food tops up only the two left
		f.doom.debugGiveWeapon('food');
		expect(f.doom.capacity * MAW_COST).toBeCloseTo(RUSH_COST * 2);
		expect(f.doom.food).toBeCloseTo(f.doom.capacity);
		expect(f.doom.fire(f.player)).toBe('rush');
		f.run(RUSH_COOLDOWN + 0.1);
		expect(f.doom.fire(f.player)).toBe('rush');
		expect(f.doom.armed).toBe('');
	});

	it('the berserk is faster only for BERSERK_HASTE s after it is taken', () => {
		const f = fight();
		f.run(INTRO_DURATION + 0.1);
		const speed = () => (f.player as unknown as { speedModifierValue: number }).speedModifierValue;
		const base = speed();
		f.doom.debugGiveWeapon('berserk');
		f.tick();
		expect(speed()).toBeCloseTo(base * BERSERK_SPEED_MUL);
		f.run(BERSERK_HASTE + 0.1);
		expect(f.doom.armed).toBe('berserk');
		expect(speed()).toBeCloseTo(base);
	});

	it("a rush in the boss's live attack is a counter: more damage, unhurt", () => {
		const f = fight();
		lineUp(f);
		f.doom.debugGiveWeapon('berserk');
		f.doom.debugGiveWeapon('food');
		f.tick();
		Object.defineProperty(f.doom, 'counterWindow', { get: () => true });
		const hp = f.boss.hp;
		expect(f.doom.fire(f.player)).toBe('rush');
		expect(f.player.isInvulnerable).toBe(true);
		f.run(0.6);
		expect(f.boss.hp).toBe(hp - RUSH_DAMAGE * RUSH_COUNTER_MUL);
	});

	it('a plain rush starts without cover', () => {
		const f = fight();
		lineUp(f);
		f.run(2);
		f.doom.debugGiveWeapon('berserk');
		f.doom.debugGiveWeapon('food');
		f.tick();
		expect(f.doom.fire(f.player)).toBe('rush');
		expect(f.player.isInvulnerable).toBe(false);
	});

	it('the counter window opens while a rift burns', () => {
		const f = fight();
		f.run(INTRO_DURATION + 0.1);
		f.boss.debugForceAttack('rift');
		let seen = false;
		for (let i = 0; i < 60 * 10 && !seen; i += 1) {
			f.tick();
			seen = f.doom.counterWindow;
		}
		expect(seen).toBe(true);
	});

	it('the Sting fires while held, a segment a second, burning its meter for good', () => {
		const f = fight();
		lineUp(f);
		f.doom.debugGiveWeapon('plasma');
		eat(f, FOOD_PER_SEGMENT);
		const hp = f.boss.hp;
		f.run(2, true);
		expect(f.doom.food).toBeCloseTo(0);
		expect(f.boss.hp).toBeLessThan(hp);
		expect((hp - f.boss.hp) % STING_DAMAGE).toBe(0);
		const after = f.boss.hp;
		f.run(1, true);
		expect(f.boss.hp).toBe(after);
		// nothing charged only stops it; a segment of its meter is burnt
		expect(f.doom.armed).toBe('plasma');
		// (what he ate on the way was fired too)
		expect(f.doom.capacity * MAW_COST).toBeLessThanOrEqual(MAW_COST - FOOD_PER_SEGMENT + 1e-6);
	});

	it("the Sting's bolts hit SPLIT_WINDOW_MUL times harder in the split's window", () => {
		const f = fight();
		lineUp(f);
		(f.doom as unknown as { splitWindowValue: boolean }).splitWindowValue = true;
		f.doom.debugGiveWeapon('plasma');
		f.doom.debugGiveWeapon('food');
		const hp = f.boss.hp;
		f.run(0.5, true);
		expect(f.doom.splitWindow).toBe(true);
		expect(hp - f.boss.hp).toBeGreaterThan(0);
		expect((hp - f.boss.hp) % (STING_DAMAGE * SPLIT_WINDOW_MUL)).toBe(0);
	});

	it('the Sting is spent when its whole meter is burnt', () => {
		const f = fight();
		lineUp(f);
		f.doom.debugGiveWeapon('plasma');
		f.doom.debugGiveWeapon('food');
		f.run(MAW_COST / FOOD_PER_SEGMENT + 0.2, true);
		expect(f.doom.armed).toBe('');
	});

	it('the Sting let go before the meter is empty stays in hand', () => {
		const f = fight();
		lineUp(f);
		f.doom.debugGiveWeapon('plasma');
		eat(f, FOOD_PER_SEGMENT * 2);
		f.run(0.5, true);
		f.run(0.5);
		expect(f.doom.food).toBeGreaterThan(0);
		expect(f.doom.armed).toBe('plasma');
	});

	it('the Maw orb hits a stunned boss for its full damage', () => {
		const f = fight();
		lineUp(f);
		f.doom.debugGiveWeapon('bfg');
		f.doom.debugGiveWeapon('food');
		f.tick();
		const hp = f.boss.hp;
		expect(f.doom.fire(f.player)).toBe('bfg');
		f.run(1.5);
		expect(f.boss.hp).toBeLessThanOrEqual(hp - BFG_ORB_DAMAGE);
	});

	it('the Maw orb only glances off a boss who is not stunned', () => {
		const f = fight();
		lineUp(f);
		// wake him but keep him where he stands: the boss is not updated below
		const model = (f.boss as unknown as { model: { state: string; stunTimer: number } }).model;
		model.state = 'CHASE';
		model.stunTimer = 0;
		f.doom.debugGiveWeapon('bfg');
		f.doom.debugGiveWeapon('food');
		const step = (): void => {
			f.player.update(STEP);
			f.doom.update(STEP, f.player);
		};
		step();
		const hp = f.boss.hp;
		expect(f.boss.isStunned).toBe(false);
		expect(f.doom.fire(f.player)).toBe('bfg');
		for (let t = 0; t < 1.5; t += STEP) {
			step();
		}
		expect(f.boss.hp).toBe(hp - BFG_ORB_GLANCE_DAMAGE);
	});
});
