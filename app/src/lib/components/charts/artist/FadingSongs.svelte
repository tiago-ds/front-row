<!--
@component
Songs fading out of the set: how often they were played before, against the recent shows.
-->
<script lang="ts">
	import type { RankedSong } from '@front-row/core';
	import { formatDate, formatPercent } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { barPercent } from './shape.ts';

	type Props = { songs: RankedSong[] };
	let { songs }: Props = $props();
</script>

<ul class="flex flex-col">
	{#each songs as song (song.key)}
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
