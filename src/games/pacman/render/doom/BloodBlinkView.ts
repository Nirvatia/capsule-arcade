import { BLINK_TIMING as T } from '../../logic/doom/DoomBalance';
import type { DoomBlinkFrame } from '../../logic/doom/DoomBossService';
import type { GridPoint } from '../../logic/maze/GridModel';
import type { GridService } from '../../logic/maze/GridService';
import { clamp01, easeIn, easeOut } from '../actors/hero/Hero';
import type { GridLayout } from '../maze/GridView';
import {
	clipAbovePoolFrontLip,
	createBloodPoolSpec,
	drawBloodPoolBase,
	drawBloodPoolEmissiveBack,
	drawBloodPoolFrontAndSplash,
	drawShakeOffDrops,
	POOL_Y_OFF,
	type BloodPoolState
} from './bloodPortalArt';
import type { DoomLight } from './DoomWorld';
import { bloom, shadow } from './fleshPaint';
import { drawBoss, type BossMode } from './hellActors';

const ENTRY_SPEC = createBloodPoolSpec(109);
const EXIT_SPEC = createBloodPoolSpec(257);
const CROUCH = 0.14;
const EXIT_CLOSE = T.land + T.recover;
const between = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (p: number) => p * p * (3 - 2 * p);

function entryState(t: number): BloodPoolState {
	const grown = easeOut(between(t, CROUCH + 0.04, T.jump + 0.12));
	const splash = between(t, T.splash, T.splash + 0.78);
	const close = between(t, T.submerged + 0.04, T.entryClose);
	const surge = Math.sin(between(t, T.splash, T.splash + 0.22) * Math.PI) * 0.16;
	const open = (grown + surge) * (1 - easeIn(close));
	const flash = t < T.splash ? 0 : (1 - between(t, T.splash, T.splash + 0.14)) ** 2;
	return {
		open,
		slosh: grown * 0.18 + (t >= T.splash ? Math.exp(-(t - T.splash) * 5.2) : 0),
		heat: grown * (1 - smooth(close)),
		boil: smooth(between(t, T.jump, T.splash)) * (1 - smooth(close)) * 0.78,
		stain: smooth(close) * (1 - smooth(between(t, T.entryClose + 0.1, T.entryClose + 0.64))),
		splash,
		ripple: between(t, T.splash, T.splash + 0.46),
		flash,
		crownPower: 1.05,
		light: Math.max(open * 0.74, flash)
	};
}

function exitState(t: number): BloodPoolState {
	const grown = easeOut(between(t, T.warning, T.warning + 0.34));
	const close = between(t, T.land + 0.06, EXIT_CLOSE);
	const surge = Math.sin(between(t, T.breach, T.breach + 0.22) * Math.PI) * 0.14;
	const open = (grown + surge) * (1 - easeIn(close));
	const flash = t < T.breach ? 0 : (1 - between(t, T.breach, T.breach + 0.16)) ** 2;
	return {
		open,
		slosh: grown * 0.32 + (t >= T.breach ? Math.exp(-(t - T.breach) * 5.2) : 0),
		heat: grown * (1 - smooth(close)),
		boil: smooth(between(t, T.warning + 0.08, T.warning + 0.28)) * (1 - smooth(close)) * 1.15,
		stain: 0.5 * Math.sin(smooth(close) * Math.PI),
		splash: between(t, T.breach, T.breach + 0.78),
		ripple: between(t, T.breach, T.breach + 0.48),
		flash,
		crownPower: 0.92,
		light: Math.max(open * 0.84, flash * 1.1)
	};
}

export function bloodBlinkScene(frame: DoomBlinkFrame) {
	const exitTime = frame.time - frame.exitAt + T.warning;
	const entry = { tile: frame.entrance, state: entryState(frame.time), spec: ENTRY_SPEC };
	const exit = frame.exit
		? { tile: frame.exit, state: exitState(exitTime), spec: EXIT_SPEC }
		: null;
	const pools = [entry];
	if (exit) {
		if (exit.tile.x !== entry.tile.x || exit.tile.y !== entry.tile.y) pools.push(exit);
		else if (exit.state.open >= entry.state.open) pools[0] = exit;
	}
	const landingShake =
		exit && exitTime >= T.land ? 0.36 * (1 - between(exitTime, T.land, T.land + 0.14)) ** 2 : 0;
	return {
		frame,
		exitTime,
		entry,
		exit,
		pools,
		shake: Math.max(entry.state.flash * 0.66, (exit?.state.flash ?? 0) * 0.6, landingShake)
	};
}

export type BloodBlinkScene = ReturnType<typeof bloodBlinkScene>;

export function blinkLight(scene: BloodBlinkScene): DoomLight[] {
	const lights: DoomLight[] = [];
	for (const { tile, state } of scene.pools) {
		if (state.light <= 0.02) continue;
		lights.push({
			x: tile.x + 0.5,
			y: tile.y + 0.5,
			r: 2 + 3 * state.light,
			tint: 0xff5e2c,
			a: Math.min(1, state.light * 0.94)
		});
	}
	return lights;
}

export function blinkFuelAlpha(scene: BloodBlinkScene | null, x: number, y: number): number {
	const pool = scene?.pools.find(({ tile }) => tile.x === x && tile.y === y);
	return pool ? 1 - smooth(clamp01(pool.state.open * 2.4)) : 1;
}

const paintLayer = {
	floor: drawBloodPoolBase,
	back: drawBloodPoolEmissiveBack,
	front: drawBloodPoolFrontAndSplash
};

export function drawBlinkPools(
	ctx: CanvasRenderingContext2D,
	scene: BloodBlinkScene,
	layout: GridLayout,
	grid: GridService,
	time: number,
	layer: keyof typeof paintLayer
): void {
	const tileSize = layout.tileSize;
	const x = (u: number) => layout.offsetX + u * tileSize;
	const y = (v: number) => layout.offsetY + v * tileSize;
	for (const { tile, state, spec } of scene.pools) {
		paintLayer[layer](ctx, tile.x + 0.5, tile.y + 0.5, tileSize, spec, state, time, x, y, grid);
	}
}

/** Entry cannonball, clipped submersion, exit breach and landing shake from the blood-pool mock-up. */
export function drawBlinkBoss(
	ctx: CanvasRenderingContext2D,
	scene: BloodBlinkScene,
	layout: GridLayout,
	player: GridPoint,
	time: number
): void {
	const { frame, entry, exit, exitTime } = scene;
	const t = frame.time;
	const tile = layout.tileSize;
	const x = (u: number) => layout.offsetX + (u + 0.5) * tile;
	const y = (v: number) => layout.offsetY + (v + 0.5) * tile;

	function pose(
		at: GridPoint,
		lift: number,
		sx: number,
		sy: number,
		mode: BossMode,
		k: number,
		rotation = 0,
		air = false
	): void {
		const bx = x(at.x);
		const by = y(at.y);
		if (air && lift > 0) {
			shadow(ctx, bx, by + tile * 0.3, tile * (0.32 - lift * 0.11), tile * 0.09, 0.34);
		}
		ctx.save();
		ctx.translate(bx, by - lift * tile);
		ctx.rotate(rotation);
		ctx.translate(0, tile * 0.36);
		ctx.scale(sx, sy);
		ctx.translate(0, -tile * 0.36);
		const entering = t >= CROUCH && t < T.submerged;
		const dx = entering ? frame.entrance.x - frame.origin.x : player.x - at.x - 0.5;
		const dy = entering ? frame.entrance.y - frame.origin.y : player.y - at.y - 0.5;
		const dir =
			Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'RIGHT' : 'LEFT') : dy >= 0 ? 'DOWN' : 'UP';
		drawBoss(ctx, 0, 0, tile, time, {
			dir,
			phase: 3,
			mode,
			k,
			noShadow: air,
			look: { x: player.x - at.x - 0.5, y: player.y - at.y - 0.5 }
		});
		if (air) bloom(ctx, 0, tile * 0.2, tile * 0.45, '255,132,49', Math.max(0, 0.2 - lift * 0.15));
		ctx.restore();
	}

	if (t < T.jump) {
		const u = between(t, CROUCH, T.jump);
		pose(frame.origin, 0, 1 + 0.16 * u, 1 - 0.16 * u, u ? 'windup' : 'chase', u);
	} else if (t < T.splash) {
		const u = between(t, T.jump, T.splash);
		const tuck = Math.sin(clamp01((u - 0.2) / 0.55) * Math.PI);
		const lift = Math.sin(u * Math.PI) ** 0.82 * 0.96;
		pose(
			{
				x: frame.origin.x + (frame.entrance.x - frame.origin.x) * u,
				y: frame.origin.y + (frame.entrance.y - frame.origin.y) * u
			},
			lift,
			1 + 0.16 * tuck,
			1 - 0.18 * tuck,
			'cast',
			u,
			-0.22 * tuck,
			true
		);
	} else if (t < T.submerged) {
		const u = between(t, T.splash, T.submerged);
		const squash = Math.sin(clamp01(u / 0.24) * Math.PI);
		ctx.save();
		clipAbovePoolFrontLip(
			ctx,
			x(entry.tile.x),
			y(entry.tile.y) + POOL_Y_OFF * tile,
			tile,
			entry.spec,
			entry.state.open,
			entry.state.slosh,
			time
		);
		pose(
			entry.tile,
			-0.06 - easeIn(u) * 1.08,
			1 + 0.28 * squash,
			1 - 0.24 * squash,
			'cast',
			u,
			0,
			true
		);
		ctx.restore();
	} else if (exit && exitTime >= T.breach) {
		if (exitTime < T.land) {
			const u = between(exitTime, T.breach, T.land);
			const rise = easeOut(between(u, 0, 0.54));
			const fall = easeIn(between(u, 0.54, 1));
			const stretch = (1 - rise) ** 1.35;
			ctx.save();
			if (u < 0.52) {
				clipAbovePoolFrontLip(
					ctx,
					x(exit.tile.x),
					y(exit.tile.y) + POOL_Y_OFF * tile,
					tile,
					exit.spec,
					exit.state.open,
					exit.state.slosh,
					time
				);
			}
			pose(
				exit.tile,
				-0.9 + 1.42 * rise - 0.52 * fall,
				1 - 0.26 * stretch + 0.08 * fall,
				1 + 0.36 * stretch - 0.08 * fall,
				'cast',
				1 - u * 0.4,
				0,
				true
			);
			ctx.restore();
		} else {
			const u = between(exitTime, T.land, EXIT_CLOSE);
			const squash = Math.exp(-u * 10) * Math.cos(u * 18);
			const shimmy = Math.sin(u * 42) * Math.sin(clamp01((u - 0.16) / 0.84) * Math.PI);
			pose(
				exit.tile,
				0,
				1 + 0.24 * squash + 0.12 * Math.abs(shimmy),
				1 - 0.2 * squash - 0.08 * Math.abs(shimmy),
				u < 0.22 ? 'cast' : 'gloat',
				u,
				shimmy * 0.14
			);
			drawShakeOffDrops(
				ctx,
				x(exit.tile.x),
				y(exit.tile.y),
				tile,
				exit.spec,
				between(exitTime, T.land + 0.05, EXIT_CLOSE)
			);
		}
	}
}
