import type { PlayerService } from '../actors/PlayerService';
import type { GridPoint } from '../maze/GridModel';
import type { GridService } from '../maze/GridService';
import { CONTACT_DISTANCE } from './DoomBalance';
import { adjacentTile, isCorridorTile, type DoomDirection } from './DoomGraph';

/** The phase-3 decoy that closes in from the far end of the player's corridor. */
export interface DoomEcho {
	tile: GridPoint;
	target: GridPoint | null;
	progress: number;
	readonly dir: DoomDirection;
	remaining: number;
	/** 0..1, fades in during the telegraph and out after the run. */
	presence: number;
	running: boolean;
	done: boolean;
}

/** Moves and fades the echo spawned at the opposite end of the pincer. */
export class DoomEchoActor {
	private echoValue: DoomEcho | null = null;

	constructor(private readonly grid: GridService) {}

	get snapshot(): Readonly<DoomEcho> | null {
		return this.echoValue;
	}

	get position(): { x: number; y: number } | null {
		const echo = this.echoValue;
		if (!echo) {
			return null;
		}
		const t = echo.target ? echo.progress : 0;
		const tx = echo.target ? echo.target.x - echo.tile.x : 0;
		const ty = echo.target ? echo.target.y - echo.tile.y : 0;
		return { x: echo.tile.x + 0.5 + tx * t, y: echo.tile.y + 0.5 + ty * t };
	}

	start(echo: DoomEcho): void {
		this.echoValue = echo;
	}

	run(): void {
		if (this.echoValue) this.echoValue.running = true;
	}

	dissolve(): void {
		if (this.echoValue) this.echoValue.done = true;
	}

	/** Advances the echo and reports whether it made contact with a vulnerable player. */
	update(dt: number, player: PlayerService, speed: number): boolean {
		const echo = this.echoValue;
		if (!echo) {
			return false;
		}
		if (echo.done) {
			echo.presence -= dt / 0.3;
			if (echo.presence <= 0) {
				this.echoValue = null;
			}
			return false;
		}
		if (!echo.running) {
			echo.presence = Math.min(1, echo.presence + dt / 0.4);
			return false;
		}
		let remaining = dt;
		while (remaining > 1e-6 && !echo.done) {
			if (!echo.target) {
				const next = adjacentTile(echo.tile, echo.dir);
				if (echo.remaining <= 0 || !isCorridorTile(this.grid, next.x, next.y)) {
					echo.done = true;
					break;
				}
				echo.target = next;
				echo.progress = 0;
			}
			const need = (1 - echo.progress) / speed;
			if (need > remaining) {
				echo.progress += remaining * speed;
				remaining = 0;
			} else {
				remaining -= need;
				echo.tile = echo.target;
				echo.target = null;
				echo.progress = 0;
				echo.remaining -= 1;
			}
		}
		const pos = this.position;
		if (pos && !player.isInvulnerable) {
			const p = player.position;
			const dx = p.x - pos.x;
			const dy = p.y - pos.y;
			if (dx * dx + dy * dy < CONTACT_DISTANCE * CONTACT_DISTANCE) {
				return true;
			}
		}
		return false;
	}
}
