import type { PlayerService } from '../../logic/actors/PlayerService';
import type { DoomBossService } from '../../logic/doom/DoomBossService';
import type { DoomFxEvent } from '../../logic/doom/DoomWeaponService';
import type { BossSnapshot } from './HellBlinkyView';
import { hitStrength } from './WeaponFxView';

/** Seconds the boss gloats after hitting the hero. */
const GLOAT_TIME = 1.2;
/** Seconds of the boss's recoil from a hit. */
const RECOIL_TIME = 0.22;

/** Keeps boss recoil, weapon flashes and reaction poses in render time. */
export class DoomBossReactions {
	private recoil: { x: number; y: number; amount: number; t: number } | null = null;
	private gloatUntil = -1;
	private bossHitFlash = 0;
	private stingFlash = 0;
	private mawFlash = 0;

	resetWeaponFlashes(): void {
		this.stingFlash = 0;
		this.mawFlash = 0;
	}

	onEffect(
		event: DoomFxEvent,
		time: number,
		boss: DoomBossService | null,
		player: PlayerService | null
	): void {
		if (event.kind === 'player-hit' || event.kind === 'bite') {
			// he got the hero: he gloats for a moment
			this.gloatUntil = time + GLOAT_TIME;
		}
		const strength = hitStrength(event);
		if (strength > 0 && boss && player) {
			// he recoils away from the hero, harder for a harder hit
			const p = player.position;
			const b = boss.position;
			const d = Math.hypot(b.x - p.x, b.y - p.y) || 1;
			this.recoil = { x: (b.x - p.x) / d, y: (b.y - p.y) / d, amount: 0.06 * strength, t: 0 };
		}
		if (event.kind === 'sting-hit' && event.detail === 'boss') this.stingFlash = 1;
		if (event.kind === 'maw-hit') this.mawFlash = 1;
		if (event.kind === 'boss-hit' || event.kind === 'rush-hit' || event.kind === 'maw-hit') {
			this.bossHitFlash = 1;
		}
	}

	update(dt: number): void {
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

	position(boss: DoomBossService): { x: number; y: number } {
		const r = this.recoil;
		const kick = r ? Math.sin((r.t / RECOIL_TIME) * Math.PI) * r.amount : 0;
		return {
			x: boss.position.x + (r ? r.x * kick : 0),
			y: boss.position.y + (r ? r.y * kick : 0)
		};
	}

	snapshot(
		player: PlayerService | null,
		boss: DoomBossService,
		at: { x: number; y: number },
		echo: boolean,
		presence: number,
		time: number
	): BossSnapshot {
		const rs = boss.renderState;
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
			gloat: !echo && time < this.gloatUntil
		};
	}
}
