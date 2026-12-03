<!-- Hell's HUD: the boss's health dial faces the weapon dial across the maze. On a tall screen
	both dials fit in the lower band. The hero's hearts sit under the level board. -->
<script lang="ts">
	import type { HudSnapshot } from '../hudSnapshot';
	import { t } from '../../i18n';
	import { HUD_STACK_BAND, HUD_STACK_WIDTH } from '../../../config/hudLayout';
	import type { HudMode } from '../../../config/hudLayout';
	import { clamp01, fmt } from './seasonFormat';
	import {
		bannerArt,
		boardArt,
		dialArt,
		emblemArt,
		knobArt,
		ringLength,
		ropesArt
	} from './seasonArt';
	import type { Dial } from './seasonArt';
	import { HELL_THEME } from './seasonThemes';
	import { pickupIconUrl } from '../../../render/doom/DoomSprites';
	import { heartArt, railArt } from './hellArt';
	import { hellBossPortrait } from './hellBossPortrait';

	let {
		snap,
		scale,
		mode,
		onpause,
		onfire
	}: {
		snap: HudSnapshot;
		scale: number;
		mode: HudMode;
		onpause: () => void;
		onfire: () => void;
	} = $props();

	const theme = HELL_THEME;
	const boss = $derived(snap.boss);
	const hpRatio = $derived(boss ? clamp01(boss.hp / boss.hpMax) : 0);
	const portrait = $derived(
		boss && !boss.defeated && !boss.split ? hellBossPortrait(boss.phase) : ''
	);

	/**
	 * The ring is the weapon's meter: bright what is charged, dim what food can still charge, nothing
	 * where it is spent (bright green once it is full: he no longer eats).
	 */
	const track = $derived(boss ? clamp01(boss.capacity) : 0);
	const ring = $derived.by(() => {
		if (!boss) return { ratio: 0, color: '#4f9a3c' };
		const food = clamp01(boss.food);
		const full = boss.capacity > 0 && food >= clamp01(boss.capacity) - 1e-6;
		return { ratio: food, color: full ? '#7dff5a' : '#4f9a3c' };
	});
	/** Where the meter's segments part, as angles round the dial (from the top, clockwise). */
	const segmentTicks = $derived(
		boss
			? Array.from(
					{ length: Math.max(0, boss.segments - 1) },
					(_, i) => ((i + 1) / boss.segments) * 360
				)
			: []
	);
	const weaponKey = $derived(boss && boss.weapon ? boss.weapon : null);
	const weaponLabel = $derived(weaponKey ? $t(weaponKey) : $t('none'));
	const weaponValue = $derived(
		!boss
			? ''
			: boss.weapon === 'berserk' && boss.rush > 0
				? `${boss.rush.toFixed(1)}s`
				: boss.charge > 0
					? `${Math.round(boss.charge * 100)}%`
					: ''
	);
	const hearts = $derived(
		boss ? Array.from({ length: boss.playerHpMax }, (_, i) => i < boss.playerHp) : []
	);
	const reward = $derived(Boolean(boss && boss.defeated && boss.rewardOffered));

	/** The dial: round and a little bigger beside the maze, where the food trail is not needed. */
	const SIDE_DIAL: Dial = { cx: 121, cy: 330, r: 40 };
	const STACK_DIAL: Dial = { cx: 200, cy: 116, r: 30 };
	const dial = $derived(mode === 'side' ? SIDE_DIAL : STACK_DIAL);
	const SIDE_BOSS_DIAL: Dial = { cx: 131, cy: 360, r: 40 };
	const STACK_BOSS_DIAL: Dial = { cx: 78, cy: 116, r: 30 };
	const health = $derived(mode === 'side' ? SIDE_BOSS_DIAL : STACK_BOSS_DIAL);
	const RING_SIDE = ringLength(SIDE_DIAL);
	const RING_STACK = ringLength(STACK_DIAL);
	const ringLen = $derived(mode === 'side' ? RING_SIDE : RING_STACK);

	const art = $derived({
		dial: dialArt(theme, dial),
		bossDial: dialArt(theme, health),
		knob: knobArt(theme),
		emblem: emblemArt(theme),
		weapon: weaponKey ? pickupIconUrl(weaponKey) : '',
		// the side layout, in the coordinates of the season HUD (the groups are translated)
		sScore: boardArt(theme, 'score', 28, 46, 210, 88, { seed: 5, drop: 40 }),
		sRopes: ropesArt(theme),
		sTag: boardArt(theme, 'tag', 52, 160, 162, 42, { seed: 11, posts: false, r: 10, j: 3 }),
		sRail: railArt(theme, 40, 250, 198),
		sLevel: boardArt(theme, 'level', 1042, 46, 210, 88, { seed: 9, drop: 44 }),
		sBanner: bannerArt(theme),
		// the stacked layout
		kScore: boardArt(theme, 'kscore', 10, 12, 178, 66, { seed: 5, drop: 12 }),
		kRopes: ropesArt(theme, 'M44 76 L50 96 M154 76 L148 96'),
		kTag: boardArt(theme, 'ktag', 28, 96, 140, 34, { seed: 11, posts: false, r: 9, j: 3 }),
		kLevel: boardArt(theme, 'klevel', 206, 12, 184, 66, { seed: 9, drop: 12 }),
		kBanner: bannerArt(theme, { x: 230, y: 90, w: 136, h: 24 }),
		kRail: railArt(theme, 110, 66, 180)
	});
</script>

<!-- The {@html} below is the HUD's own static art (`seasonArt`, `hellArt`, built from constants):
	no text of the player or the network ever goes into it, so the XSS rule does not apply. -->
<!-- eslint-disable svelte/no-at-html-tags -->

{#snippet bossDial()}
	{@const { cx, cy, r } = health}
	{#if boss && !boss.defeated}
		<g class="boss-dial">
			{@html art.bossDial}
			<circle {cx} {cy} r={r - 5} fill="none" stroke="#533032" stroke-width="6" />
			{#if boss.split}
				<text class="num" x={cx} y={cy + 1} font-size={r * 0.48} text-anchor="middle"
					>{Math.ceil(boss.split.left)}s</text
				>
				<text class="lab" x={cx} y={cy + 15} font-size="9" text-anchor="middle"
					>{boss.split.eaten}/4</text
				>
			{:else}
				<circle
					class="boss-health ring"
					{cx}
					{cy}
					r={r - 5}
					fill="none"
					stroke="#f18253"
					stroke-width="6"
					pathLength="100"
					stroke-dasharray="100 100"
					stroke-dashoffset={100 * (1 - hpRatio)}
					transform="rotate(-90 {cx} {cy})"
				/>
				{#each [0, ...boss.marks] as mark (mark)}
					<g class="boss-phase-mark" transform="rotate({360 * mark} {cx} {cy})">
						<path d="M{cx} {cy - r + 0.5}v9" stroke="#301416" stroke-width="4" />
						<path d="M{cx} {cy - r + 0.5}v9" stroke="#c49a76" stroke-width="1.25" />
					</g>
				{/each}
				{#if portrait}
					<image
						href={portrait}
						x={cx - r * 0.825}
						y={cy - r * 0.825}
						width={r * 1.65}
						height={r * 1.65}
					/>
				{/if}
			{/if}
		</g>
	{:else if reward}
		{@const width = mode === 'side' ? 204 : 132}
		<foreignObject x={cx - width / 2} y={cy - 27} {width} height="65">
			<div class="reward-hint">{$t('rewardHint')}</div>
		</foreignObject>
	{/if}
{/snippet}

{#snippet heroHealth(stacked: boolean)}
	{@html stacked ? art.kRail : art.sRail}
	<text class="lab" x={stacked ? 24 : 52} y={stacked ? 46 : 280} font-size={stacked ? 10 : 9}
		>{$t('hp')}</text
	>
	{#each hearts as full, i (i)}
		<g
			transform={stacked
				? `translate(${152 + i * 48} 44) scale(.9)`
				: `translate(${92 + i * 46} 238)`}
		>
			<g class:beat={full}>{@html heartArt(full)}</g>
		</g>
	{/each}
{/snippet}

{#snippet pauseKnob(x: number, y: number, k: number)}
	<g
		class="knob"
		transform="translate({x} {y}) scale({k})"
		role="button"
		tabindex="-1"
		aria-label={$t('pause')}
		onmousedown={(event) => event.preventDefault()}
		onclick={onpause}
		onkeydown={() => {}}
	>
		<circle r="30" fill="transparent" />
		{@html art.knob}
		<rect
			x="-8"
			y="-9"
			width="5"
			height="18"
			rx="2"
			fill={theme.num}
			stroke={theme.ink}
			stroke-width="2"
		/>
		<rect
			x="3"
			y="-9"
			width="5"
			height="18"
			rx="2"
			fill={theme.num}
			stroke={theme.ink}
			stroke-width="2"
		/>
	</g>
{/snippet}

{#snippet weaponDial(fs: number, k: number)}
	{@html art.dial}
	{#if weaponKey === 'berserk'}
		<circle class="rage" cx={dial.cx} cy={dial.cy} r={dial.r - 3} fill="rgba(190,22,16,.7)" />
	{/if}
	{#if weaponKey}
		<!-- what is burnt for good: charred under the rest -->
		<circle
			cx={dial.cx}
			cy={dial.cy}
			r={dial.r - 5}
			fill="none"
			stroke="#4a3632"
			stroke-width="6"
		/>
	{/if}
	<circle
		class="ring"
		cx={dial.cx}
		cy={dial.cy}
		r={dial.r - 5}
		fill="none"
		stroke="rgba(125,255,90,.18)"
		stroke-width="6"
		stroke-linecap="round"
		stroke-dasharray={ringLen}
		stroke-dashoffset={ringLen * (1 - track)}
		transform="rotate(-90 {dial.cx} {dial.cy})"
	/>
	<circle
		class="ring"
		cx={dial.cx}
		cy={dial.cy}
		r={dial.r - 5}
		fill="none"
		stroke={ring.color}
		stroke-width="6"
		stroke-linecap="round"
		stroke-dasharray={ringLen}
		stroke-dashoffset={ringLen * (1 - ring.ratio)}
		transform="rotate(-90 {dial.cx} {dial.cy})"
	/>
	{#if boss && boss.refused > 0}
		<circle
			cx={dial.cx}
			cy={dial.cy}
			r={dial.r - 1}
			fill="none"
			stroke="#ff3a28"
			stroke-width="4"
			opacity={boss.refused}
		/>
	{/if}
	{#each segmentTicks as angle (angle)}
		<line
			x1={dial.cx}
			y1={dial.cy - dial.r + 1}
			x2={dial.cx}
			y2={dial.cy - dial.r + 10}
			stroke="#1a0406"
			stroke-width="3"
			transform="rotate({angle} {dial.cx} {dial.cy})"
		/>
	{/each}
	<g
		class:idle={!weaponKey}
		transform="translate({dial.cx} {dial.cy - 2}) scale({weaponKey === 'berserk' ? k * 1.22 : k})"
	>
		{#if art.weapon}
			<image class="bob" href={art.weapon} x="-40" y="-40" width="80" height="80" />
		{/if}
	</g>
	<text
		class="lab"
		x={dial.cx}
		y={dial.cy + dial.r + (mode === 'side' ? 28 : 24)}
		font-size={fs}
		text-anchor="middle">{weaponLabel}</text
	>
	{#if weaponValue}
		<text
			class="num"
			x={dial.cx}
			y={dial.cy + dial.r * 0.62}
			font-size={mode === 'side' ? 17 : 13}
			text-anchor="middle">{weaponValue}</text
		>
	{/if}
	<!-- the dial fires (F on a keyboard, a tap on a phone) -->
	<circle
		class="dialhit"
		cx={dial.cx}
		cy={dial.cy}
		r={dial.r + 8}
		fill="transparent"
		role="button"
		tabindex="-1"
		aria-label={weaponLabel}
		data-no-swipe
		onpointerdown={(event) => {
			event.preventDefault();
			onfire();
		}}
		onkeydown={() => {}}
	/>
{/snippet}

<div
	class="shud hell"
	style:--ink={theme.ink}
	style:--label={theme.label}
	style:--num-ink={theme.numInk}
	aria-label="HUD"
>
	<span class="sr">
		{$t('score')}
		{fmt(snap.score)}, {$t('level')}
		{snap.level}
		{$t('world_hell')}{boss ? `, ${$t('hp')} ${boss.playerHp}/${boss.playerHpMax}` : ''}
		{#if boss?.split}
			, {$t('split')}, {Math.ceil(boss.split.left)}s, {boss.split.eaten}/4
		{:else if boss && !boss.defeated}
			, {$t('boss')} {$t('hp')} {boss.hp}/{boss.hpMax}
		{:else if reward}
			, {$t('rewardHint')}
		{/if}
	</span>

	{#if mode === 'side'}
		<svg
			class="left"
			viewBox="0 0 250 420"
			width={250 * scale}
			height={420 * scale}
			aria-hidden="true"
		>
			<defs>
				<linearGradient id="shud-num" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color={theme.numTop} />
					<stop offset="1" stop-color={theme.num} />
				</linearGradient>
			</defs>
			<g transform="translate(-10 -30)">
				<g class="sway" style:--rot="-1.4deg">
					{@html art.sScore}
					<text class="lab" x="46" y="74" font-size="12">{$t('score')}</text>
					<text class="num" x="224" y="120" font-size="42" text-anchor="end">{fmt(snap.score)}</text
					>
				</g>
				<g class="sway hang b" style:--rot="1deg">
					{@html art.sRopes}
					{@html art.sTag}
					<text class="lab" x="66" y="177" font-size="10">{$t('high')}</text>
					<text class="num" x="200" y="193" font-size="22" text-anchor="end"
						>{fmt(snap.highScore)}</text
					>
				</g>
				{@render bossDial()}
			</g>
		</svg>

		<svg
			class="right"
			viewBox="0 0 240 480"
			width={240 * scale}
			height={480 * scale}
			aria-hidden="true"
		>
			<g transform="translate(-1026 0)">
				<g class="sway b" style:--rot="1.3deg">
					{@html art.sLevel}
					<g transform="translate(1076 90) scale(.78)">{@html art.emblem}</g>
					<text class="lab" x="1106" y="74" font-size="12">{$t('level')}</text>
					<text class="num" x="1232" y="118" font-size="46" text-anchor="end">{snap.level}</text>
				</g>
				<g class="sway hang" style:--rot="-1deg">
					{@html art.sBanner}
					<text class="lab" x="1147" y="165" font-size="13" text-anchor="middle"
						>{$t('world_hell').toUpperCase()}</text
					>
				</g>
				<g transform="translate(1009 -21)">
					{@render heroHealth(false)}
				</g>
				<g transform="translate(1026 0)">{@render weaponDial(10, 0.62)}</g>
			</g>
			{@render pauseKnob(214, 24, 0.8)}
		</svg>
	{:else}
		<svg
			class="top"
			viewBox="0 0 {HUD_STACK_WIDTH} {HUD_STACK_BAND}"
			width={HUD_STACK_WIDTH * scale}
			height={HUD_STACK_BAND * scale}
			aria-hidden="true"
		>
			<defs>
				<linearGradient id="shud-num" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color={theme.numTop} />
					<stop offset="1" stop-color={theme.num} />
				</linearGradient>
			</defs>
			<g>
				<g class="sway" style:--rot="-1.4deg">
					{@html art.kScore}
					<text class="lab" x="26" y="34" font-size="10">{$t('score')}</text>
					<text class="num" x="176" y="68" font-size="36" text-anchor="end">{fmt(snap.score)}</text>
				</g>
				<g class="sway hang b" style:--rot="1deg">
					{@html art.kRopes}
					{@html art.kTag}
					<text class="lab" x="42" y="111" font-size="8">{$t('high')}</text>
					<text class="num" x="156" y="124" font-size="18" text-anchor="end"
						>{fmt(snap.highScore)}</text
					>
				</g>
				<g class="sway b" style:--rot="1.3deg">
					{@html art.kLevel}
					<g transform="translate(232 46) scale(.56)">{@html art.emblem}</g>
					<text class="lab" x="260" y="34" font-size="10">{$t('level')}</text>
					<text class="num" x="378" y="68" font-size="38" text-anchor="end">{snap.level}</text>
				</g>
				<g class="sway hang" style:--rot="-1deg">
					{@html art.kBanner}
					<text class="lab" x="298" y="106" font-size="11" text-anchor="middle"
						>{$t('world_hell').toUpperCase()}</text
					>
				</g>
				<g transform="translate(176 113) scale(.63)">
					{@render heroHealth(true)}
				</g>
			</g>
		</svg>

		<svg
			class="bottom"
			viewBox="0 0 {HUD_STACK_WIDTH} {HUD_STACK_BAND}"
			width={HUD_STACK_WIDTH * scale}
			height={HUD_STACK_BAND * scale}
			aria-hidden="true"
		>
			{@render bossDial()}
			{@render weaponDial(9, 0.44)}
			{@render pauseKnob(352, 132, 0.9)}
		</svg>
	{/if}
</div>

<style>
	.dialhit {
		pointer-events: all;
		cursor: pointer;
	}
	.shud {
		position: fixed;
		inset: 0;
		z-index: 20;
		pointer-events: none;
	}
	svg {
		position: absolute;
		display: block;
		overflow: visible;
	}
	.top,
	.bottom {
		left: 50%;
		translate: -50% 0;
	}
	.top {
		top: 0;
	}
	.bottom {
		bottom: 0;
	}
	.left {
		top: 0;
		left: env(safe-area-inset-left, 0px);
	}
	.right {
		top: 0;
		right: env(safe-area-inset-right, 0px);
	}
	.lab {
		font-family: Fredoka, 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif;
		font-weight: 600;
		letter-spacing: 2.2px;
		fill: var(--label);
		stroke: var(--ink);
		stroke-width: 3px;
		paint-order: stroke;
		stroke-linejoin: round;
	}
	.num {
		font-family: 'Lilita One', 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif;
		font-weight: 800;
		fill: url(#shud-num);
		stroke: var(--num-ink);
		stroke-width: 0.17em;
		paint-order: stroke;
		stroke-linejoin: round;
		font-variant-numeric: tabular-nums;
		filter: drop-shadow(0 0 3px rgba(255, 90, 42, 0.55));
		animation: ember 2.5s ease-in-out infinite;
	}
	.ring {
		transition: stroke-dashoffset 0.1s linear;
	}
	.reward-hint {
		box-sizing: border-box;
		padding: 8px 10px;
		border: 1.5px solid #8e6352;
		border-radius: 6px;
		background: #34161b;
		color: var(--label);
		font:
			600 12px Fredoka,
			system-ui,
			sans-serif;
		line-height: 1.2;
		text-align: center;
	}
	.rage {
		animation: rage 0.9s ease-in-out infinite alternate;
	}
	@keyframes rage {
		from {
			opacity: 0.55;
		}
		to {
			opacity: 1;
		}
	}
	.idle {
		opacity: 0.35;
	}
	.knob {
		pointer-events: all;
		cursor: pointer;
	}
	.knob:hover {
		filter: brightness(1.12);
	}
	.beat {
		transform-box: fill-box;
		transform-origin: 50% 55%;
		animation: beat 2.5s ease-in-out infinite;
	}
	.sway {
		transform-box: fill-box;
		transform-origin: 50% 100%;
		animation: sway 5.5s ease-in-out infinite;
	}
	.sway.hang {
		transform-origin: 50% 0%;
	}
	.sway.b {
		animation-duration: 6.8s;
		animation-delay: -2s;
	}
	:global(.shud .bob) {
		transform-box: fill-box;
		transform-origin: 50% 100%;
		animation: bob 2.4s ease-in-out infinite;
	}
	.idle :global(.bob) {
		animation: none;
	}
	@keyframes sway {
		0%,
		100% {
			transform: rotate(calc(var(--rot, 0deg) - 0.7deg));
		}
		50% {
			transform: rotate(calc(var(--rot, 0deg) + 0.7deg));
		}
	}
	@keyframes bob {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-3px);
		}
	}
	/* the hell's heartbeat: a strong beat and a weaker one, every 2.5 s */
	@keyframes beat {
		0%,
		30%,
		100% {
			transform: scale(1);
		}
		8% {
			transform: scale(1.14);
		}
		18% {
			transform: scale(1.06);
		}
	}
	@keyframes ember {
		0%,
		100% {
			opacity: 0.88;
		}
		8% {
			opacity: 1;
		}
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	@media (prefers-reduced-motion: reduce) {
		.sway,
		.beat,
		.rage,
		.num,
		:global(.shud .bob) {
			animation: none;
		}
	}
</style>
