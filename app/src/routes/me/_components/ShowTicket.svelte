<!--
@component
An attended show as a ticket stub: date, artist, venue, song count, links to the artist's I Was
There page and to setlist.fm; optionally a remove button.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { countedSongs, type Setlist } from '@front-row/core';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { TicketStub } from '#lib/components/ui/index.ts';

	type Props = {
		setlist: Setlist;
		/** Shown when set: removes the show from the list. */
		onremove?: (setlist: Setlist) => void;
	};

	let { setlist, onremove }: Props = $props();

	const songs = $derived(countedSongs(setlist).length);
	const place = $derived(
		[setlist.venue.name, setlist.venue.city.name, setlist.venue.city.countryName].join(', ')
	);
</script>

<TicketStub as="li">
	<a
		href={resolve('/me/artist/[mbid]', { mbid: setlist.artist.mbid })}
		class="self-start font-display text-lg leading-tight font-extrabold uppercase underline-offset-4 hover:text-blue hover:underline"
	>
		{setlist.artist.name}
	</a>
	<p class="text-sm">{place}</p>
	<p class="text-xs text-muted">
		{formatDate(setlist.date, { dateStyle: 'long' })}{setlist.tour ? ` · ${setlist.tour}` : ''}
	</p>
	<div class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
		<a
			href={setlist.url}
			target="_blank"
			rel="external noopener noreferrer"
			class="inline-flex min-h-11 items-center font-semibold text-blue underline underline-offset-2 hover:text-ink"
		>
			{m.me_show_on_setlistfm()}<span class="sr-only"> ({m.me_opens_new_tab()})</span>
		</a>
		{#if onremove}
			<button
				type="button"
				onclick={() => onremove(setlist)}
				class="inline-flex min-h-11 items-center text-muted underline underline-offset-2 hover:text-pink"
			>
				{m.me_show_remove()}<span class="sr-only">
					: {setlist.artist.name}, {formatDate(setlist.date)}
				</span>
			</button>
		{/if}
	</div>
	{#snippet stub()}
		<span class="font-display text-2xl leading-none font-extrabold">{formatNumber(songs)}</span>
		<span class="text-[11px] leading-tight font-semibold uppercase">{m.me_show_songs_label()}</span>
	{/snippet}
</TicketStub>
