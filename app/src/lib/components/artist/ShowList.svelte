<!--
@component
Collapsible list of shows (date, venue, city), each linked to its setlist on setlist.fm.
-->
<script lang="ts">
	import type { Setlist } from '@front-row/core';
	import { formatDate } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import ExternalLink from './ExternalLink.svelte';

	type Props = {
		/** Text of the toggle. */
		summary: string;
		/** Shows to list, in the order given. */
		setlists: Setlist[];
	};

	let { summary, setlists }: Props = $props();
</script>

<details class="group">
	<summary
		class="inline-flex min-h-11 cursor-pointer items-center gap-2 font-display text-sm font-extrabold tracking-wide uppercase"
	>
		<span aria-hidden="true" class="transition-transform group-open:rotate-90">▸</span>
		{summary}
	</summary>
	<ol class="mt-2 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
		{#each setlists as setlist (setlist.id)}
			<li class="flex min-h-11 flex-col justify-center border-b border-line py-1">
				<ExternalLink href={setlist.url}>{formatDate(setlist.date)}</ExternalLink>
				<span class="text-muted">
					{m.artist_show_place({ venue: setlist.venue.name, city: setlist.venue.city.name })}
				</span>
			</li>
		{/each}
	</ol>
</details>
