<!--
@component
Indeterminate loading indicator with an accessible label.
-->
<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		/** Read by screen readers and shown next to the spinner unless `hideLabel`. */
		label?: string;
		hideLabel?: boolean;
	};

	let { label = m.loading(), hideLabel = false }: Props = $props();
</script>

<div role="status" class="inline-flex items-center gap-3 text-muted">
	<span
		aria-hidden="true"
		class="size-6 animate-spin rounded-full border-3 border-line border-t-pink motion-reduce:animate-none"
	></span>
	<span class={hideLabel ? 'sr-only' : 'text-sm'}>{label}</span>
</div>
