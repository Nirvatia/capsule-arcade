import type { GridService } from '../../logic/maze/GridService';
import type { PlayerService } from '../../logic/actors/PlayerService';
import type { LevelLoader } from '../../logic/level/LevelLoader';
import type { DoomBossService } from '../../logic/doom/DoomBossService';
import type { PacmanStateName } from '../../core/Events';
import { DoomFxView } from './DoomFxView';
import { DoomCombatView } from './DoomCombatView';
import { DoomCorruptionView } from './DoomCorruptionView';
import { ABYSS_AT_REST, abyssFrame } from './abyssLair';
import {
	bloodBlinkScene,
	blinkFuelAlpha,
	blinkLight,
	drawBlinkBoss,
	drawBlinkPools,
	type BloodBlinkScene
} from './BloodBlinkView';
import { HellBlinkyView } from './HellBlinkyView';
import { DashCorridor, drawDashMeeting } from './doomPhantomFx';
import type { BossSnapshot } from './HellBlinkyView';
import { DoomWorld } from './DoomWorld';
import type { DoomLight } from './DoomWorld';
import { drawCrystalCore, drawCrystalSocket } from './crystalEnergizer';
import { SPLIT_FEAR, SPLIT_MERGE } from '../../logic/doom/DoomBalance';
import { drawStingNeedle } from './stingArt';
import { fuelLight, fuelSprites } from './fuelArt';
import { drawMawCharge } from './mawArt';
import { MEDKIT_HEAL_TIME, drawHealAura, drawHealCrests } from './medkitFx';
import { drawBerserkRush, drawCounterWindow } from './berserkArt';
import { dirAngle } from './hellGhost';
import { WeaponFxView, hitStrength } from './WeaponFxView';
import { core as drawCore } from './bossArt';
import { BOSS_NIGHT_TINT } from './bossVisibility';
import { drawBoss, drawGhost } from './hellActors';
import { drawBossDeath, drawSplitOmen, drawStunFloor, drawStunOverlay } from './doomBossVfxArt';
import type { DoomAbilityService } from '../../logic/doom/DoomAbilityService';
import type { DoomDirection } from '../../logic/doom/DoomGraph';
import type { LevelProgress } from '../../logic/level/LevelProgress';
import { easeGate, gateTiles, gateWanted, lairSide } from './doomGate';
import type { Point } from './doomGate';
import type { SharedLayers } from '../SharedLayers';
import type { LevelRenderer, PreviewFrame, RenderFrame, WorldPreview } from '../RenderFrame';
import type { GridMatrix } from '../../config/gridConfig';
import type { GridLayout } from '../maze/GridView';

/**
 * Hell level: the CLAUDE_GRID_DOOM_v3 world (baked maze + meadow), its atmosphere (ash
 * storm in boss phase 2, night with a corridor light map in phase 3), then the actors on
 * top so they always stay readable, then embers and vignette.
 */
/** Seconds the boss's death plays (the pool stays after). */
const DEATH_TIME = 3;
/** Seconds the boss gloats after hitting the hero. */
const GLOAT_TIME = 1.2;
/** Seconds of the boss's recoil from a hit. */
const RECOIL_TIME = 0.22;
/** The omen's cracks open fully over this long (the old transition's length). */
const OMEN_LOOK = 2.5;
const FACING_VECTOR = { UP: [0, -1], DOWN: [0, 1], LEFT: [-1, 0], RIGHT: [1, 0] } as const;

function splitLightLane(grid: GridService, x: number, y: number) {
	const col = Math.floor(x);
	const row = Math.floor(y);
	const count = (dx: number, dy: number) => {
		let tiles = 0;
		while (tiles < 2 && grid.isWalkable(col + dx * (tiles + 1), row + dy * (tiles + 1))) {
			tiles++;
		}
		return tiles;
	};
	const left = count(-1, 0);
	const right = count(1, 0);
	const up = count(0, -1);
	const down = count(0, 1);
	return up + down > left + right
		? { vertical: true, before: y - row + up, after: row + 1 - y + down }
		: { vertical: false, before: x - col + left, after: col + 1 - x + right };
}

export class DoomLevelRenderer implements LevelRenderer, WorldPreview {
	private readonly shared: SharedLayers;
	private readonly fxView = new DoomFxView();
	private readonly weaponFx = new WeaponFxView();
	private recoil: { x: number; y: number; amount: number; t: number } | null = null;
	private gloatUntil = -1;
	private now = 0;
	private heroKick: {
		until: number;
		duration: number;
		strength: number;
		x: number;
		y: number;
	} | null = null;
	private abyssAfter = 0;
	/** When and where the boss died: his death plays, then his pool stays with his horns. */
	private death: { start: number; x: number; y: number } | null = null;
	private readonly bossView = new HellBlinkyView();
	private readonly echoBossView = new HellBlinkyView();
	private readonly dashCorridor = new DashCorridor();
	private dashBoss: DoomBossService | null = null;
	private echoBeforeMeeting: NonNullable<DoomBossService['echo']> | null = null;
	private dashMeeting: { x: number; y: number; time: number } | null = null;
	private readonly combatView = new DoomCombatView();
	private readonly corruptionView = new DoomCorruptionView();
	private bossHitFlash = 0;
	private stingFlash = 0;
	private mawFlash = 0;
	private healStarted = -Infinity;
	private world: DoomWorld | null = null;
	private worldGrid: GridService | null = null;
	/** The hell world shown by the season turn before the hell level exists. */
	private previewWorld: { grid: GridMatrix; world: DoomWorld } | null = null;
	private lastPlayerPos: { x: number; y: number } | null = null;
	/** How far the lair's gate is open (the boss, his echo and the imps open it). */
	private gate = 0;
	/** When the current rush started (render time), or -1. */
	private rushStart: { x: number; y: number; time: number; heading: number } | null = null;
	private gateOf: { grid: GridService; tiles: Point[]; side: 1 | -1 } | null = null;

	constructor(shared: SharedLayers) {
		this.shared = shared;
	}

	render(frame: RenderFrame): GridLayout {
		const { ctx, dt, time, state, level, grid } = frame;
		this.now = time;
		const world = this.worldFor(frame);
		world.resize(frame.width, frame.height, frame.pixelRatio);
		const boss = level.doomBoss;
		if (this.dashBoss !== boss) {
			this.dashBoss = boss;
			this.bossView.reset();
			this.echoBossView.reset();
			this.echoBeforeMeeting = null;
			this.dashMeeting = null;
			this.heroKick = null;
			this.stingFlash = 0;
			this.mawFlash = 0;
			this.healStarted = -Infinity;
			this.rushStart = null;
		}
		const doom = level.doom;
		const phase = boss ? boss.phase : 1;
		world.setMood(phase >= 2, phase >= 3);
		world.update(dt);
		const layout = world.layout;
		const fighting = Boolean(boss && doom && !boss.defeated);
		const split = doom?.split.active ?? false;
		const crystals =
			state !== 'level-clear' && split && level.progress
				? this.crystalLights(grid, level.progress)
				: [];
		this.combatView.preparePickups(state !== 'level-clear' && fighting ? doom : null, layout, time);
		const spawning = fighting && boss?.state === 'INTRO';
		this.abyssAfter = spawning ? 0 : this.abyssAfter + dt;
		const abyss = boss ? abyssFrame(boss.introProgress, this.abyssAfter) : ABYSS_AT_REST;
		const blinkFrame =
			state !== 'level-clear' && fighting && !doom?.split.active ? boss?.blinkFrame : null;
		const blink = blinkFrame ? bloodBlinkScene(blinkFrame) : null;
		const splitWindow = state !== 'level-clear' && fighting && doom?.splitWindow && boss?.isStunned;
		this.updateGate(grid, fighting ? boss : null, dt);
		world.setGateOpen(this.gate);

		if (doom) {
			for (const event of doom.consumeFx()) {
				this.fxView.spawn(event);
				this.weaponFx.spawn(event);
				if (event.kind === 'rush') {
					this.rushStart = {
						x: event.x,
						y: event.y,
						time,
						heading: Math.atan2(event.dy ?? 0, event.dx ?? 1)
					};
				}
				if (event.kind === 'player-hit' || event.kind === 'bite') {
					// he got the hero: he gloats for a moment
					this.gloatUntil = time + GLOAT_TIME;
					if (event.kind === 'bite') {
						const x = event.dx ?? 0;
						const y = event.dy ?? 0;
						const length = Math.hypot(x, y) || 1;
						this.heroKick = {
							until: time + 0.38,
							duration: 0.38,
							strength: 0.16,
							x: -x / length,
							y: -y / length
						};
					}
				}
				const strength = hitStrength(event);
				if (strength > 0 && boss && level.player) {
					// he recoils away from the hero, harder for a harder hit
					const p = level.player.position;
					const b = boss.position;
					const d = Math.hypot(b.x - p.x, b.y - p.y) || 1;
					this.recoil = { x: (b.x - p.x) / d, y: (b.y - p.y) / d, amount: 0.06 * strength, t: 0 };
				}
				if (
					event.kind === 'sting-fire' &&
					(!this.heroKick || time >= this.heroKick.until || this.heroKick.duration < 0.2)
				) {
					this.heroKick = {
						until: time + 0.14,
						duration: 0.14,
						strength: 0.1,
						x: -(event.dx ?? 0),
						y: -(event.dy ?? 0)
					};
				}
				if (event.kind === 'sting-hit' && event.detail === 'boss') this.stingFlash = 1;
				if (event.kind === 'maw-hit') this.mawFlash = 1;
				if (event.kind === 'boss-hit' || event.kind === 'rush-hit' || event.kind === 'maw-hit') {
					this.bossHitFlash = 1;
				}
				if (event.kind === 'bfg-fire') {
					this.shared.fireBurst();
					if (!this.shared.paintsHeroRecoil) {
						this.heroKick = {
							until: time + 0.26,
							duration: 0.26,
							strength: 0.24,
							x: -(event.dx ?? 0),
							y: -(event.dy ?? 0)
						};
					}
				}
				if (event.kind === 'pickup' && event.detail === 'medkit') this.healStarted = time;
			}
			this.fxView.update(dt);
			this.weaponFx.update(dt);
			if (this.recoil) {
				this.recoil.t += dt;
				if (this.recoil.t >= RECOIL_TIME) {
					this.recoil = null;
				}
			}
			this.bossHitFlash = Math.max(0, this.bossHitFlash - dt / 0.32);
			this.stingFlash = Math.max(0, this.stingFlash - dt / 0.28);
			this.mawFlash = Math.max(0, this.mawFlash - dt / 0.42);
		}

		// camera shake moves the world and the actors, never the screen-space overlay
		const introShake = spawning ? Math.max(abyss.snapFlash * 0.47, abyss.landFlash * 0.55) : 0;
		const shake = Math.max(boss?.shake ?? 0, this.fxView.shake, blink?.shake ?? 0, introShake);
		const amp = shake * shake * layout.tileSize * 0.35;
		ctx.save();
		ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
		const { offsetX, offsetY, tileSize } = layout;
		world.drawBackdrop(ctx, phase >= 3 && !spawning && state === 'playing', (target) => {
			world.drawWorld(target, abyss);
			if (blink) drawBlinkPools(target, blink, layout, grid, time, 'floor');
			this.combatView.drawPickupPads(target);
			for (const { x, y } of crystals) {
				drawCrystalSocket(target, offsetX + x * tileSize, offsetY + y * tileSize, tileSize, time);
			}
			const lights = this.lights(level, state, grid, world.moodStyle.headlight, blink);
			this.combatView.addPickupLights(lights, layout);
			lights.push(...crystals);
			world.drawMood(target, lights);
		});
		const introDrawn = world.drawLairAir(
			ctx,
			abyss,
			spawning && boss && state !== 'level-clear' ? { ...boss.position, phase } : null
		);
		const corridorClip = this.dashCorridor.get(grid, layout);
		if (boss && fighting && !split && state !== 'level-clear') {
			const { x, y } = boss.position;
			const px = offsetX + x * tileSize;
			const py = offsetY + y * tileSize;
			if (boss.isStunned) {
				drawStunFloor(
					ctx,
					px,
					py,
					tileSize,
					time,
					boss.stunLeft,
					boss.stunElapsed,
					corridorClip,
					splitWindow ? splitLightLane(grid, x, y) : undefined
				);
			}
			if (doom?.split.stage === 'omen') {
				drawSplitOmen(
					ctx,
					px,
					py,
					tileSize,
					time,
					Math.min(1, doom.split.stageElapsed / OMEN_LOOK),
					corridorClip
				);
			}
		}

		// on level clear only the world: the season turn flips it over, actors stay out
		if (state !== 'level-clear') {
			if (boss && fighting && !split) {
				this.corruptionView.draw(ctx, boss, grid, layout, time, level.player?.position ?? null);
			}
			this.fxView.drawGround(ctx, layout, corridorClip, doom?.tracerList);
			this.shared.drawCollectibles(frame, layout);
			if (doom && level.progress) {
				this.drawFood(
					ctx,
					grid,
					level.progress,
					level.player,
					doom.canEat,
					layout,
					doom.canEat && !doom.rushActive ? this.shared.attract(frame) : null,
					frame.pixelRatio,
					blink
				);
			}
			for (const { x, y } of crystals) {
				drawCrystalCore(ctx, offsetX + x * tileSize, offsetY + y * tileSize, tileSize, time);
			}
			if (doom && split) {
				this.combatView.clearMinions();
				this.drawSplit(ctx, doom, layout, time);
			}
			if (boss && doom && fighting && !split) {
				this.combatView.hero = level.player ? level.player.position : null;
				this.combatView.drawGround(ctx, boss, grid, layout, time);
				const clip = corridorClip;
				const echo = boss.echo;
				const echoPos = boss.echoPosition();
				if (echo && echoPos) {
					const base = this.bossSnapshot(level, boss, echoPos, true, echo.presence);
					this.echoBossView.draw(
						ctx,
						{
							...base,
							dir: echo.dir,
							shape: 'wedge',
							state: echo.done ? 'RECOVER' : echo.running ? 'ACTIVE' : 'TELEGRAPH',
							echoMotion: echo.done ? 'shattering' : echo.running ? 'running' : 'appearing'
						},
						layout,
						time,
						clip,
						grid
					);
					if (echo.running) this.trackDashMeeting(boss, echo, echoPos, time);
				} else {
					this.echoBossView.drawEchoWake(ctx, layout, time, clip);
					this.echoBeforeMeeting = null;
				}
				const r = this.recoil;
				const kick = r ? Math.sin((r.t / RECOIL_TIME) * Math.PI) * r.amount : 0;
				const at = {
					x: boss.position.x + (r ? r.x * kick : 0),
					y: boss.position.y + (r ? r.y * kick : 0)
				};
				if (blink) {
					const player = level.player?.position ?? boss.position;
					drawBlinkPools(ctx, blink, layout, grid, time, 'back');
					drawBlinkBoss(ctx, blink, layout, player, time);
					drawBlinkPools(ctx, blink, layout, grid, time, 'front');
				} else if (!introDrawn) {
					this.bossView.draw(
						ctx,
						this.bossSnapshot(level, boss, at, false, 1),
						layout,
						time,
						clip,
						grid
					);
				}
				const meeting = this.dashMeeting;
				if (meeting) {
					const progress = (time - meeting.time) / 0.34;
					if (progress >= 1) this.dashMeeting = null;
					else
						drawDashMeeting(
							ctx,
							layout.offsetX + meeting.x * tileSize,
							layout.offsetY + meeting.y * tileSize,
							tileSize,
							progress
						);
				}
				const S = layout.tileSize;
				const bx = layout.offsetX + at.x * S;
				const by = layout.offsetY + at.y * S;
				if (boss.isStunned) {
					drawStunOverlay(ctx, bx, by, S, time, boss.stunLeft, corridorClip);
				}
				this.combatView.drawAir(ctx, boss, grid, layout, time, doom.armed !== '');
			}
			if (boss && doom && boss.defeated) {
				this.drawDeath(ctx, level, boss, layout, time, corridorClip);
			} else {
				this.death = null;
			}
			const player = level.player;
			if (state !== 'death') {
				// while dying, the pipeline draws Pac-Man over the level decay
				if (player && boss && fighting && !split) {
					this.combatView.drawPull(ctx, boss, player.position, layout, time);
				}
				const healAge = time - this.healStarted;
				if (player && healAge < MEDKIT_HEAL_TIME) {
					const hop = healAge < 0.44 ? -Math.sin((healAge / 0.44) * Math.PI) * tileSize * 0.18 : 0;
					const x = offsetX + player.position.x * tileSize;
					const y = offsetY + player.position.y * tileSize;
					drawHealAura(ctx, x, y + hop, tileSize, healAge);
					ctx.save();
					ctx.translate(0, hop);
					this.drawHero(frame, layout, doom, time, corridorClip);
					ctx.restore();
					drawHealCrests(ctx, x, y + hop, tileSize, healAge);
				} else {
					this.drawHero(frame, layout, doom, time, corridorClip);
				}
				if (player && boss && fighting && !split) {
					if (boss.corruption > 0) {
						this.corruptionView.drawCling(ctx, player.position, layout, time);
					}
					this.combatView.drawPullCollar(ctx, boss, player.position, layout);
				}
			}
			if (doom) {
				this.drawBolts(ctx, doom, layout, time, corridorClip);
				this.fxView.draw(
					ctx,
					layout,
					doom.shots,
					[],
					corridorClip,
					fighting ? boss?.position : undefined
				);
				this.weaponFx.draw(ctx, layout, corridorClip);
			}
		}
		this.trackTeleport(frame, world);
		world.drawFx(ctx);
		ctx.restore();
		world.drawOverlay(ctx);
		this.fxView.drawHurt(ctx, frame.width, frame.height);
		return layout;
	}

	private crystalLights(grid: GridService, progress: LevelProgress): DoomLight[] {
		const crystals: DoomLight[] = [];
		for (let y = 0; y < grid.height; y++) {
			for (let x = 0; x < grid.width; x++) {
				if (grid.isEnergizer(x, y) && !progress.isCollected(x, y)) {
					crystals.push({ x: x + 0.5, y: y + 0.5, r: 3.4, tint: 0xf05ae8, a: 0.86 });
				}
			}
		}
		return crystals;
	}

	/** Quiet fuel sprites, with a brighter pass along the hero's approach. */
	private drawFood(
		ctx: CanvasRenderingContext2D,
		grid: GridService | null,
		progress: LevelProgress,
		player: PlayerService | null,
		canEat: boolean,
		layout: GridLayout,
		attract: ReturnType<SharedLayers['attract']>,
		pixelRatio: number,
		blink: BloodBlinkScene | null
	): void {
		if (!grid) {
			return;
		}
		const S = layout.tileSize;
		const { quiet, lit } = fuelSprites(S * pixelRatio);
		const ux = attract ? Math.cos(attract.angle) : 0;
		const uy = attract ? Math.sin(attract.angle) : 0;
		const drawFuel = (sprite: HTMLCanvasElement, x: number, y: number): void => {
			let cx = x + 0.5;
			let cy = y + 0.5;
			let scale = 1;
			if (attract) {
				const dx = cx - attract.x;
				const dy = cy - attract.y;
				const ahead = dx * ux + dy * uy;
				if (ahead > -0.2 && ahead < 0.9 && Math.abs(dx * uy - dy * ux) < 0.45) {
					const pull = (1 - Math.max(0, ahead) / 0.9) ** 2;
					cx -= dx * 0.45 * pull;
					cy -= dy * 0.45 * pull;
					scale -= 0.35 * pull;
				}
			}
			ctx.drawImage(
				sprite,
				layout.offsetX + (cx - scale / 2) * S,
				layout.offsetY + (cy - scale / 2) * S,
				S * scale,
				S * scale
			);
		};
		// the food he cannot eat now (a full meter, an empty hand) shows faded
		const faded = canEat ? 1 : 0.45;
		for (let y = 0; y < grid.height; y += 1) {
			for (let x = 0; x < grid.width; x += 1) {
				if (progress.isCollected(x, y)) {
					continue;
				}
				if (grid.isDot(x, y)) {
					ctx.globalAlpha = faded * blinkFuelAlpha(blink, x, y);
					drawFuel(quiet, x, y);
					ctx.globalAlpha = 1;
				}
			}
		}
		if (!canEat || !player?.facing) return;
		const [dx, dy] = FACING_VECTOR[player.facing];
		const position = player.position;
		let x = Math.floor(position.x);
		let y = Math.floor(position.y);
		for (let step = 0; step < 4 && grid.isPlayerWalkable(x, y); step++, x += dx, y += dy) {
			const ahead = (x + 0.5 - position.x) * dx + (y + 0.5 - position.y) * dy;
			const brightness = fuelLight(ahead) * blinkFuelAlpha(blink, x, y);
			if (brightness > 0 && grid.isDot(x, y) && !progress.isCollected(x, y)) {
				ctx.globalAlpha = brightness;
				drawFuel(lit, x, y);
			}
		}
		ctx.globalAlpha = 1;
	}

	/** The split: the core where he burst and the four ghosts (or their way back to it). */
	private drawSplit(
		ctx: CanvasRenderingContext2D,
		doom: DoomAbilityService,
		layout: GridLayout,
		time: number
	): void {
		const split = doom.split;
		const core = split.core;
		const S = layout.tileSize;
		const X = (x: number) => layout.offsetX + x * S;
		const Y = (y: number) => layout.offsetY + y * S;
		if (core) {
			drawCore(ctx, X(core.x + 0.5), Y(core.y + 0.5), S, time);
		}
		if (split.stage === 'merge' && core) {
			const u = Math.min(1, split.stageElapsed / SPLIT_MERGE);
			const e = u * u * (3 - 2 * u);
			for (const m of split.mergeFrom) {
				const x = m.x + (core.x + 0.5 - m.x) * e;
				const y = m.y + (core.y + 0.5 - m.y) * e;
				const dx = core.x + 0.5 - m.x;
				const dy = core.y + 0.5 - m.y;
				drawGhost(ctx, X(x), Y(y), S, time, {
					dir: headingOf(dx, dy),
					kind: (m.ghost % 4) as 0 | 1 | 2 | 3,
					mode: 'merge',
					k: u,
					mergeAngle: Math.atan2(dy, dx)
				});
			}
			return;
		}
		const drainProgress = Math.min(1, (SPLIT_FEAR - split.fear) / 0.18);
		const drain = drainProgress * drainProgress * (3 - 2 * drainProgress);
		for (const { drone, index } of split.ghosts) {
			const fright = drone.state === 'fright' ? split.fear : 0;
			drawGhost(ctx, X(drone.x), Y(drone.y), S, time, {
				dir: headingOf(drone.dx, drone.dy),
				kind: (index % 4) as 0 | 1 | 2 | 3,
				mode: fright <= 0 ? 'walk' : fright < 2 ? 'blink' : 'fright',
				drain: fright > 0 ? drain : 0,
				k: 0
			});
		}
	}

	/** The Sting's bolts. */
	private drawBolts(
		ctx: CanvasRenderingContext2D,
		doom: DoomAbilityService,
		layout: GridLayout,
		time: number,
		clip: Path2D
	): void {
		const tile = layout.tileSize;
		for (const bolt of doom.bolts) {
			const distance = Math.hypot(bolt.x - bolt.startX, bolt.y - bolt.startY);
			if (distance < 0.46) continue;
			drawStingNeedle(
				ctx,
				layout.offsetX + bolt.x * tile,
				layout.offsetY + bolt.y * tile,
				tile,
				time,
				bolt.seed,
				Math.atan2(bolt.vy, bolt.vx),
				distance * tile,
				clip
			);
		}
	}

	/**
	 * The hero, or during the berserk's rush the three-blade vortex he spins into (it grows in over the
	 * first moment); a gold ring round him while a rush would be a counter (the boss's attack is live).
	 */
	private drawHero(
		frame: RenderFrame,
		layout: GridLayout,
		doom: DoomAbilityService | null,
		time: number,
		clip: Path2D
	): void {
		const player = frame.level.player;
		const rushing = Boolean(doom?.rushActive && player);
		if (!rushing) {
			if (this.rushStart) {
				// the rush is over: he is back where the saw stopped, his old tail must not stay behind
				this.shared.cutHeroTrail();
			}
			this.rushStart = null;
			const boss = frame.level.doomBoss;
			if (doom?.rushReady && doom.counterWindow && player && boss) {
				const tile = layout.tileSize;
				drawCounterWindow(
					frame.ctx,
					layout.offsetX + player.position.x * tile,
					layout.offsetY + player.position.y * tile,
					layout.offsetX + boss.position.x * tile,
					layout.offsetY + boss.position.y * tile,
					tile,
					time,
					clip
				);
			}
			const kick = this.heroKick;
			if (kick && player && time < kick.until) {
				const tile = layout.tileSize;
				const x = layout.offsetX + player.position.x * tile;
				const y = layout.offsetY + player.position.y * tile;
				const age = 1 - (kick.until - time) / kick.duration;
				const bump = Math.sin(age * Math.PI) * tile * kick.strength;
				frame.ctx.save();
				frame.ctx.translate(x + kick.x * bump, y + kick.y * bump);
				const wince = (1 - age) * kick.strength;
				frame.ctx.scale(1 + 0.5 * wince, 1 - 0.8 * wince);
				frame.ctx.translate(-x, -y);
				this.shared.drawPlayer(frame, layout);
				frame.ctx.restore();
			} else {
				this.shared.drawPlayer(frame, layout);
			}
		}
		if (!doom || !player) {
			return;
		}
		const S = layout.tileSize;
		const x = layout.offsetX + player.position.x * S;
		const y = layout.offsetY + player.position.y * S;
		if (rushing) {
			const position = player.position;
			const start = (this.rushStart ??= {
				x: position.x,
				y: position.y,
				time,
				heading: dirAngle(player.facing ?? 'RIGHT')
			});
			const forward =
				(position.x - start.x) * Math.cos(start.heading) +
				(position.y - start.y) * Math.sin(start.heading);
			drawBerserkRush(
				frame.ctx,
				x,
				y,
				S,
				time,
				time - start.time,
				forward * S,
				start.heading,
				doom.rushIsCounter,
				clip
			);
			return;
		}

		const facing = player.facing ?? 'RIGHT';
		if (doom.bfgCharging) {
			drawMawCharge(frame.ctx, x, y, S, time, doom.bfgChargeProgress, dirAngle(facing), clip);
		}
	}

	/** The boss's death plays where he fell; the pool stays on the floor. */
	private drawDeath(
		ctx: CanvasRenderingContext2D,
		level: LevelLoader,
		boss: DoomBossService,
		layout: GridLayout,
		time: number,
		clip: Path2D
	): void {
		if (!this.death) {
			this.death = { start: time, x: boss.position.x, y: boss.position.y };
		}
		const d = this.death;
		const tile = layout.tileSize;
		const progress = Math.min(1, (time - d.start) / DEATH_TIME);
		const pose = this.bossSnapshot(level, boss, d, false, 1);
		const phase = Math.min(3, Math.max(1, pose.phase)) as 1 | 2 | 3;
		drawBossDeath(
			ctx,
			layout.offsetX + d.x * tile,
			layout.offsetY + d.y * tile,
			tile,
			progress,
			time,
			clip,
			(x, y, strength) =>
				drawBoss(ctx, x, y, tile, time, {
					dir: pose.dir,
					phase,
					mode: 'omen',
					look: { x: Math.cos(pose.look), y: Math.sin(pose.look) },
					k: strength
				})
		);
	}

	/** The baked world is rebuilt only when a new hell level (a new grid) starts. */
	private worldFor(frame: RenderFrame): DoomWorld {
		if (!this.world || this.worldGrid !== frame.grid) {
			this.abyssAfter = 0;
			this.combatView.resetPickups();
			this.combatView.clearMinions();
			const doom = frame.level.doom;
			const pickupTiles = doom ? doom.pickupList.map((pickup) => pickup.tile) : [];
			const preview = this.previewWorld;
			if (preview && preview.grid === frame.season.grid) {
				// the world the season turn showed becomes the level's world: no jump
				this.world = preview.world;
				this.world.addPickupLights(pickupTiles);
			} else {
				this.world = new DoomWorld(frame.season.grid, pickupTiles);
			}
			this.previewWorld = null;
			this.fxView.reset();
			this.weaponFx.reset();
			this.worldGrid = frame.grid;
		}
		return this.world;
	}

	/** Opens the lair's gate for the boss (once he has materialised), his echo and the imps going through it. */
	private updateGate(grid: GridService | null, boss: DoomBossService | null, dt: number): void {
		const actors: Point[] = [];
		if (grid && boss) {
			if (this.gateOf?.grid !== grid) {
				const tiles = gateTiles(grid);
				this.gateOf = { grid, tiles, side: lairSide(grid, tiles) };
			}
			if (boss.introProgress >= 1) {
				actors.push(boss.position);
			}
			const echo = boss.echoPosition();
			if (echo) {
				actors.push(echo);
			}
			for (const imp of boss.minionList) {
				actors.push({ x: imp.tile.x + 0.5, y: imp.tile.y + 0.5 });
			}
		}
		const wanted = this.gateOf ? gateWanted(this.gateOf.tiles, actors, this.gateOf.side) : 0;
		this.gate = easeGate(this.gate, wanted, dt);
	}

	/** The hell world before the fight: no boss, no actors, calm (phase 1 mood). */
	preview(frame: PreviewFrame): GridLayout {
		if (!this.previewWorld || this.previewWorld.grid !== frame.season.grid) {
			this.previewWorld = { grid: frame.season.grid, world: new DoomWorld(frame.season.grid, []) };
		}
		const world = this.previewWorld.world;
		world.resize(frame.width, frame.height, frame.pixelRatio);
		world.setMood(false, false);
		world.update(frame.paused ? 0 : frame.dt);
		world.drawWorld(frame.ctx);
		world.drawMood(frame.ctx, []);
		world.drawLairAir(frame.ctx, ABYSS_AT_REST);
		world.drawOverlay(frame.ctx);
		return world.layout;
	}

	/** A jump of several tiles between frames is a teleport: fog at both ends, Doom style. */
	private trackTeleport(frame: RenderFrame, world: DoomWorld): void {
		const player = frame.level.player;
		if (!player) {
			this.lastPlayerPos = null;
			return;
		}
		const p = player.position;
		const last = this.lastPlayerPos;
		if (last && Math.abs(p.x - last.x) + Math.abs(p.y - last.y) > 3) {
			if (frame.state === 'playing') {
				world.teleportFog(last.x, last.y);
				world.teleportFog(p.x, p.y);
			}
		}
		this.lastPlayerPos = { x: p.x, y: p.y };
	}

	/** Light-map sources carried by the actors (tile-center coordinates, radius in tiles). */
	private lights(
		level: LevelLoader,
		state: PacmanStateName,
		grid: GridService,
		ahead: number,
		blink: BloodBlinkScene | null
	): DoomLight[] {
		const lights: DoomLight[] = [];
		const player = level.player;
		if (player && state !== 'death') {
			const p = player.position;
			lights.push({ x: p.x, y: p.y, r: 6.5, tint: 0xffe2b0, a: 1 });
			if (ahead > 0 && player.facing) {
				// a second light thrown along his heading, as far as the corridor goes
				const v = FACING_VECTOR[player.facing];
				for (let d = ahead; d >= 0.5; d -= 0.25) {
					const x = p.x + v[0] * d;
					const y = p.y + v[1] * d;
					if (
						grid.isInside(Math.floor(x), Math.floor(y)) &&
						grid.isWalkable(Math.floor(x), Math.floor(y))
					) {
						lights.push({ x, y, r: 4.5, tint: 0xffd8a0, a: 0.8 });
						break;
					}
				}
			}
		}
		const boss = level.doomBoss;
		const doom = level.doom;
		if (!boss || !doom || boss.defeated) {
			return lights;
		}
		const core = doom.split.active ? doom.split.core : null;
		if (core) {
			lights.push({ x: core.x + 0.5, y: core.y + 0.5, r: 2.6, tint: 0xff3a2a, a: 0.8 });
			return lights;
		}
		if (blink) lights.push(...blinkLight(blink));
		else
			lights.push({
				x: boss.position.x,
				y: boss.position.y,
				r: 3.3,
				tint: BOSS_NIGHT_TINT[boss.phase - 1],
				a: 0.78
			});
		const echo = boss.echoPosition();
		if (echo) {
			lights.push({ x: echo.x, y: echo.y, r: 2.6, tint: 0x9a6aff, a: 0.7 });
		}
		for (const shot of doom.shots) {
			lights.push({ x: shot.x, y: shot.y, r: 3.5, tint: 0x60ff70, a: 1 });
		}
		for (const hazard of boss.hazardList) {
			if (hazard.warn <= 0 && hazard.tiles.length > 0) {
				const mid = hazard.tiles[Math.floor(hazard.tiles.length / 2)];
				// the light of a burst dies down with it instead of cutting out
				const k = Math.max(0, Math.min(1, hazard.active / hazard.activeTotal));
				lights.push({ x: mid.x + 0.5, y: mid.y + 0.5, r: 6, tint: 0xff6a3a, a: 0.25 + 0.75 * k });
			}
		}
		return lights;
	}

	private trackDashMeeting(
		boss: DoomBossService,
		echo: NonNullable<DoomBossService['echo']>,
		at: { x: number; y: number },
		time: number
	): void {
		const pos = boss.position;
		const passed =
			echo.dir === 'LEFT'
				? at.x <= pos.x
				: echo.dir === 'RIGHT'
					? at.x >= pos.x
					: echo.dir === 'UP'
						? at.y <= pos.y
						: at.y >= pos.y;
		if (!passed) {
			this.echoBeforeMeeting = echo;
		} else if (this.echoBeforeMeeting === echo) {
			this.echoBeforeMeeting = null;
			this.dashMeeting = { x: (at.x + pos.x) / 2, y: (at.y + pos.y) / 2, time };
		}
	}

	private bossSnapshot(
		level: LevelLoader,
		boss: DoomBossService,
		at: { x: number; y: number },
		echo: boolean,
		presence: number
	): BossSnapshot {
		const rs = boss.renderState;
		const player = level.player;
		const target = player ? player.position : { x: at.x - 1, y: at.y };
		return {
			x: at.x,
			y: at.y,
			phase: boss.phase,
			state: boss.state,
			shape: rs.shape,
			dir: rs.dir,
			progress: rs.progress,
			alpha: echo ? Math.max(0, Math.min(1, presence)) : rs.alpha,
			intro: boss.introProgress,
			look: Math.atan2(target.y - at.y, target.x - at.x),
			hit: echo ? 0 : Math.max(this.bossHitFlash, this.stingFlash * 0.55),
			stingFlash: echo ? 0 : this.stingFlash,
			mawFlash: echo ? 0 : this.mawFlash,
			echo,
			gloat: !echo && this.now < this.gloatUntil
		};
	}
}

function headingOf(dx: number, dy: number): DoomDirection {
	return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'RIGHT' : 'LEFT') : dy > 0 ? 'DOWN' : 'UP';
}
