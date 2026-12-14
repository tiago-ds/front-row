<script lang="ts">
	import '../app.css';
	import { QueryClientProvider } from '@tanstack/svelte-query';
	import favicon from '#lib/assets/favicon.svg';
	import SiteFooter from '#lib/components/layout/SiteFooter.svelte';
	import SiteHeader from '#lib/components/layout/SiteHeader.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { createQueryClient } from '#lib/query.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const queryClient = createQueryClient();

	$effect(() => {
		document.documentElement.lang = getLocale();
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>{m.app_name()}</title>
</svelte:head>

<QueryClientProvider client={queryClient}>
	<a
		href="#content"
		class="sr-only z-50 border-3 border-ink bg-pink px-4 py-2 font-display font-extrabold uppercase focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
	>
		{m.skip_to_content()}
	</a>
	<div class="flex min-h-dvh flex-col">
		<SiteHeader />
		<main
			id="content"
			tabindex="-1"
			class="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14"
		>
			{@render children()}
		</main>
		<SiteFooter />
	</div>
</QueryClientProvider>
