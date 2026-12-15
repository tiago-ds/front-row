<!--
@component
The two ways to add shows, side by side: import a setlist.fm user's list, or tick shows by hand.
-->
<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { PosterCard } from '#lib/components/ui/index.ts';
	import ImportByUsername from './ImportByUsername.svelte';
	import ManualAdd from './ManualAdd.svelte';
</script>

<div class="grid grid-cols-1 gap-8 lg:grid-cols-2">
	<PosterCard as="section" shadow="blue" class="flex flex-col gap-4">
		<h3 class="font-display text-xl font-extrabold uppercase">{m.me_way_import_title()}</h3>
		<p class="text-muted">{m.me_way_import_text()}</p>
		<ImportByUsername />
	</PosterCard>
	<PosterCard as="section" shadow="pink" class="flex flex-col gap-4">
		<h3 class="font-display text-xl font-extrabold uppercase">{m.me_way_manual_title()}</h3>
		<p class="text-muted">{m.me_way_manual_text()}</p>
		<ManualAdd />
	</PosterCard>
</div>
