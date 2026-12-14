<!--
@component
Studio songs never played live, grouped by album (catalog order), as outlined set cards.
-->
<script lang="ts">
	import type { NeverPlayedLiveResult } from '@front-row/core';
	import { formatNumber } from '#lib/format.ts';

	type Props = { result: NeverPlayedLiveResult };
	let { result }: Props = $props();
</script>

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
				{#each album.songs as song (song.key)}
					<li class="flex gap-2 border-b border-line py-1 last:border-b-0">
						<span class="w-6 shrink-0 text-right text-muted tabular-nums">
							{formatNumber(song.position)}
						</span>
						<span class="break-words">{song.title}</span>
					</li>
				{/each}
			</ol>
		</li>
	{/each}
</ul>
