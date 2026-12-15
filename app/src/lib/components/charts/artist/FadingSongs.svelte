<!--
@component
Songs fading out of the set: how often they were played before, against the recent shows.
Long lists start collapsed.
-->
<script lang="ts">
	import type { RankedSong } from '@front-row/core';
	import { Button } from '#lib/components/ui/index.ts';
	import { formatDate, formatNumber, formatPercent } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { barPercent } from './shape.ts';

	type Props = { songs: RankedSong[]; initial?: number };
	let { songs, initial = 6 }: Props = $props();

	let expanded = $state(false);
	const shown = $derived(expanded ? songs : songs.slice(0, initial));
</script>

<ul class="flex flex-col">
	{#each shown as song (song.key)}
		<li class="flex flex-col gap-1 border-b border-line py-2">
			<span class="font-medium break-words">{song.title}</span>
			<span class="text-sm text-muted">
				{m.history_fading_rate({
					past: formatPercent(song.pastRate),
					date: formatDate(song.last)
				})}
			</span>
			<span aria-hidden="true" class="h-2 bg-track">
				<span class="block h-full bg-blue" style:width="{barPercent(song.pastRate, 1)}%"></span>
			</span>
		</li>
	{/each}
</ul>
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
