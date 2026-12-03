// Sprites of the CLAUDE_GRID_DOOM_v3 prototype: drawn once at 3x and downscaled on draw.
import type { DoomPickupKind } from '../../logic/doom/DoomPickupModel';
import {
	makeCanvas,
	canvasContext,
	hexChannels,
	makeTexture,
	radialTexture
} from '../common/textures';

import { pickupArt } from './pickupArt';

export { glowTexture } from '../common/textures';

function lazy<V>(make: () => V): () => V {
	let value: V | null = null;
	return () => (value ??= make());
}

export const fogTexture = lazy(() => {
	const [a, b, c] = hexChannels(0x9a7a70);
	const m = (v: number, q: number) => Math.round((v * q) / 255);
	const col = (al: number) => `rgba(${m(200, a)},${m(170, b)},${m(160, c)},${al})`;
	return radialTexture(256, [
		[0, col(0.9)],
		[1, col(0)]
	]);
});

export const litTexture = lazy(() =>
	radialTexture(256, [
		[0, 'rgba(150,200,255,.16)'],
		[1, 'rgba(255,205,130,0)']
	])
);

export const vignetteTexture = lazy(() =>
	radialTexture(256, [
		[0.5, 'rgba(0,0,0,0)'],
		[1, 'rgba(0,0,0,.62)']
	])
);

export const washTexture = lazy(() => {
	const c = makeCanvas(64, 64);
	const x = canvasContext(c);
	const q = x.createLinearGradient(0, 0, 64, 64);
	q.addColorStop(0, 'rgba(160,190,230,.12)');
	q.addColorStop(0.5, 'rgba(255,255,255,0)');
	q.addColorStop(1, 'rgba(150,25,10,.2)');
	x.fillStyle = q;
	x.fillRect(0, 0, 64, 64);
	return c;
});

/** White streak texture tinted 0xffb050 (wind-blown ember). */
export const streakTexture = lazy(() =>
	makeTexture(16, 2, (x) => {
		const q = x.createLinearGradient(0, 0, 16, 0);
		q.addColorStop(0, 'rgba(255,176,80,0)');
		q.addColorStop(1, 'rgba(255,176,80,1)');
		x.fillStyle = q;
		x.fillRect(0, 0, 16, 2);
	})
);

/** Static pickup portraits for the weapon dial and the spent animation. */
const iconTexture = (paint: (ctx: CanvasRenderingContext2D) => void) =>
	lazy(() =>
		makeTexture(48, 48, (x) => {
			x.translate(24, 24);
			x.scale(0.48, 0.48);
			paint(x);
		})
	);
const portrait = (kind: DoomPickupKind) =>
	iconTexture((c) => pickupArt[kind].paint(c, 0, 0, false));
const pickupTextures = {
	bfg: portrait('bfg'),
	plasma: portrait('plasma'),
	berserk: portrait('berserk'),
	medkit: portrait('medkit')
};

export function pickupSprite(kind: DoomPickupKind): {
	icon: HTMLCanvasElement;
	glow: number;
} {
	return { icon: pickupTextures[kind](), glow: pickupArt[kind].glow };
}

const iconUrls = new Map<DoomPickupKind, string>();

export function pickupIconUrl(kind: DoomPickupKind): string {
	if (typeof document === 'undefined') return '';
	const cached = iconUrls.get(kind);
	if (cached) return cached;
	const url = pickupTextures[kind]().toDataURL();
	iconUrls.set(kind, url);
	return url;
}
