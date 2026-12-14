<!--
@component
Where in the show each song is played: one row per song, one column per slice of the main set
(start to end) plus the encore; darker blue means more of the song's plays fall there.
SVG measured from its container, with a visually hidden table of the counts.
-->
<script lang="ts">
	import type { PositionMatrixResult } from '@front-row/core';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { heatOpacity, heatmapRows, truncate } from './shape.ts';

	type Props = {
		matrix: PositionMatrixResult;
		/** Most played songs to show. */
		limit?: number;
	};

	let { matrix, limit = 25 }: Props = $props();

	const uid = $props.id();
	let width = $state(0);

	const rows = $derived(heatmapRows(matrix, limit));
	const rowH = 24;
	const top = 22;
	const gap = 8;
	const labelW = $derived(Math.round(Math.min(200, Math.max(96, width * 0.34))));
	const cellW = $derived(Math.max(4, (width - labelW - gap * 2) / (matrix.bins + 1)));
	const encoreX = $derived(labelW + gap + matrix.bins * cellW + gap);
	const height = $derived(top + rows.length * rowH);
	const maxChars = $derived(Math.max(6, Math.floor((labelW - 8) / 6.8)));

	const binIndexes = $derived(Array.from({ length: matrix.bins }, (_, i) => i));

	const binLabel = (i: number) =>
		m.tonight_positions_bin({
			from: formatNumber(Math.round((i * 100) / matrix.bins)),
			to: formatNumber(Math.round(((i + 1) * 100) / matrix.bins))
		});
</script>

<div class="flex flex-col gap-2">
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
				<title id="{uid}-title">{m.tonight_positions_eyebrow()}</title>
				<desc id="{uid}-desc">{m.tonight_positions_desc()}</desc>
				<g class="fill-muted text-[0.6875rem] font-bold uppercase">
					<text x={labelW + gap} y={top - 8}>{m.tonight_positions_start()}</text>
					<text x={labelW + gap + matrix.bins * cellW} y={top - 8} text-anchor="end">
						{m.tonight_positions_end()}
					</text>
					<text x={encoreX + cellW / 2} y={top - 8} text-anchor="middle">
						{m.tonight_positions_encore_short()}
					</text>
				</g>
				{#each rows as row, r (row.key)}
					{@const y = top + r * rowH}
					<g>
						<text x={0} y={y + rowH / 2} dominant-baseline="central" class="fill-ink text-xs">
							<title>{row.title}</title>
							{truncate(row.title, maxChars)}
						</text>
						{#each row.counts as count, i (i)}
							<rect
								x={labelW + gap + i * cellW + 1}
								y={y + 2}
								width={Math.max(1, cellW - 2)}
								height={rowH - 4}
								class={count > 0 ? 'fill-blue' : 'fill-track'}
								fill-opacity={count > 0 ? heatOpacity(count, row.plays) : 1}
							/>
						{/each}
						<rect
							x={encoreX + 1}
							y={y + 2}
							width={Math.max(1, cellW - 2)}
							height={rowH - 4}
							class={row.encore > 0 ? 'fill-blue' : 'fill-track'}
							fill-opacity={row.encore > 0 ? heatOpacity(row.encore, row.plays) : 1}
						/>
					</g>
				{/each}
			</svg>
		{/if}
	</div>
	{#if rows.length < matrix.rows.length}
		<p class="text-sm text-muted">
			{m.tonight_positions_limited({ count: formatNumber(rows.length) })}
		</p>
	{/if}
	<!-- A table ignores the sr-only size, so a wrapper clips it. -->
	<div class="sr-only">
		<table>
			<caption>{m.tonight_positions_eyebrow()}</caption>
			<thead>
				<tr>
					<th scope="col">{m.artist_song()}</th>
					{#each binIndexes as i (i)}
						<th scope="col">{binLabel(i)}</th>
					{/each}
					<th scope="col">{m.tonight_positions_encore()}</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.key)}
					<tr>
						<th scope="row">{row.title}</th>
						{#each row.counts as count, i (i)}
							<td>{formatNumber(count)}</td>
						{/each}
						<td>{formatNumber(row.encore)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>
