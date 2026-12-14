/**
 * Layout of the heard mosaic (statistic 11): one row of squares per album, wrapping to the
 * available width; filled squares are songs heard live, outlined ones are still waiting.
 */
import type { MosaicAlbum, MosaicTrack } from '@front-row/core';

/** One square of the mosaic. */
export interface MosaicCell {
	x: number;
	y: number;
	track: MosaicTrack;
	heard: boolean;
}

/** One album block: its label line and its squares. */
export interface MosaicRow {
	album: MosaicAlbum;
	/** Baseline of the album label. */
	labelY: number;
	heard: number;
	cells: MosaicCell[];
}

/** Result of `layoutMosaic`. */
export interface MosaicLayout {
	width: number;
	height: number;
	cell: number;
	rows: MosaicRow[];
}

/** Sizes of the mosaic, in px. */
export interface MosaicSizes {
	cell?: number;
	gap?: number;
	/** Space taken by an album label above its squares. */
	label?: number;
	/** Space between two albums. */
	rowGap?: number;
}

/** Places every catalog track as a square, album after album, in catalog order. */
export function layoutMosaic(
	albums: readonly MosaicAlbum[],
	width: number,
	{ cell = 24, gap = 4, label = 22, rowGap = 18 }: MosaicSizes = {}
): MosaicLayout {
	const usable = Math.max(cell, width);
	const perLine = Math.max(1, Math.floor((usable + gap) / (cell + gap)));
	const rows: MosaicRow[] = [];
	let y = 0;
	for (const album of albums) {
		const labelY = y + label - 7;
		const top = y + label;
		const cells = album.tracks.map((track, i) => ({
			x: (i % perLine) * (cell + gap),
			y: top + Math.floor(i / perLine) * (cell + gap),
			track,
			heard: track.timesHeard > 0
		}));
		const lines = Math.max(1, Math.ceil(album.tracks.length / perLine));
		rows.push({ album, labelY, heard: cells.filter((c) => c.heard).length, cells });
		y = top + lines * (cell + gap) - gap + rowGap;
	}
	return { width: usable, height: Math.max(0, y - rowGap), cell, rows };
}
