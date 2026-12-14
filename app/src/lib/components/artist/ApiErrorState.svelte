<!--
@component
Error message for a failed API call: "not found" for 404, "slow down" (with the wait) for 429,
a generic message otherwise, and a retry button when `onRetry` is given.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ApiRequestError } from '#lib/api.ts';
	import { Button, EmptyState } from '#lib/components/ui/index.ts';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		error: unknown;
		onRetry?: () => void;
		/** Title and message for 404. */
		notFound?: { title: string; message: string };
		/** Message for other failures. */
		message?: string;
		/** Extra actions after the retry button. */
		children?: Snippet;
	};

	let { error, onRetry, notFound, message, children }: Props = $props();

	const status = $derived(error instanceof ApiRequestError ? error.status : 0);
	const retryAfter = $derived(error instanceof ApiRequestError ? error.retryAfter : undefined);

	const title = $derived(
		status === 404 && notFound
			? notFound.title
			: status === 429
				? m.artist_rate_limited_title()
				: m.error_title()
	);
	const text = $derived(
		status === 404 && notFound
			? notFound.message
			: status === 429
				? retryAfter
					? m.artist_rate_limited_wait({ seconds: String(retryAfter) })
					: m.artist_rate_limited()
				: (message ?? m.artist_error())
	);
</script>

<EmptyState tone="error" {title} message={text}>
	{#if onRetry || children}
		<div class="flex flex-wrap gap-3">
			{#if onRetry && status !== 404}
				<Button variant="ink" size="sm" onclick={onRetry}>{m.artist_retry()}</Button>
			{/if}
			{@render children?.()}
		</div>
	{/if}
</EmptyState>
