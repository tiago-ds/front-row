<!--
@component
Top bar: wordmark, main navigation (Artists: the search and every artist page; I Was There) and
the language switch.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
	import LanguageSwitch from './LanguageSwitch.svelte';
	import Wordmark from './Wordmark.svelte';

	const meActive = $derived(page.route.id?.startsWith('/me') ?? false);
	const artistsActive = $derived(page.route.id === '/' || !!page.route.id?.startsWith('/artist'));

	const link = (active: boolean) =>
		[
			'inline-flex min-h-11 items-center border-b-4 px-1 font-display text-sm font-extrabold tracking-wide uppercase',
			active ? 'border-pink' : 'border-transparent hover:border-ink'
		].join(' ');
</script>

<header class="border-b-3 border-ink bg-paper">
	<div
		class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6"
	>
		<a href={resolve('/')} class="inline-flex min-h-11 items-center" aria-label={m.app_name()}>
			<Wordmark class="text-2xl sm:text-3xl" />
		</a>
		<nav aria-label={m.nav_label()} class="flex items-center gap-5">
			<!-- The href is resolve('/') plus a hash, which the rule cannot see through. -->
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				href={`${resolve('/')}#search`}
				class={link(artistsActive)}
				aria-current={artistsActive ? 'page' : undefined}
			>
				{m.nav_artists()}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
			<a href={resolve('/me')} class={link(meActive)} aria-current={meActive ? 'page' : undefined}>
				{m.nav_i_was_there()}
			</a>
			<LanguageSwitch />
		</nav>
	</div>
</header>
