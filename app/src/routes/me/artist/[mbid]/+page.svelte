<!-- I Was There for one artist: heard mosaic (11), wishlist (12) and luck score (13). -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { heardMosaic, recentWindow, showMoments, wishlist } from '@front-row/core';
	import { getArtist, getCatalog, queryKeys } from '#lib/api.ts';
	import HistoryStatus from '#lib/components/artist/HistoryStatus.svelte';
	import { HeardMosaic, PercentileMeter } from '#lib/components/charts/me/index.ts';
	import {
		Button,
		EmptyState,
		PosterCard,
		SectionHeading,
		Spinner,
		Stat,
		TicketStub
	} from '#lib/components/ui/index.ts';
	import { createArtistHistory } from '#lib/data/artistHistory.svelte.ts';
	import { attendedList } from '#lib/data/me/attended.svelte.ts';
	import { attempt } from '#lib/data/attempt.ts';
	import { luckGroups, luckRows, showsOfArtist, wishlistParts } from '#lib/data/me/shape.ts';
	import { plural } from '#lib/data/plural.ts';
	import { formatDate, formatNumber, formatPercent } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { createMomentHistories } from '#lib/data/me/momentHistories.svelte.ts';
	import ApiErrorNotice from '../../_components/ApiErrorNotice.svelte';
	import MomentsStatus from '../../_components/MomentsStatus.svelte';
	import ShowNights from '../../_components/ShowNights.svelte';
	import HiddenNotice from '../../_components/HiddenNotice.svelte';

	const WISHLIST_STEP = 10;

	const list = attendedList();
	const mbid = $derived(page.params.mbid ?? '');

	const attended = $derived(showsOfArtist(list.setlists, mbid));
	const storedArtist = $derived(attended[0]?.artist);

	const artistQuery = createQuery(() => ({
		queryKey: queryKeys.artist(mbid),
		queryFn: ({ signal }) => getArtist(mbid, { signal }),
		enabled: !!mbid && list.status === 'ready' && !storedArtist
	}));
	const artistName = $derived(storedArtist?.name ?? artistQuery.data?.name ?? '');

	const catalog = createQuery(() => ({
		queryKey: queryKeys.catalog(mbid),
		queryFn: ({ signal }) => getCatalog(mbid, { signal }),
		enabled: !!mbid && attended.length > 0
	}));

	// The artist's own history (shared with the artist pages' cache), only when there are shows.
	const hasShows = $derived(attended.length > 0);
	const history = createArtistHistory(() => (hasShows ? mbid : undefined));

	const mosaic = $derived(catalog.data ? attempt(() => heardMosaic(attended, catalog.data)) : null);

	const historyReady = $derived(history.ready);
	const window = $derived(historyReady ? attempt(() => recentWindow(history.setlists)) : null);
	const wish = $derived(
		window?.ok
			? attempt(() => wishlist(attended, window.value.setlists, catalog.data ?? undefined))
			: null
	);
	const windowLabel = $derived(
		window?.ok
			? window.value.label.kind === 'tour'
				? m.me_window_tour({ tour: window.value.label.name })
				: m.me_window_last({ count: formatNumber(window.value.label.count) })
			: ''
	);
	const albumTitles = $derived(
		new Map((catalog.data?.albums ?? []).map((a) => [a.mbid, a.title] as const))
	);
	const wishParts = $derived(wish?.ok ? wishlistParts(wish.value.songs) : null);
	let wishExpanded = $state(false);

	// Moments: read once the shared history settled, so its pages come from the cache and the
	// moments loader only fetches (one page at a time) what reaches further back.
	const momentsLoader = createMomentHistories(
		() => attended,
		() => history.ready && !history.loading
	);
	const moments = $derived(
		momentsLoader.histories.has(mbid)
			? attempt(() => showMoments(attended, momentsLoader.histories))
			: null
	);

	const luck = $derived(historyReady ? luckGroups(luckRows(attended, history.setlists)) : []);

	const luckVerdict = (percentile: number) =>
		percentile >= 0.75
			? m.me_luck_lucky()
			: percentile <= 0.25
				? m.me_luck_standard()
				: m.me_luck_typical();
</script>

<svelte:head>
	<title>{artistName || m.me_artist_title()} · {m.me_title()} · {m.app_name()}</title>
</svelte:head>

<div class="flex flex-col gap-14">
	<SectionHeading
		level={1}
		eyebrow={m.me_title()}
		title={artistName || m.me_artist_title()}
		lede={m.me_artist_lede()}
	>
		<Button href={resolve('/me')} variant="outline" size="sm">{m.me_back()}</Button>
		<Button href={resolve('/artist/[mbid]', { mbid })} variant="ink" size="sm">
			{m.me_artist_tonight_link()}
		</Button>
	</SectionHeading>

	{#if list.status === 'ready' && list.isHidden(mbid)}
		{@const name = artistName || (list.hidden.find((a) => a.mbid === mbid)?.name ?? '')}
		<HiddenNotice artist={{ mbid, name }} text={m.me_hidden_banner_text({ artist: name })} />
	{/if}

	{#if list.status === 'loading'}
		<Spinner label={m.me_loading_list()} />
	{:else if list.status === 'error'}
		<EmptyState tone="error" title={m.error_title()} message={m.me_storage_error()} />
	{:else if !hasShows}
		<EmptyState title={m.me_artist_none_title()} message={m.me_artist_none_text()}>
			<Button href={resolve('/me')} variant="pink" size="sm">{m.me_artist_none_action()}</Button>
		</EmptyState>
	{:else}
		<!-- Mosaic -->
		<section aria-labelledby="mosaic" class="flex flex-col gap-5">
			<SectionHeading id="mosaic" title={m.me_mosaic_title()} lede={m.me_mosaic_lede()} />
			<PosterCard shadow="pink">
				{#if catalog.isPending}
					<Spinner label={m.me_loading_catalog()} />
				{:else if catalog.isError}
					<ApiErrorNotice
						error={catalog.error}
						notFound={m.me_catalog_not_found()}
						onretry={() => catalog.refetch()}
					/>
				{:else if mosaic && !mosaic.ok}
					<EmptyState tone="error" title={m.error_title()} message={m.me_stat_unavailable()} />
				{:else if mosaic?.ok}
					{#if mosaic.value.total === 0}
						<p class="text-muted">{m.me_catalog_empty()}</p>
					{:else}
						<div class="flex flex-col gap-6">
							<div class="flex flex-wrap gap-8">
								<Stat
									value={formatNumber(mosaic.value.heard)}
									label={m.me_mosaic_heard_label()}
									tone="blue"
									hint={m.me_mosaic_of_total({ total: formatNumber(mosaic.value.total) })}
								/>
								<Stat
									value={formatPercent(mosaic.value.heard / mosaic.value.total)}
									label={m.me_mosaic_share_label()}
								/>
								<Stat value={formatNumber(attended.length)} label={m.me_stat_shows()} />
							</div>
							<HeardMosaic
								mosaic={mosaic.value}
								title={m.me_mosaic_chart_title({ artist: artistName })}
							/>
						</div>
					{/if}
				{/if}
			</PosterCard>
		</section>

		<HistoryStatus {history} />

		<!-- Nights and their moments -->
		<section aria-labelledby="nights" class="flex flex-col gap-5">
			<SectionHeading id="nights" title={m.me_nights_title()} lede={m.me_nights_lede()} />
			{#if moments && !moments.ok}
				<EmptyState tone="error" title={m.error_title()} message={m.me_stat_unavailable()} />
			{:else if moments?.ok}
				<ShowNights shows={moments.value.shows} />
			{:else}
				<p class="text-muted">{m.me_moments_empty()}</p>
			{/if}
			<MomentsStatus loader={momentsLoader} />
		</section>

		<div class="grid gap-12 lg:grid-cols-2">
			<!-- Wishlist -->
			<section aria-labelledby="wishlist" class="flex flex-col gap-5">
				<SectionHeading
					id="wishlist"
					title={m.me_wishlist_title()}
					lede={windowLabel ? m.me_wishlist_lede({ window: windowLabel }) : undefined}
				/>
				{#if wish && !wish.ok}
					<EmptyState tone="error" title={m.error_title()} message={m.me_stat_unavailable()} />
				{:else if window && !window.ok}
					<EmptyState tone="error" title={m.error_title()} message={m.me_stat_unavailable()} />
				{:else if wish?.ok}
					{#if wish.value.songs.length === 0}
						<p class="text-muted">{m.me_wishlist_empty()}</p>
					{:else}
						{@const parts = wishParts ?? { lately: [], notLately: [] }}
						{#if parts.lately.length}
							<ul class="flex flex-col gap-3">
								{#each wishExpanded ? parts.lately : parts.lately.slice(0, WISHLIST_STEP) as song (song.key)}
									<TicketStub as="li" tone={song.chance >= 0.5 ? 'pink' : 'white'}>
										<span class="font-semibold">{song.title}</span>
										<span class="text-sm text-muted">
											{m.me_wishlist_chance({ percent: formatPercent(song.chance) })}
										</span>
										{#snippet stub()}
											<span class="font-display text-xl leading-none font-extrabold">
												{formatPercent(song.chance)}
											</span>
											<span class="sr-only">{m.me_wishlist_chance_label()}</span>
										{/snippet}
									</TicketStub>
								{/each}
							</ul>
							{#if parts.lately.length > WISHLIST_STEP}
								<div>
									<Button
										variant="outline"
										size="sm"
										aria-expanded={wishExpanded}
										onclick={() => (wishExpanded = !wishExpanded)}
									>
										{wishExpanded
											? m.me_show_less()
											: m.me_show_all({ count: formatNumber(parts.lately.length) })}
									</Button>
								</div>
							{/if}
						{/if}
						{#if parts.notLately.length}
							<section aria-labelledby="not-lately" class="flex flex-col gap-3">
								<div class="flex flex-col gap-1 border-b-2 border-ink pb-2">
									<h3 id="not-lately" class="font-display text-lg font-extrabold uppercase">
										{m.me_wishlist_not_lately_title()}
									</h3>
									<p class="text-sm text-muted">
										{m.me_wishlist_not_lately_note({ window: windowLabel })}
									</p>
								</div>
								<ul class="flex flex-col gap-3">
									{#each parts.notLately as album (album.albumMbid ?? '')}
										<li class="flex flex-col gap-1.5">
											{#if album.albumMbid && albumTitles.get(album.albumMbid)}
												<h4 class="font-display text-sm font-extrabold uppercase">
													{albumTitles.get(album.albumMbid)}
												</h4>
											{/if}
											<ul class="flex flex-wrap gap-1.5">
												{#each album.items as song (song.key)}
													<li class="border-2 border-ink bg-white px-2 py-0.5 text-sm">
														{song.title}
													</li>
												{/each}
											</ul>
										</li>
									{/each}
								</ul>
							</section>
						{/if}
					{/if}
				{:else}
					<Spinner label={m.me_loading_history()} />
				{/if}
			</section>

			<!-- Luck -->
			<section aria-labelledby="luck" class="flex flex-col gap-5">
				<SectionHeading id="luck" title={m.me_luck_title()} lede={m.me_luck_lede()} />
				{#if !historyReady}
					<Spinner label={m.me_loading_history()} />
				{:else if luck.length === 0}
					<p class="text-muted">{m.me_luck_empty()}</p>
				{:else}
					<ul class="flex flex-col gap-6">
						{#each luck as group (group.tour ?? group.year)}
							{@const name = group.tour ?? m.me_luck_group_year({ year: String(group.year) })}
							<li class="flex flex-col gap-3">
								<div class="flex flex-col gap-0.5 border-b-2 border-ink pb-2">
									<h3 class="font-display text-lg font-extrabold uppercase">{name}</h3>
									<p class="text-sm text-muted">
										{plural(
											group.others,
											m.me_luck_group_others_one({ count: formatNumber(group.others) }),
											m.me_luck_group_others_other({ count: formatNumber(group.others) })
										)}
									</p>
								</div>
								<ul class="flex flex-col gap-3">
									{#each group.items as row (row.show.id)}
										<li class="flex flex-col gap-3 border-3 border-ink bg-white p-4">
											<h4>
												<a
													href={row.show.url}
													target="_blank"
													rel="external noopener noreferrer"
													class="font-display font-extrabold uppercase underline-offset-4 hover:text-blue hover:underline"
												>
													{formatDate(row.show.date)} · {row.show.venue.city.name}<span
														class="sr-only"
													>
														({m.me_opens_new_tab()})
													</span>
												</a>
											</h4>
											{#if row.result.ok}
												<PercentileMeter
													value={row.result.value.percentile}
													label={m.me_luck_meter_label({ date: formatDate(row.show.date) })}
												/>
												<p class="text-sm">
													<strong class="font-semibold">
														{luckVerdict(row.result.value.percentile)}
													</strong>
													{m.me_luck_sentence_short({
														percent: formatPercent(row.result.value.percentile)
													})}
												</p>
											{:else}
												<p class="text-sm text-muted">{m.me_stat_unavailable()}</p>
											{/if}
										</li>
									{/each}
								</ul>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>
	{/if}
</div>
