<!--
@component
Message for empty results or errors, with an optional action in `children`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		title: string;
		message?: string;
		tone?: 'neutral' | 'error';
		children?: Snippet;
	};

	let { title, message, tone = 'neutral', children }: Props = $props();
</script>

<div
	role={tone === 'error' ? 'alert' : undefined}
	class={[
		'flex flex-col items-start gap-3 border-3 border-dashed p-6',
		tone === 'error' ? 'border-pink' : 'border-line'
	].join(' ')}
>
	<p class="font-display text-lg font-extrabold uppercase">{title}</p>
	{#if message}
		<p class="max-w-prose text-muted">{message}</p>
	{/if}
	{#if children}
		{@render children()}
	{/if}
</div>
