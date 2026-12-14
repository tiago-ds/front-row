import { describe, expect, it } from 'vitest';
import { countedSongs, isValidSetlist, sortByDate, validChronological } from './setlist';
import type { Setlist } from './types';

const setlist = (id: string, date: string, songs: [string, boolean][]): Setlist => ({
	id,
	date,
	url: '',
	artist: { mbid: 'a', name: 'A', sortName: 'A' },
	venue: { id: 'v', name: 'V', city: { name: 'C', countryCode: 'BR', countryName: 'Brazil' } },
	songs: songs.map(([name, tape]) => ({ name, key: name, tape, encore: 0 }))
});

describe('setlist helpers', () => {
	const onlyTape = setlist('t', '2020-01-02', [['intro', true]]);
	const empty = setlist('e', '2020-01-03', []);
	const show = setlist('s', '2020-01-01', [
		['intro', true],
		['song', false]
	]);

	it('a setlist is valid with at least one non-tape song', () => {
		expect([onlyTape, empty, show].map(isValidSetlist)).toEqual([false, false, true]);
	});

	it('counted songs exclude tape', () => {
		expect(countedSongs(show).map((s) => s.name)).toEqual(['song']);
	});

	it('sorts oldest first without mutating', () => {
		const input = [empty, onlyTape, show];
		expect(sortByDate(input).map((s) => s.id)).toEqual(['s', 't', 'e']);
		expect(input.map((s) => s.id)).toEqual(['e', 't', 's']);
		expect(validChronological(input).map((s) => s.id)).toEqual(['s']);
	});
});
