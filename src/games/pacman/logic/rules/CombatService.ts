import type { PlayerService } from '../actors/PlayerService';
import type { GhostService } from '../actors/GhostService';
import type { LevelProgress } from '../level/LevelProgress';
import type { ScoreModel } from '../level/ScoreModel';
import type { GhostKind, GhostModel } from '../actors/GhostModel';
import type { PacmanGameResult, PacmanEventMap } from '../../core/Events';
import type { EventBus } from '../../engine/EventBus';
import type { GameProfile, HypnosisService } from './HypnosisService';
import type { LairCodeService } from './LairCodeService';
import { SCORE_TABLE } from '../../config/scoreConfig';
import { NearMissTracker, classicContact, msContact, stationContact } from './ghostContact';
import { debugLog } from '../debug/debugLog';
import { ARCADE } from '../../config/arcadeConfig';
import { ACTOR_CONTACT_DISTANCE_SQ, BLITZ_TIME } from '../../config/actorConfig';

const DEFAULT_POWER_DURATION = 6;
/** Gameplay freezes this long when a ghost is eaten, so the bite lands. */
const HIT_STOP = 0.12;

export class CombatService {
	private readonly player: PlayerService;
	private readonly ghosts: GhostService;
	private readonly progress: LevelProgress;
	private readonly scoreModel: ScoreModel;
	private readonly events: EventBus<PacmanEventMap>;
	private readonly hypnosis: HypnosisService;
	private readonly lairCode: LairCodeService | null;
	private livesValue = 3;
	private deathsValue = 0;
	private powerTimerValue = 0;
	private powerDurationValue = DEFAULT_POWER_DURATION;
	private readonly blitzMarks = new Set<GhostKind>();
	private readonly blitzCooling = new Map<GhostKind, number>();
	private blitzSnapLeft = 0;
	private chainValue = 0;
	private gameOverValue = false;
	private completedValue = false;
	private deathActiveValue = false;
	private hellModeValue = false;
	/** The station: nothing can be killed there, an energizer frightens nobody. */
	private stationModeValue = false;
	/** The station's rules take a touch (HP and the rewind) instead of a death. */
	private stationHit: ((ghost: GhostModel) => void) | null = null;
	private hellDefeatValue = false;
	private profileValue: GameProfile = 'pacman';
	private resultValue: PacmanGameResult = 'none';
	private nextLifeThresholdValue = SCORE_TABLE.firstLifeThreshold;
	private lastDeathReasonValue = 'none';
	private secretModeValue = false;
	/** The arcade's own tries (secret level); the main game's lives are left alone. */
	private triesValue: number = ARCADE.tries;
	private finalRoundValue = false;
	private arcadeLostValue = false;
	private hitStopValue = 0;
	private readonly nearMiss: NearMissTracker;
	/** The mask: while it shields the hero, no ghost touches him (and he eats none). */
	private shield: { readonly shieldsHero: boolean } | null = null;

	constructor(
		player: PlayerService,
		ghosts: GhostService,
		progress: LevelProgress,
		scoreModel: ScoreModel,
		events: EventBus<PacmanEventMap>,
		hypnosis: HypnosisService,
		lairCode: LairCodeService | null
	) {
		if (!player) {
			console.error('CombatService.constructor', 'missing player service');
			throw new Error('CombatService.constructor: missing player service');
		}

		if (!ghosts) {
			console.error('CombatService.constructor', 'missing ghost service');
			throw new Error('CombatService.constructor: missing ghost service');
		}

		if (!progress) {
			console.error('CombatService.constructor', 'missing level progress');
			throw new Error('CombatService.constructor: missing level progress');
		}

		if (!scoreModel) {
			console.error('CombatService.constructor', 'missing score model');
			throw new Error('CombatService.constructor: missing score model');
		}

		if (!events) {
			console.error('CombatService.constructor', 'missing event bus');
			throw new Error('CombatService.constructor: missing event bus');
		}

		if (!hypnosis) {
			console.error('CombatService.constructor', 'missing hypnosis service');
			throw new Error('CombatService.constructor: missing hypnosis service');
		}

		this.player = player;
		this.ghosts = ghosts;
		this.progress = progress;
		this.scoreModel = scoreModel;
		this.events = events;
		this.hypnosis = hypnosis;
		this.lairCode = lairCode ?? null;
		this.nearMiss = new NearMissTracker(events);
	}

	get lives(): number {
		return this.livesValue;
	}

	get powerTimer(): number {
		return this.powerTimerValue;
	}

	/** How long an energizer lasts on this level (season-tuned). */
	get powerDuration(): number {
		return this.powerDurationValue;
	}

	get isPowerActive(): boolean {
		return this.powerTimerValue > 0;
	}

	private get blitzRules(): boolean {
		return (
			this.profileValue === 'pacman' &&
			!this.secretModeValue &&
			!this.stationModeValue &&
			!this.hellModeValue
		);
	}

	get blitzActive(): boolean {
		return this.blitzRules && this.isPowerActive;
	}

	get blitzSnapping(): boolean {
		return this.blitzSnapLeft > 0;
	}

	get blitzSnapProgress(): number {
		return 1 - this.blitzSnapLeft / BLITZ_TIME.snapSeconds;
	}

	heroDelta(dt: number): number {
		return this.blitzActive ? Math.min(dt, this.powerTimerValue) : dt;
	}

	mazeDelta(dt: number): number {
		return this.blitzActive
			? dt - (1 - BLITZ_TIME.mazeRate) * Math.min(dt, this.powerTimerValue)
			: dt;
	}

	isBlitzMarked(kind: GhostKind): boolean {
		return this.blitzMarks.has(kind);
	}

	isBlitzCooling(kind: GhostKind): boolean {
		return this.blitzCooling.has(kind);
	}

	get result(): PacmanGameResult {
		return this.resultValue;
	}

	get deathActive(): boolean {
		return this.deathActiveValue;
	}

	get endRequested(): boolean {
		return this.gameOverValue || this.completedValue;
	}

	get score(): number {
		return this.scoreModel.score;
	}

	get nextLifeThreshold(): number {
		return this.nextLifeThresholdValue;
	}

	get lastDeathReason(): string {
		return this.lastDeathReasonValue;
	}

	get hellDefeat(): boolean {
		return this.hellDefeatValue;
	}

	/** Seconds of hit-stop asked for since the last call (a ghost was eaten). */
	consumeHitStop(): number {
		const value = this.hitStopValue;
		this.hitStopValue = 0;
		return value;
	}

	/** Arcade tries left (secret level). */
	get tries(): number {
		return this.triesValue;
	}

	/** Every arcade try is used up: back to the main game, no penalty. */
	get arcadeLost(): boolean {
		return this.arcadeLostValue;
	}

	setPowerDuration(value: number): void {
		if (!Number.isFinite(value) || value <= 0) {
			console.error('CombatService.setPowerDuration', 'invalid duration', value);
			return;
		}

		this.powerDurationValue = value;
	}

	setLives(value: number): void {
		if (!Number.isFinite(value) || value < 0) {
			console.error('CombatService.setLives', 'invalid lives value', value);
			this.livesValue = 0;
			return;
		}

		this.livesValue = Math.floor(value);
	}

	setNextLifeThreshold(value: number): void {
		if (!Number.isFinite(value) || value <= 0) {
			console.error('CombatService.setNextLifeThreshold', 'invalid threshold value', value);
			this.nextLifeThresholdValue = SCORE_TABLE.firstLifeThreshold;
			return;
		}

		this.nextLifeThresholdValue = Math.floor(value);
	}

	/**
	 * The secret level's arcade: classic rules whatever the profile (energizers scare the
	 * ghosts), deaths use the arcade's tries, a cleared round pays `ARCADE.roundBonus`
	 * and the last one `ARCADE.finalBonus` on top.
	 */
	setSecretMode(value: boolean, tries: number = ARCADE.tries, finalRound = false): void {
		this.secretModeValue = value;
		this.triesValue = Math.max(0, Math.floor(tries));
		this.finalRoundValue = finalRound;
		this.arcadeLostValue = false;
	}

	/** The rules in force: the arcade is always plain Pac-Man. */
	private get rulesProfile(): GameProfile {
		return this.secretModeValue ? 'pacman' : this.profileValue;
	}

	setHellMode(value: boolean): void {
		this.hellModeValue = value;
		this.ghosts.setVisible(!value);
	}

	/** The station: an energizer gives its points but frightens nobody (nothing dies there). */
	setStationMode(value: boolean): void {
		this.stationModeValue = value;
	}

	get stationMode(): boolean {
		return this.stationModeValue;
	}

	/** The station: a touch goes to `handler` (the station's rules), never to a death. */
	setStationHit(handler: ((ghost: GhostModel) => void) | null): void {
		this.stationHit = handler;
	}

	reset(): void {
		this.clearBlitz();
		this.livesValue = 3;
		this.deathsValue = 0;
		this.powerTimerValue = 0;
		this.chainValue = 0;
		this.gameOverValue = false;
		this.completedValue = false;
		this.deathActiveValue = false;
		this.hellDefeatValue = false;
		this.resultValue = 'none';
		this.nextLifeThresholdValue = SCORE_TABLE.firstLifeThreshold;
		this.lastDeathReasonValue = 'none';
		this.ghosts.setPowerActive(false);
		this.ghosts.setVisible(!this.hellModeValue);
	}

	/** What can shield the hero from the ghosts' touch (the mask of `AbilityService`). */
	setShield(source: { readonly shieldsHero: boolean } | null): void {
		this.shield = source;
	}

	setProfile(profile: GameProfile): void {
		this.profileValue = profile;
	}

	update(dt: number): void {
		if (!Number.isFinite(dt) || dt < 0) {
			console.error('CombatService.update', 'invalid delta time', dt);
			return;
		}

		if (this.gameOverValue || this.completedValue || this.deathActiveValue) {
			return;
		}

		this.checkLifeRewards();

		if (this.hellModeValue) {
			return;
		}
		for (const [kind, seconds] of this.blitzCooling) {
			if (seconds <= dt + 1e-8) this.blitzCooling.delete(kind);
			else this.blitzCooling.set(kind, seconds - dt);
		}

		// the station ends at its hatch, not with the last dot
		if (this.progress.remainingDots <= 0 && !this.stationModeValue) {
			this.completeLevel();
			return;
		}

		if (this.blitzSnapping) {
			this.blitzSnapLeft = Math.max(0, this.blitzSnapLeft - dt);
			if (this.blitzSnapLeft <= 1e-8) {
				this.blitzSnapLeft = 0;
				this.detonateBlitzMarks();
				this.player.setMovementLocked(false);
			}
			return;
		}

		const activated = this.progress.consumePendingEnergizer() && !this.stationModeValue;
		if (activated) {
			this.activatePower();
		}

		if (this.rulesProfile === 'ms-pacman') {
			const overdrive = this.hypnosis.overdriveActive;
			this.hypnosis.update(dt, this.ghosts);
			if (overdrive && !this.hypnosis.overdriveActive) {
				// her overdrive's end is the power's end for the music too
				this.events.emit('audio:cue', { cue: 'power-end' });
				debugLog(this.events, 'state', 'power ends');
			}
		} else if (this.powerTimerValue > 0 && !(activated && this.blitzRules)) {
			// Include contacts from the last powered movement before the snap begins.
			if (this.blitzActive && dt >= this.powerTimerValue) this.markBlitzContacts();
			this.powerTimerValue = Math.max(0, this.powerTimerValue - dt);

			if (this.powerTimerValue <= 0) {
				if (this.blitzRules) this.startBlitzSnap();
				else this.ghosts.endFrightened();
				this.events.emit('audio:cue', { cue: 'power-end' });
				debugLog(this.events, 'state', 'power ends');
			}
		}

		this.ghosts.setPowerActive(!this.blitzRules && this.powerTimerValue > 0);
		this.player.setRageSpeed(this.blitzActive ? BLITZ_TIME.playerRate : 1);
		this.nearMiss.tick(dt);
		if (!this.blitzSnapping) this.checkCollisions();
	}

	debugComplete(): void {
		if (this.completedValue || this.gameOverValue || this.deathActiveValue) {
			return;
		}

		if (this.hellModeValue) {
			this.completeHellLevel();
			return;
		}

		this.completeLevel();
	}

	debugKill(): void {
		if (this.deathActiveValue || this.gameOverValue || this.completedValue) {
			return;
		}

		if (this.hellModeValue) {
			this.killPlayerInHell();
			return;
		}

		this.handleDeath('debug');
	}

	killPlayerInHell(): void {
		if (this.deathActiveValue || this.gameOverValue || this.completedValue) {
			return;
		}

		this.lastDeathReasonValue = 'abyss';
		debugLog(this.events, 'damage', 'player falls into the abyss');

		console.warn('CombatService.killPlayerInHell', 'player death in hell level', {
			lives: this.livesValue
		});

		this.deathsValue += 1;
		this.deathActiveValue = true;
		this.hellDefeatValue = true;
		this.events.emit('audio:cue', { cue: 'death' });
	}

	/** Ends the boss level as a win; `bonusLife` when the player took the boss's heart. */
	completeHellLevel(bonusLife = false): void {
		if (this.completedValue || this.gameOverValue || this.deathActiveValue) {
			return;
		}

		if (bonusLife) {
			this.awardExtraLife();
		}
		this.completedValue = true;
		this.resultValue = 'win';
		this.scoreModel.add(SCORE_TABLE.hellBossDefeated);
	}

	finishDeath(): void {
		if (!this.deathActiveValue) {
			return;
		}

		this.deathActiveValue = false;

		if (this.secretModeValue ? this.triesValue > 0 : this.livesValue > 0) {
			this.player.reset();
			this.ghosts.reset();
		}
	}

	nextLevel(): void {
		this.clearBlitz();
		this.deathsValue = 0;
		this.powerTimerValue = 0;
		this.chainValue = 0;
		this.gameOverValue = false;
		this.completedValue = false;
		this.deathActiveValue = false;
		this.hellDefeatValue = false;
		this.resultValue = 'none';
		this.lastDeathReasonValue = 'none';
		this.ghosts.setPowerActive(false);
		this.ghosts.setVisible(!this.hellModeValue);
	}

	/** Dev: adds (or removes) lives; never below one. */
	debugAddLives(delta: number): void {
		if (!Number.isFinite(delta)) {
			return;
		}
		this.livesValue = Math.max(1, this.livesValue + Math.trunc(delta));
	}

	/** Dev: the energizer effect (or the Ms. Pac-Man overdrive) now. */
	debugPower(): void {
		if (this.hellModeValue) {
			return;
		}
		this.activatePower();
	}

	private checkLifeRewards(): void {
		while (this.scoreModel.score >= this.nextLifeThresholdValue) {
			this.awardExtraLife();

			if (this.nextLifeThresholdValue === SCORE_TABLE.firstLifeThreshold) {
				this.nextLifeThresholdValue = SCORE_TABLE.lifeThresholdStep;
			} else {
				this.nextLifeThresholdValue += SCORE_TABLE.lifeThresholdStep;
			}
		}
	}

	private awardExtraLife(): void {
		this.livesValue += 1;
		const p = this.player.position;
		this.events.emit('fx:event', { kind: 'extra-life', x: p.x, y: p.y });
		debugLog(this.events, 'spawn', 'extra life', this.livesValue);
	}

	private activatePower(): void {
		if (this.rulesProfile === 'ms-pacman') {
			this.hypnosis.startOverdrive(this.ghosts);
			this.events.emit('audio:cue', { cue: 'power-start' });
			debugLog(this.events, 'state', 'power starts', this.powerDurationValue);
			return;
		}

		const alreadyBlitz = this.blitzActive;
		this.powerTimerValue = this.powerDurationValue;
		this.chainValue = 0;
		if (this.blitzRules) {
			this.player.setRageSpeed(BLITZ_TIME.playerRate);
			this.nearMiss.clear();
		} else {
			this.ghosts.frightenActive();
			this.ghosts.setPowerActive(true);
		}
		if (alreadyBlitz) return;
		this.events.emit('audio:cue', { cue: 'power-start' });
		debugLog(this.events, 'state', 'power starts', this.powerDurationValue);
	}

	private checkCollisions(): void {
		const position = this.player.position;
		if (this.stationModeValue) {
			// the station: nothing is eaten, a fleeing creature cannot hurt, a hunting one costs HP
			if (this.player.isInvulnerable) {
				return;
			}
			const ghost = stationContact(position, this.ghosts.list);
			if (ghost) {
				this.stationHit?.(ghost);
			}
			return;
		}
		const untouchable = this.player.isInvulnerable || Boolean(this.shield?.shieldsHero);
		if (this.blitzActive) {
			this.markBlitzContacts();
			return;
		}
		const dangerous =
			this.blitzCooling.size === 0
				? this.ghosts.list
				: this.ghosts.list.filter((ghost) => !this.isBlitzCooling(ghost.kind));
		const contact =
			this.rulesProfile === 'ms-pacman'
				? msContact(position, untouchable, this.hypnosis.overdriveActive, this.ghosts.list)
				: classicContact(position, untouchable, dangerous, (ghost, d2) =>
						this.nearMiss.observe(ghost, d2, position)
					);
		if (!contact) {
			return;
		}
		if (contact.kind === 'eat') {
			this.eatGhost(contact.ghost);
		} else if (contact.kind === 'overdrive') {
			const previous = this.hypnosis.hypnotizedKind;
			this.hypnosis.handleContact(contact.ghost.kind, this.ghosts);
			if (previous !== this.hypnosis.hypnotizedKind) {
				this.events.emit('fx:event', { kind: 'kira-charm', ...contact.ghost.position });
			}
		} else {
			this.handleDeath(`ghost:${contact.ghost.kind}${contact.enraged ? ':enraged' : ''}`);
		}
	}

	private markBlitzContacts(): void {
		const position = this.player.position;
		for (const ghost of this.ghosts.list) {
			const at = ghost.position;
			const contact =
				(at.x - position.x) ** 2 + (at.y - position.y) ** 2 <= ACTOR_CONTACT_DISTANCE_SQ;
			if (ghost.state !== 'active' || this.blitzMarks.has(ghost.kind) || !contact) continue;
			this.blitzMarks.add(ghost.kind);
			this.hitStopValue = BLITZ_TIME.tagHitStop;
			this.events.emit('fx:event', { kind: 'blitz-tag', ...at });
			this.lairCode?.register(ghost.kind);
		}
	}

	private startBlitzSnap(): void {
		this.blitzSnapLeft = BLITZ_TIME.snapSeconds;
		this.player.setMovementLocked(true);
		this.events.emit('fx:event', { kind: 'blitz-snap', ...this.player.position });
	}

	private detonateBlitzMarks(): void {
		const targets = [];
		for (const ghost of this.ghosts.list) {
			if (!this.blitzMarks.has(ghost.kind) || ghost.state !== 'active') continue;
			this.blitzCooling.set(ghost.kind, BLITZ_TIME.coolingSeconds);
			targets.push({ ...ghost.position });
		}
		this.blitzMarks.clear();
		this.events.emit('fx:event', { kind: 'blitz-detonate', ...this.player.position, targets });
	}

	private eatGhost(ghost: GhostModel): void {
		const points = this.chainPoints();
		this.scoreModel.add(points);
		debugLog(this.events, 'damage', `ghost ${ghost.kind} eaten`, points);
		this.chainValue = Math.min(3, this.chainValue + 1);
		const at = ghost.position;
		this.events.emit('fx:event', {
			kind: 'ghost-eaten',
			x: at.x,
			y: at.y,
			points,
			ghost: ghost.kind
		});
		this.hitStopValue = HIT_STOP;
		this.ghosts.toEyes(ghost);
		this.events.emit('audio:cue', { cue: 'ghost-eaten' });

		if (this.lairCode) {
			this.lairCode.register(ghost.kind);
		}
	}

	private chainPoints(): number {
		const points = SCORE_TABLE.ghostChain[this.chainValue];

		if (typeof points === 'number' && Number.isFinite(points) && points > 0) {
			return points;
		}

		console.error('CombatService.chainPoints', 'missing chain score', { chain: this.chainValue });

		const first = SCORE_TABLE.ghostChain[0];

		if (typeof first === 'number' && Number.isFinite(first) && first > 0) {
			return first;
		}

		return 0;
	}

	private completeLevel(): void {
		this.completedValue = true;
		this.resultValue = 'win';
		this.clearPower();
		this.clearMsMode();

		if (this.secretModeValue) {
			this.scoreModel.add(ARCADE.roundBonus + (this.finalRoundValue ? ARCADE.finalBonus : 0));
		} else {
			this.scoreModel.add(SCORE_TABLE.levelClear);

			if (this.deathsValue === 0 && this.progress.destroyedDots === 0) {
				this.scoreModel.add(SCORE_TABLE.perfectClear);
			}
		}
	}

	private handleDeath(reason: string): void {
		if (this.deathActiveValue || this.gameOverValue || this.completedValue) {
			return;
		}

		const safeReason = typeof reason === 'string' && reason.length > 0 ? reason : 'unknown';
		this.lastDeathReasonValue = safeReason;

		if (this.secretModeValue) {
			// the arcade spends its own tries; the last one sends the player back
			this.deathsValue += 1;
			this.triesValue = Math.max(0, this.triesValue - 1);
			debugLog(this.events, 'damage', `arcade try lost (${safeReason})`, this.triesValue);
			this.clearPower();
			this.deathActiveValue = true;
			this.events.emit('audio:cue', { cue: 'death' });
			this.arcadeLostValue = this.triesValue <= 0;
			return;
		}

		console.warn('CombatService.handleDeath', 'player death', {
			reason: safeReason,
			lives: this.livesValue
		});

		this.nearMiss.clear();
		this.deathsValue += 1;
		this.livesValue = Math.max(0, this.livesValue - 1);
		debugLog(this.events, 'damage', `player died (${safeReason})`, this.livesValue);
		this.clearPower();
		this.clearMsMode();
		this.deathActiveValue = true;
		this.events.emit('audio:cue', { cue: 'death' });

		if (this.livesValue <= 0) {
			this.gameOverValue = true;
			this.resultValue = 'lose';
			this.events.emit('audio:cue', { cue: 'lose' });
		}
	}

	private clearPower(): void {
		if (this.powerTimerValue > 0) {
			this.events.emit('audio:cue', { cue: 'power-end' });
		}

		this.powerTimerValue = 0;
		this.chainValue = 0;
		this.ghosts.endFrightened();
		this.ghosts.setPowerActive(false);
		this.clearBlitz();
	}

	private clearBlitz(): void {
		if (this.blitzSnapping) this.player.setMovementLocked(false);
		this.blitzSnapLeft = 0;
		this.hitStopValue = 0;
		this.blitzMarks.clear();
		this.blitzCooling.clear();
		this.player.setRageSpeed(1);
	}

	private clearMsMode(): void {
		if (this.rulesProfile !== 'ms-pacman') {
			return;
		}

		if (this.hypnosis.overdriveActive) {
			this.events.emit('audio:cue', { cue: 'power-end' });
		}
		this.hypnosis.reset();
		this.ghosts.setMsOverdrive(false);
	}
}
