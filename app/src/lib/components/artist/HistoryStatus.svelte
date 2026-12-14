<!--
@component
Where the loading of an artist's setlist history stands: progress while pages arrive, the error
with a retry, and once done how many shows were read plus "load older shows".
-->
<script lang="ts">
	import { formatNumber } from '#lib/format.ts';
	import { Button, Progress, Spinner } from '#lib/components/ui/index.ts';
	import type { ArtistHistory } from '#lib/data/artistHistory.svelte.ts';
	import { plural } from '#lib/data/plural.ts';
	import { m } from '#lib/paraglide/messages.js';
	import ApiErrorState from './ApiErrorState.svelte';

	type Props = { history: ArtistHistory };
	let { history }: Props = $props();

	const loaded = $derived(formatNumber(history.loaded));
	const total = $derived(formatNumber(history.total ?? 0));
</script>

<div aria-live="polite" class="flex flex-col gap-4">
	{#if history.loading}
		{#if history.target === null}
			<Spinner label={m.artist_history_starting()} />
		{:else}
			<Progress
				value={history.loaded}
				max={history.target}
				label={m.loaded_progress({ loaded, total: formatNumber(history.target) })}
			/>
		{/if}
	{:else if history.status === 'error'}
		<ApiErrorState
			error={history.error}
			onRetry={() => history.retry()}
			message={history.loaded > 0 ? m.artist_history_stopped({ loaded }) : m.artist_history_error()}
		/>
	{:else if history.total !== null && history.total > 0}
		<div class="flex flex-wrap items-center gap-x-6 gap-y-3">
			<p class="text-sm text-muted">
				{#if history.hasOlder}
					{m.artist_history_partial({ loaded, total })}
				{:else}
					{plural(
						history.loaded,
						m.artist_history_all_one({ count: loaded }),
						m.artist_history_all_other({ count: loaded })
					)}
				{/if}
			</p>
			{#if history.hasOlder}
				<Button variant="outline" size="sm" onclick={() => history.loadOlder()}>
					{m.artist_load_older()}
				</Button>
			{/if}
		</div>
	{/if}
</div>
