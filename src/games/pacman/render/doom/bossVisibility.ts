import { bloom, TAU, type Ctx } from './fleshPaint';
import type { BossState } from './toothBoss';

export const BOSS_NIGHT_TINT = [0xff7432, 0xff8a36, 0xffa642] as const;

const HALO = [
	{ radius: 0.64, outer: '255,120,46', inner: '255,204,116', outerAlpha: 0.26, innerAlpha: 0.18 },
	{ radius: 0.7, outer: '255,108,38', inner: '255,198,96', outerAlpha: 0.3, innerAlpha: 0.22 },
	{ radius: 0.78, outer: '255,96,36', inner: '255,210,108', outerAlpha: 0.34, innerAlpha: 0.28 }
] as const;

/** Soft halo behind the silhouette, with a tighter heat ring and motes under the boss. */
export function drawBossAura(
	ctx: Ctx,
	x: number,
	y: number,
	tile: number,
	time: number,
	st: BossState,
	shift: number
): void {
	const echo = Boolean(st.echo);
	let boost = 1;
	switch (st.mode) {
		case 'cast':
			boost = 1.38;
			break;
		case 'omen':
			boost = 1.32 + 0.25 * st.k;
			break;
		case 'windup':
		case 'charge':
			boost = 1.15 + 0.25 * st.k;
			break;
		case 'stunned':
			boost = 0.55;
			break;
		case 'recover':
			boost = 0.72;
			break;
	}
	const phase = st.phase;
	const strength = (0.88 + 0.12 * Math.sin(time * (phase === 3 ? 6.2 : 4.2))) * boost;
	const { radius, outer, inner, outerAlpha, innerAlpha } = HALO[phase - 1];
	const unit = tile / 100;
	bloom(
		ctx,
		x,
		y + 3 * unit,
		tile * radius,
		echo ? '168,108,255' : outer,
		strength * (echo ? 0.34 : outerAlpha)
	);
	bloom(
		ctx,
		x,
		y + (echo || phase === 1 ? 2 : 1) * unit,
		tile * (phase === 3 ? 0.48 : 0.44),
		echo ? '232,208,255' : inner,
		strength * (echo ? 0.22 : innerAlpha)
	);

	if (st.noShadow) return;
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(unit, unit);
	ctx.beginPath();
	ctx.rect(-47, -47, 94, 94);
	ctx.clip();
	ctx.globalCompositeOperation = 'lighter';
	const alpha = Math.min(0.65, (echo ? 0.36 : [0.26, 0.34, 0.44][phase - 1]) * strength);
	const ring = ctx.createRadialGradient(0, 6, 16, 0, 6, 44);
	ring.addColorStop(0, echo ? 'rgba(216,184,255,0)' : 'rgba(255,180,80,0)');
	ring.addColorStop(
		echo ? 0.62 : 0.6,
		`rgba(${echo ? '182,126,255' : '255,122,44'},${alpha * 0.55})`
	);
	ring.addColorStop(
		echo ? 0.84 : 0.82,
		`rgba(${echo ? '244,226,255' : '255,222,134'},${alpha * (echo ? 0.85 : 0.82)})`
	);
	ring.addColorStop(1, echo ? 'rgba(150,90,255,0)' : 'rgba(255,80,24,0)');
	ctx.fillStyle = ring;
	ctx.beginPath();
	ctx.ellipse(shift * 0.3, 14, 43, 31, 0, 0, TAU);
	ctx.fill();

	if (st.mode !== 'stunned') {
		for (let i = 0; i < (phase === 3 ? 4 : 3); i++) {
			const life = (time * (0.75 + i * 0.14) + i * 0.31) % 1;
			const angle = i * 2.15 + Math.sin(time * 2.1 + i) * 0.45;
			const radius = (phase === 3 ? 1.85 : 1.55) * (1 - life * 0.45);
			ctx.fillStyle = `rgba(${echo ? '236,216,255' : '255,232,148'},${Math.sin(life * Math.PI) * 0.72})`;
			ctx.beginPath();
			ctx.arc(
				Math.cos(angle) * (28 + 11 * Math.sin(life * Math.PI)),
				28 - life * 58,
				radius,
				0,
				TAU
			);
			ctx.fill();
		}
	}
	ctx.restore();
}
