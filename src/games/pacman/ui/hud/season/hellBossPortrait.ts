import { HellBlinkyView } from '../../../render/doom/HellBlinkyView';

const portraits = new Map<number, string>();

export function hellBossPortrait(phase: number): string {
	const cached = portraits.get(phase);
	if (cached) return cached;
	if (typeof document === 'undefined') return '';

	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 112;
	const ctx = canvas.getContext('2d');
	if (!ctx) return '';
	const boss = new HellBlinkyView();
	boss.draw(
		ctx,
		{
			x: 0.5,
			y: 0.5,
			phase,
			state: 'CHASE',
			dir: 'DOWN',
			shape: 'normal',
			progress: 0,
			alpha: 1,
			intro: 1,
			look: Math.PI / 2,
			hit: 0,
			echo: false
		},
		{ tileSize: 64, offsetX: 24, offsetY: 23 },
		0.45
	);
	const image = canvas.toDataURL();
	portraits.set(phase, image);
	return image;
}
