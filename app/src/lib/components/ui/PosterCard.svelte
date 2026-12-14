<!--
@component
White card with a 3px ink border and the hard offset poster shadow (blue or pink).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		/** Colour of the offset shadow. */
		shadow?: 'blue' | 'pink' | 'none';
		/** Element to render (section, article, li…). */
		as?: 'div' | 'section' | 'article' | 'li' | 'aside';
		class?: string;
		children: Snippet;
	};

	let { shadow = 'blue', as = 'div', class: className = '', children }: Props = $props();

	const shadows = {
		blue: 'shadow-poster-blue',
		pink: 'shadow-poster-pink',
		none: ''
	} as const;
</script>

<svelte:element
	this={as}
	class={['border-3 border-ink bg-white p-5 sm:p-6', shadows[shadow], className].join(' ')}
>
	{@render children()}
</svelte:element>
