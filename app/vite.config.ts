import { paraglideVitePlugin } from '@inlang/paraglide-js';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	// Expose PUBLIC_* variables (PUBLIC_API_BASE) through import.meta.env.
	envPrefix: ['VITE_', 'PUBLIC_'],
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Static SPA for GitHub Pages: every unknown path falls back to 404.html, which boots the app.
			adapter: adapter({ fallback: '404.html' })
		}),
		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			// No URL prefixes: the choice is remembered in localStorage, then the browser language.
			strategy: ['localStorage', 'preferredLanguage', 'baseLocale'],
			// One physical output for `vite dev`, `vite build` and the `i18n` script (the CLI's
			// default). Left to its defaults the plugin writes "locale-modules" when serving and
			// "virtual-modules" when building, into the same folder: a build under a running dev
			// server rewrites src/lib/paraglide with imports only the build can resolve.
			outputStructure: 'message-modules',
			emitTsDeclarations: true
		})
	],
	test: {
		// Unit tests of plain TS modules (API client, helpers). Components stay thin and untested.
		include: ['src/**/*.test.ts'],
		environment: 'node'
	}
});
