import type { DoomPickupKind } from '../../logic/doom/DoomPickupModel';
import { bloom, chamferRect, linear, radial, TAU, type Ctx } from './fleshPaint';

const W_INK = '#110206';

function inkPart(c: Ctx, path: () => void, fill: string | CanvasGradient, lineW = 4.6): void {
	path();
	c.fillStyle = fill;
	c.fill();
	path();
	c.lineWidth = lineW;
	c.strokeStyle = W_INK;
	c.lineJoin = 'round';
	c.lineCap = 'round';
	c.stroke();
}

function iconShadow(c: Ctx, y: number, rx: number, ry: number, a = 0.72): void {
	c.fillStyle = `rgba(5,1,3,${a})`;
	c.beginPath();
	c.ellipse(0, y, rx, ry, 0, 0, TAU);
	c.fill();
}

function paintBfgArt(ctx: Ctx, time: number, bob: number, animated: boolean, spent = false): void {
	const pulse = animated ? 0.78 + 0.22 * Math.sin(time * 5.2) : 1;
	if (!spent) {
		iconShadow(ctx, 41, 31 - bob * 0.8, 6.2, 0.7);
		bloom(ctx, 2, -2 + bob, 44, '86,255,98', 0.28 * pulse);
	}

	ctx.save();
	ctx.translate(0, 1 + bob);
	ctx.rotate((-20 * Math.PI) / 180);
	ctx.scale(0.9, 0.9);

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(-42, -9);
			ctx.lineTo(-24, -14);
			ctx.lineTo(-24, 15);
			ctx.lineTo(-39, 19);
			ctx.lineTo(-42, 13);
			ctx.closePath();
		},
		linear(
			ctx,
			-42,
			-14,
			-24,
			19,
			spent ? ['#666d73', '#464d54'] : ['#e8f0f6', '#9faab8', '#545e6a']
		),
		5
	);

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(-20, 13);
			ctx.lineTo(-5, 13);
			ctx.lineTo(-9, 34);
			ctx.lineTo(-23, 34);
			ctx.closePath();
		},
		linear(ctx, 0, 13, 0, 34, spent ? ['#505762', '#2c3138'] : ['#828e9b', '#3d4550']),
		4.8
	);

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(-24, -18);
			ctx.lineTo(-19, -31);
			ctx.lineTo(7, -31);
			ctx.lineTo(13, -18);
			ctx.lineTo(4, -18);
			ctx.lineTo(1, -24);
			ctx.lineTo(-13, -24);
			ctx.lineTo(-16, -18);
			ctx.closePath();
		},
		linear(ctx, 0, -31, 0, -18, spent ? ['#717780', '#525a62'] : ['#f4f8fb', '#b4bfc9']),
		4.4
	);

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.roundRect(-27, -20, 47, 37, 6);
		},
		linear(ctx, 0, -20, 0, 17, spent ? ['#626a72', '#262b32'] : ['#eef4f9', '#9ba7b4', '#47505c']),
		5.2
	);

	ctx.fillStyle = spent ? '#777e84' : 'rgba(255,255,255,.78)';
	ctx.fillRect(-23, -17, 38, 3.5);

	if (!spent) bloom(ctx, -4, -1, 25, '94,255,82', 0.65 * pulse);
	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.roundRect(-21, -12, 31, 22, 5);
		},
		radial(
			ctx,
			-6,
			-2,
			2,
			20,
			spent ? ['#465e4c', '#121d16'] : ['#f4ffdc', '#72ff56', '#1eb828', '#0a4c14']
		),
		3.8
	);

	ctx.fillStyle = '#1c2228';
	for (const rx of [-13, -5, 3]) ctx.fillRect(rx, -12, 3.4, 22);
	ctx.fillStyle = spent ? '#586759' : 'rgba(255,255,255,.88)';
	ctx.fillRect(-18, -9, 24, 3);

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.roundRect(17, -15, 16, 28, 3);
		},
		linear(ctx, 0, -15, 0, 13, spent ? ['#59616a', '#3c434c'] : ['#dce4ec', '#7c8896', '#373f4a']),
		4.8
	);

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(29, -15);
			ctx.lineTo(43, -23);
			ctx.lineTo(43, -8);
			ctx.lineTo(35, -6);
			ctx.lineTo(35, 5);
			ctx.lineTo(43, 7);
			ctx.lineTo(43, 21);
			ctx.lineTo(29, 13);
			ctx.closePath();
		},
		linear(
			ctx,
			29,
			-23,
			43,
			21,
			spent ? ['#727880', '#545c64'] : ['#f6fafe', '#aab6c2', '#4d5662']
		),
		4.8
	);

	if (!spent) {
		bloom(ctx, 40, -1, 20, '120,255,96', 0.86 * pulse);
		inkPart(
			ctx,
			() => {
				ctx.beginPath();
				ctx.ellipse(37.5, -0.5, 5.2, 12.5, 0, 0, TAU);
			},
			radial(ctx, 37, -1, 1, 13, ['#ffffff', '#a8ff7c', '#26d436']),
			3.2
		);
	}

	ctx.restore();
}

export function paintSpentMaw(ctx: Ctx): void {
	paintBfgArt(ctx, 0, 0, false, true);
}

function paintPlasmaArt(
	ctx: Ctx,
	time: number,
	bob: number,
	animated: boolean,
	spent = false
): void {
	const pulse = animated ? 0.8 + 0.2 * Math.sin(time * 6.4 + 1.2) : 1;
	if (!spent) iconShadow(ctx, 41, 31 - bob * 0.8, 6.2, 0.74);

	ctx.save();
	ctx.translate(0, 2 + bob);
	ctx.rotate((-24 * Math.PI) / 180);
	ctx.scale(0.91, 0.91);

	// Chunky pale ivory-bone tactical stock (bright silhouette tail)
	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(-45, -6);
			ctx.lineTo(-26, -12);
			ctx.lineTo(-26, 11);
			ctx.lineTo(-42, 16);
			ctx.lineTo(-45, 9);
			ctx.closePath();
		},
		linear(
			ctx,
			-45,
			-12,
			-26,
			16,
			spent ? ['#726a68', '#363034'] : ['#ffffff', '#f0e2c6', '#9f8764']
		),
		5.2
	);

	// Solid dark-iron pistol grip (strong dark anchor contrasting pale receiver)
	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(-21, 9);
			ctx.lineTo(-8, 9);
			ctx.lineTo(-12, 31);
			ctx.lineTo(-23, 31);
			ctx.closePath();
		},
		linear(ctx, 0, 9, 0, 31, spent ? ['#535960', '#30343c'] : ['#8896a6', '#3b4450']),
		4.8
	);

	// Bold snow-titanium / bright cool-silver receiver chassis (pops off the dark pad!)
	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.roundRect(-29, -11, 44, 23, 5.5);
		},
		linear(ctx, 0, -11, 0, 12, spent ? ['#6a727c', '#2b3038'] : ['#ffffff', '#d0dce8', '#627080']),
		5.4
	);

	// Razor white top armor plate bevel on receiver
	ctx.fillStyle = spent ? '#6d6c6d' : '#ffffff';
	ctx.fillRect(-25, -8.5, 36, 4);

	// Recessed dark side vent slot with tiny cyan power stripe on receiver
	ctx.fillStyle = '#160a10';
	ctx.beginPath();
	ctx.roundRect(-19, -1, 24, 6.5, 2.5);
	ctx.fill();
	ctx.fillStyle = spent ? '#48383e' : '#52ebff';
	ctx.fillRect(-16, 1, 18, 2.5);

	// Prominent, oversized glowing electric-cyan dorsal plasma canister
	if (!spent) bloom(ctx, -8, -19, 24, '56,232,255', 0.64 * pulse);
	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.roundRect(-25, -27, 34, 16.5, 7);
		},
		linear(
			ctx,
			0,
			-27,
			0,
			-10.5,
			spent ? ['#46525c', '#1d242c'] : ['#ffffff', '#66eeff', '#0c8ec8']
		),
		4.8
	);

	// Dark steel clamping bands on both ends of the dorsal canister (gives crisp graphic structure)
	ctx.fillStyle = '#2b323b';
	ctx.strokeStyle = W_INK;
	ctx.lineWidth = 2.6;
	for (const bx of [-22, 1]) {
		ctx.fillRect(bx, -26.5, 5, 15.5);
		ctx.strokeRect(bx, -26.5, 5, 15.5);
	}
	// Pure white glossy glass highlight down the middle of the plasma cell
	ctx.fillStyle = spent ? '#6d6c6d' : '#ffffff';
	ctx.beginPath();
	ctx.roundRect(-15, -24, 14, 3.8, 1.8);
	ctx.fill();

	// Reinforced bright-steel accelerator barrel shroud
	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.roundRect(12, -8, 29, 16, 3);
		},
		linear(ctx, 0, -8, 0, 8, spent ? ['#656c77', '#404650'] : ['#f4f8fc', '#8d9cab', '#39424e']),
		5.0
	);

	// 3 bold, high-contrast electric-cyan & white magnetic radiator rings with crisp dark ink separation
	for (const cxCoil of [14, 22, 30]) {
		inkPart(
			ctx,
			() => {
				ctx.beginPath();
				ctx.roundRect(cxCoil, -12, 5.8, 24, 2.4);
			},
			linear(
				ctx,
				0,
				-12,
				0,
				12,
				spent ? ['#586874', '#37454f'] : ['#ffffff', '#74f0ff', '#0e90c8']
			),
			3.4
		);
	}

	// Heavy pale-ivory twin-rail muzzle fork (unmistakable plasma rifle silhouette!)
	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(35, -13);
			ctx.lineTo(46.5, -7);
			ctx.lineTo(40.5, -2);
			ctx.lineTo(40.5, 2);
			ctx.lineTo(46.5, 7);
			ctx.lineTo(35, 13);
			ctx.closePath();
		},
		linear(
			ctx,
			35,
			-13,
			46,
			13,
			spent ? ['#756864', '#453c3c'] : ['#ffffff', '#ece0c6', '#8c7656']
		),
		4.6
	);

	// Blazing white-cyan plasma bead humming between the muzzle prongs
	if (!spent) {
		bloom(ctx, 44.5, 0, 14, '120,250,255', 0.92 * pulse);
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.arc(44, 0, 3.2 + 0.9 * pulse, 0, TAU);
		ctx.fill();
	}

	ctx.restore();
}

export function paintSpentSting(ctx: Ctx): void {
	paintPlasmaArt(ctx, 0, 0, false, true);
}

export function paintSpentGauntlet(ctx: Ctx): void {
	paintGauntletMetal(ctx, true);
}

function paintGauntletMetal(ctx: Ctx, spent: boolean): void {
	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.roundRect(-20, 20, 40, 18, 5);
		},
		linear(
			ctx,
			-20,
			20,
			20,
			38,
			spent ? ['#63575b', '#353238', '#251b22'] : ['#8a94a0', '#424a54', '#1b1f26']
		),
		5
	);

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(0, 22.5);
			ctx.lineTo(7.5, 29);
			ctx.lineTo(0, 35.5);
			ctx.lineTo(-7.5, 29);
			ctx.closePath();
		},
		spent ? '#52464a' : '#fff8b8',
		2.8
	);

	const FIST_G = linear(
		ctx,
		-24,
		-18,
		24,
		24,
		spent ? ['#786c68', '#514649', '#3b3236'] : ['#ffffff', '#fff8e8', '#dfc8a0']
	);
	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.roundRect(-25, -13, 50, 35, 9);
		},
		FIST_G,
		5.4
	);

	for (const [kx, ky] of [
		[-18, -13.5],
		[-6, -15.5],
		[6, -15.5],
		[18, -13.5]
	]) {
		inkPart(
			ctx,
			() => {
				ctx.beginPath();
				ctx.arc(kx, ky, 7.8, 0, TAU);
			},
			linear(
				ctx,
				kx - 5,
				ky - 6,
				kx + 5,
				ky + 6,
				spent ? ['#85766f', '#625654', '#3e3337'] : ['#ffffff', '#fff5de', '#ccb086']
			),
			4.0
		);
	}

	ctx.fillStyle = FIST_G;
	ctx.beginPath();
	ctx.roundRect(-22.5, -11, 45, 30.5, 7.5);
	ctx.fill();
	ctx.fillStyle = spent ? '#8a7b72' : '#ffffff';
	ctx.beginPath();
	ctx.roundRect(-20, -10.5, 40, 6.5, 3);
	ctx.fill();

	ctx.strokeStyle = W_INK;
	ctx.lineWidth = 3.5;
	ctx.lineCap = 'round';
	ctx.beginPath();
	for (const fx of [-12, 0, 12]) {
		ctx.moveTo(fx, -11);
		ctx.lineTo(fx, 4);
	}
	ctx.stroke();

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(-25, 5);
			ctx.quadraticCurveTo(-8, 0, 10, 7.5);
			ctx.quadraticCurveTo(16, 13, 8.5, 19);
			ctx.quadraticCurveTo(-9, 23, -25, 18);
			ctx.closePath();
		},
		linear(
			ctx,
			-22,
			3,
			12,
			21,
			spent ? ['#786d69', '#584e4e', '#3b3236'] : ['#ffffff', '#f5e4c2', '#b89668']
		),
		4.4
	);
}

function paintBerserkArt(ctx: Ctx, time: number, bob: number, animated: boolean): void {
	const flick = animated ? Math.sin(time * 10.5) * 1.9 : 0;
	const pulse = animated ? 0.84 + 0.16 * Math.sin(time * 6.2 + 2.1) : 1;
	iconShadow(ctx, 42, 27 - bob * 0.7, 5.8, 0.72);
	bloom(ctx, 0, -3 + bob, 44, '255,226,64', 0.36 * pulse);

	ctx.save();
	ctx.translate(0, 2 + bob);
	ctx.rotate((-5 * Math.PI) / 180);
	ctx.scale(0.94, 0.94);

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(-31, 23);
			ctx.quadraticCurveTo(-44, 5, -34, -13);
			ctx.quadraticCurveTo(-37, -26, -23, -32);
			ctx.quadraticCurveTo(-18, -20, -12, -37 - flick * 0.6);
			ctx.quadraticCurveTo(-5, -26, 1, -45 + flick);
			ctx.quadraticCurveTo(9, -28, 17, -37 - flick * 0.5);
			ctx.quadraticCurveTo(22, -22, 33, -27);
			ctx.quadraticCurveTo(43, -7, 36, 12);
			ctx.quadraticCurveTo(32, 24, 23, 27);
			ctx.closePath();
		},
		linear(ctx, 0, -45, 0, 27, ['#ffffff', '#fff26a', '#ffae16', '#e0560a']),
		5.2
	);

	ctx.beginPath();
	ctx.moveTo(-24, 19);
	ctx.quadraticCurveTo(-33, 4, -23, -13);
	ctx.quadraticCurveTo(-13, -7, -8, -28);
	ctx.quadraticCurveTo(-1, -17, 3, -36 + flick * 0.7);
	ctx.quadraticCurveTo(11, -18, 20, -24);
	ctx.quadraticCurveTo(31, -4, 24, 18);
	ctx.closePath();
	ctx.fillStyle = linear(ctx, 0, -36, 0, 19, ['#ffffff', '#fff9b4', '#ffd43b']);
	ctx.fill();

	paintGauntletMetal(ctx, false);

	if (animated) {
		const arcA = 0.55 + 0.45 * Math.sin(time * 13);
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		ctx.strokeStyle = `rgba(255,254,224,${arcA.toFixed(3)})`;
		ctx.lineWidth = 2.4;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.beginPath();
		ctx.moveTo(-24, -18);
		ctx.lineTo(-14, -27);
		ctx.lineTo(-4, -22);
		ctx.lineTo(6, -31);
		ctx.lineTo(18, -21);
		ctx.stroke();
		ctx.restore();
	}
	ctx.restore();
}

function paintMedkitBunkerArt(ctx: Ctx, time: number, bob: number, animated: boolean): void {
	const pulse = animated ? 0.82 + 0.18 * Math.sin(time * 4.8 + 3.2) : 1;
	iconShadow(ctx, 41, 31 - bob * 0.7, 5.8, 0.7);
	bloom(ctx, 0, 2 + bob, 44, '255,96,104', 0.26 * pulse);

	ctx.save();
	ctx.translate(0, 2 + bob);
	ctx.rotate((-4 * Math.PI) / 180);
	ctx.scale(0.93, 0.93);

	inkPart(
		ctx,
		() => {
			ctx.beginPath();
			ctx.moveTo(-17, -26);
			ctx.lineTo(-14, -40);
			ctx.lineTo(14, -40);
			ctx.lineTo(17, -26);
			ctx.lineTo(9.5, -26);
			ctx.lineTo(8, -33.5);
			ctx.lineTo(-8, -33.5);
			ctx.lineTo(-9.5, -26);
			ctx.closePath();
		},
		linear(ctx, 0, -40, 0, -26, ['#9ca6b2', '#59626c', '#2d323a']),
		4.8
	);

	const boxPath = () => chamferRect(ctx, 0, 3, 78, 62, 11);
	inkPart(ctx, boxPath, linear(ctx, -38, -28, 38, 34, ['#f5efe2', '#dcd2c0', '#9e9284']), 5.2);

	ctx.save();
	boxPath();
	ctx.clip();
	ctx.fillStyle = 'rgba(255,252,244,.75)';
	ctx.fillRect(-38, -27, 76, 4.5);
	ctx.fillStyle = 'rgba(42,26,28,.28)';
	ctx.fillRect(-38, 25, 76, 10);
	ctx.fillRect(30, -28, 10, 62);

	ctx.fillStyle = '#4d464f';
	ctx.strokeStyle = W_INK;
	ctx.lineWidth = 3.2;
	for (const tri of [
		[
			[-40, -30],
			[-18, -30],
			[-40, -8]
		],
		[
			[40, -30],
			[18, -30],
			[40, -8]
		],
		[
			[-40, 36],
			[-18, 36],
			[-40, 14]
		],
		[
			[40, 36],
			[18, 36],
			[40, 14]
		]
	]) {
		ctx.beginPath();
		ctx.moveTo(tri[0][0], tri[0][1]);
		ctx.lineTo(tri[1][0], tri[1][1]);
		ctx.lineTo(tri[2][0], tri[2][1]);
		ctx.closePath();
		ctx.fill();
		ctx.stroke();
	}
	ctx.fillStyle = '#c8c0be';
	for (const [rx, ry] of [
		[-30, -20],
		[30, -20],
		[-30, 26],
		[30, 26]
	]) {
		ctx.beginPath();
		ctx.arc(rx, ry, 2.2, 0, TAU);
		ctx.fill();
	}
	ctx.strokeStyle = 'rgba(24,10,14,.72)';
	ctx.lineWidth = 2.8;
	ctx.beginPath();
	ctx.moveTo(-36, -15);
	ctx.lineTo(36, -15);
	ctx.stroke();
	ctx.strokeStyle = 'rgba(74,56,52,.42)';
	ctx.lineWidth = 1.6;
	ctx.beginPath();
	ctx.moveTo(-24, 14);
	ctx.lineTo(-16, 20);
	ctx.moveTo(20, -9);
	ctx.lineTo(26, -4);
	ctx.stroke();
	ctx.restore();

	boxPath();
	ctx.lineWidth = 5.2;
	ctx.strokeStyle = W_INK;
	ctx.lineJoin = 'round';
	ctx.stroke();

	for (const lx of [-20, 12]) {
		inkPart(
			ctx,
			() => {
				ctx.beginPath();
				ctx.roundRect(lx, -21, 8, 12, 2);
			},
			linear(ctx, 0, -21, 0, -9, ['#c4ccd4', '#5c646e']),
			2.8
		);
	}

	const crossPath = (s = 1) => {
		const a = 7.5 * s,
			b = 19.5 * s,
			cy = 7;
		ctx.beginPath();
		ctx.moveTo(-a, cy - b);
		ctx.lineTo(a, cy - b);
		ctx.lineTo(a, cy - a);
		ctx.lineTo(b, cy - a);
		ctx.lineTo(b, cy + a);
		ctx.lineTo(a, cy + a);
		ctx.lineTo(a, cy + b);
		ctx.lineTo(-a, cy + b);
		ctx.lineTo(-a, cy + a);
		ctx.lineTo(-b, cy + a);
		ctx.lineTo(-b, cy - a);
		ctx.lineTo(-a, cy - a);
		ctx.closePath();
	};
	bloom(ctx, 0, 7, 24, '255,54,68', 0.5 * pulse);
	inkPart(
		ctx,
		() => crossPath(1),
		linear(ctx, -18, -12, 18, 26, ['#ff585c', '#eb1828', '#960814']),
		4.6
	);
	ctx.fillStyle = `rgba(255,244,244,${(0.72 + 0.24 * pulse).toFixed(3)})`;
	crossPath(0.46);
	ctx.fill();

	ctx.restore();
}

type PickupPainter = (c: Ctx, time: number, bob: number, animated: boolean) => void;

export const pickupArt: Record<
	DoomPickupKind,
	{ rgb: string; glow: number; paint: PickupPainter }
> = {
	bfg: { rgb: '94,255,96', glow: 0x58ff60, paint: paintBfgArt },
	plasma: { rgb: '66,230,255', glow: 0x42e6ff, paint: paintPlasmaArt },
	berserk: { rgb: '255,232,78', glow: 0xffe046, paint: paintBerserkArt },
	medkit: { rgb: '255,86,104', glow: 0xff6070, paint: paintMedkitBunkerArt }
};
