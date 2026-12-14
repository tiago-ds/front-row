<!--
@component
Keeping the list: export it as a JSON file, import one (validated, merged), clear everything
after an in-page confirmation.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { attendedList } from '#lib/data/me/attended.svelte.ts';
	import { exportFileName, type ImportErrorCode } from '#lib/data/me/exchange.ts';
	import { formatNumber } from '#lib/format.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { Button } from '#lib/components/ui/index.ts';

	const list = attendedList();
	const id = $props.id();

	let fileInput = $state<HTMLInputElement>();
	let confirmBox = $state<HTMLElement>();
	let message = $state<{ tone: 'ok' | 'error'; text: string } | null>(null);
	let confirming = $state(false);

	const importErrors: Record<ImportErrorCode, (index?: number) => string> = {
		not_json: () => m.me_file_error_not_json(),
		not_front_row: () => m.me_file_error_not_front_row(),
		newer_version: () => m.me_file_error_newer(),
		bad_setlist: (index) => m.me_file_error_bad_setlist({ index: formatNumber(index ?? 0) })
	};

	function exportList() {
		const blob = new Blob([JSON.stringify(list.exportFile(), null, '\t')], {
			type: 'application/json'
		});
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = exportFileName();
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		message = {
			tone: 'ok',
			text: m.me_file_exported({ count: formatNumber(list.setlists.length) })
		};
	}

	async function importFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		try {
			const result = await list.importText(await file.text());
			message = result.ok
				? {
						tone: 'ok',
						text: m.me_file_imported({
							found: formatNumber(result.setlists.length),
							added: formatNumber(result.added ?? 0)
						})
					}
				: { tone: 'error', text: importErrors[result.code](result.index) };
		} catch {
			message = { tone: 'error', text: m.me_storage_error() };
		}
	}

	async function askClear() {
		confirming = true;
		await tick();
		confirmBox?.querySelector('button')?.focus();
	}

	async function clearAll() {
		await list.clear();
		confirming = false;
		message = { tone: 'ok', text: m.me_cleared() };
	}
</script>

<div class="flex flex-col gap-4">
	<div class="flex flex-wrap gap-3">
		{#if list.setlists.length > 0}
			<Button variant="outline" size="sm" onclick={exportList}>{m.me_file_export()}</Button>
		{/if}
		<Button variant="outline" size="sm" onclick={() => fileInput?.click()}>
			{m.me_file_import()}
		</Button>
		<input
			bind:this={fileInput}
			id="{id}-file"
			type="file"
			accept="application/json,.json"
			class="sr-only"
			tabindex="-1"
			aria-label={m.me_file_import()}
			onchange={importFile}
		/>
		{#if list.setlists.length > 0 && !confirming}
			<Button variant="outline" size="sm" onclick={askClear}>{m.me_clear()}</Button>
		{/if}
	</div>

	{#if confirming}
		<div
			bind:this={confirmBox}
			role="alertdialog"
			aria-labelledby="{id}-confirm"
			class="flex flex-col gap-3 border-3 border-pink bg-white p-4"
		>
			<p id="{id}-confirm" class="font-medium">
				{m.me_clear_confirm({ count: formatNumber(list.setlists.length) })}
			</p>
			<div class="flex flex-wrap gap-3">
				<Button variant="pink" size="sm" onclick={clearAll}>
					{m.me_clear_yes()}
				</Button>
				<Button variant="outline" size="sm" onclick={() => (confirming = false)}>
					{m.me_cancel()}
				</Button>
			</div>
		</div>
	{/if}

	<div aria-live="polite">
		{#if message}
			<p
				class={message.tone === 'error' ? 'font-medium text-ink' : 'text-muted'}
				role={message.tone === 'error' ? 'alert' : undefined}
			>
				{#if message.tone === 'error'}<span class="font-display font-extrabold text-pink uppercase">
						{m.error_title()}:
					</span>{/if}{message.text}
			</p>
		{/if}
	</div>
</div>
