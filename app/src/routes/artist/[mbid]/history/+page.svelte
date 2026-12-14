<!-- History: the live repertoire over the years against the catalog (SPEC.md "History", statistics 7–10). -->
<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { albumShareByYear, allTimeRanking, covers, neverPlayedLive } from '@front-row/core';
	import { getCatalog, queryKeys } from '#lib/api.ts';
	import ApiErrorState from '#lib/components/artist/ApiErrorState.svelte';
	import { getArtistPage } from '#lib/components/artist/context.ts';
	import ExternalLink from '#lib/components/artist/ExternalLink.svelte';
	import StatSection from '#lib/components/artist/StatSection.svelte';
	import {
		AlbumShareArea,
		CoversTable,
		FadingSongs,
		NeverPlayed,
		RankingBars,
		albumShareSeries,
		latestLeader
	} from '#lib/components/charts/artist/index.ts';
	import { PosterCard, Spinner } from '#lib/components/ui/index.ts';
	import { formatNumber, formatPercent } from '#lib/format.ts';
	import { attempt } from '#lib/data/attempt.ts';
	import { plural } from '#lib/data/plural.ts';
	import { m } from '#lib/paraglide/messages.js';

	const ctx = getArtistPage();
	const artist = $derived(ctx.artist);
	const history = $derived(ctx.history.setlists);

	/** Shows counted as "recent" for fading songs (core default). */
	const RECENT = 20;

	const catalog = createQuery(() => ({
		queryKey: queryKeys.catalog(artist.mbid),
		queryFn: ({ signal }) => getCatalog(artist.mbid, { signal })
	}));

	const labels = $derived({ other: m.history_share_other(), covers: m.history_share_covers() });
	const share = $derived.by(() => {
		const c = catalog.data;
		return c ? attempt(() => albumShareByYear(history, c)) : null;
	});
	const series = $derived(
		share?.ok && catalog.data ? albumShareSeries(share.value, catalog.data, labels) : null
	);
	const never = $derived.by(() => {
		const c = catalog.data;
		return c ? attempt(() => neverPlayedLive(history, c)) : null;
	});
	const ranking = $derived(attempt(() => allTimeRanking(history, { recent: RECENT })));
	const fadingKeys = $derived(
		new Set(ranking.ok ? ranking.value.fading.map((song) => song.key) : [])
	);
	const coverList = $derived(attempt(() => covers(history)));
</script>

<svelte:head>
	<title>{artist.name} · {m.history_title()} · {m.app_name()}</title>
</svelte:head>

{#snippet setlistfmLink()}
	{#if artist.url}
		<p><ExternalLink href={artist.url}>{m.artist_on_setlistfm()}</ExternalLink></p>
	{/if}
{/snippet}

{#snippet catalogPending(eyebrow: string)}
	<PosterCard as="section" class="flex flex-col gap-4">
		<p class="font-display text-xs font-extrabold tracking-widest text-pink uppercase">{eyebrow}</p>
		{#if catalog.isError}
			<ApiErrorState
				error={catalog.error}
				onRetry={() => catalog.refetch()}
				message={m.history_catalog_error()}
				notFound={{ title: m.error_title(), message: m.history_catalog_error() }}
			/>
		{:else}
			<Spinner label={m.history_catalog_loading()} />
		{/if}
	</PosterCard>
{/snippet}

<div class="flex flex-col gap-12">
	<div class="flex flex-col gap-3 border-y-3 border-ink py-6">
		<p class="font-display text-xs font-extrabold tracking-widest text-pink uppercase">
			{m.history_title()}
		</p>
		<p class="max-w-2xl text-muted">{m.history_lede()}</p>
	</div>

	{#if share}
		<StatSection
			id="albums"
			eyebrow={m.history_share_eyebrow()}
			result={share}
			finding={() => {
				const leader = series && latestLeader(series);
				return leader
					? m.history_share_finding({
							year: String(leader.year),
							album: leader.key.label,
							percent: formatPercent(leader.share)
						})
					: m.history_share_none();
			}}
		>
			{#snippet children(r)}
				{#if series && r.years.length}
					<AlbumShareArea {series} />
				{/if}
			{/snippet}
			{#snippet footer()}
				{@render setlistfmLink()}
			{/snippet}
		</StatSection>
	{:else}
		{@render catalogPending(m.history_share_eyebrow())}
	{/if}

	{#if never}
		<StatSection
			id="never"
			eyebrow={m.history_never_eyebrow()}
			result={never}
			shadow="pink"
			finding={(r) =>
				r.total > 0
					? plural(
							r.total,
							m.history_never_finding_one({ count: formatNumber(r.total) }),
							m.history_never_finding_other({ count: formatNumber(r.total) })
						)
					: m.history_never_none()}
		>
			{#snippet children(r)}
				{#if r.albums.length}
					<NeverPlayed result={r} />
				{/if}
			{/snippet}
		</StatSection>
	{:else}
		{@render catalogPending(m.history_never_eyebrow())}
	{/if}

	<StatSection
		id="ranking"
		eyebrow={m.history_ranking_eyebrow()}
		result={ranking}
		finding={(r) => {
			const top = r.songs[0];
			if (!top) return m.history_ranking_none();
			const plays = formatNumber(top.plays);
			return plural(
				top.plays,
				m.history_ranking_finding_one({ song: top.title, plays }),
				m.history_ranking_finding_other({ song: top.title, plays })
			);
		}}
	>
		{#snippet children(r)}
			<div class="grid items-start gap-8 lg:grid-cols-[1.6fr_1fr]">
				<RankingBars songs={r.songs} fading={fadingKeys} />
				<div class="flex flex-col gap-3 border-3 border-ink p-4 shadow-poster-sm-pink">
					<h3 class="font-display text-lg font-extrabold uppercase">{m.history_fading_title()}</h3>
					<p class="text-sm text-muted">
						{m.history_fading_note({ recent: formatNumber(RECENT) })}
					</p>
					{#if r.fading.length}
						<FadingSongs songs={r.fading} />
					{:else}
						<p>{m.history_fading_none()}</p>
					{/if}
				</div>
			</div>
		{/snippet}
		{#snippet footer()}
			{@render setlistfmLink()}
		{/snippet}
	</StatSection>

	<StatSection
		id="covers"
		eyebrow={m.history_covers_eyebrow()}
		result={coverList}
		shadow="pink"
		finding={(r) =>
			r.covers[0]
				? m.history_covers_finding({
						song: r.covers[0].title,
						artist: r.covers[0].originalArtist.name
					})
				: m.history_covers_none()}
	>
		{#snippet children(r)}
			{#if r.covers.length}
				<CoversTable covers={r.covers} />
			{/if}
		{/snippet}
	</StatSection>
</div>
