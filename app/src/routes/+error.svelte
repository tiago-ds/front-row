<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { Button, EmptyState } from '#lib/components/ui/index.ts';
	import { m } from '#lib/paraglide/messages.js';
</script>

<EmptyState
	tone="error"
	title={page.status === 404 ? m.not_found_title() : m.error_title()}
	message={page.error?.message}
>
	<Button href={resolve('/')} variant="outline" size="sm">{m.back_home()}</Button>
</EmptyState>
