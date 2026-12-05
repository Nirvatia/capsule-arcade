import type { DoomBossService } from '../../logic/doom/DoomBossService';
import { hash } from '../common/trailRibbon';
import type { GridLayout } from '../maze/GridView';
import { inkDroplet } from './doomPhantomFx';
import { lightGlow } from './hellGhost';

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };
type Tether = { hero: Point; boss: Point; end: number };

const INK = '#110206';
const TAU = Math.PI * 2;
const RELEASE = 0.58;
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const easeOut = (value: number): number => 1 - (1 - value) ** 3;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function forgedChain(
	ctx: Ctx,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	tile: number,
	time: number,
	tension: number,
	heatMul: number,
	seed: number,
	side: number
) {
	const dx = x1 - x0,
		dy = y1 - y0,
		dist = Math.hypot(dx, dy);
	if (dist < 4) return;
	const ux = dx / dist,
		uy = dy / dist;
	const nx = -uy,
		ny = ux;

	const linkSpacing = Math.max(7, tile * 0.21);
	const count = Math.max(1, Math.round(dist / linkSpacing));
	const sag = tile * (0.14 * (1 - tension) + 0.045) * side;
	const vibAmp = tile * 0.025 * tension;
	const linkW = tile * 0.23,
		linkH = tile * 0.125;

	// Precompute spine points
	const pts: [number, number, number][] = [];
	for (let i = 0; i <= count; i++) {
		const f = i / count;
		const arch = Math.sin(f * Math.PI);
		const vib = Math.sin(time * 52 + i * 1.4 + seed) * vibAmp * arch;
		const off = sag * arch + vib;
		pts.push([lerp(x0, x1, f) + nx * off, lerp(y0, y1, f) + ny * off, f]);
	}

	// Pass 1: Forged iron elliptical chain links with alternating flat/edgewise orientation
	for (let i = 0; i < count; i++) {
		const p0 = pts[i],
			p1 = pts[i + 1];
		const mx = (p0[0] + p1[0]) * 0.5,
			my = (p0[1] + p1[1]) * 0.5;
		const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
		const f = (p0[2] + p1[2]) * 0.5;

		// Traveling molten heat pulse surging from hero (f=0) -> boss (f=1)!
		const wave1 = Math.pow(0.5 + 0.5 * Math.sin((f * 2.2 - time * 2.8) * TAU + seed), 4);
		const wave2 =
			Math.pow(0.5 + 0.5 * Math.sin((f * 1.4 - time * 1.9) * TAU + seed + 2.1), 3) * 0.55;
		const heat = clamp01((0.28 + 0.72 * Math.max(wave1, wave2)) * heatMul);

		const flat = i % 2 === 0;
		const rx = linkW * 0.56,
			ry = (flat ? linkH : linkH * 0.44) * 0.54;

		ctx.save();
		ctx.translate(mx, my);
		ctx.rotate(ang);

		// Crisp ink silhouette
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(2.2, tile * (flat ? 0.088 : 0.076));
		ctx.beginPath();
		ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
		ctx.stroke();

		// Heated iron metal fill stroke
		const rCol = Math.round(lerp(96, 255, heat));
		const gCol = Math.round(lerp(86, 152, heat * heat));
		const bCol = Math.round(lerp(94, 48, heat));
		ctx.strokeStyle = `rgb(${rCol},${gCol},${bCol})`;
		ctx.lineWidth = Math.max(1.3, tile * (flat ? 0.048 : 0.04));
		ctx.stroke();

		// White-gold specular highlight on hottest links
		if (heat > 0.52) {
			ctx.strokeStyle = `rgba(255,244,186,${((heat - 0.48) * 1.5).toFixed(3)})`;
			ctx.lineWidth = Math.max(0.8, tile * 0.02);
			ctx.beginPath();
			ctx.arc(0, -ry * 0.15, rx * 0.7, Math.PI * 1.15, Math.PI * 1.85);
			ctx.stroke();
		}
		ctx.restore();
	}
}
function collarArc(ctx: Ctx, x: number, y: number, tile: number, front: boolean): void {
	ctx.beginPath();
	ctx.ellipse(
		x,
		y + tile * 0.12,
		tile * 0.42,
		tile * 0.27,
		0,
		front ? 0 : Math.PI,
		front ? Math.PI : TAU
	);
	ctx.strokeStyle = INK;
	ctx.lineWidth = Math.max(2.6, tile * 0.088);
	ctx.stroke();
	ctx.strokeStyle = front ? '#ffb84a' : '#ff9836';
	ctx.lineWidth = Math.max(1.4, tile * 0.042);
	ctx.stroke();
}

function drawWarning(ctx: Ctx, tile: number, time: number, length: number, progress: number): void {
	const r = tile * lerp(0.56, 0.41, easeOut(progress));
	ctx.strokeStyle = INK;
	ctx.lineWidth = Math.max(2.2, tile * 0.075);
	ctx.beginPath();
	ctx.ellipse(0, tile * 0.12, Math.min(tile * 0.44, r), Math.min(tile * 0.3, r * 0.65), 0, 0, TAU);
	ctx.stroke();
	ctx.strokeStyle = `rgba(255,176,68,${0.45 + 0.55 * progress})`;
	ctx.lineWidth = Math.max(1.2, tile * 0.036);
	ctx.stroke();

	const tip = length * (1 - easeOut(progress));
	forgedChain(ctx, tip, 0, length - tile * 0.18, 0, tile, time, 0.3 + 0.5 * progress, 1, 1.4, 0.4);
	lightGlow(ctx, tip, 0, tile * 0.42, '255,190,82', 0.65 * progress);
}

function drawChains(ctx: Ctx, tile: number, time: number, length: number): void {
	const tension = 0.82 + 0.18 * Math.sin(time * 14);
	lightGlow(ctx, length - tile * 0.16, 0, tile * 0.82, '255,112,38', 0.48);

	for (let i = 0; i < 7; i++) {
		const phase = (time * 2.8 + hash(i, 4)) % 1;
		const x = -tile * (0.14 + phase * 0.52);
		const y = tile * (0.18 + (hash(i, 9) - 0.5) * 0.32 - phase * 0.18);
		inkDroplet(
			ctx,
			x,
			y,
			Math.PI + (hash(i, 2) - 0.5) * 0.6,
			tile * 0.11 * (1 - phase * 0.4),
			tile * 0.044,
			i % 2 === 0 ? '#fff4b8' : '#ff8c2c',
			INK,
			Math.sin(phase * Math.PI)
		);
	}
	if (length < tile * 0.5) return;
	forgedChain(
		ctx,
		tile * 0.26,
		-tile * 0.16,
		length - tile * 0.18,
		-tile * 0.1,
		tile,
		time,
		tension,
		1,
		1.1,
		-1
	);
	forgedChain(
		ctx,
		tile * 0.26,
		tile * 0.18,
		length - tile * 0.18,
		tile * 0.12,
		tile,
		time,
		tension,
		1,
		3.7,
		1
	);
	forgedChain(
		ctx,
		tile * 0.3,
		tile * 0.02,
		length - tile * 0.22,
		tile * 0.02,
		tile,
		time,
		1,
		1.12,
		6.2,
		0.15
	);
	for (let i = 0; i < 8; i++) {
		const phase = (time * 1.9 + i / 8) % 1;
		const x = lerp(tile * 0.28, length - tile * 0.2, phase);
		const y = Math.sin(phase * 9 + i * 2) * tile * 0.18;
		inkDroplet(
			ctx,
			x,
			y,
			0,
			tile * 0.1,
			tile * 0.04,
			'#ffe896',
			INK,
			Math.sin(phase * Math.PI) * 0.9
		);
	}
}

function drawRelease(ctx: Ctx, tile: number, length: number, progress: number): void {
	const flash = Math.max(0, 1 - progress / 0.32);
	lightGlow(ctx, length * 0.5, 0, tile * 0.95 * flash, '255,212,110', 0.72 * flash);
	const scatter = easeOut(progress);
	for (let i = 0; i < 10; i++) {
		const x0 = lerp(tile * 0.2, length - tile * 0.2, (i + 0.5) / 10);
		const y0 = (hash(i, 3) - 0.5) * tile * 0.25;
		const x = x0 + (hash(i, 7) - 0.5) * tile * 0.9 * scatter;
		const y = y0 + (hash(i, 6) - 0.65) * tile * 0.75 * scatter + tile * 0.35 * progress ** 2;
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(i * 1.1 + progress * 7.5);
		ctx.globalAlpha *= 1 - progress;
		ctx.beginPath();
		ctx.ellipse(0, 0, tile * 0.11, tile * 0.06, 0, 0, TAU);
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(2, tile * 0.07);
		ctx.stroke();
		ctx.strokeStyle = progress < 0.45 ? '#ffa844' : '#6c626a';
		ctx.lineWidth = Math.max(1.1, tile * 0.035);
		ctx.stroke();
		ctx.restore();
	}
}

export class DoomPullView {
	private currentBoss: DoomBossService | null = null;
	private tether: Tether | null = null;
	private active = false;

	draw(ctx: Ctx, boss: DoomBossService, player: Point, layout: GridLayout, time: number): void {
		if (boss !== this.currentBoss) {
			this.currentBoss = boss;
			this.tether = null;
			this.active = false;
		}
		const progress = boss.pullTelegraph;
		const remaining = boss.pullRemaining;
		if (remaining > 0) {
			this.tether = { hero: { ...player }, boss: { ...boss.position }, end: time + remaining };
			this.active = true;
		} else if (this.active && this.tether) {
			this.tether.end = Math.min(time, this.tether.end);
			this.active = false;
		}

		const release = remaining <= 0 ? this.tether : null;
		const elapsed = release ? Math.max(0, time - release.end) : 0;
		if (release && elapsed >= RELEASE) this.tether = null;
		if (remaining <= 0 && progress == null && (!release || elapsed >= RELEASE)) return;

		const hero = release && progress == null ? release.hero : player;
		const target = release && progress == null ? release.boss : boss.position;
		const { offsetX, offsetY, tileSize: tile } = layout;
		const x = offsetX + hero.x * tile;
		const y = offsetY + hero.y * tile;
		const dx = (target.x - hero.x) * tile;
		const dy = (target.y - hero.y) * tile;
		const angle = Math.atan2(dy, dx);
		const length = Math.hypot(dx, dy);

		ctx.save();
		if (remaining > 0) collarArc(ctx, x, y, tile, false);
		ctx.translate(x, y);
		ctx.rotate(angle);
		if (remaining > 0) drawChains(ctx, tile, time, length);
		else if (progress != null) drawWarning(ctx, tile, time, length, clamp01(progress));
		else drawRelease(ctx, tile, length, elapsed / RELEASE);
		ctx.restore();
	}

	drawCollar(ctx: Ctx, boss: DoomBossService, player: Point, layout: GridLayout): void {
		if (boss.pullRemaining <= 0) return;
		const { offsetX, offsetY, tileSize: tile } = layout;
		const x = offsetX + player.x * tile;
		const y = offsetY + player.y * tile;
		const at = boss.position;
		const angle = Math.atan2(at.y - player.y, at.x - player.x);
		const rx = x + Math.cos(angle) * tile * 0.32;
		const ry = y + tile * (0.08 + Math.sin(angle) * 0.2);

		ctx.save();
		collarArc(ctx, x, y, tile, true);
		lightGlow(ctx, rx, ry, tile * 0.32, '255,180,68', 0.6);
		ctx.fillStyle = '#4a3d42';
		ctx.strokeStyle = INK;
		ctx.lineWidth = Math.max(1.6, tile * 0.048);
		ctx.beginPath();
		ctx.arc(rx, ry, tile * 0.085, 0, TAU);
		ctx.fill();
		ctx.stroke();
		ctx.fillStyle = '#ffe896';
		ctx.beginPath();
		ctx.arc(rx, ry, tile * 0.035, 0, TAU);
		ctx.fill();
		ctx.restore();
	}
}
