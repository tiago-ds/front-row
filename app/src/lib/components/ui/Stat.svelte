<!--
@component
A big number with its label, for headline figures ("63 shows", "82%").
-->
<script lang="ts">
	type Props = {
		/** Already formatted value (use the helpers in `#lib/format`). */
		value: string;
		label: string;
		/** Optional small print under the label. */
		hint?: string;
		/** Accent colour of the number. */
		tone?: 'ink' | 'blue' | 'pink';
	};

	let { value, label, hint, tone = 'ink' }: Props = $props();

	const tones = { ink: 'text-ink', blue: 'text-blue', pink: 'text-pink' } as const;
</script>

<div class="flex flex-col gap-1">
	<span
		class={['font-display text-4xl leading-none font-extrabold sm:text-5xl', tones[tone]].join(' ')}
	>
		{value}
	</span>
	<span class="font-display text-xs font-extrabold tracking-widest text-ink uppercase">
		{label}
	</span>
	{#if hint}
		<span class="text-sm text-muted">{hint}</span>
	{/if}
</div>
