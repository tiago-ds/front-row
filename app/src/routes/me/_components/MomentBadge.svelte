<!--
@component
Tiny label of a moment's kind (Debut, Comeback, Rarity…): pink for the highlight kinds, outlined
for the others.
-->
<script lang="ts">
	import { HIGHLIGHT_KINDS, type MomentKind } from '@front-row/core';

	type Props = { kind: MomentKind; label: string };
	let { kind, label }: Props = $props();
</script>

<span
	class={[
		'inline-block px-1.5 py-px font-display text-[0.6875rem] leading-tight font-extrabold tracking-wide uppercase',
		HIGHLIGHT_KINDS.includes(kind) ? 'bg-pink text-ink' : 'border border-ink text-ink'
	].join(' ')}
>
	{label}
</span>
