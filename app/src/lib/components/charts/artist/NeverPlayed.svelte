<!--
@component
Studio songs never played live, grouped by album (catalog order), as outlined set cards. Long
albums start collapsed to their first songs, with one toggle for all.
-->
<script lang="ts">
	import type { NeverPlayedLiveResult } from '@front-row/core';
	import { Button } from '#lib/components/ui/index.ts';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		result: NeverPlayedLiveResult;
		/** Songs shown per album while collapsed. */
		perAlbum?: number;
	};
	let { result, perAlbum = 5 }: Props = $props();

	let expanded = $state(false);
	const cut = $derived(result.albums.some((album) => album.songs.length > perAlbum));
</script>

<div class="flex flex-col gap-4">
	<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each result.albums as album (album.mbid)}
			<li class="flex flex-col gap-2 border-2 border-ink p-4">
				<h3 class="flex items-baseline justify-between gap-3">
					<span class="font-display text-base leading-tight font-extrabold uppercase">
						{album.title}
					</span>
					{#if album.year}
						<span class="text-sm text-muted">{album.year}</span>
					{/if}
				</h3>
				<ol class="flex flex-col text-sm">
					{#each expanded ? album.songs : album.songs.slice(0, perAlbum) as song (song.key)}
						<li class="flex gap-2 border-b border-line py-1 last:border-b-0">
							<span class="w-6 shrink-0 text-right text-muted tabular-nums">
								{formatNumber(song.position)}
							</span>
							<span class="break-words">{song.title}</span>
						</li>
					{/each}
				</ol>
				{#if !expanded && album.songs.length > perAlbum}
					<p class="text-sm text-muted">
						{m.history_never_more({ count: formatNumber(album.songs.length - perAlbum) })}
					</p>
				{/if}
			</li>
		{/each}
	</ul>
	{#if cut}
		<div>
			<Button
				variant="outline"
				size="sm"
				aria-expanded={expanded}
				onclick={() => (expanded = !expanded)}
			>
				{expanded ? m.artist_show_less() : m.artist_show_all({ count: formatNumber(result.total) })}
			</Button>
		</div>
	{/if}
</div>
