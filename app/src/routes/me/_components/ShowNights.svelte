<!--
@component
Each attended show of one artist with its songs, newest first; songs carry badges for their
moments (statistic 18, at most one "only here" per show) and the show its length moment.
Long lists start with the newest shows.
-->
<script lang="ts">
	import { countedSongs, type ShowMoments } from '@front-row/core';
	import { Button } from '#lib/components/ui/index.ts';
	import {
		lengthMoment,
		momentLabel,
		momentSentence,
		songBadges,
		detailedMoments
	} from '#lib/data/me/moments.ts';
	import { plural } from '#lib/data/plural.ts';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import MomentBadge from './MomentBadge.svelte';

	type Props = {
		shows: ShowMoments[];
		/** Shows listed before "Show all". */
		initial?: number;
	};
	let { shows, initial = 3 }: Props = $props();

	let expanded = $state(false);
	const visible = $derived(expanded ? shows : shows.slice(0, initial));
</script>

<div class="flex flex-col gap-4">
	<ol class="flex flex-col gap-4">
		{#each visible as show (show.setlist.id)}
			{@const badges = songBadges(show)}
			{@const length = lengthMoment(show)}
			<li class="flex flex-col gap-3 border-3 border-ink bg-white p-4">
				<h3 class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
					<a
						href={show.setlist.url}
						target="_blank"
						rel="external noopener noreferrer"
						class="font-display font-extrabold uppercase underline-offset-4 hover:text-blue hover:underline"
					>
						{formatDate(show.setlist.date)}<span class="sr-only"> ({m.me_opens_new_tab()})</span>
					</a>
					<span class="text-sm text-muted">
						{show.setlist.venue.name} · {show.setlist.venue.city.name}
					</span>
				</h3>
				{#if length}
					<p class="flex flex-wrap items-center gap-2 text-sm">
						<MomentBadge kind="length" label={momentLabel(length)} />
						{momentSentence(length)}
					</p>
				{/if}
				<ol class="flex flex-wrap gap-1.5">
					{#each countedSongs(show.setlist) as song, i (i)}
						{@const moments = badges.get(song.key) ?? []}
						<li
							class={[
								'flex items-center gap-1.5 border-2 px-2 py-0.5 text-sm',
								moments.length ? 'border-ink bg-paper font-semibold' : 'border-line'
							].join(' ')}
						>
							{song.name}
							{#each moments as moment (moment.kind)}
								<MomentBadge kind={moment.kind} label={momentLabel(moment)} />
							{/each}
						</li>
					{/each}
				</ol>
				{#if detailedMoments(show).length}
					<ul class="flex flex-col gap-1 border-t border-line pt-2 text-sm text-muted">
						{#each detailedMoments(show) as moment (moment.kind + moment.key)}
							<li>{momentSentence(moment)}</li>
						{/each}
					</ul>
				{/if}
			</li>
		{/each}
	</ol>
	{#if shows.length > initial}
		<div>
			<Button
				variant="outline"
				size="sm"
				aria-expanded={expanded}
				onclick={() => (expanded = !expanded)}
			>
				{expanded
					? m.me_show_less()
					: plural(
							shows.length,
							m.me_firsts_show_all_one({ count: formatNumber(shows.length) }),
							m.me_firsts_show_all_other({ count: formatNumber(shows.length) })
						)}
			</Button>
		</div>
	{/if}
</div>
