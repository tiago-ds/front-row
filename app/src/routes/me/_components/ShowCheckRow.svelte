<!--
@component
One show of an artist with a checkbox: ticked means "I was there" (manual way in).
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
</script>

<li
	class={['flex items-stretch border-2 border-ink', checked ? 'bg-pink/15' : 'bg-white'].join(' ')}
>
	<label for="{id}-check" class="flex min-h-11 flex-1 cursor-pointer items-center gap-3 px-3 py-2">
		<input
			id="{id}-check"
			type="checkbox"
			{checked}
			onchange={() => ontoggle(setlist)}
			class="size-5 shrink-0 accent-pink"
		/>
		<span class="flex min-w-0 flex-col">
			<span class="font-display font-extrabold">{formatDate(setlist.date)}</span>
			<span class="truncate text-sm">
				{setlist.venue.name}, {setlist.venue.city.name}, {setlist.venue.city.countryName}
			</span>
			<span class="text-xs text-muted">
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
		class="flex min-w-11 items-center border-l-2 border-dashed border-ink px-3 text-xs font-semibold text-blue underline-offset-2 hover:underline"
	>
		setlist.fm<span class="sr-only"> ({m.me_opens_new_tab()})</span>
	</a>
</li>
