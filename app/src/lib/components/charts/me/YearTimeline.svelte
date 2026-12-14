<!--
@component
Attended shows per year as blue bars, every year between the first and the latest show. A visually
hidden table repeats the counts.
-->
<script lang="ts">
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { fillYears, layoutTimeline } from './timeline.ts';

	type Props = {
		perYear: { year: number; count: number }[];
		title: string;
	};

	let { perYear, title }: Props = $props();

	const id = $props.id();
	let width = $state(0);
	const height = 180;
	const top = 18;
	const bottom = 22;
	const bars = $derived(layoutTimeline(perYear, width, height - top - bottom));
	const busiest = $derived(
		fillYears(perYear).reduce((a, b) => (b.count > a.count ? b : a), { year: 0, count: 0 })
	);
	const description = $derived(
		perYear.length === 0
			? ''
			: m.me_timeline_desc({
					from: String(perYear[0].year),
					to: String(perYear[perYear.length - 1].year),
					year: String(busiest.year),
					count: formatNumber(busiest.count)
				})
	);
</script>

<figure class="flex flex-col gap-2">
	<div class="w-full" bind:clientWidth={width}>
		{#if width > 0}
			<svg
				role="img"
				aria-labelledby="{id}-title {id}-desc"
				{width}
				{height}
				viewBox="0 0 {width} {height}"
				class="block w-full"
			>
				<title id="{id}-title">{title}</title>
				<desc id="{id}-desc">{description}</desc>
				<line
					x1="0"
					x2={width}
					y1={height - bottom}
					y2={height - bottom}
					class="stroke-ink"
					stroke-width="2"
				/>
				{#each bars as bar (bar.year)}
					<g transform="translate({bar.x},{top})">
						<rect y={bar.y} width={bar.width} height={bar.height} class="fill-blue" />
						{#if bar.count > 0 && bar.width >= 14}
							<text
								x={bar.width / 2}
								y={bar.y - 4}
								text-anchor="middle"
								class="fill-ink font-display text-[12px] font-extrabold"
							>
								{formatNumber(bar.count)}
							</text>
						{/if}
						{#if bar.showLabel}
							<text
								x={bar.width / 2}
								y={height - top - bottom + 16}
								text-anchor="middle"
								class="fill-muted text-[11px]"
							>
								{bar.year}
							</text>
						{/if}
					</g>
				{/each}
			</svg>
		{/if}
	</div>
	<!-- A table ignores the sr-only size, so a wrapper clips it. -->
	<div class="sr-only">
		<table>
			<caption>{title}</caption>
			<thead>
				<tr><th scope="col">{m.me_timeline_year()}</th><th scope="col">{m.me_stat_shows()}</th></tr>
			</thead>
			<tbody>
				{#each perYear as row (row.year)}
					<tr><th scope="row">{row.year}</th><td>{formatNumber(row.count)}</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</figure>
