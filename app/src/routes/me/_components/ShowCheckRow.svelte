<!--
@component
One show of an artist as a compact row with a checkbox: ticked means "I was there" (manual way
in). The whole row is the checkbox's label; the setlist.fm link sits beside it, so it never
toggles the checkbox.
-->
<script lang="ts">
	import type { Setlist } from '@front-row/core';
	import { countedSongs } from '@front-row/core';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = { setlist: Setlist; checked: boolean; ontoggle: (setlist: Setlist) => void };

	let { setlist, checked, ontoggle }: Props = $props();

	const id = $props.id();
	const songs = $derived(countedSongs(setlist).length);
	const place = $derived(
		[setlist.venue.city.name, setlist.venue.city.countryName].filter(Boolean).join(', ')
	);
</script>

<li class="relative">
	<label
		for="{id}-check"
		class={[
			'flex min-h-12 cursor-pointer items-center gap-3 border-l-4 py-2 pr-16 pl-2 focus-within:outline-3 focus-within:-outline-offset-3 focus-within:outline-blue',
			checked ? 'border-blue bg-blue/10' : 'border-transparent hover:bg-track'
		].join(' ')}
	>
		<input
			id="{id}-check"
			data-setlist-id={setlist.id}
			type="checkbox"
			{checked}
			onchange={() => ontoggle(setlist)}
			class="size-5 shrink-0 accent-blue focus:outline-none"
		/>
		<time
			datetime={setlist.date}
			class="flex w-10 shrink-0 flex-col items-center leading-none tabular-nums"
		>
			<span aria-hidden="true" class="font-display text-lg font-extrabold">
				{formatDate(setlist.date, { day: 'numeric' })}
			</span>
			<span aria-hidden="true" class="text-[11px] font-semibold text-muted uppercase">
				{formatDate(setlist.date, { month: 'short' }).replace('.', '')}
			</span>
			<span class="sr-only">{formatDate(setlist.date)}</span>
		</time>
		<span class="flex min-w-0 flex-1 flex-col">
			<span class="flex min-w-0 flex-col text-sm sm:flex-row sm:gap-1">
				<span class="truncate font-semibold">
					{setlist.venue.name}<span class="hidden sm:inline">,</span>
				</span>
				<span class="truncate text-muted">{place}</span>
			</span>
			<span class="truncate text-xs text-muted">
				{setlist.tour ? `${setlist.tour} · ` : ''}{songs > 0
					? m.me_show_songs({ count: formatNumber(songs) })
					: m.me_show_no_setlist()}
			</span>
		</span>
	</label>
	<a
		href={setlist.url}
		target="_blank"
		rel="external noopener noreferrer"
		class="absolute inset-y-0 right-0 flex w-16 items-center justify-center text-xs font-semibold text-blue underline-offset-2 hover:underline focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-blue"
	>
		setlist.fm<span class="sr-only"> ({m.me_opens_new_tab()}, {formatDate(setlist.date)})</span>
	</a>
</li>
