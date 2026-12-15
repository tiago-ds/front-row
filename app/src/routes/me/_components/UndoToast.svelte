<!--
@component
A short-lived notice at the bottom of the screen with an "Undo" action (after hiding an artist).
It closes by itself after a while unless it has the focus or the pointer.
-->
<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		message: string;
		onundo: () => void;
		ondismiss: () => void;
		/** Milliseconds before it closes by itself. */
		timeout?: number;
	};
	let { message, onundo, ondismiss, timeout = 10_000 }: Props = $props();

	let box = $state<HTMLDivElement>();
	let undoButton = $state<HTMLButtonElement>();
	let held = $state(false);

	// The card the action came from is gone: the focus goes to Undo.
	$effect(() => {
		undoButton?.focus();
	});

	$effect(() => {
		void message;
		if (held) return;
		const timer = setTimeout(ondismiss, timeout);
		return () => clearTimeout(timer);
	});

	const holds = () => !!box && (box.contains(document.activeElement) || box.matches(':hover'));
</script>

<div
	bind:this={box}
	role="status"
	onfocusin={() => (held = true)}
	onfocusout={() => (held = holds())}
	onpointerenter={() => (held = true)}
	onpointerleave={() => (held = holds())}
	class="fixed inset-x-3 bottom-3 z-40 flex flex-wrap items-center gap-x-4 gap-y-2 border-3 border-ink bg-ink px-4 py-2 text-paper shadow-poster-sm-pink sm:inset-x-auto sm:right-6 sm:bottom-6 sm:max-w-md"
>
	<p class="min-w-0 flex-1 font-medium">{message}</p>
	<div class="flex gap-2">
		<button
			bind:this={undoButton}
			type="button"
			onclick={onundo}
			class="min-h-11 border-3 border-paper bg-pink px-4 font-display text-xs font-extrabold tracking-wide text-ink uppercase hover:bg-paper"
		>
			{m.me_hidden_undo()}
		</button>
		<button
			type="button"
			onclick={ondismiss}
			class="min-h-11 min-w-11 font-display text-xl leading-none hover:text-pink"
		>
			<span aria-hidden="true">×</span>
			<span class="sr-only">{m.me_hidden_dismiss()}</span>
		</button>
	</div>
</div>
