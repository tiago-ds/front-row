<!--
@component
Variation index: the mean similarity as a big number, a small blue line of each show's
similarity to the one before (dashed ink line at the mean, the most different show in pink),
and a visually hidden list of the points linked to setlist.fm.
-->
<script lang="ts">
	import type { Setlist, VariationIndexResult } from '@front-row/core';
	import ExternalLink from '#lib/components/artist/ExternalLink.svelte';
	import { Stat } from '#lib/components/ui/index.ts';
	import { formatDate, formatPercent } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { lowestPoint, sparklineGeometry } from './shape.ts';

	type Props = {
		result: VariationIndexResult;
		/** Finds a setlist by id, for links. */
		setlistFor: (id: string) => Setlist | undefined;
	};

	let { result, setlistFor }: Props = $props();

	const uid = $props.id();
	let width = $state(0);
	const height = 80;

	const geometry = $derived(sparklineGeometry(result.series, result.mean, width, height));
	const lowest = $derived(lowestPoint(result.series));
	const lowestShow = $derived(lowest ? setlistFor(lowest.setlistId) : undefined);
</script>

<div class="flex flex-col gap-5">
	{#if result.mean !== null}
		<Stat value={formatPercent(result.mean)} label={m.tonight_variation_stat()} tone="blue" />
	{/if}
	{#if result.series.length > 1}
		<div bind:clientWidth={width} class="w-full">
			{#if width > 0}
				<svg
					{width}
					{height}
					viewBox="0 0 {width} {height}"
					role="img"
					aria-labelledby="{uid}-title"
					aria-describedby="{uid}-desc"
					class="block w-full overflow-visible"
				>
					<title id="{uid}-title">{m.tonight_variation_eyebrow()}</title>
					<desc id="{uid}-desc">{m.tonight_variation_desc()}</desc>
					<line x1={0} x2={width} y1={height - 6} y2={height - 6} class="stroke-line" />
					{#if geometry.meanY !== null}
						<line
							x1={0}
							x2={width}
							y1={geometry.meanY}
							y2={geometry.meanY}
							class="stroke-ink"
							stroke-dasharray="4 4"
							stroke-width="1"
						/>
					{/if}
					<path
						d={geometry.path}
						class="fill-none stroke-blue"
						stroke-width="3"
						stroke-linejoin="round"
					/>
					{#each geometry.points as p (p.point.setlistId)}
						<circle
							cx={p.x}
							cy={p.y}
							r={p.point === lowest ? 5 : 2.5}
							class={p.point === lowest ? 'fill-pink stroke-ink' : 'fill-blue'}
							stroke-width={p.point === lowest ? 2 : 0}
						/>
					{/each}
				</svg>
			{/if}
		</div>
	{/if}
	{#if lowest && result.series.length > 1}
		<p class="text-sm">
			<span
				class="mr-1 inline-block size-3 border-2 border-ink bg-pink align-middle"
				aria-hidden="true"
			></span>
			{m.tonight_variation_lowest({
				date: formatDate(lowest.date),
				percent: formatPercent(lowest.similarity)
			})}
			{#if lowestShow}
				<ExternalLink href={lowestShow.url}>{lowestShow.venue.name}</ExternalLink>
			{/if}
		</p>
	{/if}
	<ol class="sr-only" aria-label={m.tonight_variation_desc()}>
		{#each result.series as point (point.setlistId)}
			{@const show = setlistFor(point.setlistId)}
			<li>
				{#if show}
					<a href={show.url} rel="external">{formatDate(point.date)}</a>:
				{:else}
					{formatDate(point.date)}:
				{/if}
				{formatPercent(point.similarity)}
			</li>
		{/each}
	</ol>
</div>
