<!--
@component
Ticket stub: a white card with an ink border, the main part on the left and a stub on the right
behind a dashed perforation (attended shows, "still waiting for" songs).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		/** Element to render. */
		as?: 'div' | 'li' | 'article';
		/** Background of the ticket: white, or a light pink tint for highlighted tickets. */
		tone?: 'white' | 'pink';
		/** Content of the stub, right of the perforation (a number, a date). */
		stub?: Snippet;
		class?: string;
		children: Snippet;
	};

	let { as = 'div', tone = 'white', stub, class: className = '', children }: Props = $props();
</script>

<svelte:element
	this={as}
	class={['flex border-2 border-ink', tone === 'pink' ? 'bg-pink/15' : 'bg-white', className].join(
		' '
	)}
>
	<div class="flex min-w-0 flex-1 flex-col gap-1 px-4 py-3">{@render children()}</div>
	{#if stub}
		<div
			class="flex w-20 shrink-0 flex-col items-center justify-center gap-0.5 border-l-2 border-dashed border-ink px-2 py-3 text-center sm:w-24"
		>
			{@render stub()}
		</div>
	{/if}
</svelte:element>
