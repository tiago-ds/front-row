<!--
@component
One artist of the /me Artists list: a link to the artist's I Was There page (name, years, shows)
with a "Hide" action beside it that leaves the artist out of the summary.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ArtistSeen } from '#lib/data/me/shape.ts';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = { seen: ArtistSeen; onhide: () => void };
	let { seen, onhide }: Props = $props();
</script>

<div class="flex border-3 border-ink bg-white has-[a:hover]:shadow-poster-sm-blue">
	<a
		href={resolve('/me/artist/[mbid]', { mbid: seen.artist.mbid })}
		class="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3"
	>
		<span class="flex min-w-0 flex-col">
			<span class="truncate font-display text-lg font-extrabold uppercase">
				{seen.artist.name}
			</span>
			<span class="text-sm text-muted">
				{seen.first === seen.last
					? formatDate(seen.first)
					: m.me_artist_span({
							first: formatDate(seen.first, { year: 'numeric' }),
							last: formatDate(seen.last, { year: 'numeric' })
						})}
			</span>
		</span>
		<span class="flex flex-col items-end">
			<span class="font-display text-2xl leading-none font-extrabold text-blue">
				{formatNumber(seen.shows)}
			</span>
			<span class="text-xs text-muted">{m.me_stat_shows()}</span>
		</span>
	</a>
	<button
		type="button"
		onclick={onhide}
		aria-label={m.me_hidden_hide_label({ artist: seen.artist.name })}
		class="flex min-h-11 min-w-11 shrink-0 items-center justify-center border-l-3 border-ink px-3 font-display text-xs font-extrabold tracking-wide text-muted uppercase hover:bg-ink hover:text-paper"
	>
		{m.me_hidden_hide()}
	</button>
</div>
