<!--
@component
Switches the interface language (stored in localStorage by Paraglide; the page reloads).
-->
<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale, locales, setLocale, type Locale } from '#lib/paraglide/runtime.js';

	const labels: Record<Locale, { short: string; name: () => string }> = {
		en: { short: 'EN', name: m.language_en },
		'pt-br': { short: 'PT', name: m.language_pt_br }
	};
	const current = getLocale();
</script>

<div role="group" aria-label={m.language_label()} class="flex border-3 border-ink bg-white">
	{#each locales as locale (locale)}
		<button
			type="button"
			lang={locale}
			aria-pressed={locale === current}
			aria-label={labels[locale].name()}
			onclick={() => setLocale(locale)}
			class={[
				'min-h-11 min-w-11 px-2 font-display text-xs font-extrabold tracking-wide uppercase',
				locale === current ? 'bg-ink text-paper' : 'text-ink hover:bg-pink'
			].join(' ')}
		>
			{labels[locale].short}
		</button>
	{/each}
</div>
