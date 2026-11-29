import { describe, expect, it } from 'vitest';
import { back, centipedeSegments } from './centipede';
import { RailGait } from './pretender';

describe('the centipede', () => {
	it('grows with the infection, and is at its longest in the escape', () => {
		expect(centipedeSegments(0, false)).toBe(1);
		expect(centipedeSegments(0.3, false)).toBe(2);
		expect(centipedeSegments(0.6, false)).toBe(3);
		expect(centipedeSegments(0.9, false)).toBe(4);
		expect(centipedeSegments(1.5, false)).toBe(4);
		expect(centipedeSegments(0, true)).toBe(4);
	});

	it('follows its path round a corner, not the straight line back', () => {
		// it came along x, then turned down: its points newest first
		const trail = [
			{ x: 0, y: -0.1 },
			{ x: 0, y: -0.2 },
			{ x: -0.1, y: -0.2 },
			{ x: -0.2, y: -0.2 },
			{ x: -0.3, y: -0.2 }
		];
		const [x, y] = back(trail, 0.35, 0, 1);
		expect(x).toBeCloseTo(-0.15, 5);
		expect(y).toBeCloseTo(-0.2, 5);
		// past its path it goes on straight behind its heading (here down, so up the screen)
		const [fx, fy] = back(trail, 0.6, 0, 1);
		expect(fx).toBeCloseTo(-0.3, 5);
		expect(fy).toBeLessThan(-0.2);
	});
});

describe('RailGait keeps the body its path', () => {
	it('records where it has been, newest first, relative to where it is', () => {
		const g = new RailGait();
		for (let i = 0; i <= 20; i++) g.update(1 / 60, i * 0.1, 0, 1, 0, false);
		const tr = g.trail();
		expect(tr.length).toBeGreaterThan(10);
		expect(tr[0].x).toBeLessThan(0);
		for (let i = 1; i < tr.length; i++) expect(tr[i].x).toBeLessThan(tr[i - 1].x);
	});

	it('forgets its path on a jump (a tunnel, back to the lair)', () => {
		const g = new RailGait();
		for (let i = 0; i <= 10; i++) g.update(1 / 60, i * 0.1, 0, 1, 0, false);
		g.update(1 / 60, 20, 0, 1, 0, false);
		expect(g.trail()).toEqual([]);
	});
});
