<!--
@component
Artist search box wired to the API: results link to the artist's Tonight page. The query lives in
the URL (`?q=`) so back/forward and sharing work.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { queryKeys, searchArtists } from '#lib/api.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { Button, EmptyState, Spinner } from '#lib/components/ui/index.ts';

	const query = $derived((page.url.searchParams.get('q') ?? '').trim());
	let input = $state(page.url.searchParams.get('q') ?? '');

	const results = createQuery(() => ({
		queryKey: queryKeys.artistSearch(query),
		queryFn: ({ signal }) => searchArtists(query, 1, { signal }),
		enabled: query.length > 0
	}));

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const q = input.trim();
		const url = new URL(page.url.href);
		if (q) url.searchParams.set('q', q);
		else url.searchParams.delete('q');
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, only the query string changes
		goto(`${url.pathname}${url.search}#search`, { replace: true, reset: false });
	}
</script>

<div class="flex flex-col gap-6">
	<form role="search" class="flex flex-col gap-2" onsubmit={submit}>
		<label
			for="artist-search"
			class="font-display text-sm font-extrabold tracking-widest uppercase"
		>
			{m.search_label()}
		</label>
		<div class="flex flex-col gap-3 sm:flex-row">
			<input
				id="artist-search"
				type="search"
				name="q"
				autocomplete="off"
				spellcheck="false"
				placeholder={m.search_placeholder()}
				bind:value={input}
				class="min-h-12 flex-1 border-3 border-ink bg-white px-4 text-lg placeholder:text-muted"
			/>
			<Button type="submit" variant="ink">{m.search_button()}</Button>
		</div>
	</form>

	{#if query}
		<section aria-live="polite" class="flex flex-col gap-3">
			{#if results.isPending}
				<Spinner />
			{:else if results.isError}
				<EmptyState tone="error" title={m.error_title()} message={m.search_error()} />
			{:else if results.data.items.length === 0}
				<EmptyState title={m.search_no_results_title()} message={m.search_no_results({ query })} />
			{:else}
				<h2 class="font-display text-sm font-extrabold tracking-widest uppercase">
					{m.search_results({ query })}
				</h2>
				<ul class="flex flex-col gap-2">
					{#each results.data.items as artist (artist.mbid)}
						<li>
							<a
								href={resolve('/artist/[mbid]', { mbid: artist.mbid })}
								class="flex min-h-11 flex-col justify-center border-3 border-ink bg-white px-4 py-2 hover:shadow-poster-sm-pink"
							>
								<span class="font-display text-lg font-extrabold">{artist.name}</span>
								{#if artist.disambiguation}
									<span class="text-sm text-muted">{artist.disambiguation}</span>
								{/if}
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
</div>
