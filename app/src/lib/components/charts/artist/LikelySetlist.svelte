<!--
@component
The predicted setlist as a numbered list in playing order, the encore separated by a rule.
Numbers continue across the encore, as on a printed setlist.
-->
<script lang="ts">
	import type { LikelySetlistItem } from '@front-row/core';
	import { formatPercent } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = { items: LikelySetlistItem[] };
	let { items }: Props = $props();

	const main = $derived(items.filter((item) => !item.encore));
	const encore = $derived(items.filter((item) => item.encore));
</script>

{#snippet song(item: LikelySetlistItem, n: number)}
	<li
		class="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-3 border-b border-line py-1.5"
	>
		<span class="text-right font-display text-lg leading-none font-extrabold text-blue">{n}</span>
		<span class="font-medium break-words">{item.title}</span>
		<span class="text-sm text-muted tabular-nums">{formatPercent(item.chance)}</span>
	</li>
{/snippet}

<div class="flex flex-col gap-4">
	<ol class="flex flex-col">
		{#each main as item, i (item.key)}
			{@render song(item, i + 1)}
		{/each}
	</ol>
	{#if encore.length}
		<div class="flex flex-col gap-1">
			<h3
				class="border-t-3 border-ink pt-2 font-display text-sm font-extrabold tracking-widest uppercase"
			>
				{m.tonight_likely_encore()}
			</h3>
			<ol start={main.length + 1} class="flex flex-col">
				{#each encore as item, i (item.key)}
					{@render song(item, main.length + i + 1)}
				{/each}
			</ol>
		</div>
	{/if}
</div>
