<!--
@component
Debuts and returns as ticket stubs: song, date and venue linked to setlist.fm, and for returns
the gap (shows and days) in the stub's tear-off. Debuts of the same show share one stub, the show
written once above its songs.
-->
<script lang="ts">
	import type { DebutsAndReturnsResult, Setlist, SongEvent } from '@front-row/core';
	import ExternalLink from '#lib/components/artist/ExternalLink.svelte';
	import { groupInOrder } from '#lib/data/groups.ts';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		result: DebutsAndReturnsResult;
		/** Shows counted as recent (the statistic's `recent` option). */
		recent: number;
		setlistFor: (id: string) => Setlist | undefined;
	};

	let { result, recent, setlistFor }: Props = $props();

	const debutShows = $derived(groupInOrder(result.debuts, (event) => event.setlistId));
</script>

{#snippet showLine(event: SongEvent)}
	{@const show = setlistFor(event.setlistId)}
	{#if show}
		<ExternalLink href={show.url}>{formatDate(event.date)}</ExternalLink>
		· {show.venue.name}, {show.venue.city.name}
	{:else}
		{formatDate(event.date)}
	{/if}
{/snippet}

{#snippet showStub(events: SongEvent[])}
	<li class="flex min-h-32 border-2 border-ink bg-white">
		<div class="min-w-0 flex-1 px-3 py-2">
			<h4 class="text-sm font-normal text-muted">{@render showLine(events[0])}</h4>
			<ul class="mt-1 flex flex-col">
				{#each events as event (event.key)}
					<li class="font-bold break-words">{event.title}</li>
				{/each}
			</ul>
		</div>
		<div
			class="flex w-20 shrink-0 flex-col items-center justify-center border-l-2 border-dashed border-ink px-1 text-center"
		>
			<span class="font-display text-2xl leading-none font-extrabold text-blue">
				{formatNumber(events.length)}
			</span>
			<span class="font-display text-sm leading-none font-extrabold text-pink uppercase">
				{m.tonight_debut_badge()}
			</span>
		</div>
	</li>
{/snippet}

{#snippet stub(event: SongEvent, kind: 'debut' | 'return')}
	<li class="flex min-h-32 border-2 border-ink bg-white">
		<div class="min-w-0 flex-1 px-3 py-2">
			<p class="font-bold break-words">{event.title}</p>
			<p class="text-sm text-muted">{@render showLine(event)}</p>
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
				{#each debutShows as show (show.key)}
					{#if show.items.length > 1}
						{@render showStub(show.items)}
					{:else}
						{@render stub(show.items[0], 'debut')}
					{/if}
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
