<!--
@component
Artist page header: name in poster type, disambiguation, link to setlist.fm, and the
Tonight / History tabs.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Artist } from '@front-row/core';
	import { m } from '#lib/paraglide/messages.js';
	import ExternalLink from './ExternalLink.svelte';

	type Props = {
		artist: Artist;
		/** Which tab is the current page. */
		current: 'tonight' | 'history';
	};

	let { artist, current }: Props = $props();

	const tabs = $derived([
		{
			id: 'tonight',
			label: m.artist_tab_tonight(),
			href: resolve('/artist/[mbid]', { mbid: artist.mbid })
		},
		{
			id: 'history',
			label: m.artist_tab_history(),
			href: resolve('/artist/[mbid]/history', { mbid: artist.mbid })
		}
	] as const);
</script>

<header class="flex flex-col gap-6">
	<div class="flex flex-col gap-3">
		<p class="font-display text-xs font-extrabold tracking-widest text-pink uppercase">
			{m.artist_eyebrow()}
		</p>
		<h1
			class="font-display text-5xl leading-[0.9] font-extrabold tracking-tight break-words uppercase sm:text-7xl"
		>
			{artist.name}
		</h1>
		<div class="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-muted">
			{#if artist.disambiguation}
				<span>{artist.disambiguation}</span>
			{/if}
			{#if artist.url}
				<ExternalLink href={artist.url}>{m.artist_on_setlistfm()}</ExternalLink>
			{/if}
		</div>
	</div>
	<nav aria-label={m.artist_tabs_label()} class="flex flex-wrap gap-3">
		{#each tabs as tab (tab.id)}
			<a
				href={tab.href}
				aria-current={tab.id === current ? 'page' : undefined}
				class={[
					'inline-flex min-h-11 items-center border-3 border-ink px-4 font-display text-base leading-none font-extrabold tracking-wide uppercase sm:text-lg',
					tab.id === current ? 'bg-ink text-paper' : 'bg-paper text-ink hover:shadow-poster-sm-pink'
				].join(' ')}
			>
				{tab.label}
			</a>
		{/each}
	</nav>
</header>
