<!--
@component
Decorative riso overprint: pink and blue circles multiplied into purple. Hero and decoration only,
never inside charts.
-->
<script lang="ts">
	type Props = { class?: string };
	let { class: className = '' }: Props = $props();
</script>

<div aria-hidden="true" class={['pointer-events-none relative isolate', className].join(' ')}>
	<div
		class="absolute top-0 right-[18%] aspect-square w-[62%] rounded-full bg-pink mix-blend-multiply"
	></div>
	<div
		class="absolute right-0 bottom-0 aspect-square w-[58%] rounded-full bg-blue mix-blend-multiply"
	></div>
	<div
		class="absolute bottom-[8%] left-0 aspect-square w-[22%] rounded-full bg-pink mix-blend-multiply"
	></div>
</div>
