<!--
@component
A 0–100% scale with a show's luck percentile (statistic 13): blue fill, pink marker. Pair it
with a plain sentence; the meter exposes the value to assistive technology too.
-->
<script lang="ts">
	import { formatPercent } from '#lib/format.ts';

	type Props = {
		/** 0..1 */
		value: number;
		/** Accessible label of the meter. */
		label: string;
	};

	let { value, label }: Props = $props();

	const percent = $derived(Math.round(Math.min(1, Math.max(0, value)) * 100));
</script>

<div
	role="meter"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuenow={percent}
	aria-valuetext={formatPercent(value)}
	class="relative h-4 w-full border-2 border-ink bg-track"
>
	<div
		class="h-full bg-blue motion-safe:transition-[width] motion-safe:duration-500"
		style:width="{percent}%"
	></div>
	<div
		aria-hidden="true"
		class="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 border border-ink bg-pink"
		style:left="{percent}%"
	></div>
</div>
