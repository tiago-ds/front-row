<!--
@component
How two fans' heard songs overlap (statistic 17): one bar split into only you (blue), both (pink,
the highlight) and only them (outlined). A visually hidden list repeats the numbers.
-->
<script lang="ts">
	import { formatNumber, formatPercent } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		onlyMine: number;
		both: number;
		onlyTheirs: number;
		friend: string;
		title: string;
	};

	let { onlyMine, both, onlyTheirs, friend, title }: Props = $props();

	const id = $props.id();
	const total = $derived(onlyMine + both + onlyTheirs);
	const segments = $derived([
		{ key: 'mine', value: onlyMine, label: m.me_compare_only_you(), cls: 'bg-blue' },
		{ key: 'both', value: both, label: m.me_compare_both(), cls: 'bg-pink' },
		{
			key: 'theirs',
			value: onlyTheirs,
			label: m.me_compare_only_them({ friend }),
			cls: 'bg-white'
		}
	]);
</script>

<figure class="flex flex-col gap-3" aria-labelledby="{id}-title">
	<p id="{id}-title" class="sr-only">{title}</p>
	<div aria-hidden="true" class="flex h-10 w-full border-3 border-ink bg-track">
		{#each segments as s (s.key)}
			{#if s.value > 0}
				<div
					class="h-full border-ink not-last:border-r-3 {s.cls}"
					style:width="{(s.value / total) * 100}%"
					title="{s.label}: {formatNumber(s.value)}"
				></div>
			{/if}
		{/each}
	</div>
	<ul class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
		{#each segments as s (s.key)}
			<li class="inline-flex items-center gap-2">
				<span aria-hidden="true" class="inline-block size-4 border-2 border-ink {s.cls}"></span>
				<span>
					<span class="font-display font-extrabold">{formatNumber(s.value)}</span>
					{s.label}
					{#if total > 0}<span class="text-muted">({formatPercent(s.value / total)})</span>{/if}
				</span>
			</li>
		{/each}
	</ul>
</figure>
