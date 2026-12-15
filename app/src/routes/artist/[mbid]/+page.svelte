<!-- Tonight: what the artist will probably play at the next show (SPEC.md "Tonight", statistics 1–6). -->
<script lang="ts">
	import {
		debutsAndReturns,
		likelySetlist,
		positionMatrix,
		recentWindow,
		regionalSongs,
		songChances,
		variationIndex,
		type Setlist
	} from '@front-row/core';
	import { getArtistPage } from '#lib/components/artist/context.ts';
	import ShowList from '#lib/components/artist/ShowList.svelte';
	import StatSection from '#lib/components/artist/StatSection.svelte';
	import {
		ChanceBars,
		LikelySetlist,
		PositionHeatmap,
		RegionalSongs,
		SongEvents,
		VariationLine,
		variationMood
	} from '#lib/components/charts/artist/index.ts';
	import { EmptyState } from '#lib/components/ui/index.ts';
	import { formatDate, formatNumber, formatPercent } from '#lib/format.ts';
	import { attempt } from '#lib/data/attempt.ts';
	import { plural } from '#lib/data/plural.ts';
	import { m } from '#lib/paraglide/messages.js';

	const ctx = getArtistPage();
	const artist = $derived(ctx.artist);
	const history = $derived(ctx.history.setlists);

	/** Shows counted as "recent" for debuts and returns (core default). */
	const RECENT = 20;

	const win = $derived(attempt(() => recentWindow(history)));
	const shows = $derived(win.ok ? win.value.setlists : []);

	const chances = $derived(attempt(() => songChances(shows, history)));
	const likely = $derived(attempt(() => likelySetlist(shows)));
	const positions = $derived(attempt(() => positionMatrix(shows)));
	const variation = $derived(attempt(() => variationIndex(shows)));
	const events = $derived(attempt(() => debutsAndReturns(history, { recent: RECENT })));
	const regional = $derived(attempt(() => regionalSongs(history)));

	const byId = $derived(new Map(history.map((setlist) => [setlist.id, setlist])));
	const setlistFor = (id: string): Setlist | undefined => byId.get(id);

	const windowLabel = $derived.by(() => {
		if (!win.ok) return '';
		const { label, sampleSize } = win.value;
		const count = formatNumber(sampleSize);
		return label.kind === 'tour'
			? plural(
					sampleSize,
					m.tonight_window_tour_one({ name: label.name, count }),
					m.tonight_window_tour_other({ name: label.name, count })
				)
			: plural(
					sampleSize,
					m.tonight_window_last_one({ count }),
					m.tonight_window_last_other({ count })
				);
	});
	const newestFirst = $derived([...shows].reverse());
</script>

<svelte:head>
	<title>{artist.name} · {m.tonight_title()} · {m.app_name()}</title>
</svelte:head>

{#if !win.ok}
	<EmptyState tone="error" title={m.artist_stat_failed()} />
{:else}
	<div class="flex flex-col gap-12">
		<div class="flex flex-col gap-3 border-y-3 border-ink py-6">
			<p class="font-display text-xs font-extrabold tracking-widest text-pink uppercase">
				{m.tonight_window_eyebrow()}
			</p>
			<h2 class="font-display text-3xl leading-none font-extrabold uppercase sm:text-4xl">
				{windowLabel}
			</h2>
			<p class="max-w-2xl text-muted">
				{m.tonight_lede({ artist: artist.name })}
				{m.tonight_window_note()}
			</p>
			<ShowList summary={m.tonight_window_shows()} setlists={newestFirst} />
		</div>

		<div class="grid items-start gap-10 lg:grid-cols-[1.4fr_1fr]">
			<StatSection
				id="chances"
				eyebrow={m.tonight_chances_eyebrow()}
				result={chances}
				finding={(r) =>
					r.songs[0]
						? m.tonight_chances_finding({
								song: r.songs[0].title,
								percent: formatPercent(r.songs[0].chance)
							})
						: m.tonight_chances_none()}
			>
				{#snippet children(r)}
					<ChanceBars songs={r.songs} />
				{/snippet}
			</StatSection>

			<StatSection
				id="likely"
				eyebrow={m.tonight_likely_eyebrow()}
				result={likely}
				shadow="pink"
				finding={(r) =>
					r.items[0]
						? plural(
								r.items.length,
								m.tonight_likely_finding_one({
									count: formatNumber(r.items.length),
									song: r.items[0].title
								}),
								m.tonight_likely_finding_other({
									count: formatNumber(r.items.length),
									song: r.items[0].title
								})
							)
						: m.tonight_likely_none()}
			>
				{#snippet children(r)}
					<div class="flex flex-col gap-3">
						<p class="text-sm text-muted">{m.tonight_likely_note()}</p>
						<LikelySetlist items={r.items} />
					</div>
				{/snippet}
			</StatSection>
		</div>

		<StatSection
			id="positions"
			eyebrow={m.tonight_positions_eyebrow()}
			result={positions}
			finding={(r) => {
				// Opener and closer of the whole show: the closer is the last song of the night,
				// so it is often an encore song (shown in the heatmap's encore column).
				const { opener, closer } = r;
				if (opener && closer && opener.key !== closer.key)
					return m.tonight_positions_finding({ opener: opener.title, closer: closer.title });
				if (opener) return m.tonight_positions_finding_open({ opener: opener.title });
				return m.tonight_positions_none();
			}}
		>
			{#snippet children(r)}
				<div class="flex flex-col gap-3">
					<p class="max-w-2xl text-sm text-muted">{m.tonight_positions_desc()}</p>
					<PositionHeatmap matrix={r} />
				</div>
			{/snippet}
		</StatSection>

		<div class="grid items-start gap-10 lg:grid-cols-[1fr_1.4fr]">
			<StatSection
				id="variation"
				eyebrow={m.tonight_variation_eyebrow()}
				result={variation}
				shadow="pink"
				finding={(r) => {
					const mood = variationMood(r.mean);
					if (mood === 'steady') return m.tonight_variation_steady();
					if (mood === 'rotating') return m.tonight_variation_rotating();
					if (mood === 'shuffled') return m.tonight_variation_shuffled();
					return m.tonight_variation_none();
				}}
			>
				{#snippet children(r)}
					<VariationLine result={r} {setlistFor} />
				{/snippet}
			</StatSection>

			<StatSection
				id="events"
				eyebrow={m.tonight_events_eyebrow()}
				result={events}
				finding={(r) => {
					const debut = r.debuts[0];
					const back = r.returns[0];
					if (debut)
						return m.tonight_events_debut({ song: debut.title, date: formatDate(debut.date) });
					if (back)
						return m.tonight_events_return({
							song: back.title,
							shows: formatNumber(back.gapShows ?? 0)
						});
					return m.tonight_events_none({ recent: formatNumber(RECENT) });
				}}
			>
				{#snippet children(r)}
					<SongEvents result={r} recent={RECENT} {setlistFor} />
				{/snippet}
			</StatSection>
		</div>

		<StatSection
			id="regional"
			eyebrow={m.tonight_regional_eyebrow()}
			result={regional}
			finding={(r) => {
				const country = r.countries[0];
				const song = country?.songs[0];
				return song
					? m.tonight_regional_finding({ song: song.title, country: country.countryName })
					: m.tonight_regional_none();
			}}
		>
			{#snippet children(r)}
				<div class="flex flex-col gap-4">
					<p class="max-w-2xl text-sm text-muted">{m.tonight_regional_note()}</p>
					{#if r.countries.length}
						<RegionalSongs result={r} />
					{/if}
				</div>
			{/snippet}
		</StatSection>
	</div>
{/if}
