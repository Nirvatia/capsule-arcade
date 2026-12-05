import {
	BFG_ORB_DAMAGE,
	BFG_ORB_GLANCE_DAMAGE,
	BFG_ORB_STUN,
	BFG_TRACER_DAMAGE,
	SPLIT_WINDOW_MUL,
	STING_DAMAGE
} from './DoomBalance';
import type { DoomBossService } from './DoomBossService';
import { minionPosition } from './DoomMinions';
import type { DoomBfgTracer, DoomWeaponService } from './DoomWeaponService';

const BOSS_SHOT_HIT_RADIUS_SQ = 0.25;
const MINION_SHOT_HIT_RADIUS_SQ = 0.25;
const BOLT_HIT_RADIUS_SQ = 0.3;

/** Resolves projectile hits on actors after the weapon service moves projectiles and handles walls. */
export class DoomProjectileHits {
	private readonly processedTracers = new Set<DoomBfgTracer>();

	constructor(
		private readonly boss: DoomBossService,
		private readonly weapons: DoomWeaponService
	) {}

	resolve(splitWindow: boolean): void {
		const orbHitBoss = this.resolveShotCollisions();
		this.resolveBoltCollisions(splitWindow);
		this.resolveTracerDamage(orbHitBoss);
	}

	reset(): void {
		this.processedTracers.clear();
	}

	private resolveShotCollisions(): boolean {
		let orbHitBoss = false;
		const shots = this.weapons.shots;
		const bossPos = this.boss.position;
		for (let i = shots.length - 1; i >= 0; i -= 1) {
			const shot = shots[i];
			const bdx = shot.x - bossPos.x;
			const bdy = shot.y - bossPos.y;
			if (bdx * bdx + bdy * bdy < BOSS_SHOT_HIT_RADIUS_SQ && !this.boss.isBlinkAirborne) {
				// the real hit only on a stunned boss (the split's window); a glance otherwise
				const stunned = this.boss.isStunned;
				this.boss.takeDamage(
					stunned ? BFG_ORB_DAMAGE : BFG_ORB_GLANCE_DAMAGE,
					stunned ? 'Maw orb, stunned' : 'Maw orb, glance'
				);
				this.boss.applyStun(BFG_ORB_STUN);
				this.weapons.pushFx({
					kind: 'maw-hit',
					x: bossPos.x,
					y: bossPos.y,
					dx: shot.vx,
					dy: shot.vy,
					detail: stunned ? 'full' : 'glance'
				});
				this.weapons.detonateShot(i, stunned ? 'full' : 'glance');
				orbHitBoss = true;
				continue;
			}
			this.boss.killMinionsWhere((minion) => {
				const pos = minionPosition(minion);
				const mdx = shot.x - pos.x;
				const mdy = shot.y - pos.y;
				return mdx * mdx + mdy * mdy < MINION_SHOT_HIT_RADIUS_SQ;
			});
		}
		return orbHitBoss;
	}

	private resolveBoltCollisions(splitWindow: boolean): void {
		const bolts = this.weapons.bolts;
		const bossPos = this.boss.position;
		for (let i = bolts.length - 1; i >= 0; i -= 1) {
			const bolt = bolts[i];
			const bdx = bolt.x - bossPos.x;
			const bdy = bolt.y - bossPos.y;
			if (
				bdx * bdx + bdy * bdy < BOLT_HIT_RADIUS_SQ &&
				!this.boss.defeated &&
				!this.boss.isBlinkAirborne
			) {
				const mul = splitWindow ? SPLIT_WINDOW_MUL : 1;
				this.boss.takeDamage(STING_DAMAGE * mul, mul > 1 ? 'Sting, split window' : 'Sting');
				this.weapons.pushFx({
					kind: 'sting-hit',
					x: bolt.x,
					y: bolt.y,
					dx: bolt.vx,
					dy: bolt.vy,
					seed: bolt.seed,
					detail: 'boss'
				});
				this.weapons.removeBolt(i);
				continue;
			}
			const killed = this.boss.killMinionsWhere((minion) => {
				const pos = minionPosition(minion);
				const mdx = bolt.x - pos.x;
				const mdy = bolt.y - pos.y;
				if (mdx * mdx + mdy * mdy >= BOLT_HIT_RADIUS_SQ) return false;
				this.weapons.pushFx({
					kind: 'sting-hit',
					x: pos.x,
					y: pos.y,
					seed: bolt.seed,
					detail: 'imp'
				});
				return true;
			});
			if (killed > 0) {
				this.weapons.removeBolt(i);
			}
		}
	}

	private resolveTracerDamage(orbHitBoss: boolean): void {
		const tracers = this.weapons.tracerList;
		for (const tracer of tracers) {
			if (this.processedTracers.has(tracer)) {
				continue;
			}
			this.processedTracers.add(tracer);
			if (!orbHitBoss && this.tileInTracer(this.boss.tile.x, this.boss.tile.y, tracer)) {
				this.boss.takeDamage(BFG_TRACER_DAMAGE, 'Maw tracer');
			}
			this.boss.killMinionsWhere((minion) => {
				const pos = minionPosition(minion);
				return this.tileInTracer(Math.floor(pos.x), Math.floor(pos.y), tracer);
			});
		}
		const active = new Set(tracers);
		for (const processed of this.processedTracers) {
			if (!active.has(processed)) {
				this.processedTracers.delete(processed);
			}
		}
	}

	private tileInTracer(tx: number, ty: number, tracer: DoomBfgTracer): boolean {
		if (tracer.dx !== 0) {
			const startX = Math.floor(tracer.x);
			const lineY = Math.floor(tracer.y);
			if (ty !== lineY) {
				return false;
			}
			const endX = startX + tracer.dx * tracer.length;
			return tx >= Math.min(startX, endX) && tx <= Math.max(startX, endX);
		}
		const startY = Math.floor(tracer.y);
		const lineX = Math.floor(tracer.x);
		if (tx !== lineX) {
			return false;
		}
		const endY = startY + tracer.dy * tracer.length;
		return ty >= Math.min(startY, endY) && ty <= Math.max(startY, endY);
	}
}
