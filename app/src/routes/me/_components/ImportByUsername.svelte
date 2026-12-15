<!--
@component
First way in: import the attended list of a setlist.fm user, page by page with progress, merging
into the stored list without duplicates.
-->
<script lang="ts">
	import { useQueryClient } from '@tanstack/svelte-query';
	import { attendedList } from '#lib/data/me/attended.svelte.ts';
	import { hiddenShowCount } from '#lib/data/me/hidden.ts';
	import { plural } from '#lib/data/plural.ts';
	import { PagedLoad } from '#lib/data/me/pagedLoad.svelte.ts';
	import { cleanUsername, PAGE_PAUSE_MS, userAttendedPages } from '#lib/data/me/sources.ts';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { Button, Progress } from '#lib/components/ui/index.ts';
	import type { Setlist } from '@front-row/core';
	import ApiErrorNotice from './ApiErrorNotice.svelte';

	const client = useQueryClient();
	const list = attendedList();
	const id = $props.id();

	let input = $state('');
	let user = $state('');
	let added = $state(0);
	const MAX_PAGES = 50;
	const load = new PagedLoad<Setlist>();
	/** Imported shows of hidden artists: stored, but left out of the summary. */
	const skipped = $derived(
		load.status === 'done' ? hiddenShowCount(load.items, list.hiddenIds) : 0
	);

	function start() {
		const name = cleanUsername(input);
		if (!name) return;
		user = name;
		added = 0;
		load.start(userAttendedPages(client, name), {
			maxPages: MAX_PAGES,
			pauseMs: PAGE_PAUSE_MS,
			onPage: async (items) => {
				added += await list.add(items);
			}
		});
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		start();
	}

	$effect(() => () => load.cancel());
</script>

<div class="flex flex-col gap-4">
	<form class="flex flex-col gap-2" onsubmit={submit}>
		<label for="{id}-user" class="font-display text-sm font-extrabold tracking-widest uppercase">
			{m.me_import_label()}
		</label>
		<div class="flex flex-col gap-3 sm:flex-row">
			<input
				id="{id}-user"
				type="text"
				autocomplete="username"
				autocapitalize="off"
				spellcheck="false"
				placeholder={m.me_import_placeholder()}
				aria-describedby="{id}-hint"
				bind:value={input}
				class="min-h-11 flex-1 border-3 border-ink bg-white px-4 placeholder:text-muted"
			/>
			<Button type="submit" variant="ink" disabled={load.status === 'running' || !input.trim()}>
				{m.me_import_button()}
			</Button>
		</div>
		<p id="{id}-hint" class="text-sm text-muted">{m.me_import_hint()}</p>
	</form>

	<div aria-live="polite" class="flex flex-col gap-3">
		{#if load.status === 'running'}
			<Progress
				value={load.progress?.loaded ?? 0}
				max={load.progress?.total ?? 1}
				label={load.progress
					? m.me_import_progress({
							loaded: formatNumber(load.progress.loaded),
							total: formatNumber(load.progress.total),
							user
						})
					: m.me_import_starting({ user })}
			/>
			<div>
				<Button variant="outline" size="sm" onclick={() => load.cancel()}>{m.me_cancel()}</Button>
			</div>
		{:else if load.status === 'done'}
			<p class="border-l-0 font-medium">
				{load.items.length === 0
					? m.me_import_empty({ user })
					: m.me_import_done({
							found: formatNumber(load.items.length),
							added: formatNumber(added),
							user
						})}
				{#if !load.complete}{m.me_import_capped({ count: formatNumber(MAX_PAGES * 20) })}{/if}
			</p>
			{#if skipped > 0}
				<p class="text-sm text-muted">
					{plural(
						skipped,
						m.me_hidden_import_skipped_one({ count: formatNumber(skipped) }),
						m.me_hidden_import_skipped_other({ count: formatNumber(skipped) })
					)}
				</p>
			{/if}
		{:else if load.status === 'error'}
			{#if added > 0}
				<p>{m.me_import_partial({ added: formatNumber(added) })}</p>
			{/if}
			<ApiErrorNotice
				error={load.error}
				notFound={m.me_import_user_not_found({ user })}
				onretry={start}
			/>
		{/if}
	</div>
</div>
