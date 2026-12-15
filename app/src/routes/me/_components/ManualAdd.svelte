<!--
@component
Second way in: search an artist, jump to a year of its shows, filter them by place and tick the
ones attended. The state lives in a module-level `ShowPicker`, so it survives the /me page
swapping its empty state for the overview after the first tick.
-->
<script lang="ts" module>
	import { ShowPicker, type FetchSetlistPage } from '#lib/data/me/showPicker.svelte.ts';

	let picker: ShowPicker | undefined;

	/** The one picker of the page, created on first use. */
	function sharedPicker(fetchPage: FetchSetlistPage): ShowPicker {
		picker ??= new ShowPicker(fetchPage);
		return picker;
	}
</script>

<script lang="ts">
	import { createQuery, useQueryClient } from '@tanstack/svelte-query';
	import type { Artist } from '@front-row/core';
	import { getArtistSetlists, queryKeys, searchArtists } from '#lib/api.ts';
	import { attendedList } from '#lib/data/me/attended.svelte.ts';
	import { filterShows, groupByYear } from '#lib/data/me/showFinder.ts';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { Button, EmptyState, Spinner } from '#lib/components/ui/index.ts';
	import ApiErrorNotice from './ApiErrorNotice.svelte';
	import HiddenNotice from './HiddenNotice.svelte';
	import ShowCheckRow from './ShowCheckRow.svelte';

	const list = attendedList();
	const id = $props.id();
	const client = useQueryClient();

	const p = sharedPicker((mbid, page) =>
		client.fetchQuery({
			queryKey: queryKeys.artistSetlists(mbid, page),
			queryFn: ({ signal }) => getArtistSetlists(mbid, page, { signal })
		})
	);

	const results = createQuery(() => ({
		queryKey: queryKeys.artistSearch(p.query),
		queryFn: ({ signal }) => searchArtists(p.query, 1, { signal }),
		enabled: p.query.length > 0 && !p.artist
	}));

	const shown = $derived(filterShows(p.setlists, p.filter));
	const groups = $derived(groupByYear(shown));
	const onList = $derived(
		p.artist ? list.setlists.filter((s) => s.artist.mbid === p.artist?.mbid).length : 0
	);
	/** Position of the window's first show among all of the artist's shows. */
	const firstShown = $derived((p.from - 1) * p.itemsPerPage + p.skipped + 1);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		p.close();
		p.query = p.input.trim();
	}

	function pick(next: Artist) {
		void p.open(next);
	}

	/** Longest wait between a tick and the remount it causes for the focus to be given back. */
	const REFOCUS_WINDOW_MS = 3000;
	let root: HTMLDivElement | undefined = $state();

	// On mount only: if this component replaces the one where a show was just ticked (the /me
	// swap), focus that show's checkbox again and bring it back into view.
	$effect(() => {
		const last = p.lastToggled;
		p.lastToggled = null;
		if (!root || !last || Date.now() - last.at > REFOCUS_WINDOW_MS) return;
		const box = root.querySelector<HTMLInputElement>(
			`input[data-setlist-id="${CSS.escape(last.id)}"]`
		);
		if (!box) return;
		box.focus({ preventScroll: true });
		box.scrollIntoView({ block: 'center' });
	});

	function chooseYear(event: Event) {
		const value = (event.currentTarget as HTMLSelectElement).value;
		void p.jump(value ? Number(value) : null);
	}
</script>

<div bind:this={root} class="flex flex-col gap-4">
	{#if !p.artist}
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
					bind:value={p.input}
					class="min-h-11 flex-1 border-3 border-ink bg-white px-4 placeholder:text-muted"
				/>
				<Button type="submit" variant="ink" disabled={!p.input.trim()}>{m.search_button()}</Button>
			</div>
		</form>

		{#if p.query}
			<div aria-live="polite" class="flex flex-col gap-2">
				{#if results.isPending}
					<Spinner />
				{:else if results.isError}
					<ApiErrorNotice error={results.error} onretry={() => results.refetch()} />
				{:else if results.data.items.length === 0}
					<EmptyState
						title={m.search_no_results_title()}
						message={m.search_no_results({ query: p.query })}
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
			<div class="flex flex-col">
				<p class="font-display text-lg font-extrabold uppercase">{p.artist.name}</p>
				<p aria-live="polite" class="text-sm font-semibold text-blue">
					{m.me_manual_on_list({ count: formatNumber(onList) })}
				</p>
			</div>
			<Button variant="outline" size="sm" onclick={() => p.close()}>
				{m.me_manual_other_artist()}
			</Button>
		</div>
		<p class="text-sm text-muted">{m.me_manual_tick()}</p>
		{#if list.isHidden(p.artist.mbid)}
			<HiddenNotice artist={p.artist} text={m.me_hidden_pick_notice({ artist: p.artist.name })} />
		{/if}

		{#if p.total !== 0 || p.busy}
			<div class="grid gap-3 sm:grid-cols-2">
				<div class="flex flex-col gap-1">
					<label
						for="{id}-year"
						class="font-display text-xs font-extrabold tracking-widest uppercase"
					>
						{m.me_manual_year()}
					</label>
					<select
						id="{id}-year"
						value={p.year === null ? '' : String(p.year)}
						onchange={chooseYear}
						disabled={p.busy === 'open'}
						class="min-h-11 border-3 border-ink bg-white px-3 font-display font-extrabold tabular-nums"
					>
						<option value="">{m.me_manual_year_newest()}</option>
						{#each p.years as year (year)}
							<option value={String(year)}>{year}</option>
						{/each}
					</select>
				</div>
				<div class="flex flex-col gap-1">
					<label
						for="{id}-filter"
						class="font-display text-xs font-extrabold tracking-widest uppercase"
					>
						{m.me_manual_filter()}
					</label>
					<input
						id="{id}-filter"
						type="search"
						autocomplete="off"
						spellcheck="false"
						placeholder={m.me_manual_filter_placeholder()}
						bind:value={p.filter}
						class="min-h-11 border-3 border-ink bg-white px-3 placeholder:text-muted"
					/>
				</div>
			</div>
		{/if}

		<div aria-live="polite" aria-busy={p.busy !== null} class="flex flex-col gap-3">
			{#if p.error}
				<ApiErrorNotice error={p.error} onretry={() => p.retry()} />
			{/if}
			{#if p.busy === 'open' || p.busy === 'jump'}
				<Spinner
					label={p.busy === 'jump' && p.year !== null
						? m.me_manual_finding({ year: String(p.year) })
						: undefined}
				/>
			{:else if p.total === 0}
				<EmptyState title={m.me_manual_no_shows()} />
			{:else if p.windowPages.length > 0}
				<p class="text-sm text-muted">
					{#if p.missingYear !== null}
						{m.me_manual_missing_year({ year: String(p.missingYear) })}
					{/if}
					{p.setlists.length === 0
						? ''
						: p.filter.trim()
							? m.me_manual_matches({
									count: formatNumber(shown.length),
									loaded: formatNumber(p.setlists.length)
								})
							: m.me_manual_showing({
									first: formatNumber(firstShown),
									last: formatNumber(firstShown + p.setlists.length - 1),
									total: formatNumber(p.total ?? 0)
								})}
				</p>
			{/if}
		</div>

		{#if p.windowPages.length > 0 && p.busy !== 'open' && p.busy !== 'jump'}
			{#if p.hasNewer}
				<Button
					variant="outline"
					size="sm"
					class="self-start"
					disabled={p.busy !== null}
					onclick={() => p.newer()}
				>
					{p.busy === 'newer' ? m.loading() : m.me_manual_newer()}
				</Button>
			{/if}

			{#if p.setlists.length > 0 && shown.length === 0}
				<p class="border-2 border-dashed border-line px-3 py-4 text-sm text-muted">
					{m.me_manual_no_match()}
				</p>
			{:else}
				<div class="flex flex-col gap-3">
					{#each groups as group (group.year)}
						<section aria-labelledby="{id}-y{group.year}" class="flex flex-col">
							<h4
								id="{id}-y{group.year}"
								class="flex items-center gap-3 pb-1 font-display text-sm font-extrabold tracking-widest text-pink"
							>
								{group.year}<span aria-hidden="true" class="h-0.5 flex-1 bg-ink"></span>
							</h4>
							<ul class="flex flex-col divide-y divide-line border-b-2 border-ink bg-white">
								{#each group.setlists as setlist (setlist.id)}
									<ShowCheckRow
										{setlist}
										checked={list.has(setlist.id)}
										ontoggle={(s) => {
											p.lastToggled = { id: s.id, at: Date.now() };
											void list.toggle(s);
										}}
									/>
								{/each}
							</ul>
						</section>
					{/each}
				</div>
			{/if}

			{#if p.hasOlder}
				<Button
					variant="outline"
					size="sm"
					class="self-start"
					disabled={p.busy !== null}
					onclick={() => p.older()}
				>
					{p.busy === 'older' ? m.loading() : m.me_manual_older()}
				</Button>
			{/if}
		{/if}
	{/if}
</div>
