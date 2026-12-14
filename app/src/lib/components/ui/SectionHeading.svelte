<!--
@component
Section title in Rubik caps with an optional eyebrow and lede; extra content (actions) goes in `children`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		title: string;
		eyebrow?: string;
		lede?: string;
		/** Heading level, for the document outline. */
		level?: 1 | 2 | 3;
		/** Visual size, when it should differ from the level (defaults to the level). */
		size?: 1 | 2 | 3;
		id?: string;
		children?: Snippet;
	};

	let { title, eyebrow, lede, level = 2, size, id, children }: Props = $props();

	const sizes = {
		1: 'text-4xl sm:text-6xl',
		2: 'text-2xl sm:text-3xl',
		3: 'text-lg sm:text-xl'
	} as const;
</script>

<header class="flex flex-wrap items-end justify-between gap-4">
	<div class="flex max-w-3xl flex-col gap-2">
		{#if eyebrow}
			<p class="font-display text-xs font-extrabold tracking-widest text-pink uppercase">
				{eyebrow}
			</p>
		{/if}
		<svelte:element
			this={`h${level}`}
			{id}
			class={[
				'font-display leading-[0.95] font-extrabold tracking-tight uppercase',
				sizes[size ?? level]
			].join(' ')}
		>
			{title}
		</svelte:element>
		{#if lede}
			<p class="text-base text-muted sm:text-lg">{lede}</p>
		{/if}
	</div>
	{#if children}
		<div class="flex flex-wrap gap-3">{@render children()}</div>
	{/if}
</header>
