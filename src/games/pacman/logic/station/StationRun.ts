// The station's rules in the game (DESIGN.md §7a), lifted from the squad prototype: the squad
// (`StationSquad`) hunts with its tactics; the food charges the hatch (`StationEscape`) and the
// infection grows with it (and slowly with time); a power cell breaks the play and the squad can
// be eaten; a lurker's bite holds the hero; a hunter's touch costs one of his three HP (the
// hell's rule, the owner 2026-11-25): no restart, he flashes and is safe for a moment, the one that
// bit is thrown back and those round him stunned; at none the level ends without its reward.
// Then the escape: the squad in a rage and 1-4 more breaking out (`EscapeRush`); a touch costs HP
// there too; his vibration (the fire key: two per escape, one more for every 8 food eaten in it)
// runs along the corridors from him and stuns whoever it reaches, shorter the farther (the owner,
// 2026-11-29, in place of the lure). The alarm slams the vent shafts shut one by one. Out through
// the hatch: the level is won.
// The acts (DESIGN.md §7a, v4, the owner 2026-11-29): I, the routine: the top deck shut behind its
// bulkheads (and the shafts, which lead into it), one creature loose and the rest held behind the
// containment's glass, only the vent to play, the infection held low; the breach (a share of the
// food, or the time): the bulkheads blow, the containment bursts, the squad comes out, the lamps
// falter; II, the emergency: the whole station, the relay at the top deck's far end to reach, the
// vent and the ambush; III, the hive (the relay on): every tactic, and only now may the hatch arm.
import { stationLayout, type StationLayout } from './stationLayout';
import type { GridPoint } from '../maze/GridModel';
import { GridService } from '../maze/GridService';
import type { GhostService } from '../actors/GhostService';
import type { GhostKind, GhostModel } from '../actors/GhostModel';
import type { PlayerService } from '../actors/PlayerService';
import type { LevelProgress } from '../level/LevelProgress';
import type { ScoreModel } from '../level/ScoreModel';
import { isTeleportToken, type GridMatrix } from '../../config/gridConfig';
import { SQUAD_TUNE, StationSquad, type SquadTactic } from './StationSquad';
import { StationEscape, escapeGoal } from './StationEscape';
import { EscapeRush } from './EscapeRush';
import type { StationSound } from '../../audio/StationSynth';
import type { PacmanAudioCue, PacmanFx } from '../../core/Events';

export const RUN_TUNE = {
	hp: 3,
	/** The power cell, s (the owner: 6 was too strong); the frightened's pace; the eyes' pace
	 *  home; the enraged's pace in the escape (the seasons' 1.2 felt too fast). */
	power: 3.5,
	flee: 0.8,
	eyes: 2.2,
	rage: 1.1,
	contact: 0.6,
	/** A hit: his safe time, s; the stun on the one that bit and those round him, s; the reach, tiles. */
	safe: 1.5,
	bitStun: 1.6,
	stun: 1.2,
	pulseReach: 3,
	/** The escape: the hero's head start, s. */
	headStart: 1.5,
	/** The vibration: per escape, and one more per `waveFood` food eaten in it; its pace and reach
	 *  along the corridors, tiles/s and steps; its stun at him and at its reach, s. */
	waves: 2,
	waveFood: 8,
	waveSpeed: 15,
	waveReach: 30,
	waveStun: 2.4,
	waveStunMin: 0.7,
	/** The shafts slam shut from the alarm: the first after `shutDelay`, one every `shutEvery`, each
	 *  falling for `shutFall`, s. */
	shutDelay: 0.3,
	shutEvery: 0.3,
	shutFall: 0.22,
	/** The breach: at this share of the food eaten, or this long into act I, s. */
	breachFood: 0.3,
	breachTime: 100,
	/** The infection by act: act I's cap, act II's floor and cap, act III's floor; how fast it
	 *  climbs to a new act's floor, per s. */
	act1Cap: 0.15,
	act2Floor: 0.38,
	act2Cap: 0.66,
	act3Floor: 0.7,
	infectionRamp: 0.2,
	/** The squad let out of the containment at the breach, one every so often, s. */
	breachEvery: 0.35,
	/** The infection: its share from the hatch's charge, and the time it takes to fill by itself, s. */
	infectionCharge: 0.85,
	infectionTime: 300,
	/** The lair's exit delays against the season levels': all out at once (the owner), 0.15 s
	 *  apart so they do not jam the door. */
	exitScale: 0.05
} as const;

/** The game's grid with the escape's doors and the fence's ring in the way; the exit hatch (EX)
 *  shut to all until the escape, then open to the hero alone. */
export class StationGrid extends GridService {
	escape: StationEscape | null = null;
	squad: StationSquad | null = null;
	hatch: GridPoint | null = null;
	/** The vent shafts' ends (the portals in the hull's top and bottom wall). */
	shafts: readonly GridPoint[] = [];
	/** The shafts slammed shut (`x,y`): a wall to all from then on. */
	readonly shut = new Set<string>();
	/** Act I's bulkheads, closed (`x,y`): a wall to all. */
	readonly closed = new Set<string>();
	private isOpenHatch(x: number, y: number): boolean {
		return this.escape?.state === 'running' && this.hatch?.x === x && this.hatch?.y === y;
	}
	/** From the alarm on the shafts slam shut, one by one (`StationRun`), and are a wall to all. */
	isShutShaft(x: number, y: number): boolean {
		return this.shut.has(`${x},${y}`);
	}
	isPlayerWalkable(x: number, y: number): boolean {
		if (this.isOpenHatch(x, y)) return true;
		if (this.isShutShaft(x, y) || this.closed.has(`${x},${y}`)) return false;
		return super.isPlayerWalkable(x, y) && !this.escape?.blocks(x, y) && !this.squad?.blocks(x, y);
	}
	isTeleport(x: number, y: number): boolean {
		return !this.isShutShaft(x, y) && super.isTeleport(x, y);
	}
	teleportDestination(x: number, y: number): GridPoint | undefined {
		return this.isShutShaft(x, y) ? undefined : super.teleportDestination(x, y);
	}
	isGhostWalkable(x: number, y: number, allowLair: boolean): boolean {
		return (
			!this.isShutShaft(x, y) &&
			!this.closed.has(`${x},${y}`) &&
			super.isGhostWalkable(x, y, allowLair) &&
			!this.escape?.blocks(x, y) &&
			(allowLair || !this.escape?.laneBlocks(x, y))
		);
	}
}

/** A word over the board (TO THE CONSOLE, RUN, -1, GRABBED, +1 (a wave earned), a score). */
export interface StationPopup {
	readonly x: number;
	readonly y: number;
	readonly text: string;
	age: number;
}

const under = (p: { x: number; y: number }) => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
const SIDES = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
] as const;

export class StationRun {
	/** The console, the exit hatch and the breakout's doors, read from the maze. */
	readonly layout: StationLayout;
	readonly squad: StationSquad;
	readonly escape: StationEscape;
	readonly rush: EscapeRush;
	hp: number = RUN_TUNE.hp;
	/** His safe time after a hit, s. */
	safe = 0;
	/** Seconds since the last hit, or -1 (the damage's flash). */
	hurt = -1;
	power = 0;
	private chain = 0;
	grab = 0;
	/** Seconds since a hit's push went off, or -1. */
	pulse = -1;
	/** 0 clean .. 1 overrun: the hatch's charge and, slowly, the time; never back. */
	infection = 0;
	/** The vibration: the waves left in this escape; the one running (its steps from where he sent
	 *  it, how far it has gone, whom it has stunned); the food eaten when the run began. */
	waves: number = RUN_TUNE.waves;
	wave: { x: number; y: number; r: number; field: Int32Array; hit: Set<string> } | null = null;
	private waveEarned = 0;
	private eatenAtRun = 0;
	/** The stunned by a wave, for their stars: the squad by kind, the breakouts by id; s left. */
	readonly dazed = new Map<string, number>();
	/** When the alarm went (the run's time), or -1; the shafts slammed so far. */
	alarmAt = -1;
	private slammed = 0;
	/** The act (I routine, II emergency, III hive); when the breach and the relay came, or -1. */
	act: 1 | 2 | 3 = 1;
	breachAt = -1;
	relayAt = -1;
	/** Act I's one creature loose (the rest are held in the containment). */
	private readonly loose: GhostKind | null;
	end: 'out' | 'taken' | null = null;
	/** Where its sounds go (the level wires the audio's bus). */
	sound: (s: StationSound) => void = () => undefined;
	/** Where its gameplay effects and shared cues go (`fx:event`, `audio:cue`). */
	fx: (e: PacmanFx) => void = () => undefined;
	cue: (c: PacmanAudioCue) => void = () => undefined;
	private lastPhase = 'calm';
	private folding = new Set<string>();
	popups: StationPopup[] = [];
	time = 0;
	private total = 0;

	constructor(
		private readonly grid: StationGrid,
		private readonly ghosts: GhostService,
		private readonly player: PlayerService,
		private readonly progress: LevelProgress,
		private readonly score: ScoreModel,
		private readonly rows: GridMatrix,
		private readonly random: () => number = Math.random
	) {
		const isFood = (x: number, y: number) => rows[y]?.[x] === 'DT' || rows[y]?.[x] === 'EU';
		this.squad = new StationSquad(
			{
				walkable: (x, y) => grid.isGhostWalkable(x, y, false),
				teleport: (x, y) => grid.teleportDestination(x, y),
				eaten: (x, y) => isFood(x, y) && progress.isCollected(x, y),
				food: (x, y) => isFood(x, y) && !progress.isCollected(x, y),
				cell: (x, y) => rows[y]?.[x] === 'EU',
				vent: (x, y) => isTeleportToken(rows[y]?.[x] ?? '') && !grid.isShutShaft(x, y),
				tile: (x, y) => rows[y]?.[x] ?? 'ES',
				width: rows[0].length,
				height: rows.length
			},
			(random() * 1e9) | 0
		);
		this.layout = stationLayout(rows);
		const { hatch } = this.layout;
		this.escape = new StationEscape(
			{ walkable: (x, y) => GridService.prototype.isPlayerWalkable.call(grid, x, y) },
			this.layout.console,
			hatch,
			false
		);
		this.rush = new EscapeRush({
			walkable: (x, y) => GridService.prototype.isGhostWalkable.call(grid, x, y, false)
		});
		grid.escape = this.escape;
		grid.squad = this.squad;
		grid.hatch = hatch;
		grid.shafts = this.layout.shafts;
		ghosts.setSquadGuide(this.squad);
		this.total = progress.remainingDots;
		this.loose = ghosts.list[0]?.kind ?? null;
		this.closeDeck();
	}

	/** The tactics each act allows. */
	private static readonly TACTICS: Record<1 | 2 | 3, ReadonlySet<SquadTactic> | null> = {
		1: new Set<SquadTactic>(['vent']),
		2: new Set<SquadTactic>(['vent', 'ambush']),
		3: null
	};

	/** Act I: the top deck shut behind its bulkheads, the shafts (they lead into it) shut. */
	private closeDeck(): void {
		this.act = 1;
		this.breachAt = -1;
		this.relayAt = -1;
		this.grid.closed.clear();
		for (const b of this.layout.bulkheads) this.grid.closed.add(`${b.x},${b.y}`);
		this.grid.shut.clear();
		for (const p of this.layout.shafts) this.grid.shut.add(`${p.x},${p.y}`);
		this.squad.allowed = StationRun.TACTICS[1];
		this.escape.locked = true;
	}

	/** Where he has to go now: the relay in act II, the console once the hatch is charged, then
	 *  the hatch (the HUD's goal line, the goal's mark). */
	goal(): 'relay' | 'console' | 'hatch' | null {
		if (this.act === 2) return 'relay';
		return escapeGoal(this.escape.state);
	}

	/** The acts: act I holds the squad and waits for the breach; act II waits for the relay. */
	private updateActs(hero: GridPoint): void {
		if (this.act === 1) {
			// the rest stay behind the containment's glass
			for (const g of this.ghosts.list)
				if (g.kind !== this.loose && g.state === 'lair') this.ghosts.freeze(g.kind, 0.2);
			const eaten = this.total > 0 ? (this.total - this.progress.remainingDots) / this.total : 0;
			if (eaten >= RUN_TUNE.breachFood || this.time >= RUN_TUNE.breachTime) this.breach();
		} else if (this.act === 2) {
			const r = this.layout.relay;
			if (hero.x === r.x && hero.y === r.y) {
				this.act = 3;
				this.relayAt = this.time;
				this.squad.allowed = StationRun.TACTICS[3];
				this.popup(r.x + 0.5, r.y - 0.4, 'RELAY ON');
				this.sound('relay');
			}
		}
		this.escape.locked = this.act < 3;
	}

	/** The breach: the bulkheads blow, the shafts open, the containment bursts and the squad comes
	 *  out one by one, the lamps falter (the infection climbs to act II's floor). */
	breach(): void {
		if (this.act !== 1) return;
		this.act = 2;
		this.breachAt = this.time;
		this.grid.closed.clear();
		if (this.alarmAt < 0) this.grid.shut.clear();
		this.squad.allowed = StationRun.TACTICS[2];
		let i = 0;
		for (const g of this.ghosts.list) {
			if (g.state !== 'lair') continue;
			g.decreaseExitTimer(Math.max(0, g.exitTimer));
			this.ghosts.freeze(g.kind, 0.4 + i * RUN_TUNE.breachEvery);
			i += 1;
		}
		const door = this.layout.doors[0];
		if (door) this.popup(door.x + 0.5, door.y - 0.4, 'BREACH');
		this.sound('breach');
	}

	/** A fresh attempt at the level: the HP back, the squad calm, the hero at the start. */
	reset(): void {
		this.hp = RUN_TUNE.hp;
		this.safe = 0;
		this.hurt = -1;
		this.end = null;
		this.pulse = -1;
		this.waves = RUN_TUNE.waves;
		this.wave = null;
		this.dazed.clear();
		this.alarmAt = -1;
		this.slammed = 0;
		this.closeDeck();
		this.infection = 0;
		this.time = 0;
		this.popups = [];
		this.total = this.progress.remainingDots;
		this.player.reset();
		this.ghosts.reset();
		this.squad.reset(this.ghosts);
		this.power = 0;
		this.grab = 0;
		this.player.setMovementLocked(false);
	}

	private popup(x: number, y: number, text: string): void {
		this.popups.push({ x, y, text, age: 0 });
	}

	/** One frame: the hero and the squad move, then the plays, the escape and the touches. */
	update(dt: number, fire: boolean): void {
		this.time += dt;
		for (const p of this.popups) p.age += dt;
		this.popups = this.popups.filter((p) => p.age < 1.2);
		if (this.pulse >= 0) this.pulse += dt;
		if (this.hurt >= 0) this.hurt += dt;
		this.safe = Math.max(0, this.safe - dt);
		if (this.end) return;
		if (this.grab > 0) {
			this.grab -= dt;
			this.player.setMovementLocked(this.grab > 0);
		}
		if (fire && this.escape.state === 'running') this.sendWave();
		this.player.update(dt);
		this.ghosts.update(dt);
		const hero = under(this.player.position);
		// the power cell: the ring falls, the squad can be eaten; the hidden stay hidden
		if (this.progress.consumePendingEnergizer()) {
			this.squad.onPower(this.ghosts);
			this.ghosts.frightenActive((kind) => this.squad.hidden(kind) !== undefined);
			this.ghosts.setPowerActive(true);
			this.power = RUN_TUNE.power;
			this.chain = 0;
			this.sound('power');
		}
		if (this.power > 0) {
			this.power -= dt;
			if (this.power <= 0) {
				this.ghosts.endFrightened();
				this.ghosts.setPowerActive(false);
			}
		}
		this.escape.setFood(this.total - this.progress.remainingDots, this.total);
		this.updateActs(hero);
		// the infection: the hatch's charge and the time, held within the act's range, climbing to
		// a new act's floor over a few seconds; never back
		const base = Math.min(
			1,
			RUN_TUNE.infectionCharge * this.escape.charge +
				(1 - RUN_TUNE.infectionCharge) * Math.min(1, this.time / RUN_TUNE.infectionTime)
		);
		const target =
			this.act === 1
				? Math.min(base, RUN_TUNE.act1Cap)
				: this.act === 2
					? Math.min(RUN_TUNE.act2Cap, Math.max(base, RUN_TUNE.act2Floor))
					: Math.max(base, RUN_TUNE.act3Floor);
		this.infection = Math.max(
			this.infection,
			Math.min(target, this.infection + dt * RUN_TUNE.infectionRamp)
		);
		if (this.escape.state === 'running') this.infection = Math.min(1, this.infection + dt / 6);
		const ev = this.escape.update(dt, hero);
		if (ev.armed) {
			this.popup(this.layout.console.x + 0.5, this.layout.console.y - 0.4, 'TO THE CONSOLE');
			this.sound('armed');
			this.alarmAt = this.time;
		}
		this.slamShafts();
		if (ev.started) {
			// the alarm takes the power: the cells left go dark and are gone
			this.progress.clearEnergizers();
			this.startChase();
			this.seal(RUN_TUNE.headStart);
			this.popup(hero.x + 0.5, hero.y - 0.4, 'RUN');
			this.sound('alarm');
		}
		if (ev.out) {
			this.end = 'out';
			this.sound('out');
			return;
		}
		this.updateWave(dt);
		const sev = this.squad.update(dt, this.ghosts, hero, this.player.facing);
		this.playSounds();
		if (this.escape.state === 'running') {
			this.rush.update(
				dt,
				hero,
				this.escape.route,
				this.ghosts.baseSpeed * SQUAD_TUNE.rage,
				(x, y) => this.blocked(x, y)
			);
		}
		if (sev.grab > 0) {
			this.grab = sev.grab;
			this.player.setMovementLocked(true);
			this.popup(hero.x + 0.5, hero.y - 0.4, 'GRABBED');
			this.sound('grab');
		}
		this.touches();
	}

	/** The plays' stings: a tell as it starts, a lurker as it begins to fold. */
	private playSounds(): void {
		const sq = this.squad;
		if (sq.phase === 'tell' && this.lastPhase !== 'tell' && sq.next) this.sound(`tell-${sq.next}`);
		this.lastPhase = sq.phase;
		const now = new Set<string>();
		for (const h of sq.hiddenList) {
			if (h.as === 'vent' || h.state !== 'fading') continue;
			const key = `${h.kind}`;
			now.add(key);
			if (!this.folding.has(key)) this.sound('fold');
		}
		this.folding = now;
	}

	/** Where the enraged may never step: the lit breakthrough lane. */
	private blocked(x: number, y: number): boolean {
		return this.escape.laneBlocks(x, y);
	}

	private touches(): void {
		const p = this.player.position;
		if (this.escape.state === 'running') {
			for (const rn of this.rush.runners) {
				if (rn.stun > 0) continue;
				const rp = this.rush.position(rn);
				if (Math.hypot(rp.x - p.x, rp.y - p.y) >= RUN_TUNE.contact) continue;
				this.hit(p, null);
				if (this.safe > 0) rn.stun = RUN_TUNE.bitStun;
				return;
			}
		}
		for (const ghost of this.ghosts.list) {
			if (this.squad.hidden(ghost.kind)) continue;
			const gp = ghost.position;
			if (Math.hypot(gp.x - p.x, gp.y - p.y) >= RUN_TUNE.contact) continue;
			if (ghost.state === 'frightened') {
				this.ghosts.toEyes(ghost);
				this.chain += 1;
				const pts = 200 * 2 ** Math.min(3, this.chain - 1);
				this.score.add(pts);
				this.fx({ kind: 'ghost-eaten', x: gp.x, y: gp.y, points: pts, ghost: ghost.kind });
				this.cue('ghost-eaten');
				continue;
			}
			if (
				(ghost.state !== 'active' && ghost.state !== 'enraged') ||
				this.squad.harmless(ghost.kind)
			)
				continue;
			// stunned or held by the alarm: it does not bite
			if (this.ghosts.frozenFor(ghost.kind) > 0) continue;
			this.hit(p, ghost.kind);
			return;
		}
	}

	/**
	 * A touch: one HP, unless he is still safe from the last. The one that bit is thrown back a
	 * tile and stunned, those round him stunned too; at none the level is taken.
	 */
	private hit(p: { x: number; y: number }, biter: GhostModel['kind'] | null): void {
		if (this.safe > 0) return;
		this.hp -= 1;
		this.safe = RUN_TUNE.safe;
		this.hurt = 0;
		this.pulse = 0;
		this.popup(p.x, p.y - 0.5, '-1');
		this.sound('hit');
		this.fx({ kind: 'hit', x: p.x, y: p.y });
		const hero = under(p);
		for (const g of this.ghosts.list) {
			const near = Math.hypot(g.position.x - p.x, g.position.y - p.y) < RUN_TUNE.pulseReach;
			if (g.kind === biter) {
				// thrown back a tile, away from him
				for (const [dx, dy] of SIDES) {
					const x = g.tile.x + dx;
					const y = g.tile.y + dy;
					const away =
						Math.abs(x - hero.x) + Math.abs(y - hero.y) >
						Math.abs(g.tile.x - hero.x) + Math.abs(g.tile.y - hero.y);
					if (away && GridService.prototype.isGhostWalkable.call(this.grid, x, y, false)) {
						g.teleportTo({ x, y });
						break;
					}
				}
				this.ghosts.freeze(g.kind, RUN_TUNE.bitStun);
			} else if (near) {
				this.ghosts.freeze(g.kind, RUN_TUNE.stun);
			}
		}
		for (const rn of this.rush.runners) {
			const rp = this.rush.position(rn);
			if (Math.hypot(rp.x - p.x, rp.y - p.y) < RUN_TUNE.pulseReach) rn.stun = RUN_TUNE.stun;
		}
		if (this.hp <= 0) this.end = 'taken';
	}

	/** The alarm: the squad holds a moment (his head start). */
	private seal(hold: number): void {
		for (const g of this.ghosts.list) {
			if (g.state === 'active' || g.state === 'frightened') this.ghosts.freeze(g.kind, hold);
		}
	}

	/** The alarm's chase: the squad enraged, and 1-4 more breaking out of the door and the vents. */
	private startChase(): void {
		this.waves = RUN_TUNE.waves;
		this.waveEarned = 0;
		this.eatenAtRun = this.total - this.progress.remainingDots;
		this.wave = null;
		this.squad.chase(this.ghosts, null, () => this.escape.route, {
			lane: (x, y) => this.blocked(x, y)
		});
		this.rush.start(1 + Math.floor(this.random() * 4), this.layout.rushDoors);
	}

	/** The vibration: a wave from him along the corridors (one at a time). */
	sendWave(): boolean {
		if (this.waves <= 0 || this.wave || this.escape.state !== 'running') return false;
		const start = under(this.player.position);
		const W = this.rows[0].length;
		const H = this.rows.length;
		const field = new Int32Array(W * H).fill(-1);
		field[start.y * W + start.x] = 0;
		const queue = [start];
		for (let i = 0; i < queue.length; i += 1) {
			const c = queue[i];
			const d = field[c.y * W + c.x];
			if (d >= RUN_TUNE.waveReach) continue;
			for (const [dx, dy] of SIDES) {
				const x = c.x + dx;
				const y = c.y + dy;
				if (x < 0 || y < 0 || x >= W || y >= H || field[y * W + x] >= 0) continue;
				if (!GridService.prototype.isGhostWalkable.call(this.grid, x, y, false)) continue;
				field[y * W + x] = d + 1;
				queue.push({ x, y });
			}
		}
		this.waves -= 1;
		this.wave = { x: start.x, y: start.y, r: 0, field, hit: new Set() };
		this.sound('wave');
		return true;
	}

	/** How long a wave stuns one it reaches `d` steps from him, s. */
	static stunAt(d: number): number {
		return Math.max(RUN_TUNE.waveStunMin, RUN_TUNE.waveStun * (1 - d / RUN_TUNE.waveReach));
	}

	/** The wave runs on and stuns whom it reaches; the food eaten in the run earns waves. */
	private updateWave(dt: number): void {
		for (const [k, v] of this.dazed) {
			if (v - dt <= 0) this.dazed.delete(k);
			else this.dazed.set(k, v - dt);
		}
		if (this.escape.state === 'running') {
			const eaten = this.total - this.progress.remainingDots - this.eatenAtRun;
			const earned = Math.floor(eaten / RUN_TUNE.waveFood);
			if (earned > this.waveEarned) {
				this.waves += earned - this.waveEarned;
				this.waveEarned = earned;
				const hero = this.player.position;
				this.popup(hero.x, hero.y - 0.5, '+1');
			}
		}
		const w = this.wave;
		if (!w) return;
		w.r += RUN_TUNE.waveSpeed * dt;
		const W = this.rows[0].length;
		const stepsAt = (x: number, y: number) => w.field[Math.floor(y) * W + Math.floor(x)] ?? -1;
		for (const g of this.ghosts.list) {
			if (w.hit.has(g.kind) || this.squad.hidden(g.kind)) continue;
			if (g.state !== 'active' && g.state !== 'enraged') continue;
			const d = stepsAt(g.position.x, g.position.y);
			if (d < 0 || d > w.r) continue;
			const stun = StationRun.stunAt(d);
			w.hit.add(g.kind);
			this.ghosts.freeze(g.kind, Math.max(stun, this.ghosts.frozenFor(g.kind)));
			this.dazed.set(g.kind, stun);
		}
		for (const rn of this.rush.runners) {
			const key = `rush${rn.id}`;
			if (w.hit.has(key)) continue;
			const p = this.rush.position(rn);
			const d = stepsAt(p.x, p.y);
			if (d < 0 || d > w.r) continue;
			const stun = StationRun.stunAt(d);
			w.hit.add(key);
			rn.stun = Math.max(rn.stun, stun);
			this.dazed.set(key, stun);
		}
		if (w.r > RUN_TUNE.waveReach + 2) this.wave = null;
	}

	/** How far a shaft's shutter has fallen (0 open .. 1 shut) and the time since it slammed, s. */
	shaftShut(i: number): { k: number; since: number } {
		// act I: shut (they lead into the shut deck); the breach lifts them
		if (this.act === 1) return { k: 1, since: 9 };
		if (this.alarmAt < 0) {
			const k = 1 - Math.max(0, Math.min(1, (this.time - this.breachAt - 0.6) / 0.5));
			return { k: this.breachAt < 0 ? 0 : k, since: -1 };
		}
		const at = this.alarmAt + RUN_TUNE.shutDelay + i * RUN_TUNE.shutEvery;
		const k = Math.max(0, Math.min(1, (this.time - at) / RUN_TUNE.shutFall));
		return { k, since: k >= 1 ? this.time - at - RUN_TUNE.shutFall : -1 };
	}

	/** The shafts slam shut one by one from the alarm: a wall from the moment each lands. */
	private slamShafts(): void {
		if (this.alarmAt < 0) return;
		const shafts = this.layout.shafts;
		while (this.slammed < shafts.length && this.shaftShut(this.slammed).k >= 1) {
			const p = shafts[this.slammed];
			this.grid.shut.add(`${p.x},${p.y}`);
			this.slammed += 1;
			this.sound('shutter');
		}
	}
}
