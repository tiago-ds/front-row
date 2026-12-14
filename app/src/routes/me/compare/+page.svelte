<!-- Compare the visitor's shows with a friend's setlist.fm attended list (statistic 17). -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { useQueryClient } from '@tanstack/svelte-query';
	import { compareFans, type HeardSongRef, type Setlist } from '@front-row/core';
	import { CompareBar } from '#lib/components/charts/me/index.ts';
	import {
		Button,
		EmptyState,
		PosterCard,
		Progress,
		SectionHeading,
		Spinner,
		Stat
	} from '#lib/components/ui/index.ts';
	import { attendedList } from '#lib/data/me/attended.svelte.ts';
	import { PagedLoad } from '#lib/data/me/pagedLoad.svelte.ts';
	import { attempt } from '#lib/data/attempt.ts';
	import { cleanUsername, PAGE_PAUSE_MS, userAttendedPages } from '#lib/data/me/sources.ts';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import ApiErrorNotice from '../_components/ApiErrorNotice.svelte';
	import ShowTicket from '../_components/ShowTicket.svelte';

	const SONGS_STEP = 15;

	const client = useQueryClient();
	const list = attendedList();
	const id = $props.id();

	// The friend's name and list live only in this page's memory: never stored.
	let input = $state('');
	let friend = $state('');
	const theirs = new PagedLoad<Setlist>();

	function start() {
		const name = cleanUsername(input);
		if (!name) return;
		friend = name;
		theirs.start(userAttendedPages(client, name), { maxPages: 50, pauseMs: PAGE_PAUSE_MS });
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		start();
	}

	$effect(() => () => theirs.cancel());

	const result = $derived(
		theirs.status === 'done' ? attempt(() => compareFans(list.setlists, theirs.items)) : null
	);

	const artistNames = $derived(
		new Map([...list.setlists, ...theirs.items].map((s) => [s.artist.mbid, s.artist.name] as const))
	);

	const columns = $derived(
		result?.ok
			? [
					{ key: 'both', title: m.me_compare_both(), songs: result.value.bothHeard },
					{ key: 'mine', title: m.me_compare_only_you(), songs: result.value.onlyMine },
					{
						key: 'theirs',
						title: m.me_compare_only_them({ friend }),
						songs: result.value.onlyTheirs
					}
				]
			: []
	);
	let expanded = $state<Record<string, boolean>>({});

	const songLabel = (song: HeardSongRef) => artistNames.get(song.artistMbid) ?? '';
</script>

<svelte:head>
	<title>{m.compare_title()} · {m.app_name()}</title>
</svelte:head>

<div class="flex flex-col gap-12">
	<SectionHeading
		level={1}
		eyebrow={m.me_title()}
		title={m.compare_title()}
		lede={m.compare_lede()}
	>
		<Button href={resolve('/me')} variant="outline" size="sm">{m.me_back()}</Button>
	</SectionHeading>

	{#if list.status === 'loading'}
		<Spinner label={m.me_loading_list()} />
	{:else if list.status === 'error'}
		<EmptyState tone="error" title={m.error_title()} message={m.me_storage_error()} />
	{:else if list.setlists.length === 0}
		<EmptyState title={m.me_compare_need_shows_title()} message={m.me_compare_need_shows()}>
			<Button href={resolve('/me')} variant="pink" size="sm">{m.me_artist_none_action()}</Button>
		</EmptyState>
	{:else}
		<PosterCard as="section" shadow="blue" class="flex flex-col gap-4">
			<form class="flex flex-col gap-2" onsubmit={submit}>
				<label
					for="{id}-friend"
					class="font-display text-sm font-extrabold tracking-widest uppercase"
				>
					{m.me_compare_label()}
				</label>
				<div class="flex flex-col gap-3 sm:flex-row">
					<input
						id="{id}-friend"
						type="text"
						autocomplete="off"
						autocapitalize="off"
						spellcheck="false"
						placeholder={m.me_import_placeholder()}
						aria-describedby="{id}-hint"
						bind:value={input}
						class="min-h-11 flex-1 border-3 border-ink bg-white px-4 placeholder:text-muted"
					/>
					<Button
						type="submit"
						variant="ink"
						disabled={theirs.status === 'running' || !input.trim()}
					>
						{m.me_compare_button()}
					</Button>
				</div>
				<p id="{id}-hint" class="text-sm text-muted">{m.me_compare_hint()}</p>
			</form>

			<div aria-live="polite">
				{#if theirs.status === 'running'}
					<Progress
						value={theirs.progress?.loaded ?? 0}
						max={theirs.progress?.total ?? 1}
						label={theirs.progress
							? m.me_import_progress({
									loaded: formatNumber(theirs.progress.loaded),
									total: formatNumber(theirs.progress.total),
									user: friend
								})
							: m.me_import_starting({ user: friend })}
					/>
				{:else if theirs.status === 'error'}
					<ApiErrorNotice
						error={theirs.error}
						notFound={m.me_import_user_not_found({ user: friend })}
						onretry={start}
					/>
				{:else if theirs.status === 'done' && theirs.items.length === 0}
					<EmptyState
						title={m.me_compare_friend_empty_title()}
						message={m.me_import_empty({ user: friend })}
					/>
				{/if}
			</div>
		</PosterCard>

		{#if result && !result.ok}
			<EmptyState tone="error" title={m.error_title()} message={m.me_stat_unavailable()} />
		{:else if result?.ok && theirs.items.length > 0}
			{@const r = result.value}
			<section aria-labelledby="result" class="flex flex-col gap-8">
				<SectionHeading
					id="result"
					title={m.me_compare_result_title({ friend })}
					lede={m.me_compare_result_lede({
						mine: formatNumber(r.mine.shows),
						theirs: formatNumber(r.theirs.shows),
						friend
					})}
				/>
				<PosterCard shadow="pink" class="flex flex-col gap-8">
					<div class="grid grid-cols-2 gap-6 md:grid-cols-4">
						<Stat
							value={formatNumber(r.sharedShows.length)}
							label={m.me_compare_together()}
							tone="pink"
						/>
						<Stat
							value={formatNumber(r.bothHeard.length)}
							label={m.me_compare_both()}
							tone="pink"
						/>
						<Stat
							value={formatNumber(r.onlyMine.length)}
							label={m.me_compare_only_you()}
							tone="blue"
						/>
						<Stat
							value={formatNumber(r.onlyTheirs.length)}
							label={m.me_compare_only_them({ friend })}
						/>
					</div>
					<CompareBar
						onlyMine={r.onlyMine.length}
						both={r.bothHeard.length}
						onlyTheirs={r.onlyTheirs.length}
						{friend}
						title={m.me_compare_bar_title({ friend })}
					/>
				</PosterCard>

				<section aria-labelledby="together" class="flex flex-col gap-4">
					<SectionHeading id="together" level={3} title={m.me_compare_together_title()} />
					{#if r.sharedShows.length === 0}
						<p class="text-muted">{m.me_compare_together_none({ friend })}</p>
					{:else}
						<ul class="grid gap-4 md:grid-cols-2">
							{#each r.sharedShows as setlist (setlist.id)}
								<ShowTicket {setlist} />
							{/each}
						</ul>
					{/if}
				</section>

				<div class="grid gap-8 lg:grid-cols-3">
					{#each columns as column (column.key)}
						<section aria-labelledby="col-{column.key}" class="flex flex-col gap-3">
							<h3 id="col-{column.key}" class="font-display text-lg font-extrabold uppercase">
								{column.title}
								<span class="text-muted">({formatNumber(column.songs.length)})</span>
							</h3>
							{#if column.songs.length === 0}
								<p class="text-sm text-muted">{m.me_compare_no_songs()}</p>
							{:else}
								<ul class="flex flex-col divide-y divide-line border-y-2 border-ink">
									{#each expanded[column.key] ? column.songs : column.songs.slice(0, SONGS_STEP) as song (song.artistMbid + song.key)}
										<li class="flex flex-col py-1.5">
											<span class="font-medium">{song.title}</span>
											<span class="text-xs text-muted">{songLabel(song)}</span>
										</li>
									{/each}
								</ul>
								{#if column.songs.length > SONGS_STEP}
									<div>
										<Button
											variant="outline"
											size="sm"
											onclick={() => (expanded[column.key] = !expanded[column.key])}
										>
											{expanded[column.key]
												? m.me_show_less()
												: m.me_show_all({ count: formatNumber(column.songs.length) })}
										</Button>
									</div>
								{/if}
							{/if}
						</section>
					{/each}
				</div>
			</section>
		{/if}
	{/if}
</div>
