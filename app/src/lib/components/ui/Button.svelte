<!--
@component
Poster-style button: ink border, Rubik caps, pink or ink fill. Renders a link when `href` is set.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	type Variant = 'pink' | 'ink' | 'outline';
	type Size = 'md' | 'sm';

	type Props = {
		variant?: Variant;
		size?: Size;
		children: Snippet;
	} & (({ href: string } & HTMLAnchorAttributes) | ({ href?: undefined } & HTMLButtonAttributes));

	let { variant = 'pink', size = 'md', children, class: className = '', ...rest }: Props = $props();

	const variants: Record<Variant, string> = {
		pink: 'bg-pink text-ink hover:bg-ink hover:text-paper',
		ink: 'bg-ink text-paper hover:bg-pink hover:text-ink',
		outline: 'bg-white text-ink hover:bg-ink hover:text-paper'
	};
	const sizes: Record<Size, string> = {
		md: 'min-h-11 px-5 text-sm',
		sm: 'min-h-11 px-3 text-xs'
	};

	const classes = $derived(
		[
			'inline-flex items-center justify-center gap-2 border-3 border-ink font-display font-extrabold tracking-wide uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50',
			variants[variant],
			sizes[size],
			className
		].join(' ')
	);
</script>

{#if rest.href !== undefined}
	<a {...rest as HTMLAnchorAttributes} class={classes}>{@render children()}</a>
{:else}
	<button type="button" {...rest as HTMLButtonAttributes} class={classes}>
		{@render children()}
	</button>
{/if}
