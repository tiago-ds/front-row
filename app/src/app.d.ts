// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	interface ImportMetaEnv {
		/** Base URL of the worker API, e.g. https://api.example.dev (no trailing slash). */
		readonly PUBLIC_API_BASE?: string;
	}
}

export {};
