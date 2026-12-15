<!--
@component
The moments section of /me: the strongest moments across the visitor's shows (statistic 18
`highlights`) as small cards, one sentence each with the show under it.
-->
<script lang="ts">
	import { showMoments, type Setlist } from '@front-row/core';
	import { EmptyState, SectionHeading } from '#lib/components/ui/index.ts';
	import { attempt } from '#lib/data/attempt.ts';
	import { createMomentHistories } from '#lib/data/me/momentHistories.svelte.ts';
	import { momentLabel, momentSentence } from '#lib/data/me/moments.ts';
	import { formatDate } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import MomentBadge from './MomentBadge.svelte';
	import MomentsStatus from './MomentsStatus.svelte';

	type Props = {
		setlists: Setlist[];
		/** Name the artist under each moment (the list has several artists). */
		showArtist: boolean;
	};
	let { setlists, showArtist }: Props = $props();

	const loader = createMomentHistories(() => setlists);
	const moments = $derived(
		loader.histories.size > 0 ? attempt(() => showMoments(setlists, loader.histories)) : null
	);
	const highlights = $derived(moments?.ok ? moments.value.highlights : []);
</script>

<section aria-labelledby="moments" class="flex flex-col gap-5">
	<SectionHeading id="moments" title={m.me_moments_title()} lede={m.me_moments_lede()} />
	{#if moments && !moments.ok}
		<EmptyState tone="error" title={m.error_title()} message={m.me_stat_unavailable()} />
	{:else if highlights.length > 0}
		<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each highlights as highlight (highlight.setlistId + highlight.moment.kind + ('key' in highlight.moment ? highlight.moment.key : ''))}
				<li class="flex flex-col gap-1.5 border-2 border-ink bg-white px-4 py-3">
					<span>
						<MomentBadge kind={highlight.moment.kind} label={momentLabel(highlight.moment)} />
					</span>
					<p class="leading-snug font-semibold">{momentSentence(highlight.moment)}</p>
					<p class="text-sm text-muted">
						{[
							formatDate(highlight.date),
							showArtist ? highlight.artist.name : '',
							highlight.venue.name,
							highlight.venue.city.name
						]
							.filter(Boolean)
							.join(' · ')}
					</p>
				</li>
			{/each}
		</ul>
	{:else if loader.status === 'done'}
		<p class="text-muted">{m.me_moments_none()}</p>
	{:else}
		<p class="text-muted">{m.me_moments_empty()}</p>
	{/if}
	<MomentsStatus {loader} />
</section>
