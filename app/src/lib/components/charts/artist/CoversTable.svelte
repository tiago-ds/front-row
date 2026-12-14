<!--
@component
The covers the artist plays: song and original artist, plays, first and last time. Narrow enough
for a phone without horizontal scrolling.
-->
<script lang="ts">
	import type { CoverSong } from '@front-row/core';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = { covers: CoverSong[] };
	let { covers }: Props = $props();
</script>

<table class="w-full text-left text-sm">
	<thead>
		<tr class="border-b-3 border-ink font-display text-xs tracking-widest uppercase">
			<th scope="col" class="py-2 pr-3">
				{m.history_covers_song()}
				<span class="block font-sans font-normal tracking-normal text-muted normal-case">
					{m.history_covers_artist()}
				</span>
			</th>
			<th scope="col" class="py-2 pr-4 text-right align-bottom">{m.history_covers_plays()}</th>
			<th scope="col" class="py-2 align-bottom">
				{m.history_covers_first()}
				<span class="block">{m.history_covers_last()}</span>
			</th>
		</tr>
	</thead>
	<tbody>
		{#each covers as cover (cover.key)}
			<tr class="border-b border-line">
				<th scope="row" class="py-2 pr-3 font-normal">
					<span class="block font-medium">{cover.title}</span>
					<span class="block text-muted">{cover.originalArtist.name}</span>
				</th>
				<td class="py-2 pr-4 text-right font-display font-extrabold text-blue tabular-nums">
					{formatNumber(cover.plays)}
				</td>
				<td class="py-2 text-muted">
					<span class="block whitespace-nowrap">{formatDate(cover.first)}</span>
					<span class="block whitespace-nowrap">{formatDate(cover.last)}</span>
				</td>
			</tr>
		{/each}
	</tbody>
</table>
