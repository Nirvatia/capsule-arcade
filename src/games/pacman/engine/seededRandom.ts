/** A seeded Mulberry32 generator for repeatable gameplay choices. */
export type RandomSource = () => number;

export function seededRandom(seed: number): RandomSource {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** An integer in [lo, hi]. */
export function between(rng: RandomSource, lo: number, hi: number): number {
	return lo + Math.floor(rng() * (hi - lo + 1));
}

/** A float in [lo, hi). */
export function spread(rng: RandomSource, lo: number, hi: number): number {
	return lo + rng() * (hi - lo);
}
