<!--
@component
Link to another site (setlist.fm), opened in a new tab, with a hidden note for screen readers.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';

	type Props = { href: string; class?: string; children: Snippet };
	let { href, class: className = '', children }: Props = $props();
</script>

<a
	{href}
	target="_blank"
	rel="external noopener noreferrer"
	class={[
		'font-medium text-blue underline decoration-2 underline-offset-2 hover:text-ink',
		className
	].join(' ')}
>
	{@render children()}<span class="sr-only"> ({m.artist_new_tab()})</span>
</a>
