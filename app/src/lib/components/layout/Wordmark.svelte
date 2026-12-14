<!--
@component
The "FRONT ROW" wordmark in Rubik 800 with the pink offset overprint.
-->
<script lang="ts">
	type Props = { class?: string };
	let { class: className = 'text-2xl' }: Props = $props();
</script>

<span
	class={[
		'relative inline-block font-display leading-none font-extrabold tracking-tight whitespace-nowrap',
		className
	].join(' ')}
>
	<span aria-hidden="true" class="absolute top-[0.06em] left-[0.06em] text-pink select-none">
		FRONT ROW
	</span>
	<span class="relative text-ink mix-blend-multiply">FRONT ROW</span>
</span>
