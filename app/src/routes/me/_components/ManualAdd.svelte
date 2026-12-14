<!--
@component
Second way in: search an artist, browse its shows page by page and tick the ones attended.
-->
<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import type { Artist } from '@front-row/core';
	import { getArtistSetlists, queryKeys, searchArtists } from '#lib/api.ts';
	import { attendedList } from '#lib/data/me/attended.svelte.ts';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { Button, EmptyState, Spinner } from '#lib/components/ui/index.ts';
	import ApiErrorNotice from './ApiErrorNotice.svelte';
	import ShowCheckRow from './ShowCheckRow.svelte';

	const list = attendedList();
	const id = $props.id();

	let input = $state('');
	let query = $state('');
	let artist = $state<Artist | null>(null);
	let page = $state(1);

	const results = createQuery(() => ({
		queryKey: queryKeys.artistSearch(query),
		queryFn: ({ signal }) => searchArtists(query, 1, { signal }),
		enabled: query.length > 0 && !artist
	}));

	const shows = createQuery(() => ({
		queryKey: queryKeys.artistSetlists(artist?.mbid ?? '', page),
		queryFn: ({ signal }) => getArtistSetlists(artist?.mbid ?? '', page, { signal }),
		enabled: !!artist
	}));

	const pages = $derived(
		shows.data ? Math.max(1, Math.ceil(shows.data.total / (shows.data.itemsPerPage || 20))) : 1
	);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		artist = null;
		query = input.trim();
	}

	function pick(next: Artist) {
		artist = next;
		page = 1;
	}
</script>

<div class="flex flex-col gap-4">
	{#if !artist}
		<form role="search" class="flex flex-col gap-2" onsubmit={submit}>
			<label for="{id}-q" class="font-display text-sm font-extrabold tracking-widest uppercase">
				{m.me_manual_label()}
			</label>
			<div class="flex flex-col gap-3 sm:flex-row">
				<input
					id="{id}-q"
					type="search"
					autocomplete="off"
					spellcheck="false"
					placeholder={m.search_placeholder()}
					bind:value={input}
					class="min-h-11 flex-1 border-3 border-ink bg-white px-4 placeholder:text-muted"
				/>
				<Button type="submit" variant="ink" disabled={!input.trim()}>{m.search_button()}</Button>
			</div>
		</form>

		{#if query}
			<div aria-live="polite" class="flex flex-col gap-2">
				{#if results.isPending}
					<Spinner />
				{:else if results.isError}
					<ApiErrorNotice error={results.error} onretry={() => results.refetch()} />
				{:else if results.data.items.length === 0}
					<EmptyState
						title={m.search_no_results_title()}
						message={m.search_no_results({ query })}
					/>
				{:else}
					<p class="text-sm text-muted">{m.me_manual_pick()}</p>
					<ul class="flex flex-col gap-2">
						{#each results.data.items as option (option.mbid)}
							<li>
								<button
									type="button"
									onclick={() => pick(option)}
									class="flex min-h-11 w-full flex-col items-start justify-center border-2 border-ink bg-white px-3 py-2 text-left hover:shadow-poster-sm-pink"
								>
									<span class="font-display font-extrabold">{option.name}</span>
									{#if option.disambiguation}
										<span class="text-sm text-muted">{option.disambiguation}</span>
									{/if}
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
	{:else}
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="font-display text-lg font-extrabold uppercase">{artist.name}</p>
			<Button variant="outline" size="sm" onclick={() => (artist = null)}>
				{m.me_manual_other_artist()}
			</Button>
		</div>
		<p class="text-sm text-muted">{m.me_manual_tick()}</p>

		<div aria-live="polite" class="flex flex-col gap-3">
			{#if shows.isPending}
				<Spinner />
			{:else if shows.isError}
				<ApiErrorNotice error={shows.error} onretry={() => shows.refetch()} />
			{:else if shows.data.items.length === 0}
				<EmptyState title={m.me_manual_no_shows()} />
			{:else}
				<ul class="flex flex-col gap-2">
					{#each shows.data.items as setlist (setlist.id)}
						<ShowCheckRow
							{setlist}
							checked={list.has(setlist.id)}
							ontoggle={(s) => list.toggle(s)}
						/>
					{/each}
				</ul>
			{/if}
		</div>

		{#if pages > 1}
			<nav aria-label={m.me_manual_pages()} class="flex flex-wrap items-center gap-3">
				<Button variant="outline" size="sm" disabled={page <= 1} onclick={() => page--}>
					{m.me_manual_newer()}
				</Button>
				<span class="text-sm text-muted">
					{m.me_manual_page({ page: formatNumber(page), pages: formatNumber(pages) })}
				</span>
				<Button variant="outline" size="sm" disabled={page >= pages} onclick={() => page++}>
					{m.me_manual_older()}
				</Button>
			</nav>
		{/if}
	{/if}
</div>
