/** Movement, release and contact rules shared by the Net and Hell's split ghosts. */
export const DRONE = {
	count: 4,
	speed: 5.4,
	frightSpeed: 3.6,
	release: [0, 3, 6, 9],
	refresh: 0.15,
	shy: 8,
	respawn: 6,
	bite: 0.6
} as const;
