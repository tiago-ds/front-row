<!--
@component
Debuts and returns as ticket stubs: song, date and venue linked to setlist.fm, and for returns
the gap (shows and days) in the stub's tear-off.
-->
<script lang="ts">
	import type { DebutsAndReturnsResult, Setlist, SongEvent } from '@front-row/core';
	import ExternalLink from '#lib/components/artist/ExternalLink.svelte';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		result: DebutsAndReturnsResult;
		/** Shows counted as recent (the statistic's `recent` option). */
		recent: number;
		setlistFor: (id: string) => Setlist | undefined;
	};

	let { result, recent, setlistFor }: Props = $props();
</script>

{#snippet stub(event: SongEvent, kind: 'debut' | 'return')}
	{@const show = setlistFor(event.setlistId)}
	<li class="flex border-2 border-ink bg-white">
		<div class="min-w-0 flex-1 px-3 py-2">
			<p class="font-bold break-words">{event.title}</p>
			<p class="text-sm text-muted">
				{#if show}
					<ExternalLink href={show.url}>{formatDate(event.date)}</ExternalLink>
					· {show.venue.name}, {show.venue.city.name}
				{:else}
					{formatDate(event.date)}
				{/if}
			</p>
			{#if kind === 'return' && event.gapDays !== undefined}
				<p class="text-sm">{m.tonight_return_days({ days: formatNumber(event.gapDays) })}</p>
			{/if}
		</div>
		<div
			class="flex w-20 shrink-0 flex-col items-center justify-center border-l-2 border-dashed border-ink px-1 text-center"
		>
			{#if kind === 'return' && event.gapShows !== undefined}
				<span class="font-display text-2xl leading-none font-extrabold text-blue">
					{formatNumber(event.gapShows)}
				</span>
				<span class="text-[0.6875rem] leading-tight font-bold uppercase">
					{m.tonight_return_gap_unit()}
				</span>
			{:else}
				<span class="font-display text-sm leading-none font-extrabold text-pink uppercase">
					{m.tonight_debut_badge()}
				</span>
			{/if}
		</div>
	</li>
{/snippet}

<div class="grid gap-6 md:grid-cols-2">
	<div class="flex flex-col gap-3">
		<h3 class="font-display text-lg font-extrabold uppercase">{m.tonight_debuts()}</h3>
		{#if result.debuts.length}
			<ul class="flex flex-col gap-2">
				{#each result.debuts as event (event.key + event.setlistId)}
					{@render stub(event, 'debut')}
				{/each}
			</ul>
		{:else}
			<p class="text-muted">{m.tonight_debuts_none({ recent: formatNumber(recent) })}</p>
		{/if}
	</div>
	<div class="flex flex-col gap-3">
		<h3 class="font-display text-lg font-extrabold uppercase">{m.tonight_returns()}</h3>
		{#if result.returns.length}
			<ul class="flex flex-col gap-2">
				{#each result.returns as event (event.key + event.setlistId)}
					{@render stub(event, 'return')}
				{/each}
			</ul>
		{:else}
			<p class="text-muted">{m.tonight_returns_none({ recent: formatNumber(recent) })}</p>
		{/if}
	</div>
</div>
