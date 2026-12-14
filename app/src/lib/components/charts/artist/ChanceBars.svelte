<!--
@component
Song chances as a bar list (canvas "Tonight" card): song, tags, one blue bar, percentage.
The list itself is the accessible text; bars are decoration. Long lists start collapsed.
-->
<script lang="ts">
	import type { SongChance, SongTag } from '@front-row/core';
	import { formatNumber, formatPercent } from '#lib/format.ts';
	import { Button } from '#lib/components/ui/index.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { barPercent } from './shape.ts';

	type Props = {
		songs: SongChance[];
		/** Rows shown before "show all". */
		initial?: number;
	};

	let { songs, initial = 15 }: Props = $props();

	let expanded = $state(false);
	const shown = $derived(expanded ? songs : songs.slice(0, initial));

	const tagLabels: Record<SongTag, () => string> = {
		opener: m.tonight_tag_opener,
		closer: m.tonight_tag_closer,
		encore: m.tonight_tag_encore,
		rarity: m.tonight_tag_rarity,
		new: m.tonight_tag_new
	};
</script>

<div class="flex flex-col gap-4">
	<ol aria-label={m.tonight_chances_label()} class="flex flex-col">
		{#each shown as song (song.key)}
			<li
				class="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-4 gap-y-1 border-b border-line py-2 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_3.5rem]"
			>
				<div class="min-w-0">
					<span class="font-medium break-words">{song.title}</span>
					{#if song.isCover}
						<span class="text-xs text-muted">({m.artist_cover()})</span>
					{/if}
					{#if song.tags.length}
						<span class="mt-0.5 flex flex-wrap gap-1">
							{#each song.tags as tag (tag)}
								<span
									class={[
										'px-1.5 py-px text-[0.6875rem] leading-tight font-bold tracking-wide uppercase',
										tag === 'new' ? 'bg-pink text-ink' : 'border border-ink text-ink'
									].join(' ')}
								>
									{tagLabels[tag]()}
								</span>
							{/each}
						</span>
					{/if}
				</div>
				<div
					aria-hidden="true"
					class="col-span-2 row-start-2 h-5 bg-track sm:col-span-1 sm:col-start-2 sm:row-start-1"
				>
					<div class="h-full bg-blue" style:width="{barPercent(song.chance, 1)}%"></div>
				</div>
				<span
					class="col-start-2 row-start-1 text-right font-display text-xl leading-none font-extrabold sm:col-start-3"
				>
					{formatPercent(song.chance)}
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
