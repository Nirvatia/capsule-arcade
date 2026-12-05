<script lang="ts">
	import { heroPortrait } from './season/heroPortrait';

	let { ms = false, size = 18 }: { ms?: boolean; size?: number } = $props();
</script>

<img src={heroPortrait(ms, 'arcade')} width={size} height={size} alt="" draggable="false" />
