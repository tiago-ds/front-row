<!--
@component
Where the loading of the moments' artist histories stands: progress by artist, the error with a
retry, and the artists whose history was cut at the page cap.
-->
<script lang="ts">
	import { Progress } from '#lib/components/ui/index.ts';
	import type { MomentHistories } from '#lib/data/me/momentHistories.svelte.ts';
	import { MOMENTS_MAX_PAGES } from '#lib/data/me/moments.ts';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import ApiErrorNotice from './ApiErrorNotice.svelte';

	type Props = { loader: MomentHistories };
	let { loader }: Props = $props();
</script>

<div aria-live="polite" class="flex flex-col gap-3">
	{#if loader.status === 'loading'}
		<Progress
			value={loader.done}
			max={Math.max(1, loader.total)}
			label={m.me_moments_loading({
				done: formatNumber(loader.done),
				total: formatNumber(loader.total)
			})}
		/>
	{:else if loader.status === 'error'}
		<ApiErrorNotice error={loader.error} onretry={() => loader.retry()} />
	{/if}
	{#if loader.cut.length > 0}
		<p class="text-sm text-muted">
			{m.me_moments_cut({
				artists: loader.cut.map((artist) => artist.name).join(', '),
				shows: formatNumber(MOMENTS_MAX_PAGES * 20)
			})}
		</p>
	{/if}
</div>
