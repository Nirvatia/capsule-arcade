import { GRID_DOOM } from '../../../src/games/pacman/config/mazes/doom';
import {
	DOOM_ATTACK_KINDS,
	type DoomAttackKind
} from '../../../src/games/pacman/logic/doom/DoomAttackCore';
import * as tune from '../../../src/games/pacman/logic/doom/DoomBalance';
import type { DoomBossService } from '../../../src/games/pacman/logic/doom/DoomBossService';
import type { DoomHazard } from '../../../src/games/pacman/logic/doom/DoomHazards';
import type { DoomPickupKind } from '../../../src/games/pacman/logic/doom/DoomPickupModel';
import type {
	DoomBfgShot,
	DoomBfgTracer,
	DoomFxEvent
} from '../../../src/games/pacman/logic/doom/DoomWeaponService';
import { seasonForLevel } from '../../../src/games/pacman/logic/level/SeasonCatalog';
import { GridModel, type GridPoint } from '../../../src/games/pacman/logic/maze/GridModel';
import { GridService } from '../../../src/games/pacman/logic/maze/GridService';
import { RebelHero } from '../../../src/games/pacman/render/actors/hero/RebelHero';
import {
	drawRebel,
	REBEL_BODY_RATIO,
	type RebelPose
} from '../../../src/games/pacman/render/actors/hero/rebelArt';
import { paintRebelCharge } from '../../../src/games/pacman/render/actors/hero/rebelFx';
import {
	ABYSS_AT_REST,
	abyssFrame,
	drawAbyssAir,
	drawAbyssFloor
} from '../../../src/games/pacman/render/doom/abyssLair';
import { block, sealLocked, sealWarn } from '../../../src/games/pacman/render/doom/attackArt';
import {
	bloodBlinkScene,
	drawBlinkBoss,
	drawBlinkPools
} from '../../../src/games/pacman/render/doom/BloodBlinkView';
import * as bossArt from '../../../src/games/pacman/render/doom/bossArt';
import {
	drawCrystalCore,
	drawCrystalSocket
} from '../../../src/games/pacman/render/doom/crystalEnergizer';
import { DoomCombatView } from '../../../src/games/pacman/render/doom/DoomCombatView';
import { DoomFxView } from '../../../src/games/pacman/render/doom/DoomFxView';
import { DoomWorld } from '../../../src/games/pacman/render/doom/DoomWorld';
import {
	bossDeath,
	drawHellExit,
	drawHellHeart,
	slowHands
} from '../../../src/games/pacman/render/doom/finaleArt';
import { drawStingBolt } from '../../../src/games/pacman/render/doom/fleshKit';
import {
	drawBoss,
	drawGhost,
	drawImp,
	type BossMode,
	type BossState
} from '../../../src/games/pacman/render/doom/hellActors';
import {
	HellBlinkyView,
	type BossSnapshot
} from '../../../src/games/pacman/render/doom/HellBlinkyView';
import {
	drawPickupPad,
	drawPickupVisual,
	PICKUP_ARRIVAL
} from '../../../src/games/pacman/render/doom/pickupSpawnArt';
import { WeaponFxView } from '../../../src/games/pacman/render/doom/WeaponFxView';
import * as w from '../../../src/games/pacman/render/doom/weaponArt';
import type { GridLayout } from '../../../src/games/pacman/render/maze/GridView';
import { MeadowWorld } from '../../../src/games/pacman/render/seasons/meadow/MeadowWorld';
import { meadowThemeFor } from '../../../src/games/pacman/render/seasons/meadow/meadowThemes';
import {
	EMBER_PALETTE,
	LevelDecay
} from '../../../src/games/pacman/render/transitions/decay/LevelDecay';
import { SeasonTurn } from '../../../src/games/pacman/render/transitions/seasonTurn/SeasonTurn';
import { SEASON_TURN_TOTAL } from '../../../src/games/pacman/render/transitions/seasonTurn/seasonTurnTimeline';

export interface Stage {
	readonly ctx: CanvasRenderingContext2D;
	readonly tile: number;
	readonly width: number;
	readonly height: number;
	readonly layout: GridLayout;
	X(x: number): number;
	Y(y: number): number;
}

type Paint = (stage: Stage) => void;
type Frame = readonly [caption: string, draw: Paint];

export interface Clip {
	readonly id: string;
	readonly title: string;
	readonly focus: GridPoint;
	readonly width: number;
	readonly duration: number;
	readonly cues: readonly (readonly [time: number, label: string])[];
	draw(stage: Stage, time: number): void;
}

function clip(
	id: string,
	title: string,
	duration: number,
	cues: Clip['cues'],
	draw: Clip['draw'],
	focus = corridor,
	width = 8.6
): Clip {
	return { id, title, focus, width, duration, cues, draw };
}

const unit = (value: number) => Math.max(0, Math.min(1, value));
const step = 1 / 60;

export interface Row {
	readonly id: string;
	readonly title: string;
	readonly focus: GridPoint;
	readonly width?: number;
	readonly frames: readonly [Frame, Frame, Frame];
}

const corridorRow = 10;
const corridor = { x: 12.5, y: corridorRow + 0.5 };
const junction = { x: 8.5, y: corridor.y };
const lair = { x: 12.5, y: 13.5 };
const grid = new GridService(new GridModel(GRID_DOOM));

function row(
	id: string,
	title: string,
	frames: Row['frames'],
	focus = corridor,
	width?: number
): Row {
	return { id, title, focus, width, frames };
}

function boss(
	stage: Stage,
	override: Partial<BossSnapshot> = {},
	time = 0.45,
	view = new HellBlinkyView()
): void {
	view.draw(
		stage.ctx,
		{
			...corridor,
			phase: 3,
			state: 'CHASE',
			dir: 'RIGHT',
			shape: 'normal',
			alpha: 1,
			intro: 1,
			progress: 0,
			look: 0,
			hit: 0,
			echo: false,
			...override
		},
		stage.layout,
		time
	);
}

function hero(
	stage: Stage,
	x: number,
	y = corridor.y,
	pose: Partial<RebelPose> = {},
	time = 0.45
): void {
	drawRebel(stage.ctx, stage.X(x), stage.Y(y), stage.tile, time, {
		hero: 'blitz',
		look: { x: 1, y: 0 },
		vx: 1,
		...pose
	});
}

function at(stage: Stage, p = corridor) {
	return [stage.ctx, stage.X(p.x), stage.Y(p.y), stage.tile] as const;
}

const orb = new DoomFxView();
let orbTime = -1;

function projectile(
	stage: Stage,
	time: number,
	start: number,
	end: number,
	from: number,
	to: number
): void {
	const shotAt = (t: number): DoomBfgShot => ({
		x: from + (to - from) * unit((t - start) / (end - start)),
		y: corridor.y,
		vx: (to - from) / (end - start),
		vy: 0,
		life: end - t
	});
	if (time < orbTime) orb.update(10, []);
	if (time < orbTime || orbTime < start) orbTime = start;
	for (; orbTime + step <= time; orbTime += step)
		orb.update(step, orbTime < end ? [shotAt(orbTime)] : []);
	if (time < start) return;
	const shots = time < end ? [shotAt(time)] : [];
	const tracers: DoomBfgTracer[] =
		shots.length && time > start + 0.09
			? [{ x: shots[0].x, y: corridor.y, dx: 0, dy: -1, length: 1.25, timer: 0.21 }]
			: [];
	orb.draw(stage.ctx, stage.layout, shots, tracers, true);
}

const particleClips = new Map<
	string,
	{ age: number; particles: DoomFxView; paint: WeaponFxView }
>();

function effect(
	stage: Stage,
	kind: DoomFxEvent['kind'],
	age: number,
	detail?: string,
	place = corridor
): void {
	if (age < 0) return;
	const key = [kind, detail, place.x, place.y].join(':');
	let sample = particleClips.get(key);
	if (!sample || age < sample.age) {
		const event: DoomFxEvent = { kind, ...place, detail, dx: 1 };
		sample = { age: 0, particles: new DoomFxView(), paint: new WeaponFxView() };
		sample.particles.spawn(event);
		sample.paint.spawn(event);
		particleClips.set(key, sample);
	}
	for (; sample.age + step <= age; sample.age += step) {
		sample.particles.update(step, []);
		sample.paint.update(step);
	}
	sample.particles.drawGround(stage.ctx, stage.layout);
	sample.particles.draw(stage.ctx, stage.layout, [], []);
	sample.paint.draw(stage.ctx, stage.layout);
	sample.particles.drawHurt(stage.ctx, stage.width, stage.height);
}

// Fixed snapshots feed the game's combat painter. The sheets don't run the boss or move the player.
function combat(
	stage: Stage,
	snapshot: Partial<DoomBossService>,
	time: number,
	view = new DoomCombatView()
): void {
	const state = {
		corruption: 0,
		hazardList: [],
		pendingSealList: [],
		voidCellList: [],
		minionList: [],
		state: 'CHASE',
		...snapshot
	} as DoomBossService;
	view.drawGround(stage.ctx, state, grid, stage.layout, time);
	view.drawAir(stage.ctx, state, stage.layout, time);
}

function hazard(
	kind: DoomHazard['kind'],
	tiles: GridPoint[],
	time: number,
	warn: number,
	active: number,
	warnVisible = warn
): DoomHazard[] {
	if (time >= warn + active) return [];
	return [
		{
			kind,
			axis: kind === 'rift' ? 'x' : null,
			tiles,
			keys: new Set(tiles.map(({ x, y }) => x + ',' + y)),
			warn: Math.max(0, warn - time),
			warnVisible,
			warnTotal: warn,
			active: Math.min(active, warn + active - time),
			activeTotal: active,
			hit: false
		}
	];
}

type MovingBoss = (t: number) => Partial<BossSnapshot>;

function dashActor(pose: MovingBoss): Clip['draw'] {
	const scratch = document.createElement('canvas');
	scratch.width = scratch.height = 1;
	const scratchCtx = scratch.getContext('2d')!;
	let view = new HellBlinkyView();
	let previous = -1;
	return (stage, time) => {
		const frame = Math.floor(time * 60);
		if (previous > frame) {
			view = new HellBlinkyView();
			previous = -1;
		}
		for (let i = Math.min(previous + 1, frame); i <= frame; i++) {
			const t = i * step;
			boss(i === frame ? stage : { ...stage, ctx: scratchCtx }, pose(t), t, view);
		}
		previous = frame;
	};
}

function dashPose(
	t: number,
	start: number,
	end: number,
	from: number,
	to: number
): Partial<BossSnapshot> {
	const active = unit((t - start) / (end - start));
	return {
		x: from + (to - from) * active,
		dir: to > from ? 'RIGHT' : 'LEFT',
		look: to > from ? 0 : Math.PI,
		state: t < start ? 'TELEGRAPH' : t < end ? 'ACTIVE' : 'RECOVER',
		shape: t < end ? 'wedge' : 'normal',
		progress: t < start ? unit(t / start) : active
	};
}

const crossView = new DoomCombatView();
const crossScratch = document.createElement('canvas').getContext('2d')!;

function crossFrame(stage: Stage, time: number): void {
	const warning = tune.CROSS_TELEGRAPH[2];
	const end = warning + tune.CROSS_ACTIVE;
	const state = time < warning ? 'TELEGRAPH' : time < end ? 'ACTIVE' : 'RECOVER';
	const progress = unit(time < warning ? time / warning : (time - warning) / tune.CROSS_ACTIVE);
	const snapshot = {
		state,
		tile: { x: 8, y: corridorRow },
		renderState: {
			...junction,
			shape: 'cross',
			dir: 'DOWN',
			progress,
			alpha: 1,
			scale: 1,
			chaos: 1
		}
	} satisfies Partial<DoomBossService>;
	if (state === 'ACTIVE') {
		const scratch = { ...stage, ctx: crossScratch };
		combat(scratch, { ...snapshot, state: 'RECOVER' }, warning, crossView);
		combat(scratch, snapshot, warning, crossView);
	}
	combat(stage, snapshot, time, crossView);
	boss(
		stage,
		{ ...junction, dir: 'DOWN', look: Math.PI / 2, state, shape: 'cross', progress },
		time
	);
}

function blinkFrame(stage: Stage, time: number, returning: boolean): void {
	const { BLINK_TIMING } = tune;
	const retreat = returning && time >= BLINK_TIMING.breach;
	const entrance = { x: 10, y: corridorRow };
	const scene = bloodBlinkScene({
		origin: { x: 9, y: corridorRow },
		entrance,
		exit: time < BLINK_TIMING.warning ? null : retreat ? entrance : { x: 15, y: corridorRow },
		exitAt: retreat ? BLINK_TIMING.breach : BLINK_TIMING.warning,
		returning: retreat,
		checkedBreach: time >= BLINK_TIMING.breach,
		time
	});
	drawBlinkPools(stage.ctx, scene, stage.layout, grid, time, 'floor');
	drawBlinkPools(stage.ctx, scene, stage.layout, grid, time, 'back');
	drawBlinkBoss(stage.ctx, scene, stage.layout, { x: 15.5, y: corridor.y }, time);
	drawBlinkPools(stage.ctx, scene, stage.layout, grid, time, 'front');
}

function imp(
	stage: Stage,
	kind: 0 | 1 | 2,
	x: number,
	mode: 'walk' | 'spawn' | 'die' | 'scared',
	k: number,
	time = 0.27 + kind * 0.2,
	dir: 'RIGHT' | 'LEFT' = 'RIGHT'
): void {
	drawImp(...at(stage, { x, y: corridor.y }), time, {
		kind,
		mode,
		k,
		dir,
		seed: kind * 0.37
	});
}

function pull(stage: Stage, time: number): void {
	const { PULL_TELEGRAPH: warn, PULL_DURATION } = tune;
	const age = time - warn;
	const left = PULL_DURATION[2] - age;
	const p = { x: 11.6 + 2.85 * unit(age / 3), y: corridor.y };
	const caster = { x: 15.5, y: corridor.y };
	boss(
		stage,
		{
			...caster,
			dir: 'LEFT',
			look: Math.PI,
			shape: 'cast',
			state: age < 0 ? 'TELEGRAPH' : left > 0 ? 'ACTIVE' : 'RECOVER',
			progress: unit(time / warn)
		},
		time
	);
	if (age >= 0) {
		const snapshot = { pullRemaining: left, position: caster } satisfies Partial<DoomBossService>;
		new DoomCombatView().drawPull(stage.ctx, snapshot as DoomBossService, p, stage.layout, time);
	}
	hero(stage, p.x, p.y, { run: age >= 0 && left > 0 ? 1 : 0, dist: time, vx: -1 }, time);
}

const line = Array.from({ length: 7 }, (_, i) => ({ x: 9 + i, y: corridorRow }));
const eruptionCenter = { x: 12.5, y: 8 };
const disc = [
	{ x: 12, y: 7 },
	{ x: 12, y: 8 },
	{ x: 12, y: 9 },
	{ x: 12, y: 10 }
];
const ring = [
	{ x: 10, y: 8 },
	{ x: 14, y: 8 },
	{ x: 10, y: 7 },
	{ x: 14, y: 7 },
	{ x: 12, y: 6 },
	{ x: 10, y: 10 },
	{ x: 14, y: 10 }
];
const dashStart = tune.DASH_TELEGRAPH[2];
const dashEnd = dashStart + 0.57;
const dualStart = tune.SPLIT_TELEGRAPH;
const dualEnd = dualStart + 0.52;
const dash = dashActor((t) => dashPose(t, dashStart, dashEnd, 9.5, 15.6));
const leftDash = dashActor((t) => dashPose(t, dualStart, dualEnd, 8.8, 12.4));
const rightDash = dashActor((t) => ({
	...dashPose(t, dualStart, dualEnd, 16.2, 12.6),
	echo: true,
	alpha: t < dualStart ? unit(t / 0.35) : 1 - unit((t - dualEnd - 0.12) / 0.55)
}));
const crossEnd = tune.CROSS_TELEGRAPH[2] + tune.CROSS_ACTIVE;
const riftWarn = tune.RIFT_TELEGRAPH[2];
const riftEnd = riftWarn + tune.RIFT_ACTIVE;
const sealEnd = tune.SEAL_TELEGRAPH + tune.SEAL_DURATION[2];
const { BLINK_TIMING } = tune;
const blinkEnd = BLINK_TIMING.land + BLINK_TIMING.recover;
const blinkCues: Clip['cues'] = [
	[0, 'Замах'],
	[BLINK_TIMING.jump, 'Прыжок во входную лужу'],
	[BLINK_TIMING.warning, 'Кипящий выход'],
	[BLINK_TIMING.breach, 'Выход из крови'],
	[BLINK_TIMING.land, 'Восстановление']
];

const attackClips: Record<DoomAttackKind, Clip> = {
	dash: clip(
		'dash',
		'Рывок · лавовый шар',
		dashEnd + tune.DASH_RECOVER[2] + 0.7,
		[
			[0, 'Приседание и раскалённый пол'],
			[dashStart, 'Разгон и лавовый след'],
			[dashEnd, 'Остывание и пар']
		],
		dash
	),
	cross: clip(
		'cross',
		'Крест · выброс по коридорам',
		crossEnd + tune.CROSS_RECOVER,
		[
			[0, 'Разметка проходов'],
			[tune.CROSS_TELEGRAPH[2], 'Огненные лучи'],
			[crossEnd, 'Восстановление']
		],
		crossFrame,
		junction
	),
	voidTrail: clip(
		'voidTrail',
		'След пустоты · железные заслонки',
		10.1,
		[
			[0, 'Замах'],
			[tune.VOID_TELEGRAPH, 'Заслонки за боссом'],
			[8, 'Мерцание и затухание']
		],
		(s, t) => {
			const age = t - tune.VOID_TELEGRAPH;
			const duration = tune.VOID_CELL_LIFETIME[2];
			for (const [i, x] of [10, 11, 12, 13, 14].entries()) {
				const a = age - i * 0.24;
				if (a >= 0 && a < duration) {
					const fade = unit(a / 0.14) * unit((duration - a) / tune.VOID_FLICKER);
					block(s.ctx, s.X(x), s.Y(corridorRow), s.tile, t, fade);
				}
			}
			boss(
				s,
				{
					x: 10.5 + 6.1 * unit(age / 1.45),
					state: age < 0 ? 'TELEGRAPH' : 'CHASE',
					shape: 'cast',
					progress: unit(t / tune.VOID_TELEGRAPH)
				},
				t
			);
		},
		corridor,
		10.4
	),
	blink: clip(
		'blink',
		'Кровавый скачок',
		blinkEnd + 0.65,
		blinkCues,
		(s, t) => blinkFrame(s, t, false),
		corridor,
		10.2
	),
	brood: clip(
		'brood',
		'Выводок · импы-клыкачи',
		2.85,
		[
			[0, 'Босс готовит призыв'],
			[tune.BROOD_TELEGRAPH, 'Импы выскакивают из прорезей'],
			[1.45, 'Выводок разбегается']
		],
		(s, t) => {
			const warn = tune.BROOD_TELEGRAPH;
			boss(
				s,
				{
					x: 12.5,
					y: 9.5,
					dir: 'DOWN',
					look: Math.PI / 2,
					state: t < warn ? 'TELEGRAPH' : t < warn + tune.BROOD_RECOVER ? 'ACTIVE' : 'RECOVER',
					shape: 'cast',
					progress: unit(t / warn)
				},
				t
			);
			for (const kind of [0, 1, 2] as const) {
				const age = t - warn - kind * 0.11;
				if (age < 0) continue;
				const travel = unit((age - 0.49) / 1.25) * (kind === 0 ? -1.7 : kind === 1 ? -0.75 : 2);
				imp(
					s,
					kind,
					10.1 + kind * 2.4 + travel,
					age < 0.49 ? 'spawn' : 'walk',
					unit(age / 0.49),
					t,
					kind < 2 ? 'LEFT' : 'RIGHT'
				);
			}
		},
		corridor,
		11
	),
	rift: clip(
		'rift',
		'Разлом · продольный луч',
		riftEnd + tune.RIFT_RECOVER,
		[
			[0, 'Разметка коридора'],
			[riftWarn, 'Сплошной горячий луч'],
			[riftEnd, 'Остывший проход']
		],
		(s, t) => {
			combat(s, { hazardList: hazard('rift', line, t, riftWarn, tune.RIFT_ACTIVE) }, t);
			boss(
				s,
				{
					x: 16.6,
					dir: 'LEFT',
					look: Math.PI,
					shape: 'cast',
					state: t < riftWarn ? 'TELEGRAPH' : t < riftEnd ? 'ACTIVE' : 'RECOVER',
					progress: unit(t / riftWarn)
				},
				t
			);
		},
		corridor,
		10.5
	),
	seal: clip(
		'seal',
		'Печать · временные стены',
		sealEnd + 0.6,
		[
			[0, 'На развилках проступают печати'],
			[tune.SEAL_TELEGRAPH, 'Печати захлопываются'],
			[sealEnd - 0.85, 'Печати гаснут']
		],
		(s, t) => {
			for (const x of [10, 12, 14]) {
				if (t < tune.SEAL_TELEGRAPH)
					sealWarn(s.ctx, s.X(x), s.Y(corridorRow), s.tile, unit(t / tune.SEAL_TELEGRAPH), t);
				else if (t < sealEnd)
					sealLocked(s.ctx, s.X(x), s.Y(corridorRow), s.tile, t, unit((sealEnd - t) / 0.85));
			}
			boss(
				s,
				{
					x: 16.5,
					dir: 'LEFT',
					look: Math.PI,
					state: t < tune.SEAL_TELEGRAPH ? 'TELEGRAPH' : 'RECOVER',
					shape: 'cast',
					progress: unit(t / tune.SEAL_TELEGRAPH)
				},
				t
			);
		},
		corridor,
		10.5
	),
	pull: clip(
		'pull',
		'Стягивание · огненные цепи',
		tune.PULL_TELEGRAPH + tune.PULL_DURATION[2] + 0.55,
		[
			[0, 'Босс готовит захват'],
			[tune.PULL_TELEGRAPH, 'Цепи тянут героя'],
			[tune.PULL_TELEGRAPH + tune.PULL_DURATION[2] - 0.5, 'Цепи слабеют и исчезают']
		],
		pull
	),
	split: clip(
		'split',
		'Двойник · встречный рывок',
		dualEnd + tune.SPLIT_RECOVER + 0.65,
		[
			[0, 'Эхо появляется в другом конце'],
			[dualStart, 'Встречные лавовые шары'],
			[dualEnd, 'Эхо рассеивается']
		],
		(s, t) => {
			leftDash(s, t);
			rightDash(s, t);
		},
		corridor,
		10.3
	),
	eruption: clip(
		'eruption',
		'Извержение · две волны',
		tune.ERUPTION_TELEGRAPH + tune.ERUPTION_WAVE_GAP + tune.ERUPTION_ACTIVE + 0.6,
		[
			[0, 'Разметка двух волн'],
			[tune.ERUPTION_TELEGRAPH, 'Взрыв в центре'],
			[tune.ERUPTION_TELEGRAPH + tune.ERUPTION_WAVE_GAP, 'Внешняя волна']
		],
		(s, t) => {
			const { ERUPTION_TELEGRAPH: warn, ERUPTION_WAVE_GAP: gap, ERUPTION_ACTIVE: live } = tune;
			combat(
				s,
				{
					hazardList: [
						...hazard('eruption', disc, t, warn, live),
						...hazard('eruption', ring, t, warn + gap, live)
					]
				},
				t
			);
			boss(
				s,
				{
					x: 12.5,
					y: 6.5,
					dir: 'DOWN',
					look: Math.PI / 2,
					shape: 'cast',
					state: t < warn ? 'TELEGRAPH' : t < warn + gap + live ? 'ACTIVE' : 'RECOVER',
					progress: unit(t / warn)
				},
				t
			);
		},
		eruptionCenter,
		10.2
	)
};

const blockedBlink = clip(
	'blink-return',
	'Кровавый скачок · возврат',
	blinkEnd + 0.6 + 0.65,
	[
		...blinkCues.slice(0, 3),
		[BLINK_TIMING.breach, 'Выход занят · босс возвращается через вход'],
		[BLINK_TIMING.land + 0.6, 'Восстановление']
	],
	(s, t) => {
		hero(s, 15.5, corridor.y, {}, t);
		blinkFrame(s, t, true);
	},
	corridor,
	10.2
);

function pickup(
	stage: Stage,
	kind: DoomPickupKind,
	age = PICKUP_ARRIVAL,
	x = corridor.x,
	time = 0.7
): void {
	const data = {
		x: stage.X(x),
		y: stage.Y(corridor.y),
		tile: stage.tile,
		kind,
		ready: true,
		age,
		time,
		phase: 0
	};
	drawPickupPad(stage.ctx, data);
	drawPickupVisual(stage.ctx, data);
}

const arsenal = ['berserk', 'plasma', 'bfg', 'medkit'] as const;
const arsenalLabels = ['Берсерк', 'Жало', 'Жерло', 'Аптечка'] as const;
const cues = (labels: readonly string[], interval: number): Clip['cues'] =>
	labels.map((label, index) => [index * interval, label]);

function rush(s: Stage, t: number, counter: boolean): void {
	const start = 0.6;
	const end = 1.15;
	const age = t - start;
	const x = 10.2 + 3.8 * unit(age / (end - start));
	const target = { x: 14.5, y: corridor.y };
	const impact = t - end + 0.055;
	boss(
		s,
		{
			...target,
			hit: impact < 0 ? 0 : 1 - unit(impact / 0.36),
			state: counter && t < end ? 'ACTIVE' : 'CHASE',
			dir: 'LEFT',
			look: Math.PI
		},
		t
	);
	if (t < start || t >= end) {
		hero(s, x, corridor.y, { faceMode: counter && t < start ? 'focus' : undefined }, t);
		if (counter && t < start) w.counterReady(...at(s, { x, y: corridor.y }), t);
	} else {
		w.rushTrail(...at(s, { x, y: corridor.y }), 'RIGHT', unit(age / 0.12), counter);
		w.rushSaw(...at(s, { x, y: corridor.y }), t, counter);
	}
	effect(s, 'rush-hit', impact, counter ? 'counter' : undefined, target);
}

function sting(s: Stage, t: number, target: 'boss' | 'wall' | 'imp'): void {
	const start = 0.28;
	const from = target === 'wall' ? 18.5 : 10.1;
	const to = target === 'wall' ? 23.03 : 14.1;
	const y = corridor.y;
	const end = 0.72;
	const age = t - end;
	hero(s, from, y, { faceMode: t < end ? 'focus' : undefined }, t);
	if (t >= start && t < start + 0.14)
		w.stingMuzzle(...at(s, { x: from, y }), 'RIGHT', (t - start) / 0.14);
	if (t >= start && t < end)
		drawStingBolt(
			...at(s, { x: from + 0.65 + (to - from - 0.65) * unit((t - start) / (end - start)), y }),
			'RIGHT'
		);
	if (target === 'boss') boss(s, { x: to, hit: age < 0 ? 0 : 1 - unit(age / 0.38) }, t);
	if (target === 'imp' && age < 0.7)
		imp(s, 1, to, age < 0 ? 'walk' : 'die', unit(age / 0.7), t, 'LEFT');
	effect(s, 'sting-hit', age, target, { x: to, y });
}

function maw(s: Stage, t: number, vulnerable: boolean): void {
	const from = 9.5;
	const to = 14.4;
	const y = corridor.y;
	const fire = 0.82;
	const hit = 1.3;
	const wall = 1.56;
	const charge = unit(t / fire);
	hero(s, from, y, { faceMode: t < fire ? 'focus' : undefined, bfgRim: t < fire ? charge : 0 }, t);
	if (t < fire) paintRebelCharge(...at(s, { x: from, y }), 0, t, charge);
	boss(
		s,
		{
			x: to,
			state: vulnerable ? 'STUNNED' : 'CHASE',
			hit: t < hit ? 0 : 1 - unit((t - hit) / 0.38)
		},
		t
	);
	projectile(s, t, fire, vulnerable ? wall : hit, from + 0.65, vulnerable ? 16.3 : to);
	effect(s, 'bfg-fire', t - fire, undefined, { x: from, y });
	effect(s, 'maw-hit', t - hit, vulnerable ? 'full' : 'glance', { x: to, y });
	effect(s, 'bfg-impact', vulnerable ? t - wall : t - hit, undefined, {
		x: vulnerable ? 16.3 : to,
		y
	});
}

const stingCues: Clip['cues'] = [
	[0, 'Герой целится'],
	[0.28, 'Вспышка ствола и болт'],
	[0.72, 'Попадание']
];
const mawCues: Clip['cues'] = [
	[0, 'Заряд'],
	[0.82, 'Выстрел · орб и трассер'],
	[1.3, 'Удар и взрыв орба']
];
export const weapons: readonly Clip[] = [
	clip('loadout', 'Предметы на поле', 3.2, [[0, 'Берсерк · Жало · Жерло · аптечка']], (s, t) => {
		for (const [i, kind] of arsenal.entries()) pickup(s, kind, PICKUP_ARRIVAL, 9.5 + i * 2, t);
	}),
	clip(
		'berserk',
		'Берсерк · рывок',
		2,
		[
			[0, 'Берсерк готов'],
			[0.6, 'Кровавый вихрь'],
			[1.1, 'Удар']
		],
		(s, t) => rush(s, t, false),
		corridor,
		10.2
	),
	clip(
		'counter',
		'Берсерк · контрудар',
		2,
		[
			[0, 'Золотое окно контрудара'],
			[0.6, 'Рывок'],
			[1.1, 'Контрудар']
		],
		(s, t) => rush(s, t, true),
		corridor,
		10.2
	),
	clip(
		'sting-fire',
		'Жало · попадание в босса',
		1.65,
		stingCues,
		(s, t) => sting(s, t, 'boss'),
		corridor,
		10.2
	),
	clip(
		'sting-wall',
		'Жало · попадание в стену',
		1.65,
		stingCues,
		(s, t) => sting(s, t, 'wall'),
		{ x: 20.5, y: corridor.y },
		10.2
	),
	clip(
		'sting-imp',
		'Жало · попадание в импа',
		1.65,
		stingCues,
		(s, t) => sting(s, t, 'imp'),
		corridor,
		10.2
	),
	clip(
		'maw-fire',
		'Жерло · слабое попадание',
		2.45,
		mawCues,
		(s, t) => maw(s, t, false),
		corridor,
		10.8
	),
	clip(
		'maw-hits',
		'Жерло · удар по оглушённому боссу',
		2.55,
		mawCues,
		(s, t) => maw(s, t, true),
		corridor,
		10.8
	),
	...arsenal.map((kind, i) =>
		clip(
			kind + '-pickup',
			arsenalLabels[i] + ' · появление и подбор',
			kind === 'medkit' ? 2 : 3.15,
			kind === 'medkit'
				? [
						[0, 'Появление'],
						[1.12, 'Лечение']
					]
				: [
						[0, 'Имплозия и подъём'],
						[1.12, 'Вспышка подбора'],
						[2.15, 'Исчерпанное оружие улетает']
					],
			(s, t) => {
				const take = 1.12;
				if (t < take) pickup(s, kind, t, corridor.x, t);
				hero(s, 10.2 + 2.3 * unit((t - 0.72) / (take - 0.72)), corridor.y, {}, t);
				effect(s, 'pickup', t - take, kind);
				if (kind !== 'medkit') effect(s, 'spent', t - 2.15, kind);
			}
		)
	)
];

function shardX(kind: number, time: number): number {
	return corridor.x + (kind - 1.5) * 1.65 + 0.28 * Math.sin(time * 3 + kind);
}

function shards(
	stage: Stage,
	mode: 'walk' | 'fright' | 'blink' | 'merge',
	time = 0.31,
	gather = 0,
	eaten = 0
): void {
	for (const kind of [0, 1, 2, 3] as const) {
		if (kind >= 4 - eaten) continue;
		const spread = 1 - gather;
		const direction = kind < 2 ? 'RIGHT' : 'LEFT';
		const x = corridor.x + (shardX(kind, time) - corridor.x) * spread;
		const { ctx } = stage;
		ctx.save();
		ctx.globalAlpha *= unit((1 - gather) / 0.12);
		drawGhost(...at(stage, { x, y: corridor.y }), time, {
			dir: direction,
			kind,
			mode,
			k: mode === 'merge' ? gather : 0,
			mergeAngle: kind < 2 ? Math.PI : 0
		});
		ctx.restore();
	}
}

let portalWorld: DoomWorld | undefined;
let portalTime = -1;
function portalFog(stage: Stage, age: number): void {
	if (!portalWorld) {
		portalWorld = new DoomWorld(GRID_DOOM, []);
		portalWorld.resize(640, 520, 1);
	}
	const world = portalWorld;
	if (portalTime < 0 || age < portalTime) {
		for (let i = 0; i < 10; i++) world.update(0.1);
		world.teleportFog(1.5, 12.5);
		portalTime = 0;
	}
	for (; portalTime + step <= age; portalTime += step) world.update(step);
	const origin = world.layout;
	const scale = stage.tile / origin.tileSize;
	stage.ctx.save();
	stage.ctx.translate(
		stage.layout.offsetX - origin.offsetX * scale,
		stage.layout.offsetY - origin.offsetY * scale
	);
	stage.ctx.scale(scale, scale);
	world.drawFx(stage.ctx);
	stage.ctx.restore();
}

function lairFrame(stage: Stage, progress: number, after: number, time: number): void {
	const frame = abyssFrame(progress, after);
	const scale = stage.tile / 32;
	stage.ctx.save();
	stage.ctx.translate(stage.X(0), stage.Y(0));
	stage.ctx.scale(scale, scale);
	stage.ctx.translate(-400, -84);
	drawAbyssFloor(stage.ctx, frame, time);
	drawAbyssAir(stage.ctx, frame, time, { ...lair, phase: 1 });
	stage.ctx.restore();
}

const SCENE_W = 810;
const SCENE_H = 640;
let sampleWorld: DoomWorld | undefined;
let day: { image: HTMLCanvasElement; layout: GridLayout } | undefined;
const makeLayer = (): CanvasRenderingContext2D => {
	const canvas = document.createElement('canvas');
	canvas.width = SCENE_W;
	canvas.height = SCENE_H;
	return canvas.getContext('2d')!;
};

function hellFrame(storm: boolean, night: boolean) {
	const world = (sampleWorld ??= new DoomWorld(GRID_DOOM, []));
	world.resize(SCENE_W, SCENE_H, 1);
	world.setMood(storm, night);
	for (let i = 0; i < 80; i++) world.update(1 / 60);
	const c = makeLayer();
	world.drawWorld(c, ABYSS_AT_REST);
	world.drawMood(c, night ? [{ x: 12.5, y: corridor.y, r: 5.3, a: 0.85, tint: 0xffe2b0 }] : []);
	world.drawLairAir(c, ABYSS_AT_REST);
	world.drawOverlay(c);
	return { image: c.canvas, layout: world.layout };
}

function wide(stage: Stage, image: HTMLCanvasElement): void {
	stage.ctx.fillStyle = '#100a10';
	stage.ctx.fillRect(0, 0, stage.width, stage.height);
	const scale = Math.min(stage.width / image.width, stage.height / image.height);
	const width = image.width * scale;
	const height = image.height * scale;
	stage.ctx.drawImage(image, (stage.width - width) / 2, (stage.height - height) / 2, width, height);
}

const output = makeLayer();
const decay = new LevelDecay();
const turn = new SeasonTurn();
const incoming = seasonForLevel(6);
const nextTheme = meadowThemeFor(incoming.name)!;
let meadowFrame: HTMLCanvasElement | undefined;

function departure(stage: Stage, elapsed: number, mode: 'decay' | 'turn'): void {
	const old = (day ??= hellFrame(false, false));
	output.clearRect(0, 0, SCENE_W, SCENE_H);
	if (mode === 'decay') {
		decay.begin(SCENE_W, SCENE_H).drawImage(old.image, 0, 0);
		decay.compose(output, SCENE_W, SCENE_H, 1, old.layout, { x: 0, y: 0 }, elapsed, {
			grid: GRID_DOOM,
			deathX: corridor.x,
			deathY: corridor.y,
			spawnX: grid.playerSpawn.x,
			spawnY: grid.playerSpawn.y,
			elapsed,
			palette: EMBER_PALETTE
		});
	} else {
		if (!meadowFrame) {
			const meadow = new MeadowWorld(incoming.grid, nextTheme);
			meadow.resize(SCENE_W, SCENE_H, 1);
			meadow.update(1 / 60);
			const c = makeLayer();
			meadow.drawWorld(c);
			meadow.drawMood(c);
			meadow.drawOverlay(c);
			meadowFrame = c.canvas;
		}
		turn.old(SCENE_W, SCENE_H).drawImage(old.image, 0, 0);
		turn.next(SCENE_W, SCENE_H).drawImage(meadowFrame, 0, 0);
		turn.compose(output, SCENE_W, SCENE_H, 1, old.layout, elapsed, {
			grid: GRID_DOOM,
			x: corridor.x,
			y: corridor.y,
			elapsed,
			light: nextTheme.decay.rim,
			gap: nextTheme.decay.warm,
			particle: (index) => nextTheme.live.drift.texture(index)
		});
	}
	if (mode === 'decay' && elapsed < 1.9) {
		const actor = new RebelHero('blitz');
		actor.setRadius(old.layout.tileSize * REBEL_BODY_RATIO);
		actor.update(elapsed, {
			x: old.layout.offsetX + corridor.x * old.layout.tileSize,
			y: old.layout.offsetY + corridor.y * old.layout.tileSize,
			angle: 0,
			moving: false,
			power: false,
			ending: false,
			dying: true
		});
		actor.draw(output);
	}
	wide(stage, output.canvas);
}

const splitBurst = 0.8;
const splitLive = splitBurst + tune.SPLIT_BURST;
const splitGather = splitLive + 4.65;
const splitForm = splitGather + tune.SPLIT_MERGE;
function splitSequence(all: boolean): Clip {
	const captures = all ? [2.6, 3.1, 3.6, 4.1] : [2.6];
	return clip(
		all ? 'split-stun' : 'phase-split',
		all ? 'Распад · захвачены все четыре осколка' : 'Распад · от предвестия до сборки',
		splitForm + 1.65,
		[
			[0, 'Предвестие и трещины'],
			[splitBurst, 'Взрыв распада'],
			[splitLive, 'Ядро и четыре осколка'],
			[splitLive + 0.85, 'Кристалл · осколки уязвимы'],
			[splitLive + 2.6, all ? 'Захват четырёх осколков' : 'Захват осколка'],
			[splitGather, all ? 'Ядро пульсирует перед сборкой' : 'Уцелевшие осколки втягиваются в ядро'],
			[splitForm, all ? 'Возвращение и оглушение' : 'Босс возвращается с уроном от осколка']
		],
		(s, t) => {
			if (t < splitBurst) {
				boss(s, { state: 'TRANSITION' }, t);
				bossArt.omen(...at(s), t, unit(t / splitBurst));
			} else if (t < splitForm) {
				const age = t - splitBurst;
				const gather = unit((t - splitGather) / tune.SPLIT_MERGE);
				if (age > 0.11) {
					const { ctx } = s;
					ctx.save();
					ctx.globalAlpha = unit((age - 0.11) / 0.45) * unit((1 - gather) / 0.16);
					bossArt.core(...at(s), t);
					ctx.restore();
				}
				effect(s, 'split-burst', age);
				if (t >= splitLive) {
					const a = t - splitLive;
					const spot = { x: 9.5, y: corridor.y };
					const crystal = a < 0.85;
					drawCrystalSocket(...at(s, spot), t);
					if (crystal) drawCrystalCore(...at(s, spot), t);
					const eaten = captures.filter((capture) => a >= capture).length;
					shards(
						s,
						gather ? 'merge' : crystal ? 'walk' : all || a < 3.6 ? 'fright' : 'blink',
						t,
						gather,
						eaten
					);
					const sweep = unit((a - 0.85) / 1.75);
					const returnRun = all ? unit((a - 2.6) / 1.5) : 0;
					const playerX = 7.7 + 1.8 * unit(a / 0.85) + 5.5 * sweep - 4.85 * returnRun;
					hero(
						s,
						playerX,
						corridor.y,
						{ vx: returnRun ? -1 : 1, run: gather ? 0 : 1, dist: a * 4 },
						t
					);
					for (const [i, capture] of captures.entries()) {
						const x = shardX(3 - i, splitLive + capture);
						effect(s, 'ghost-eaten', a - capture, String(tune.SPLIT_GHOST_SCORE * 2 ** i), {
							x,
							y: corridor.y
						});
					}
				}
			} else {
				const age = t - splitForm;
				if (all) bossArt.splitLight(...at(s), t, 1 - unit(age / 1.65));
				boss(
					s,
					{
						state: all ? 'STUNNED' : 'CHASE',
						hit: all ? 0 : 1 - unit(age / 0.42),
						alpha: unit(age / 0.15)
					},
					t
				);
				if (all) {
					bossArt.stunOverlay(...at(s), t, unit(age / 0.16));
					effect(s, 'split-form', age);
				}
			}
		},
		corridor,
		10.5
	);
}

const splitClip = splitSequence(false);
const stunnedSplit = splitSequence(true);

const hands = clip(
	'slow-hands',
	'Порча · руки из трещин',
	3.15,
	[
		[0, 'Руки в заражённом коридоре'],
		[0.55, 'Руки тянутся к герою'],
		[1.15, 'Хватают и замедляют'],
		[2.35, 'Герой выходит из заражения']
	],
	(s, t) => {
		const x = 9 + Math.min(t, 1.15) * 2.6 + Math.max(0, t - 1.15) * 0.82;
		slowHands(
			s.ctx,
			[
				{ c: 11, r: corridorRow },
				{ c: 12, r: corridorRow },
				{ c: 13, r: corridorRow }
			],
			s.layout.offsetX,
			s.layout.offsetY,
			s.tile,
			t,
			{ x, y: corridor.y }
		);
		hero(s, x, corridor.y, { run: 1, dist: t * 4 }, t);
	},
	corridor,
	10.3
);

export const attackSheet = [
	...DOOM_ATTACK_KINDS.map((kind) => attackClips[kind]),
	blockedBlink,
	hands,
	splitClip,
	stunnedSplit
];

export const bossEffects: readonly Clip[] = [
	clip(
		'lair-intro',
		'Появление босса · шахта и цепи',
		3.4,
		[
			[0, 'Движение в шахте'],
			[1.45, 'Цепи и вспышка'],
			[2.25, 'Выход на площадку']
		],
		(s, t) => lairFrame(s, unit(t / 2.25), Math.max(0, t - 2.25), t),
		lair,
		9.4
	),
	splitClip,
	stunnedSplit,
	clip(
		'energizer',
		'Энерджайзер · гнездо и кристалл',
		2.45,
		[
			[0, 'Кристалл в гнезде'],
			[1.15, 'Энерджайзер подобран']
		],
		(s, t) => {
			const p = { x: 2.5, y: 2.5 };
			drawCrystalSocket(...at(s, p), t);
			if (t < 1.15) drawCrystalCore(...at(s, p), t);
			hero(s, 5.3 - 2.8 * unit(t / 1.15), p.y, { vx: -1, run: t < 1.15 ? 1 : 0, dist: t * 5 }, t);
		},
		{ x: 4, y: 3 }
	),
	clip(
		'shards',
		'Осколки · четыре формы',
		4.4,
		[
			[0, 'Циклоп · Щель · Три-око · Пасть'],
			[1.35, 'Лавандовые уязвимые формы'],
			[2.85, 'Коралловый пульс восстановления']
		],
		(s, t) => shards(s, t < 1.35 ? 'walk' : t < 2.85 ? 'fright' : 'blink', t)
	),
	clip(
		'stun',
		'Оглушение и окно урона',
		3.1,
		[
			[0, 'Кольцо и черепки'],
			[0.35, 'Золотой свет вдоль коридора'],
			[2.05, 'Окно закрывается']
		],
		(s, t) => {
			const p = unit(t / 0.22) * unit((2.75 - t) / 0.7);
			bossArt.splitLight(...at(s), t, p * 0.72);
			boss(s, { state: t < 2.75 ? 'STUNNED' : 'RECOVER' }, t);
			bossArt.stunOverlay(...at(s), t, p);
		}
	),
	clip(
		'damage',
		'Попадание по боссу',
		1.45,
		[
			[0, 'Босс в погоне'],
			[0.35, 'Вспышка и осколки']
		],
		(s, t) => {
			const a = t - 0.35;
			boss(s, { hit: a < 0 ? 0 : 1 - unit(a / 0.32) }, t);
			effect(s, 'boss-hit', a);
			if (a >= 0 && a < 0.44) bossArt.hitChips(...at(s), a / 0.44, 2);
		}
	),
	clip(
		'player-hit',
		'Урон игроку · укус',
		1.7,
		[
			[0, 'Босс приближается'],
			[0.48, 'Укус, искры и красный край']
		],
		(s, t) => {
			const a = t - 0.48;
			boss(
				s,
				{
					x: 15.5 - 2.4 * unit(t / 0.48),
					state: a < 0 ? 'CHASE' : 'RECOVER',
					dir: 'LEFT',
					look: Math.PI
				},
				t
			);
			const p = { x: 12.5 - 0.66 * unit(a / 0.22), y: corridor.y };
			hero(s, p.x, p.y, { faceMode: a >= 0 && a < 0.3 ? 'wince' : undefined }, t);
			effect(s, 'bite', a);
			effect(s, 'player-hit', a);
		}
	),
	clip(
		'imp-reactions',
		'Импы · появление, испуг и гибель',
		3.5,
		[
			[0, 'Выход из огненной щели'],
			[1, 'Имп пугается героя'],
			[2.05, 'Гибель · искры и дым']
		],
		(s, t) => {
			const a = t - 2.05;
			if (a < 0.78)
				imp(
					s,
					1,
					13.3 + 0.8 * unit(t - 1),
					t < 0.7 ? 'spawn' : t < 1 ? 'walk' : a < 0 ? 'scared' : 'die',
					t < 0.7 ? unit(t / 0.7) : unit(a / 0.78),
					t
				);
			if (t >= 0.76) hero(s, 10.2 + 3.1 * unit((t - 0.76) / 1.29), corridor.y, {}, t);
		}
	),
	hands,
	clip(
		'boss-death',
		'Гибель босса',
		3.05,
		[
			[0, 'Босс раздувается под лучами'],
			[1.06, 'Вспышка, кольца и фрагменты'],
			[2.1, 'Лужа, рога и угли']
		],
		(s, t) => death(s, unit(t / 2.8), t)
	)
];

let atmosphereWorld: DoomWorld | undefined;
let atmosphereTime = 0;
const atmosphere = makeLayer();
function drawAtmosphere(stage: Stage, time: number): void {
	if (!atmosphereWorld) {
		atmosphereWorld = new DoomWorld(GRID_DOOM, []);
		atmosphereWorld.resize(SCENE_W, SCENE_H, 1);
	}
	const world = atmosphereWorld;
	if (time < atmosphereTime) {
		world.setMood(false, false);
		for (let i = 0; i < 80; i++) world.update(0.1);
		atmosphereTime = 0;
	}
	for (; atmosphereTime + step <= time; atmosphereTime += step) {
		world.setMood(atmosphereTime >= 2, atmosphereTime >= 5);
		world.update(step);
	}
	world.drawWorld(atmosphere, ABYSS_AT_REST);
	world.drawMood(
		atmosphere,
		time >= 5 ? [{ x: 12.5, y: corridor.y, r: 5.3, a: 0.85, tint: 0xffe2b0 }] : []
	);
	world.drawLairAir(atmosphere, ABYSS_AT_REST);
	world.drawOverlay(atmosphere);
	wide(stage, atmosphere.canvas);
}

export const worldEffects: readonly Clip[] = [
	clip(
		'teleport',
		'Туннель · туман, искры и кольцо',
		1.6,
		[
			[0, 'Вспышка в воротах'],
			[0.18, 'Искры и кольцо'],
			[0.52, 'Затухание']
		],
		(s, t) => portalFog(s, t),
		{ x: 3.5, y: 12.5 }
	),
	clip(
		'reward',
		'Награда и выход',
		3.55,
		[
			[0, 'Сердце в раме'],
			[0.75, 'Открывается люк'],
			[1.85, 'Свет из открытого люка']
		],
		(s, t) => {
			drawHellHeart(...at(s, { x: 10.4, y: corridor.y }), t);
			drawHellExit(...at(s, { x: 14.4, y: corridor.y }), t, unit((t - 0.75) / 1.1));
		}
	),
	clip(
		'environment',
		'Атмосфера · смена фаз',
		8.4,
		cues(['Дневной жар', 'Поднимается пепельная буря'], 2).concat([
			[5, 'Ночь и свет вдоль коридоров']
		]),
		drawAtmosphere
	),
	clip(
		'player-death',
		'Поражение героя · переход через чёрную дыру',
		3.8,
		[
			[0, 'Уходит цвет'],
			[0.7, 'Мир уходит в воронку'],
			[1.85, 'Лабиринт собирается от точки старта']
		],
		(s, t) => departure(s, t, 'decay')
	),
	clip(
		'level-turn',
		'Выход из ада · переворот в следующий мир',
		SEASON_TURN_TOTAL + 0.65,
		[
			[0, 'Свет расходится по проходам'],
			[0.85, 'Тайлы переворачиваются'],
			[2.2, 'Появляется следующий сезон']
		],
		(s, t) => departure(s, t, 'turn')
	)
];

function death(stage: Stage, p: number, time: number): void {
	bossDeath(...at(stage), p, 0.9, (dx) =>
		drawBoss(
			stage.ctx,
			stage.X(corridor.x) + dx * stage.tile,
			stage.Y(corridor.y),
			stage.tile,
			time,
			{ phase: 3, dir: 'DOWN', mode: 'stunned', k: 0, look: { x: 0, y: 1 } }
		)
	);
}

function bossPose(
	stage: Stage,
	phase: BossState['phase'],
	mode: BossMode,
	dir: BossState['dir'] = 'RIGHT',
	k = 0.65
): void {
	const look = {
		RIGHT: { x: 1, y: 0 },
		LEFT: { x: -1, y: 0 },
		UP: { x: 0, y: -1 },
		DOWN: { x: 0, y: 1 }
	}[dir];
	drawBoss(...at(stage), 0.45, { phase, mode, dir, k, look });
}

function brood(stage: Stage, mode: 'walk' | 'scared' | 'spawn' | 'die', progress: number): void {
	for (const kind of [0, 1, 2] as const) imp(stage, kind, 11.3 + kind * 1.2, mode, progress);
}

export const actors: readonly Row[] = [
	row(
		'phases',
		'Три фазы Зубастика',
		[
			['I · Задира', (s) => bossPose(s, 1, 'chase')],
			['II · Распалённый', (s) => bossPose(s, 2, 'chase')],
			['III · Сорванная маска', (s) => bossPose(s, 3, 'chase')]
		],
		corridor,
		5
	),
	row(
		'directions',
		'Движение и взгляд',
		[
			['Вправо', (s) => bossPose(s, 1, 'chase', 'RIGHT')],
			['Вниз', (s) => bossPose(s, 1, 'chase', 'DOWN')],
			['Влево', (s) => bossPose(s, 1, 'chase', 'LEFT')]
		],
		corridor,
		5
	),
	row(
		'attack-pose',
		'Выражения перед атакой',
		[
			['Взгляд вверх и замах', (s) => bossPose(s, 2, 'windup', 'UP')],
			['Заряд', (s) => bossPose(s, 2, 'charge')],
			['Рёв', (s) => bossPose(s, 2, 'cast')]
		],
		corridor,
		5
	),
	row(
		'reactions',
		'Реакции босса',
		[
			['Попадание', (s) => bossPose(s, 3, 'hit', 'LEFT', 0.32)],
			['Оглушение', (s) => bossPose(s, 3, 'stunned')],
			['Отдышка', (s) => bossPose(s, 3, 'recover')]
		],
		corridor,
		5
	),
	row(
		'expressions',
		'Злорадство, предвестие и эхо',
		[
			['Злорадство', (s) => bossPose(s, 3, 'gloat')],
			['Предвестие', (s) => bossPose(s, 3, 'omen')],
			['Фиолетовое эхо', (s) => boss(s, { echo: true })]
		],
		corridor,
		5
	),
	row(
		'imps',
		'Костяшка, Ушастик и Носорожек',
		[
			['Бег', (s) => brood(s, 'walk', 0)],
			['Испуг', (s) => brood(s, 'scared', 0)],
			['Появление', (s) => brood(s, 'spawn', 0.46)]
		],
		corridor,
		6
	),
	row(
		'imp-burst',
		'Гибель импов',
		[
			['В момент удара', (s) => brood(s, 'die', 0.13)],
			['Искры и дым', (s) => brood(s, 'die', 0.48)],
			['Затухание', (s) => brood(s, 'die', 0.77)]
		],
		corridor,
		6
	),
	row(
		'shards-looks',
		'Циклоп, Щель, Три-око и Пасть',
		[
			['В погоне', (s) => shards(s, 'walk')],
			['Обескровлены', (s) => shards(s, 'fright')],
			['Пульс восстановления', (s) => shards(s, 'blink')]
		],
		corridor,
		7.5
	),
	row(
		'shards-end',
		'Осколки · добивание и возвращение',
		[
			['Сфера раздувается', (s) => effect(s, 'ghost-eaten', 0.28, '400')],
			['Лавандовые капли', (s) => effect(s, 'ghost-eaten', 0.55, '400')],
			[
				'Слияние с ядром',
				(s) => {
					bossArt.core(...at(s), 0.4);
					shards(s, 'merge');
				}
			]
		],
		corridor,
		7.5
	)
];
