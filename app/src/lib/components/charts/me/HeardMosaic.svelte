<!--
@component
Heard mosaic (statistic 11): one square per catalog song, album by album. Filled blue: heard
live; outlined: still waiting. A visually hidden list repeats the data for screen readers.
-->
<script lang="ts">
	import type { HeardMosaicResult } from '@front-row/core';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { layoutMosaic } from './mosaic.ts';

	type Props = {
		mosaic: HeardMosaicResult;
		/** Accessible name of the chart. */
		title: string;
	};

	let { mosaic, title }: Props = $props();

	const id = $props.id();
	let width = $state(0);
	const cell = $derived(width < 480 ? 20 : 24);
	const layout = $derived(layoutMosaic(mosaic.albums, width, { cell, gap: 4 }));
	const description = $derived(
		m.me_mosaic_desc({
			heard: formatNumber(mosaic.heard),
			total: formatNumber(mosaic.total)
		})
	);
</script>

<figure class="flex flex-col gap-3">
	<div class="w-full" bind:clientWidth={width}>
		{#if width > 0}
			<svg
				role="img"
				aria-labelledby="{id}-title {id}-desc"
				width={layout.width}
				height={layout.height}
				viewBox="0 0 {layout.width} {layout.height}"
				class="block max-w-full overflow-visible"
			>
				<title id="{id}-title">{title}</title>
				<desc id="{id}-desc">{description}</desc>
				{#each layout.rows as row (row.album.mbid)}
					<text
						x="0"
						y={row.labelY}
						class="fill-ink font-display text-[13px] font-extrabold uppercase"
					>
						{row.album.title}{row.album.year ? ` · ${row.album.year}` : ''}
						<tspan dx="8" class="fill-muted font-sans text-[12px] font-normal normal-case">
							{m.me_mosaic_album_count({
								heard: formatNumber(row.heard),
								total: formatNumber(row.cells.length)
							})}
						</tspan>
					</text>
					{#each row.cells as c (c.track.key)}
						<rect
							x={c.heard ? c.x : c.x + 1}
							y={c.heard ? c.y : c.y + 1}
							width={c.heard ? layout.cell : layout.cell - 2}
							height={c.heard ? layout.cell : layout.cell - 2}
							class={c.heard ? 'fill-blue' : 'fill-white stroke-blue'}
							stroke-width={c.heard ? 0 : 2}
						>
							<title>
								{c.track.title}: {c.heard
									? m.me_mosaic_heard_times({ count: formatNumber(c.track.timesHeard) })
									: m.me_mosaic_waiting()}
							</title>
						</rect>
					{/each}
				{/each}
			</svg>
		{/if}
	</div>
	<div class="sr-only">
		<p>{description}</p>
		{#each mosaic.albums as album (album.mbid)}
			<p>{album.title}{album.year ? ` (${album.year})` : ''}</p>
			<ul>
				{#each album.tracks as track (track.key)}
					<li>
						{track.title}: {track.timesHeard > 0
							? m.me_mosaic_heard_times({ count: formatNumber(track.timesHeard) })
							: m.me_mosaic_waiting()}
					</li>
				{/each}
			</ul>
		{/each}
	</div>
	<figcaption class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
		<span class="inline-flex items-center gap-2">
			<span aria-hidden="true" class="inline-block size-4 bg-blue"
			></span>{m.me_mosaic_legend_heard()}
		</span>
		<span class="inline-flex items-center gap-2">
			<span aria-hidden="true" class="inline-block size-4 border-2 border-blue bg-white"></span>
			{m.me_mosaic_legend_waiting()}
		</span>
		<span>{m.me_mosaic_legend_order()}</span>
	</figcaption>
</figure>
