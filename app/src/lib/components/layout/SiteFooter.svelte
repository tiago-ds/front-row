<!--
@component
Footer with the setlist.fm and MusicBrainz attribution required by SPEC.md.
-->
<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';

	const linkClass =
		'font-semibold text-ink underline decoration-pink decoration-2 underline-offset-4 hover:decoration-blue';
</script>

<footer class="mt-24 border-t-3 border-ink bg-paper">
	<div class="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:px-6">
		<dl class="flex flex-wrap gap-x-8 gap-y-2">
			<div class="flex gap-2">
				<dt>{m.footer_setlistfm()}:</dt>
				<dd>
					<a href="https://www.setlist.fm" class={linkClass} rel="external noopener">setlist.fm</a>
				</dd>
			</div>
			<div class="flex gap-2">
				<dt>{m.footer_musicbrainz()}:</dt>
				<dd>
					<a href="https://musicbrainz.org" class={linkClass} rel="external noopener">
						MusicBrainz
					</a>
				</dd>
			</div>
		</dl>
		<p>{m.footer_note()}</p>
	</div>
</footer>
