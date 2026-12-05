import type { DoomPickupKind } from '../../logic/doom/DoomPickupModel';
import { clamp01, easeIn, easeOut } from '../actors/hero/Hero';
import { bloom, linear, TAU, type Ctx } from './fleshPaint';
import { rng } from './fleshNoise';
import { pickupArt } from './pickupArt';
import { drawWeaponArrival } from './weaponPickupFx';

export const PICKUP_ARRIVAL = 0.88;

export interface PickupVisual {
	readonly kind: DoomPickupKind;
	readonly x: number;
	readonly y: number;
	readonly tile: number;
	readonly age: number;
	readonly time: number;
	readonly phase: number;
	readonly ready: boolean;
}

const effects = (() => {
	const r = rng(409);
	const sparks = Array.from({ length: 14 }, (_, i) => {
		const a = (i / 14) * TAU + (r() - 0.5) * 0.26;
		return {
			vx: Math.cos(a) * (0.55 + r() * 0.68),
			vy: Math.sin(a) * (0.42 + r() * 0.46),
			lift: 0.36 + r() * 0.52,
			size: 0.038 + r() * 0.034,
			delay: r() * 0.07,
			life: 0.44 + r() * 0.28
		};
	});
	const streaks = Array.from({ length: 8 }, (_, i) => ({
		angle: (i / 8) * TAU + (r() - 0.5) * 0.22,
		start: 1.55 + r() * 0.75,
		length: 0.38 + r() * 0.28,
		delay: r() * 0.08
	}));
	return { sparks, streaks };
})();

export function drawPickupPad(c: Ctx, { x, y, tile, kind }: PickupVisual): void {
	c.save();
	c.translate(x, y);
	c.scale(tile / 100, tile / 100);
	c.fillStyle = 'rgba(5,1,3,.78)';
	c.beginPath();
	c.arc(1.2, 2.2, 43.5, 0, TAU);
	c.fill();
	c.fillStyle = '#110206';
	c.beginPath();
	c.arc(0, 0, 42.5, 0, TAU);
	c.fill();
	c.fillStyle = linear(c, -40, -40, 40, 40, ['#524a52', '#373139', '#211c23']);
	c.beginPath();
	c.arc(0, 0, 39.2, 0, TAU);
	c.fill();
	c.fillStyle = '#0e0408';
	c.beginPath();
	c.arc(0, 0, 32, 0, TAU);
	c.fill();
	c.strokeStyle = `rgba(${pickupArt[kind].rgb},.24)`;
	c.lineWidth = 1.8;
	c.beginPath();
	c.arc(0, 0, 31.5, 0, TAU);
	c.stroke();
	c.restore();
}

function beacon(c: Ctx, visual: PickupVisual, rgb: string, u: number): void {
	if (u <= 0.3) return;
	const { time, phase, tile } = visual;
	const a = clamp01((u - 0.3) / 0.22);
	const intensity = a * a * (3 - 2 * a) * (0.82 + 0.18 * Math.sin(time * 4.2 + phase));
	c.save();
	c.scale(tile / 100, tile / 100);
	c.globalCompositeOperation = 'lighter';
	const halo = c.createRadialGradient(0, 0, 26, 0, 0, 49);
	halo.addColorStop(0, `rgba(${rgb},0)`);
	halo.addColorStop(0.45, `rgba(${rgb},${0.38 * intensity})`);
	halo.addColorStop(1, `rgba(${rgb},0)`);
	c.fillStyle = halo;
	c.fillRect(-49, -49, 98, 98);
	c.strokeStyle = `rgba(${rgb},${0.76 * intensity})`;
	c.lineWidth = 2.6;
	c.lineCap = 'round';
	for (let i = 0; i < 3; i++) {
		const turn = time * 0.9 + phase + i * (TAU / 3);
		c.beginPath();
		c.arc(0, 0, 43.5, turn + 0.28, turn + TAU / 3 - 0.28);
		c.stroke();
	}
	c.restore();
	if (u >= 1) {
		const ping = ((time + phase * 0.7) % 2.8) / 0.65;
		if (ping < 1) {
			c.save();
			c.globalCompositeOperation = 'lighter';
			ring(
				c,
				tile * (0.44 + 0.62 * easeOut(ping)),
				tile * 0.042 * (1 - ping * 0.5),
				rgb,
				0.38 * (1 - ping) ** 2
			);
			c.restore();
		}
	}
}

function ring(c: Ctx, radius: number, width: number, rgb: string, alpha: number): void {
	c.strokeStyle = `rgba(${rgb},${alpha})`;
	c.lineWidth = Math.max(1, width);
	c.beginPath();
	c.arc(0, 0, radius, 0, TAU);
	c.stroke();
}

function implodeAndBurst(c: Ctx, tile: number, rgb: string, u: number): void {
	c.save();
	c.globalCompositeOperation = 'lighter';
	if (u < 0.34) {
		const converge = u / 0.34;
		ring(
			c,
			tile * (2.05 - 1.72 * easeIn(converge)),
			tile * (0.035 + 0.05 * converge),
			rgb,
			0.85 * Math.sin(converge * Math.PI * 0.92)
		);
		c.lineCap = 'round';
		for (const { angle, start, length, delay } of effects.streaks) {
			const p = clamp01((converge - delay) / (1 - delay));
			if (p <= 0) continue;
			const head = tile * start * (1 - easeIn(p));
			const tail = head + tile * length * (1 - p * 0.55);
			c.strokeStyle = `rgba(${rgb},${0.9 * Math.sin(p * Math.PI)})`;
			c.lineWidth = Math.max(1.1, tile * 0.045);
			c.beginPath();
			c.moveTo(Math.cos(angle) * tail, Math.sin(angle) * tail);
			c.lineTo(Math.cos(angle) * head, Math.sin(angle) * head);
			c.stroke();
		}
		const heat = tile * (0.55 * converge + 0.12);
		bloom(c, 0, 0, heat, rgb, 0.58 * converge);
		bloom(c, 0, 0, heat * 0.68, '255,255,248', 0.92 * converge);
	}
	if (u >= 0.3) {
		const p = clamp01((u - 0.3) / 0.7);
		ring(
			c,
			tile * (0.36 + 1.95 * easeOut(p)),
			tile * 0.085 * (1 - p * 0.6),
			rgb,
			0.9 * (1 - p) ** 2
		);
		if (p < 0.64) {
			const inner = p / 0.64;
			ring(
				c,
				tile * (0.28 + 1.12 * easeOut(inner)),
				tile * 0.055 * (1 - inner * 0.5),
				'255,255,248',
				0.92 * (1 - inner) ** 2
			);
		}
		if (p < 0.28) {
			const flash = (1 - p / 0.28) ** 2;
			bloom(c, 0, 0, tile * 1.1, rgb, 0.56 * flash);
			bloom(c, 0, 0, tile * 0.7, '255,255,248', 0.95 * flash);
		}
		for (const spark of effects.sparks) {
			const q = (p - spark.delay) / spark.life;
			if (q <= 0 || q >= 1) continue;
			const alpha = (1 - q) ** 2;
			const x = spark.vx * tile * Math.sqrt(q);
			const y = spark.vy * tile * Math.sqrt(q) - spark.lift * tile * (q - 0.76 * q * q);
			const size = spark.size * tile * (1 - q * 0.45);
			c.fillStyle = `rgba(${rgb},${0.82 * alpha})`;
			c.beginPath();
			c.arc(x, y, size * 1.65, 0, TAU);
			c.fill();
			c.fillStyle = `rgba(255,255,244,${alpha})`;
			c.beginPath();
			c.moveTo(x, y - size * 1.3);
			c.lineTo(x + size * 0.65, y);
			c.lineTo(x, y + size * 1.3);
			c.lineTo(x - size * 0.65, y);
			c.closePath();
			c.fill();
		}
	}
	c.restore();
}

export function drawPickupVisual(c: Ctx, visual: PickupVisual): void {
	const { x, y, kind, tile, age, time, phase, ready } = visual;
	const { rgb, paint } = pickupArt[kind];
	const u = clamp01(age / PICKUP_ARRIVAL);
	c.save();
	c.translate(x, y);
	c.globalAlpha *= ready ? 1 : 0.45;
	beacon(c, visual, rgb, u);
	if (u < 1) {
		if (kind === 'berserk' || kind === 'plasma') drawWeaponArrival(c, tile, u, kind);
		else implodeAndBurst(c, tile, rgb, u);
	}
	if (u >= 0.28) {
		const jump = u < 0.5;
		const lift = jump ? Math.sin(clamp01((u - 0.28) / 0.22) * Math.PI) : 0;
		c.translate(0, -tile * 0.34 * lift);
		c.scale(tile / 100, tile / 100);
		if (!jump) {
			c.beginPath();
			c.rect(-50, -50, 100, 100);
			c.clip();
		}
		if (u < 1) {
			const rise = 0.24 + 0.92 * easeOut(clamp01((u - 0.28) / 0.22));
			const settle = (u - 0.5) / 0.5;
			const damp = Math.exp(-settle * 6.5) * Math.cos(settle * 16);
			c.translate(0, 36);
			c.scale(
				jump ? rise * (1 - 0.14 * lift) : 1 + 0.22 * damp,
				jump ? rise * (1 + 0.18 * lift) : 1 - 0.2 * damp
			);
			c.translate(0, -36);
		}
		paint(c, time, u >= 1 && ready ? Math.sin(time * 3.3 + phase) * 2.1 : 0, ready);
	}
	c.restore();
}
