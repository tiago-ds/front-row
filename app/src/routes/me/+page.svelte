<!-- I Was There: the visitor's attended shows (SPEC.md "I Was There", statistics 14–16). -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { firstTimes, repeats, showsGeo, type Setlist } from '@front-row/core';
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
	import { attempt } from '#lib/data/attempt.ts';
	import { artistsSeen, newestFirst, overviewTotals } from '#lib/data/me/shape.ts';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import ManageList from './_components/ManageList.svelte';
	import ShowTicket from './_components/ShowTicket.svelte';
	import WaysIn from './_components/WaysIn.svelte';

	const LIST_STEP = 12;

	const list = attendedList();
	const setlists = $derived(list.setlists);
	const totals = $derived(overviewTotals(setlists));
	const artists = $derived(artistsSeen(setlists));
	const shows = $derived(newestFirst(setlists));
	const geo = $derived(attempt(() => showsGeo(setlists)));
	const firsts = $derived(attempt(() => firstTimes(setlists)));
	const repeated = $derived(attempt(() => repeats(setlists)));

	let showAllFirsts = $state(false);
	let showAllRepeats = $state(false);
	let visibleShows = $state(LIST_STEP);

	const remove = (setlist: Setlist) => list.remove(setlist.id);
</script>

<svelte:head>
	<title>{m.me_title()} · {m.app_name()}</title>
</svelte:head>

<div class="flex flex-col gap-14">
	<SectionHeading level={1} eyebrow={m.me_eyebrow()} title={m.me_title()} lede={m.me_lede()}>
		{#if setlists.length > 0}
			<Button href={resolve('/me/compare')} variant="ink">{m.me_compare_link()}</Button>
		{/if}
	</SectionHeading>

	{#if list.status === 'loading'}
		<Spinner label={m.me_loading_list()} />
	{:else if list.status === 'error'}
		<EmptyState tone="error" title={m.error_title()} message={m.me_storage_error()} />
	{:else if setlists.length === 0}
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

		<!-- Artists -->
		<section aria-labelledby="artists" class="flex flex-col gap-5">
			<SectionHeading id="artists" title={m.me_artists_title()} lede={m.me_artists_lede()} />
			<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{#each artists as seen (seen.artist.mbid)}
					<li>
						<a
							href={resolve('/me/artist/[mbid]', { mbid: seen.artist.mbid })}
							class="flex min-h-11 items-center justify-between gap-3 border-3 border-ink bg-white px-4 py-3 hover:shadow-poster-sm-blue"
						>
							<span class="flex min-w-0 flex-col">
								<span class="truncate font-display text-lg font-extrabold uppercase">
									{seen.artist.name}
								</span>
								<span class="text-sm text-muted">
									{seen.first === seen.last
										? formatDate(seen.first)
										: m.me_artist_span({
												first: formatDate(seen.first, { year: 'numeric' }),
												last: formatDate(seen.last, { year: 'numeric' })
											})}
								</span>
							</span>
							<span class="flex flex-col items-end">
								<span class="font-display text-2xl leading-none font-extrabold text-blue">
									{formatNumber(seen.shows)}
								</span>
								<span class="text-xs text-muted">{m.me_stat_shows()}</span>
							</span>
						</a>
					</li>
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
					<ol class="flex flex-col divide-y divide-line border-y-2 border-ink">
						{#each showAllFirsts ? firsts.value.songs : firsts.value.songs.slice(0, LIST_STEP) as song (song.artistMbid + song.key)}
							<li class="flex flex-col py-2">
								<span class="font-semibold">{song.title}</span>
								<span class="text-sm text-muted">
									{m.me_first_heard({
										artist: song.artist.name,
										venue: song.venue.name,
										city: song.venue.city.name,
										date: formatDate(song.date)
									})}
								</span>
							</li>
						{/each}
					</ol>
					{#if firsts.value.songs.length > LIST_STEP}
						<div>
							<Button variant="outline" size="sm" onclick={() => (showAllFirsts = !showAllFirsts)}>
								{showAllFirsts
									? m.me_show_less()
									: m.me_show_all({ count: formatNumber(firsts.value.songs.length) })}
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
					<ol class="flex flex-col divide-y divide-line border-y-2 border-ink">
						{#each showAllRepeats ? repeated.value.songs : repeated.value.songs.slice(0, LIST_STEP) as song (song.artistMbid + song.key)}
							<li class="flex items-center justify-between gap-4 py-2">
								<span class="flex min-w-0 flex-col">
									<span class="font-semibold">{song.title}</span>
									<span class="text-sm text-muted">{song.artist.name}</span>
								</span>
								<span class="shrink-0 font-display text-xl font-extrabold text-blue">
									<span aria-hidden="true">×</span>{formatNumber(song.count)}
									<span class="sr-only">{m.me_times({ count: formatNumber(song.count) })}</span>
								</span>
							</li>
						{/each}
					</ol>
					{#if repeated.value.songs.length > LIST_STEP}
						<div>
							<Button
								variant="outline"
								size="sm"
								onclick={() => (showAllRepeats = !showAllRepeats)}
							>
								{showAllRepeats
									? m.me_show_less()
									: m.me_show_all({ count: formatNumber(repeated.value.songs.length) })}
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

		<!-- Keep the list -->
		<section aria-labelledby="manage" class="flex flex-col gap-4">
			<SectionHeading id="manage" size={3} title={m.me_manage_title()} lede={m.me_manage_lede()} />
			<ManageList />
		</section>
	{/if}
</div>
