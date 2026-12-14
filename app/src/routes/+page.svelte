<script lang="ts">
	import ArtistSearch from '#lib/components/ArtistSearch.svelte';
	import OverprintShapes from '#lib/components/layout/OverprintShapes.svelte';
	import { resolve } from '$app/paths';
	import { Button, PosterCard } from '#lib/components/ui/index.ts';
	import { m } from '#lib/paraglide/messages.js';
</script>

<svelte:head>
	<title>{m.app_name()}: {m.app_tagline()}</title>
</svelte:head>

<div class="flex flex-col gap-16">
	<section class="grid items-center gap-10 md:grid-cols-[1.4fr_1fr]">
		<div class="flex flex-col gap-6">
			<p class="font-display text-xs font-extrabold tracking-widest text-pink uppercase">
				{m.hero_eyebrow()}
			</p>
			<h1
				class="font-display text-5xl leading-[0.9] font-extrabold tracking-tight uppercase sm:text-7xl"
			>
				{m.hero_title()}
			</h1>
			<p class="max-w-xl text-lg text-muted">{m.hero_lede()}</p>
		</div>
		<OverprintShapes class="mx-auto aspect-square w-1/2 max-w-sm md:w-full" />
	</section>

	<PosterCard as="section" shadow="pink">
		<div id="search" class="scroll-mt-24">
			<ArtistSearch />
		</div>
	</PosterCard>

	<section class="grid gap-8 md:grid-cols-2">
		<PosterCard as="article" shadow="blue" class="flex flex-col items-start gap-4">
			<h2 class="font-display text-2xl font-extrabold uppercase">{m.hero_tonight_title()}</h2>
			<p class="text-muted">{m.hero_tonight_text()}</p>
		</PosterCard>
		<PosterCard as="article" shadow="pink" class="flex flex-col items-start gap-4">
			<h2 class="font-display text-2xl font-extrabold uppercase">{m.hero_iwasthere_title()}</h2>
			<p class="text-muted">{m.hero_iwasthere_text()}</p>
			<Button href={resolve('/me')} variant="pink" size="sm">{m.hero_iwasthere_link()}</Button>
		</PosterCard>
	</section>
</div>
