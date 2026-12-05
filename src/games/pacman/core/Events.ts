import type { GhostKind } from '../logic/actors/GhostModel';
import type { StationSound } from '../audio/StationSynth';

export type PacmanStateName =
	'menu' | 'ready' | 'playing' | 'paused' | 'death' | 'level-clear' | 'world-shift' | 'game-over';

export type PacmanGameResult = 'none' | 'win' | 'lose';

export type PacmanProfile = 'pacman' | 'ms-pacman';

export type PacmanAudioCue =
	| 'intro'
	| 'dot'
	| 'energizer'
	| 'power-start'
	| 'power-end'
	| 'ghost-eaten'
	| 'death'
	| 'lose'
	| 'win'
	| 'fruit-spawn'
	| 'fruit-collect'
	| 'fruit-expire'
	| 'egg-spawn'
	| 'egg-collect'
	| 'exit-open'
	| 'exit-enter'
	| 'teleport'
	| 'bonus-life'
	/** An ability token taken into the slot, an ability spent, a press refused. */
	| 'ability-take'
	| 'ability-use'
	| 'ability-fizzle'
	/** The arcade's intermission starts. */
	| 'intermission';

export interface PacmanStateChangedPayload {
	state: PacmanStateName;
}

/** What the hell's dial holds: the item in hand, or the BFG once the food has charged it. */
export type PacmanHellWeapon = 'bfg' | 'plasma' | 'berserk' | '';

export interface PacmanHellHud {
	hp: number;
	hpMax: number;
	bossHp: number;
	bossHpMax: number;
	bossPhase: number;
	weapon: PacmanHellWeapon;
	/** Seconds until the berserk can rush again, rounded to 0.1. */
	berserk: number;
}

export interface PacmanHudPayload {
	score: number;
	lives: number;
	dots: number;
	power: number;
	mode: PacmanProfile;
	result: PacmanGameResult;
	level: number;
	/** Present only on the hell level. */
	hell: PacmanHellHud | null;
}

export interface PacmanAudioCuePayload {
	cue: PacmanAudioCue;
}

/** Dev log channels (the log panel filters by them). */
export type PacmanDebugChannel = 'damage' | 'debuff' | 'state' | 'spawn' | 'input' | 'boss';

/** One dev log line; emitted only in dev builds (`logic/debug/debugLog`). */
export interface PacmanDebugLogPayload {
	channel: PacmanDebugChannel;
	text: string;
	value?: number;
}

/**
 * Gameplay moments the renderer turns into effects (pop-ups, bursts, rings, shake).
 * Positions are tile-centre coordinates; `points` is what the moment scored.
 */
export type PacmanFx =
	| { kind: 'ghost-eaten'; x: number; y: number; points: number; ghost: GhostKind }
	| { kind: 'energizer'; x: number; y: number }
	| { kind: 'blitz-tag'; x: number; y: number }
	| { kind: 'kira-charm'; x: number; y: number }
	| { kind: 'blitz-snap'; x: number; y: number }
	| {
			kind: 'blitz-detonate';
			x: number;
			y: number;
			targets: ReadonlyArray<{ x: number; y: number }>;
	  }
	| { kind: 'fruit'; x: number; y: number; points: number }
	| { kind: 'egg'; x: number; y: number; points: number }
	| { kind: 'extra-life'; x: number; y: number }
	/** The hero went through a tunnel: from (x, y) to (tx, ty). */
	| { kind: 'teleport'; x: number; y: number; tx: number; ty: number }
	/** A clone of the echo riot was caught by a ghost. */
	| { kind: 'echo-pop'; x: number; y: number }
	/** An ability token went into the slot. */
	| { kind: 'ability-take'; x: number; y: number }
	/** The ability key was pressed when the ability cannot be spent (power on, nobody in reach). */
	| { kind: 'ability-fizzle'; x: number; y: number }
	/** The mask goes on (or comes off) the hero. */
	| { kind: 'mask'; x: number; y: number; on: boolean }
	/** The shock's discharge: one link from its source to each ghost struck. */
	| {
			kind: 'shock';
			x: number;
			y: number;
			links: ReadonlyArray<{ x0: number; y0: number; x1: number; y1: number }>;
	  }
	/** The station: a creature's touch cost him one of his HP. */
	| { kind: 'hit'; x: number; y: number }
	/** A ghost brushed past Pac-Man and he got away: from the ghost (gx, gy) to him. */
	| { kind: 'near-miss'; x: number; y: number; gx: number; gy: number; ghost: GhostKind };

export type PacmanEventMap = {
	'ui:stateChanged': PacmanStateChangedPayload;
	'ui:hudChanged': PacmanHudPayload;
	'audio:cue': PacmanAudioCuePayload;
	/** The station's own sounds (its plays, the lurker, a hit, the escape). */
	'audio:station': { readonly sound: StationSound };
	'debug:log': PacmanDebugLogPayload;
	'fx:event': PacmanFx;
};
