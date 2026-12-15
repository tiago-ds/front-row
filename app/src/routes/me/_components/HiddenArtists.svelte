<!--
@component
The "Hidden artists" section of /me: the artists left out of the summary, with their saved shows
and a "Show again" action each.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button, SectionHeading } from '#lib/components/ui/index.ts';
	import { attendedList } from '#lib/data/me/attended.svelte.ts';
	import { hiddenArtistRows } from '#lib/data/me/hidden.ts';
	import { plural } from '#lib/data/plural.ts';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';

	const list = attendedList();
	const rows = $derived(hiddenArtistRows(list.hidden, list.setlists));
</script>

<section aria-labelledby="hidden" class="flex flex-col gap-4">
	<SectionHeading
		id="hidden"
		size={3}
		title={m.me_hidden_title({ count: formatNumber(rows.length) })}
		lede={m.me_hidden_lede()}
	/>
	<ul class="flex flex-col border-y-2 border-ink">
		{#each rows as row (row.mbid)}
			<li
				class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-2 last:border-b-0"
			>
				<span class="flex min-w-0 flex-col">
					<a
						href={resolve('/me/artist/[mbid]', { mbid: row.mbid })}
						class="truncate font-display font-extrabold uppercase underline-offset-4 hover:underline"
					>
						{row.name}
					</a>
					<span class="text-sm text-muted">
						{plural(
							row.shows,
							m.me_hidden_shows_one({ count: formatNumber(row.shows) }),
							m.me_hidden_shows_other({ count: formatNumber(row.shows) })
						)}
					</span>
				</span>
				<Button
					variant="outline"
					size="sm"
					aria-label={m.me_hidden_show_again_label({ artist: row.name })}
					onclick={() => list.unhide(row.mbid)}
				>
					{m.me_hidden_show_again()}
				</Button>
			</li>
		{/each}
	</ul>
</section>
