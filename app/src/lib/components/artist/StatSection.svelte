<!--
@component
One statistic on an artist page: an eyebrow naming the statistic, a heading that states the
finding in words, the chart (`children`), and the sample size with optional links (`footer`).
Shows a short failure note when the statistic could not be computed.
-->
<script lang="ts" generics="T extends WithSampleSize">
	import type { Snippet } from 'svelte';
	import type { WithSampleSize } from '@front-row/core';
	import { formatNumber } from '#lib/format.ts';
	import { EmptyState, PosterCard } from '#lib/components/ui/index.ts';
	import type { Attempt } from '#lib/data/attempt.ts';
	import { plural } from '#lib/data/plural.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		/** Anchor id of the section; the heading id derives from it. */
		id: string;
		/** Name of the statistic ("Song chances"). */
		eyebrow: string;
		/** The statistic's result, or the error it threw. */
		result: Attempt<T>;
		/** The finding in words, from the result. */
		finding: (value: T) => string;
		shadow?: 'blue' | 'pink' | 'none';
		class?: string;
		/** The chart. */
		children: Snippet<[T]>;
		/** Links or notes after the sample size. */
		footer?: Snippet<[T]>;
	};

	let {
		id,
		eyebrow,
		result,
		finding,
		shadow = 'blue',
		class: className = '',
		children,
		footer
	}: Props = $props();

	const headingId = $derived(`${id}-heading`);
</script>

<section {id} aria-labelledby={headingId} class={['h-full scroll-mt-24', className].join(' ')}>
	<PosterCard {shadow} class="flex h-full flex-col gap-5">
		<header class="flex flex-col gap-2">
			<p class="font-display text-xs font-extrabold tracking-widest text-pink uppercase">
				{eyebrow}
			</p>
			<h2
				id={headingId}
				class="font-display text-2xl leading-[1.05] font-extrabold tracking-tight sm:text-3xl"
			>
				{result.ok ? finding(result.value) : eyebrow}
			</h2>
		</header>
		{#if result.ok}
			<div class="flex-1">{@render children(result.value)}</div>
			<footer class="flex flex-col gap-2 border-t border-line pt-3 text-sm text-muted">
				<p>
					{plural(
						result.value.sampleSize,
						m.artist_sample_one({ count: formatNumber(result.value.sampleSize) }),
						m.artist_sample_other({ count: formatNumber(result.value.sampleSize) })
					)}
				</p>
				{@render footer?.(result.value)}
			</footer>
		{:else}
			<EmptyState tone="error" title={m.artist_stat_failed()} />
		{/if}
	</PosterCard>
</section>
