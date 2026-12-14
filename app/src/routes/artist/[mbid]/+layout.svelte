<!--
Shared shell of the artist pages (Tonight and History): loads the artist and its setlist history
once, so switching tabs does not refetch, and handles the loading, error and empty states.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { isValidSetlist } from '@front-row/core';
	import { getArtist, queryKeys } from '#lib/api.ts';
	import ApiErrorState from '#lib/components/artist/ApiErrorState.svelte';
	import ArtistHeader from '#lib/components/artist/ArtistHeader.svelte';
	import { setArtistPage } from '#lib/components/artist/context.ts';
	import HistoryStatus from '#lib/components/artist/HistoryStatus.svelte';
	import { Button, EmptyState, Spinner } from '#lib/components/ui/index.ts';
	import { createArtistHistory } from '#lib/data/artistHistory.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const mbid = $derived(page.params.mbid ?? '');
	const current = $derived(page.route.id?.endsWith('/history') ? 'history' : 'tonight');

	const artist = createQuery(() => ({
		queryKey: queryKeys.artist(mbid),
		queryFn: ({ signal }) => getArtist(mbid, { signal }),
		enabled: mbid.length > 0
	}));

	// Setlists only once the artist is known, so an unknown id costs a single request.
	const history = createArtistHistory(() => (artist.isSuccess ? mbid : undefined));

	setArtistPage({
		get artist() {
			if (!artist.data) throw new Error('Artist page rendered before the artist loaded');
			return artist.data;
		},
		history
	});

	const hasShows = $derived(history.setlists.some(isValidSetlist));
</script>

{#if artist.isPending}
	<Spinner />
{:else if artist.isError}
	<ApiErrorState
		error={artist.error}
		onRetry={() => artist.refetch()}
		notFound={{ title: m.artist_not_found_title(), message: m.artist_not_found() }}
	>
		<Button href={resolve('/')} variant="outline" size="sm">{m.back_home()}</Button>
	</ApiErrorState>
{:else}
	<div class="flex flex-col gap-10">
		<ArtistHeader artist={artist.data} {current} />
		<HistoryStatus {history} />
		{#if history.ready && !hasShows}
			<EmptyState
				title={m.artist_empty_title()}
				message={m.artist_empty({ artist: artist.data.name })}
			>
				<Button href={resolve('/')} variant="outline" size="sm">{m.back_home()}</Button>
			</EmptyState>
		{:else if history.ready}
			{@render children()}
		{/if}
	</div>
{/if}
