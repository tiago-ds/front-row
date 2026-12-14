<!--
@component
Map of the cities where the visitor saw shows: blue circles sized by the number of shows, city
names placed next to them. Land comes from world-atlas 110m (loaded lazily). A visually hidden
list repeats the cities.
-->
<script lang="ts">
	import type { GeoPoint } from '@front-row/core';
	import type { GeoPermissibleObjects } from 'd3-geo';
	import { feature } from 'topojson-client';
	import type { GeometryCollection, Topology } from 'topojson-specification';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { layoutShowsMap } from './showsMap.ts';

	type Props = {
		points: GeoPoint[];
		/** Valid shows whose city has no coordinates (mentioned under the map). */
		withoutCoords: number;
		title: string;
	};

	let { points, withoutCoords, title }: Props = $props();

	const id = $props.id();
	let width = $state(0);
	let land = $state.raw<GeoPermissibleObjects | null>(null);
	const height = $derived(Math.round(Math.min(460, Math.max(260, width * 0.6))));
	const layout = $derived(layoutShowsMap(points, land, width, height));
	const description = $derived(
		m.me_map_desc({
			cities: formatNumber(points.length),
			countries: formatNumber(new Set(points.map((p) => p.countryCode)).size)
		})
	);

	$effect(() => {
		let cancelled = false;
		import('world-atlas/land-110m.json').then((module) => {
			if (cancelled) return;
			const topology = (module.default ?? module) as unknown as Topology<{
				land: GeometryCollection;
			}>;
			land = feature(topology, topology.objects.land) as GeoPermissibleObjects;
		});
		return () => {
			cancelled = true;
		};
	});

	const place = (p: GeoPoint) => [p.city, p.state, p.countryName].filter(Boolean).join(', ');
</script>

<figure class="flex flex-col gap-2">
	<div class="w-full border-3 border-ink bg-paper" bind:clientWidth={width}>
		{#if width > 0}
			<svg
				role="img"
				aria-labelledby="{id}-title {id}-desc"
				width={width - 6}
				{height}
				viewBox="0 0 {width - 6} {height}"
				class="block w-full"
			>
				<title id="{id}-title">{title}</title>
				<desc id="{id}-desc">{description}</desc>
				<path d={layout.land} class="fill-track stroke-line" stroke-width="1" />
				{#each layout.points as p (p.point.city + p.point.countryCode + p.point.lat)}
					<circle cx={p.x} cy={p.y} r={p.r} class="fill-blue stroke-white" stroke-width="1.5">
						<title>
							{place(p.point)}: {m.me_map_point({ count: formatNumber(p.point.count) })}
						</title>
					</circle>
				{/each}
				{#each layout.points as p (p.point.city + p.point.countryCode + p.point.lat)}
					{#if p.label}
						<text
							x={p.label.x}
							y={p.label.y}
							text-anchor={p.label.anchor}
							class="fill-ink stroke-paper text-[12px] font-semibold [paint-order:stroke]"
							stroke-width="3"
						>
							{p.point.city}
						</text>
					{/if}
				{/each}
			</svg>
		{/if}
	</div>
	{#if withoutCoords > 0}
		<figcaption class="text-sm text-muted">
			{m.me_map_without_coords({ count: formatNumber(withoutCoords) })}
		</figcaption>
	{/if}
	<ul class="sr-only">
		{#each points as p (p.city + p.countryCode + p.lat)}
			<li>{place(p)}: {m.me_map_point({ count: formatNumber(p.count) })}</li>
		{/each}
	</ul>
</figure>
