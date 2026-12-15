<!--
@component
All-time ranking: plays per song as blue bars (scaled to the most played song), with the years
it spans; songs that are fading carry a pink tag. Long lists start collapsed to the top 15.
-->
<script lang="ts">
	import type { RankedSong } from '@front-row/core';
	import { Button } from '#lib/components/ui/index.ts';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { barPercent, maxOf } from './shape.ts';

	type Props = {
		songs: RankedSong[];
		/** Keys of the fading songs. */
		fading: Set<string>;
		initial?: number;
	};

	let { songs, fading, initial = 15 }: Props = $props();

	let expanded = $state(false);
	const shown = $derived(expanded ? songs : songs.slice(0, initial));
	const most = $derived(maxOf(songs, (song) => song.plays));
	const year = (iso: string) => formatDate(iso, { year: 'numeric' });
</script>

<div class="flex flex-col gap-4">
	<ol class="flex flex-col">
		{#each shown as song, i (song.key)}
			<li
				class="grid grid-cols-[2rem_minmax(0,1fr)_3.5rem] items-center gap-x-3 gap-y-1 border-b border-line py-2 sm:grid-cols-[2rem_minmax(0,13rem)_minmax(0,1fr)_3.5rem]"
			>
				<span class="text-right text-sm text-muted tabular-nums">{formatNumber(i + 1)}</span>
				<div class="min-w-0">
					<span class="font-medium break-words">{song.title}</span>
					{#if fading.has(song.key)}
						<span class="ml-1 bg-pink px-1.5 py-px text-[0.6875rem] font-bold uppercase">
							{m.history_fading_tag()}
						</span>
					{/if}
					<span class="block text-xs text-muted">
						{m.history_ranking_span({ first: year(song.first), last: year(song.last) })}
					</span>
				</div>
				<div
					aria-hidden="true"
					class="col-span-2 col-start-2 row-start-2 h-4 bg-track sm:col-span-1 sm:col-start-3 sm:row-start-1"
				>
					<div class="h-full bg-blue" style:width="{barPercent(song.plays, most)}%"></div>
				</div>
				<span
					class="col-start-3 row-start-1 text-right font-display text-lg leading-none font-extrabold sm:col-start-4"
				>
					{formatNumber(song.plays)}<span class="sr-only"> {m.history_ranking_plays_unit()}</span>
				</span>
			</li>
		{/each}
	</ol>
	{#if songs.length > initial}
		<div>
			<Button
				variant="outline"
				size="sm"
				aria-expanded={expanded}
				onclick={() => (expanded = !expanded)}
			>
				{expanded ? m.artist_show_less() : m.artist_show_all({ count: formatNumber(songs.length) })}
			</Button>
		</div>
	{/if}
</div>
