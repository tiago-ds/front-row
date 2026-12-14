<!--
@component
Regional songs: per country, each song's chance there (blue bar) against its chance elsewhere
(grey bar). Each row reads as a sentence for screen readers.
-->
<script lang="ts">
	import type { RegionalSongsResult } from '@front-row/core';
	import { formatNumber, formatPercent } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { barPercent } from './shape.ts';

	type Props = { result: RegionalSongsResult };
	let { result }: Props = $props();
</script>

<div class="flex flex-col gap-6">
	<p class="flex flex-wrap gap-4 text-xs font-bold uppercase" aria-hidden="true">
		<span class="inline-flex items-center gap-1.5">
			<span class="size-3 bg-blue"></span>{m.tonight_regional_here()}
		</span>
		<span class="inline-flex items-center gap-1.5">
			<span class="size-3 bg-muted/40"></span>{m.tonight_regional_elsewhere()}
		</span>
	</p>
	<div class="grid gap-6 md:grid-cols-2">
		{#each result.countries as country (country.countryCode)}
			<div class="flex flex-col gap-2">
				<h3 class="font-display text-lg font-extrabold uppercase">
					{m.tonight_regional_country({
						country: country.countryName,
						count: formatNumber(country.shows)
					})}
				</h3>
				<ul class="flex flex-col">
					{#each country.songs as song (song.key)}
						<li class="flex flex-col gap-1 border-b border-line py-2">
							<span class="sr-only">
								{m.tonight_regional_song({
									song: song.title,
									here: formatPercent(song.chance),
									elsewhere: formatPercent(song.chanceElsewhere)
								})}
							</span>
							<span aria-hidden="true" class="flex justify-between gap-3">
								<span class="font-medium break-words">{song.title}</span>
								<span class="text-sm tabular-nums">
									<strong class="text-blue">{formatPercent(song.chance)}</strong>
									/ {formatPercent(song.chanceElsewhere)}
								</span>
							</span>
							<span aria-hidden="true" class="flex flex-col gap-0.5">
								<span class="h-3 bg-track">
									<span class="block h-full bg-blue" style:width="{barPercent(song.chance, 1)}%"
									></span>
								</span>
								<span class="h-1.5 bg-track">
									<span
										class="block h-full bg-muted/40"
										style:width="{barPercent(song.chanceElsewhere, 1)}%"
									></span>
								</span>
							</span>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</div>
</div>
