<!--
@component
Error message for a failed API request: not found, setlist.fm rate limit (429, with the wait
time), network, API unavailable or anything else, with an optional retry button.
-->
<script lang="ts">
	import { errorKind, retryAfter } from '#lib/data/me/sources.ts';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { Button, EmptyState } from '#lib/components/ui/index.ts';

	type Props = {
		error: unknown;
		/** Message for a 404 (unknown user or artist). */
		notFound?: string;
		onretry?: () => void;
	};

	let { error, notFound, onretry }: Props = $props();

	const kind = $derived(errorKind(error));
	const wait = $derived(retryAfter(error));
	const title = $derived(
		kind === 'rate_limited' ? m.me_error_rate_limited_title() : m.error_title()
	);
	const message = $derived.by(() => {
		switch (kind) {
			case 'not_found':
				return notFound ?? m.me_error_other();
			case 'rate_limited':
				return wait
					? m.me_error_rate_limited_wait({ seconds: formatNumber(wait) })
					: m.me_error_rate_limited();
			case 'network':
				return m.me_error_network();
			case 'unavailable':
				return m.me_error_unavailable();
			default:
				return m.me_error_other();
		}
	});
</script>

<EmptyState tone="error" {title} {message}>
	{#if onretry && kind !== 'not_found'}
		<Button variant="outline" size="sm" onclick={onretry}>{m.me_retry()}</Button>
	{/if}
</EmptyState>
