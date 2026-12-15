<!--
@component
"Share my card" on /me: a button opening a dialog with the visitor's live record drawn as a
poster (`#lib/share/card.ts`), in story or feed format, to share as a file (Web Share API),
download as PNG, or point to with the site's link. Moments join the card once the artist
histories are loaded; the top artist's catalog is fetched when the dialog opens.
-->
<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { heardMosaic, type Setlist, type ShowMomentsResult } from '@front-row/core';
	import { getCatalog, queryKeys } from '#lib/api.ts';
	import { Button, Spinner } from '#lib/components/ui/index.ts';
	import { attempt, type Attempt } from '#lib/data/attempt.ts';
	import type { MomentHistories } from '#lib/data/me/momentHistories.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { renderCard, type CardFormat } from '#lib/share/card.ts';
	import { CARD_SITE, cardContent } from '#lib/share/cardContent.ts';
	import { buildCardData, cardArtist } from '#lib/share/cardData.ts';

	type Props = {
		setlists: Setlist[];
		/** The moments' artist histories (shared with the moments strip). */
		loader: MomentHistories;
		/** `showMoments` over the loaded histories, `null` before any history arrived. */
		moments: Attempt<ShowMomentsResult> | null;
	};
	let { setlists, loader, moments }: Props = $props();

	const SITE_URL = `https://${CARD_SITE}`;

	let dialog = $state<HTMLDialogElement>();
	let closeButton = $state<HTMLButtonElement>();
	let opener: HTMLElement | null = null;
	let open = $state(false);
	let format = $state<CardFormat>('story');

	const artist = $derived(cardArtist(setlists));
	const catalog = createQuery(() => ({
		queryKey: queryKeys.catalog(artist?.mbid ?? ''),
		queryFn: ({ signal }) => getCatalog(artist!.mbid, { signal }),
		enabled: open && !!artist
	}));
	const mosaic = $derived(
		catalog.data && artist ? attempt(() => heardMosaic(setlists, catalog.data)) : null
	);
	const momentsPending = $derived(loader.status === 'idle' || loader.status === 'loading');
	const highlights = $derived(momentsPending ? null : moments?.ok ? moments.value.highlights : []);
	const content = $derived.by(() => {
		const data = buildCardData({
			setlists,
			highlights,
			mosaic: mosaic?.ok && artist ? { artistMbid: artist.mbid, result: mosaic.value } : null
		});
		return data ? cardContent(data) : null;
	});

	let image = $state<{ url: string; file: File } | null>(null);
	let drawing = $state(false);
	let failed = $state(false);
	let notice = $state('');

	const fileName = $derived(`front-row-${format}.png`);
	const canShareFile = $derived(
		!!image &&
			typeof navigator !== 'undefined' &&
			typeof navigator.canShare === 'function' &&
			navigator.canShare({ files: [image.file] })
	);

	function setImage(next: { url: string; file: File } | null) {
		if (image) URL.revokeObjectURL(image.url);
		image = next;
	}

	// Draw (again) whenever the dialog is open and the content or the format changes.
	$effect(() => {
		if (!open || !content) return;
		const c = content;
		const f = format;
		const name = fileName;
		let current = true;
		drawing = true;
		failed = false;
		renderCard(c, f)
			.then((blob) => {
				if (!current) return;
				setImage({
					url: URL.createObjectURL(blob),
					file: new File([blob], name, { type: 'image/png' })
				});
			})
			.catch(() => {
				if (current) failed = true;
			})
			.finally(() => {
				if (current) drawing = false;
			});
		return () => {
			current = false;
		};
	});

	$effect(() => () => setImage(null));

	function show() {
		opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		open = true;
		notice = '';
		dialog?.showModal();
		closeButton?.focus();
	}

	function onclose() {
		open = false;
		opener?.focus();
	}

	async function share() {
		if (!image) return;
		notice = '';
		try {
			await navigator.share({ files: [image.file], title: m.me_share_text(), text: SITE_URL });
		} catch (error) {
			if (!(error instanceof DOMException && error.name === 'AbortError'))
				notice = m.me_share_share_failed();
		}
	}

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(SITE_URL);
			notice = m.me_share_link_copied();
		} catch {
			notice = m.me_share_copy_failed({ url: SITE_URL });
		}
	}

	const formats: { value: CardFormat; label: () => string }[] = [
		{ value: 'story', label: m.me_share_format_story },
		{ value: 'feed', label: m.me_share_format_feed }
	];
</script>

<Button variant="pink" onclick={show} aria-haspopup="dialog">{m.me_share_button()}</Button>

<dialog
	bind:this={dialog}
	{onclose}
	onclick={(event) => {
		if (event.target === dialog) dialog?.close();
	}}
	aria-labelledby="share-title"
	class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-4xl border-3 border-ink bg-paper p-0 text-ink shadow-poster-sm-pink backdrop:bg-ink/70 sm:shadow-poster-pink"
>
	<div
		class="grid gap-6 p-5 sm:p-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-10"
	>
		<div class="flex flex-col gap-2 md:col-start-2 md:row-start-1">
			<div class="flex items-start justify-between gap-4">
				<h2
					id="share-title"
					class="font-display text-2xl leading-[0.95] font-extrabold tracking-tight uppercase sm:text-3xl"
				>
					{m.me_share_title()}
				</h2>
				<button
					bind:this={closeButton}
					type="button"
					onclick={() => dialog?.close()}
					class="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border-3 border-ink bg-white font-display text-xs font-extrabold tracking-wide uppercase hover:bg-ink hover:text-paper"
				>
					<span aria-hidden="true" class="text-xl leading-none">×</span>
					<span class="sr-only">{m.me_share_close()}</span>
				</button>
			</div>
			<p class="text-muted">{m.me_share_lede()}</p>
		</div>

		<div
			class="flex min-h-64 items-center justify-center md:col-start-1 md:row-span-2 md:row-start-1"
		>
			{#if image && content}
				<img
					src={image.url}
					alt={content.alt}
					class={[
						'h-auto max-h-[52dvh] w-auto max-w-full border-3 border-ink shadow-poster-sm-blue md:max-h-[72dvh]',
						drawing ? 'opacity-60' : ''
					].join(' ')}
				/>
			{:else if failed}
				<p role="alert" class="text-muted">{m.me_share_error()}</p>
			{:else}
				<Spinner label={m.me_share_drawing()} />
			{/if}
		</div>

		<div class="flex flex-col gap-5 md:col-start-2 md:row-start-2">
			<fieldset class="flex flex-col gap-2">
				<legend class="mb-2 font-display text-xs font-extrabold tracking-widest uppercase">
					{m.me_share_format()}
				</legend>
				<div class="flex flex-wrap gap-2">
					{#each formats as option (option.value)}
						<Button
							variant={format === option.value ? 'ink' : 'outline'}
							size="sm"
							aria-pressed={format === option.value}
							onclick={() => (format = option.value)}
						>
							{option.label()}
						</Button>
					{/each}
				</div>
			</fieldset>

			{#if momentsPending}
				<p class="border-l-4 border-pink pl-3 text-sm text-muted">{m.me_share_moments_pending()}</p>
			{/if}

			<div class="flex flex-wrap gap-3">
				{#if canShareFile}
					<Button variant="pink" onclick={share}>{m.me_share_share()}</Button>
				{/if}
				{#if image}
					<Button variant={canShareFile ? 'ink' : 'pink'} href={image.url} download={fileName}>
						{m.me_share_download()}
					</Button>
				{:else}
					<Button variant="pink" disabled>{m.me_share_download()}</Button>
				{/if}
				<Button variant="outline" onclick={copyLink}>{m.me_share_copy_link()}</Button>
			</div>
			<p aria-live="polite" class="min-h-6 text-sm text-muted">{notice}</p>
		</div>
	</div>
</dialog>
