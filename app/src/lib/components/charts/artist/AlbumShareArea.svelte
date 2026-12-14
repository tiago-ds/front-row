<!--
@component
Album share by year: a 100% stacked area of each year's song plays by studio album (blue, darker
for older albums), other originals (grey) and covers (pink), bands labelled in place where they
are thick enough. Measured from its container; bands too thin for a label get a key below, and a
visually hidden table carries every share.
-->
<script lang="ts">
	import { formatPercent } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { shareGeometry, type BandPaint, type ShareSeries } from './shape.ts';

	type Props = { series: ShareSeries };
	let { series }: Props = $props();

	const uid = $props.id();
	let width = $state(0);
	const height = $derived(width < 480 ? 260 : 340);

	const geometry = $derived(shareGeometry(series, width, height));
	const unlabelled = $derived(geometry.bands.filter((band) => !band.labelAt));

	const fills: Record<BandPaint['fill'], string> = {
		blue: 'fill-blue',
		muted: 'fill-muted',
		pink: 'fill-pink'
	};
	const swatches: Record<BandPaint['fill'], string> = {
		blue: 'bg-blue',
		muted: 'bg-muted',
		pink: 'bg-pink'
	};
</script>

<div class="flex flex-col gap-3">
	<div bind:clientWidth={width} class="w-full">
		{#if width > 0}
			<svg
				{width}
				{height}
				viewBox="0 0 {width} {height}"
				role="img"
				aria-labelledby="{uid}-title"
				aria-describedby="{uid}-desc"
				class="block w-full"
			>
				<title id="{uid}-title">{m.history_share_eyebrow()}</title>
				<desc id="{uid}-desc">{m.history_share_desc()}</desc>
				{#each geometry.bands as band (band.key)}
					<path
						d={band.path}
						class={[fills[band.paint.fill], 'stroke-white'].join(' ')}
						fill-opacity={band.paint.opacity}
						stroke-width="1.5"
					/>
				{/each}
				{#each geometry.bands as band (band.key)}
					{#if band.labelAt}
						<text
							x={band.labelAt.x}
							y={band.labelAt.y}
							dominant-baseline="central"
							class={[
								'text-xs font-bold',
								band.paint.text === 'white' ? 'fill-white' : 'fill-ink'
							].join(' ')}
						>
							{band.labelAt.text}
						</text>
					{/if}
				{/each}
				<g class="fill-muted text-[0.6875rem]">
					{#each geometry.yTicks as tick (tick.value)}
						<text
							x={geometry.inner.left - 6}
							y={tick.y}
							text-anchor="end"
							dominant-baseline="central"
						>
							{formatPercent(tick.value)}
						</text>
					{/each}
					{#each geometry.xTicks as tick (tick.year)}
						<text x={tick.x} y={height - 8} text-anchor="middle">{tick.year}</text>
					{/each}
				</g>
				<line
					x1={geometry.inner.left}
					x2={geometry.inner.left + geometry.inner.width}
					y1={geometry.inner.top + geometry.inner.height}
					y2={geometry.inner.top + geometry.inner.height}
					class="stroke-ink"
					stroke-width="2"
				/>
			</svg>
		{/if}
	</div>
	{#if unlabelled.length}
		<ul class="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-hidden="true">
			{#each unlabelled as band (band.key)}
				<li class="inline-flex items-center gap-1.5">
					<span
						class={['size-3 shrink-0', swatches[band.paint.fill]].join(' ')}
						style:opacity={band.paint.fill === 'muted' ? 0.3 : band.paint.opacity}
					></span>
					{band.label}{band.year ? ` (${band.year})` : ''}
				</li>
			{/each}
		</ul>
	{/if}
	<!-- A table ignores the sr-only size, so a wrapper clips it. -->
	<div class="sr-only">
		<table>
			<caption>{m.history_share_desc()}</caption>
			<thead>
				<tr>
					<th scope="col">{m.history_share_year()}</th>
					{#each series.keys as key (key.key)}
						<th scope="col">{key.label}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each series.rows as row (row.year)}
					<tr>
						<th scope="row">{row.year}</th>
						{#each series.keys as key (key.key)}
							<td>{formatPercent(row.shares[key.key] ?? 0)}</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>
