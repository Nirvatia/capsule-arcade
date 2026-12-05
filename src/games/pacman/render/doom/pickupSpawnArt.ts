import type { DoomPickupKind } from '../../logic/doom/DoomPickupModel';
import { clamp01, easeOut } from '../actors/hero/Hero';
import { linear, TAU, type Ctx } from './fleshPaint';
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

export function drawPickupVisual(c: Ctx, visual: PickupVisual): void {
	const { x, y, kind, tile, age, time, phase, ready } = visual;
	const { rgb, paint } = pickupArt[kind];
	const u = clamp01(age / PICKUP_ARRIVAL);
	c.save();
	c.translate(x, y);
	c.globalAlpha *= ready ? 1 : 0.45;
	beacon(c, visual, rgb, u);
	if (u < 1) drawWeaponArrival(c, tile, u, kind);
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
