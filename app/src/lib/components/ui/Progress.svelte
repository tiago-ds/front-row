<!--
@component
Determinate progress bar ("loaded 120 of 480 shows").
-->
<script lang="ts">
	type Props = {
		value: number;
		max: number;
		/** Visible and accessible label. */
		label: string;
	};

	let { value, max, label }: Props = $props();

	const percent = $derived(max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0);
</script>

<div class="flex flex-col gap-2">
	<span class="text-sm text-muted">{label}</span>
	<div
		role="progressbar"
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={value}
		class="h-3 w-full border-2 border-ink bg-track"
	>
		<div class="h-full bg-blue transition-[width] duration-300" style:width="{percent}%"></div>
	</div>
</div>
