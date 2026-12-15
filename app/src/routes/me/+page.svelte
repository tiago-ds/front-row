<!-- I Was There: the visitor's attended shows (SPEC.md "I Was There", statistics 14–16). -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		firstTimes,
		repeats,
		showMoments,
		showsGeo,
		type Artist,
		type Setlist
	} from '@front-row/core';
	import { ShowsMap, YearTimeline } from '#lib/components/charts/me/index.ts';
	import {
		Button,
		EmptyState,
		PosterCard,
		SectionHeading,
		Spinner,
		Stat
	} from '#lib/components/ui/index.ts';
	import { attendedList } from '#lib/data/me/attended.svelte.ts';
	import { createMomentHistories } from '#lib/data/me/momentHistories.svelte.ts';
	import { attempt } from '#lib/data/attempt.ts';
	import {
		countItems,
		firstItemsOfGroups,
		groupInOrder,
		wholeGroupsWithin
	} from '#lib/data/groups.ts';
	import {
		artistsSeen,
		firstTimesByShow,
		newestFirst,
		overviewTotals,
		repeatsByCount,
		spansArtists
	} from '#lib/data/me/shape.ts';
	import { plural } from '#lib/data/plural.ts';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import ArtistCard from './_components/ArtistCard.svelte';
	import HiddenArtists from './_components/HiddenArtists.svelte';
	import ManageList from './_components/ManageList.svelte';
	import UndoToast from './_components/UndoToast.svelte';
	import MomentsStrip from './_components/MomentsStrip.svelte';
	import ShareCard from './_components/ShareCard.svelte';
	import ShowTicket from './_components/ShowTicket.svelte';
	import WaysIn from './_components/WaysIn.svelte';

	const LIST_STEP = 12;
	/** Songs shown under the first times and repeats separators before "Show all". */
	const SONG_BUDGET = 24;

	const list = attendedList();
	// Every statistic reads the shows of artists not hidden from the summary.
	const setlists = $derived(list.visible);
	const totals = $derived(overviewTotals(setlists));
	const artists = $derived(artistsSeen(setlists));
	const shows = $derived(newestFirst(setlists));
	const geo = $derived(attempt(() => showsGeo(setlists)));
	const firsts = $derived(attempt(() => firstTimes(setlists)));
	const repeated = $derived(attempt(() => repeats(setlists)));
	const firstShows = $derived(firsts.ok ? firstTimesByShow(firsts.value.songs) : []);
	const repeatGroups = $derived(repeated.ok ? repeatsByCount(repeated.value.songs) : []);
	const firstShowsCollapsed = $derived(wholeGroupsWithin(firstShows, SONG_BUDGET));
	const repeatsSpanArtists = $derived(repeated.ok && spansArtists(repeated.value.songs));
	const repeatsTotal = $derived(countItems(repeatGroups));
	const repeatsPerCount = $derived(new Map(repeatGroups.map((g) => [g.count, g.items.length])));
	// Moments (statistic 18): one loader for the strip and the share card.
	const momentsLoader = createMomentHistories(() => setlists);
	const moments = $derived(
		momentsLoader.histories.size > 0
			? attempt(() => showMoments(setlists, momentsLoader.histories))
			: null
	);

	let showAllFirsts = $state(false);
	let showAllRepeats = $state(false);
	let visibleShows = $state(LIST_STEP);

	const remove = (setlist: Setlist) => list.remove(setlist.id);

	/** The artist just hidden, while its "Undo" notice shows. */
	let justHidden = $state<Artist | null>(null);

	async function hide(artist: Artist) {
		await list.hide(artist);
		justHidden = artist;
	}

	async function undoHide() {
		const artist = justHidden;
		justHidden = null;
		if (artist) await list.unhide(artist.mbid);
	}
</script>

{#snippet chips(songs: { title: string }[])}
	<ul class="flex flex-wrap gap-1.5">
		{#each songs as song, i (i)}
			<li class="border-2 border-ink bg-white px-2 py-0.5 text-sm">
				{song.title}
			</li>
		{/each}
	</ul>
{/snippet}

<svelte:head>
	<title>{m.me_title()} · {m.app_name()}</title>
</svelte:head>

<div class="flex flex-col gap-14">
	<SectionHeading level={1} eyebrow={m.me_eyebrow()} title={m.me_title()} lede={m.me_lede()}>
		{#if setlists.length > 0}
			<div class="flex flex-wrap gap-3">
				<ShareCard {setlists} loader={momentsLoader} {moments} />
				<Button href={resolve('/me/compare')} variant="ink">{m.me_compare_link()}</Button>
			</div>
		{/if}
	</SectionHeading>

	{#if list.status === 'loading'}
		<Spinner label={m.me_loading_list()} />
	{:else if list.status === 'error'}
		<EmptyState tone="error" title={m.error_title()} message={m.me_storage_error()} />
	{:else if list.setlists.length === 0}
		<section aria-labelledby="ways-in" class="flex flex-col gap-8">
			<EmptyState title={m.me_empty_title()} message={m.me_empty_text()} />
			<h2 id="ways-in" class="sr-only">{m.me_add_title()}</h2>
			<WaysIn />
			<section aria-labelledby="restore" class="flex flex-col gap-3">
				<h3 id="restore" class="font-display text-lg font-extrabold uppercase">
					{m.me_restore_title()}
				</h3>
				<p class="text-muted">{m.me_restore_text()}</p>
				<ManageList />
			</section>
		</section>
	{:else if setlists.length === 0}
		<!-- Every saved show is of a hidden artist -->
		<EmptyState title={m.me_hidden_all_title()} message={m.me_hidden_all_text()} />
		<HiddenArtists />
		<section aria-labelledby="manage" class="flex flex-col gap-4">
			<SectionHeading id="manage" size={3} title={m.me_manage_title()} lede={m.me_manage_lede()} />
			<ManageList />
		</section>
	{:else}
		<!-- Headline numbers -->
		<PosterCard as="section" shadow="pink">
			<h2 class="sr-only">{m.me_totals_title()}</h2>
			<div class="grid grid-cols-2 gap-6 md:grid-cols-4">
				<Stat value={formatNumber(totals.shows)} label={m.me_stat_shows()} />
				<Stat value={formatNumber(totals.artists)} label={m.me_stat_artists()} />
				<Stat value={formatNumber(totals.songsHeard)} label={m.me_stat_songs_heard()} tone="blue" />
				<Stat
					value={formatNumber(totals.uniqueSongs)}
					label={m.me_stat_unique_songs()}
					tone="blue"
				/>
			</div>
		</PosterCard>

		<MomentsStrip loader={momentsLoader} {moments} showArtist={totals.artists > 1} />

		<!-- Artists -->
		<section aria-labelledby="artists" class="flex flex-col gap-5">
			<SectionHeading id="artists" title={m.me_artists_title()} lede={m.me_artists_lede()} />
			<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{#each artists as seen (seen.artist.mbid)}
					<li><ArtistCard {seen} onhide={() => hide(seen.artist)} /></li>
				{/each}
			</ul>
		</section>

		<!-- Where and when -->
		<section aria-labelledby="where" class="flex flex-col gap-5">
			<SectionHeading id="where" title={m.me_where_title()} lede={m.me_where_lede()} />
			{#if !geo.ok}
				<EmptyState tone="error" title={m.error_title()} message={m.me_stat_unavailable()} />
			{:else}
				<div class="grid gap-8 lg:grid-cols-[3fr_2fr]">
					<PosterCard shadow="blue">
						{#if geo.value.points.length > 0}
							<ShowsMap
								points={geo.value.points}
								withoutCoords={geo.value.withoutCoords}
								title={m.me_map_title()}
							/>
						{:else}
							<p class="text-muted">{m.me_map_empty()}</p>
						{/if}
					</PosterCard>
					<PosterCard shadow="none">
						<h3 class="mb-3 font-display text-lg font-extrabold uppercase">
							{m.me_timeline_title()}
						</h3>
						{#if geo.value.perYear.length > 0}
							<YearTimeline perYear={geo.value.perYear} title={m.me_timeline_title()} />
						{:else}
							<p class="text-muted">{m.me_map_empty()}</p>
						{/if}
					</PosterCard>
				</div>
			{/if}
		</section>

		<!-- First times and repeats -->
		<div class="grid gap-10 lg:grid-cols-2">
			<section aria-labelledby="firsts" class="flex flex-col gap-4">
				<SectionHeading
					id="firsts"
					size={3}
					title={m.me_firsts_title()}
					lede={m.me_firsts_lede()}
				/>
				{#if !firsts.ok}
					<EmptyState tone="error" title={m.error_title()} message={m.me_stat_unavailable()} />
				{:else if firsts.value.songs.length === 0}
					<p class="text-muted">{m.me_firsts_empty()}</p>
				{:else}
					<ol class="flex flex-col border-y-2 border-ink">
						{#each showAllFirsts ? firstShows : firstShowsCollapsed as show (show.setlistId)}
							<li class="flex flex-col gap-2 border-b border-line py-3 last:border-b-0">
								<h3 class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
									<span class="font-display font-extrabold uppercase">
										{formatDate(show.date)}
									</span>
									<span class="text-sm text-muted">
										{[
											totals.artists > 1 ? show.artist.name : '',
											show.venue.name,
											show.venue.city.name
										]
											.filter(Boolean)
											.join(' · ')}
									</span>
								</h3>
								{@render chips(show.items)}
							</li>
						{/each}
					</ol>
					{#if firstShowsCollapsed.length < firstShows.length}
						<div>
							<Button
								variant="outline"
								size="sm"
								aria-expanded={showAllFirsts}
								onclick={() => (showAllFirsts = !showAllFirsts)}
							>
								{showAllFirsts
									? m.me_show_less()
									: plural(
											firstShows.length,
											m.me_firsts_show_all_one({ count: formatNumber(firstShows.length) }),
											m.me_firsts_show_all_other({ count: formatNumber(firstShows.length) })
										)}
							</Button>
						</div>
					{/if}
				{/if}
			</section>

			<section aria-labelledby="repeats" class="flex flex-col gap-4">
				<SectionHeading
					id="repeats"
					size={3}
					title={m.me_repeats_title()}
					lede={m.me_repeats_lede()}
				/>
				{#if !repeated.ok}
					<EmptyState tone="error" title={m.error_title()} message={m.me_stat_unavailable()} />
				{:else if repeated.value.songs.length === 0}
					<p class="text-muted">{m.me_repeats_empty()}</p>
				{:else}
					<ol class="flex flex-col border-y-2 border-ink">
						{#each showAllRepeats ? repeatGroups : firstItemsOfGroups(repeatGroups, SONG_BUDGET) as group (group.count)}
							{@const byArtist = groupInOrder(group.items, (song) => song.artist.mbid)}
							<li class="flex flex-col gap-2 border-b border-line py-3 last:border-b-0">
								<h3 class="flex items-baseline gap-3">
									<span class="font-display text-xl leading-none font-extrabold text-blue">
										<span aria-hidden="true">×{formatNumber(group.count)}</span>
										<span class="sr-only">{m.me_times({ count: formatNumber(group.count) })}</span>
									</span>
									<span class="text-sm text-muted">
										{plural(
											repeatsPerCount.get(group.count) ?? 0,
											m.me_repeats_songs_one({
												count: formatNumber(repeatsPerCount.get(group.count) ?? 0)
											}),
											m.me_repeats_songs_other({
												count: formatNumber(repeatsPerCount.get(group.count) ?? 0)
											})
										)}{#if repeatsSpanArtists && byArtist.length === 1}
											<span class="ml-1">· {byArtist[0].items[0].artist.name}</span>{/if}
									</span>
								</h3>
								{#if byArtist.length > 1}
									{#each byArtist as artistSongs (artistSongs.key)}
										<h4 class="text-sm text-muted">{artistSongs.items[0].artist.name}</h4>
										{@render chips(artistSongs.items)}
									{/each}
								{:else}
									{@render chips(group.items)}
								{/if}
							</li>
						{/each}
					</ol>
					{#if repeatsTotal > SONG_BUDGET}
						<div>
							<Button
								variant="outline"
								size="sm"
								aria-expanded={showAllRepeats}
								onclick={() => (showAllRepeats = !showAllRepeats)}
							>
								{showAllRepeats
									? m.me_show_less()
									: m.me_show_all({ count: formatNumber(repeatsTotal) })}
							</Button>
						</div>
					{/if}
				{/if}
			</section>
		</div>

		<!-- Ticket stubs -->
		<section aria-labelledby="shows" class="flex flex-col gap-5">
			<SectionHeading id="shows" title={m.me_shows_title()} lede={m.me_shows_lede()} />
			<ul class="grid gap-4 md:grid-cols-2">
				{#each shows.slice(0, visibleShows) as setlist (setlist.id)}
					<ShowTicket {setlist} onremove={remove} />
				{/each}
			</ul>
			{#if shows.length > visibleShows}
				<div>
					<Button variant="outline" size="sm" onclick={() => (visibleShows += LIST_STEP * 2)}>
						{m.me_show_more({
							shown: formatNumber(visibleShows),
							total: formatNumber(shows.length)
						})}
					</Button>
				</div>
			{/if}
		</section>

		<!-- Add more -->
		<section aria-labelledby="add" class="flex flex-col gap-6">
			<SectionHeading id="add" title={m.me_add_title()} lede={m.me_add_lede()} />
			<WaysIn />
		</section>

		{#if list.hidden.length > 0}
			<HiddenArtists />
		{/if}

		<!-- Keep the list -->
		<section aria-labelledby="manage" class="flex flex-col gap-4">
			<SectionHeading id="manage" size={3} title={m.me_manage_title()} lede={m.me_manage_lede()} />
			<ManageList />
		</section>
	{/if}
</div>

{#if justHidden}
	<UndoToast
		message={m.me_hidden_toast({ artist: justHidden.name })}
		onundo={undoHide}
		ondismiss={() => (justHidden = null)}
	/>
{/if}
