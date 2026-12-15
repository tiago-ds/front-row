<!--
@component
Says an artist is hidden from the I Was There summary, with a "Show again" action: the banner of
a hidden artist's page, and the notice when ticking shows of a hidden artist by hand.
-->
<script lang="ts">
	import { Button } from '#lib/components/ui/index.ts';
	import { attendedList } from '#lib/data/me/attended.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		artist: { mbid: string; name: string };
		/** The sentence under the title. */
		text: string;
	};
	let { artist, text }: Props = $props();

	const list = attendedList();
</script>

<div
	role="status"
	class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-3 border-l-[12px] border-ink border-l-pink bg-white px-4 py-3"
>
	<div class="flex min-w-0 flex-col gap-0.5">
		<p class="font-display font-extrabold tracking-wide uppercase">{m.me_hidden_banner()}</p>
		<p class="text-sm text-muted">{text}</p>
	</div>
	<Button
		variant="ink"
		size="sm"
		aria-label={m.me_hidden_show_again_label({ artist: artist.name })}
		onclick={() => list.unhide(artist.mbid)}
	>
		{m.me_hidden_show_again()}
	</Button>
</div>
