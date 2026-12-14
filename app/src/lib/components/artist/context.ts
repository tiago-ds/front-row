/** Context shared by the artist layout with the Tonight and History pages. */
import { createContext } from 'svelte';
import type { Artist } from '@front-row/core';
import type { ArtistHistory } from '#lib/data/artistHistory.svelte.ts';

/** What the artist layout provides: the artist and its sequentially loaded setlist history. */
export interface ArtistPageContext {
	readonly artist: Artist;
	readonly history: ArtistHistory;
}

/** Reads (`getArtistPage`) and provides (`setArtistPage`) the artist page context. */
export const [getArtistPage, setArtistPage] = createContext<ArtistPageContext>();
