import type { DoomAbilityService } from '../../logic/doom/DoomAbilityService';
import type { DoomFxEvent } from '../../logic/doom/DoomWeaponService';
import type { GridLayout } from '../maze/GridView';
import type { RenderFrame } from '../RenderFrame';
import type { SharedLayers } from '../SharedLayers';
import { drawBerserkRush, drawCounterWindow } from './berserkArt';
import { dirAngle } from './hellGhost';
import { drawMawCharge } from './mawArt';
import { MEDKIT_HEAL_TIME, drawHealAura, drawHealCrests } from './medkitFx';

/** Draws the hero's Hell-specific poses, recoil and healing in the actor layer. */
export class DoomHeroView {
	private heroKick: {
		until: number;
		duration: number;
		strength: number;
		x: number;
		y: number;
	} | null = null;
	private healStarted = -Infinity;
	/** When the current rush started (render time), or -1. */
	private rushStart: { x: number; y: number; time: number; heading: number } | null = null;

	constructor(private readonly shared: SharedLayers) {}

	reset(): void {
		this.heroKick = null;
		this.healStarted = -Infinity;
		this.rushStart = null;
	}

	onEffect(event: DoomFxEvent, time: number): void {
		if (event.kind === 'rush') {
			this.rushStart = {
				x: event.x,
				y: event.y,
				time,
				heading: Math.atan2(event.dy ?? 0, event.dx ?? 1)
			};
		}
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

	draw(
		frame: RenderFrame,
		layout: GridLayout,
		doom: DoomAbilityService | null,
		clip: Path2D
	): void {
		const { ctx, time } = frame;
		const { tileSize, offsetX, offsetY } = layout;
		const player = frame.level.player;
		const healAge = time - this.healStarted;
		if (player && healAge < MEDKIT_HEAL_TIME) {
			const hop = healAge < 0.44 ? -Math.sin((healAge / 0.44) * Math.PI) * tileSize * 0.18 : 0;
			const x = offsetX + player.position.x * tileSize;
			const y = offsetY + player.position.y * tileSize;
			drawHealAura(ctx, x, y + hop, tileSize, healAge);
			ctx.save();
			ctx.translate(0, hop);
			this.drawHero(frame, layout, doom, time, clip);
			ctx.restore();
			drawHealCrests(ctx, x, y + hop, tileSize, healAge);
		} else {
			this.drawHero(frame, layout, doom, time, clip);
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
}
