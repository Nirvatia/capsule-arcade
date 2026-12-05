import { describe, expect, it } from 'vitest';
import { EventBus } from '../../engine/EventBus';
import type { PacmanEventMap, PacmanFx } from '../../core/Events';
import { SCORE_TABLE } from '../../config/scoreConfig';
import { BLITZ_TIME } from '../../config/actorConfig';
import { buildLevelSession, resetLevelSession } from '../level/LevelSession';
import { seasonForLevel } from '../level/SeasonCatalog';

function world() {
	const events = new EventBus<PacmanEventMap>();
	const fx: PacmanFx[] = [];
	events.on('fx:event', (e) => fx.push(e));
	const session = buildLevelSession({
		events,
		level: 1,
		profile: 'pacman',
		season: seasonForLevel(1),
		hell: false,
		secret: false,
		godMode: false
	});
	resetLevelSession(session);
	// let the spawn protection run out without moving Pac-Man
	session.player.setMovementLocked(true);
	for (let i = 0; i < 40 && session.player.isInvulnerable; i += 1) {
		session.player.update(0.25);
	}
	session.player.setMovementLocked(false);
	return { session, fx };
}

describe('gameplay effects (fx:event)', () => {
	it('briefly freezes each new tag and stops Blitz until the marked ghosts detonate', () => {
		const { session, fx } = world();
		const { player, ghosts, combat } = session;
		const [first, second, untouched] = ghosts.list;
		for (const ghost of ghosts.list) ghost.setState('lair');
		first.setState('active');
		first.teleportTo(player.tile);
		combat.debugPower();
		combat.update(0.4);
		expect(combat.consumeHitStop()).toBe(BLITZ_TIME.tagHitStop);
		combat.update(0.1);
		expect(fx.filter((e) => e.kind === 'blitz-tag')).toHaveLength(1);
		expect(combat.isBlitzMarked(first.kind)).toBe(true);
		expect(first.state).toBe('active');
		expect(combat.score).toBe(0);
		expect(combat.consumeHitStop()).toBe(0);

		first.teleportTo({ x: player.tile.x + 2, y: player.tile.y });
		second.setState('active');
		second.teleportTo(player.tile);
		combat.debugPower();
		expect(combat.powerTimer).toBe(combat.powerDuration);
		combat.update(0.1);
		expect(combat.consumeHitStop()).toBe(BLITZ_TIME.tagHitStop);
		expect(combat.isBlitzMarked(first.kind)).toBe(true);
		expect(combat.isBlitzMarked(second.kind)).toBe(true);
		expect(combat.heroDelta(combat.powerTimer + 1)).toBe(combat.powerTimer);
		combat.update(combat.powerTimer);
		expect(combat.blitzActive).toBe(false);
		expect(combat.blitzSnapping).toBe(true);
		expect(player.isMovementLocked).toBe(true);
		expect(fx.at(-1)).toMatchObject({ kind: 'blitz-snap', ...player.position });
		expect(combat.isBlitzCooling(first.kind)).toBe(false);
		first.teleportTo({ x: player.tile.x + 3, y: player.tile.y });
		const before = player.position;
		player.setDesiredDirection('RIGHT');
		player.update(BLITZ_TIME.snapSeconds / 2);
		expect(player.position).toEqual(before);
		combat.update(BLITZ_TIME.snapSeconds / 2);
		expect(combat.isBlitzMarked(first.kind)).toBe(true);
		expect(fx.some((event) => event.kind === 'blitz-detonate')).toBe(false);
		combat.update(BLITZ_TIME.snapSeconds / 2);
		expect(player.isMovementLocked).toBe(false);
		expect(combat.blitzSnapping).toBe(false);
		expect(fx.find((e) => e.kind === 'blitz-detonate')).toMatchObject({
			targets: [first.position, second.position]
		});
		expect(combat.isBlitzMarked(first.kind)).toBe(false);
		expect(combat.isBlitzCooling(first.kind)).toBe(true);
		expect(combat.isBlitzCooling(untouched.kind)).toBe(false);
		combat.update(0.99);
		expect(combat.deathActive).toBe(false);
		expect(combat.isBlitzCooling(second.kind)).toBe(true);
		combat.update(0.01);
		expect(combat.isBlitzCooling(second.kind)).toBe(false);
		expect(combat.deathActive).toBe(true);
	});

	it('marks a contact on the final powered update and releases the snap lock on reset', () => {
		const { session, fx } = world();
		const { combat, player, ghosts } = session;
		const [ghost] = ghosts.list;
		combat.debugPower();
		ghost.setState('active');
		ghost.teleportTo(player.tile);
		combat.update(combat.powerTimer);
		expect(fx.map(({ kind }) => kind)).toEqual(['blitz-tag', 'blitz-snap']);
		expect(player.isMovementLocked).toBe(true);
		combat.reset();
		expect(player.isMovementLocked).toBe(false);
		expect(combat.isBlitzMarked(ghost.kind)).toBe(false);
		expect(combat.consumeHitStop()).toBe(0);
	});

	it('eating a scared ghost reports where, which ghost and the points, and asks for a hit-stop', () => {
		const { session, fx } = world();
		const blinky = session.ghosts.list.find((g) => g.kind === 'BLINKY')!;
		blinky.teleportTo(session.player.tile);
		blinky.setState('frightened');
		session.combat.update(1 / 60);
		const eaten = fx.find((e) => e.kind === 'ghost-eaten');
		expect(eaten).toMatchObject({
			kind: 'ghost-eaten',
			ghost: 'BLINKY',
			points: SCORE_TABLE.ghostChain[0]
		});
		expect(session.combat.consumeHitStop()).toBeGreaterThan(0);
		expect(session.combat.consumeHitStop()).toBe(0);
	});

	it('an energizer reports its tile', () => {
		const { session, fx } = world();
		session.progress.collectAt(2, 2);
		expect(fx).toContainEqual({ kind: 'energizer', x: 2.5, y: 2.5 });
	});

	it('a ghost brushing past and leaving is one near miss, then a cooldown', () => {
		const { session, fx } = world();
		const p = session.player.tile;
		const pinky = session.ghosts.list.find((g) => g.kind === 'PINKY')!;
		pinky.setState('active');
		const pass = () => {
			// a tile away and a fifth of the way in: 0.8 tiles off, close but no contact
			pinky.teleportTo({ x: p.x + 1, y: p.y });
			pinky.beginMove('LEFT', { x: p.x, y: p.y });
			pinky.addProgress(0.2);
			session.combat.update(1 / 60);
			pinky.teleportTo({ x: p.x + 2, y: p.y });
			session.combat.update(1 / 60);
		};
		pass();
		expect(session.combat.deathActive).toBe(false);
		expect(fx.filter((e) => e.kind === 'near-miss')).toHaveLength(1);
		pass();
		expect(fx.filter((e) => e.kind === 'near-miss')).toHaveLength(1);
		for (let t = 0; t < 3.1; t += 0.1) {
			session.combat.update(0.1);
		}
		pass();
		expect(fx.filter((e) => e.kind === 'near-miss')).toHaveLength(2);
	});
});
