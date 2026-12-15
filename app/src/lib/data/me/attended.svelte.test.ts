import 'fake-indexeddb/auto';
import { createStore } from 'idb-keyval';
import { describe, expect, it } from 'vitest';
import { AttendedList } from './attended.svelte.ts';
import { buildExportFile } from './exchange.ts';
import { NEBLINA, makeSetlist } from './testing.ts';

const a = makeSetlist('a1', '2024-05-01', ['Farol']);
const b = makeSetlist('b2', '2025-06-01', ['Corais']);

const fresh = async (name: string) => {
	const list = new AttendedList(createStore(`front-row-test-${name}`, 'keyval'));
	await list.load();
	return list;
};

describe('AttendedList', () => {
	it('loads empty, then reflects adds, toggles and removals', async () => {
		const list = await fresh('basic');
		expect(list.status).toBe('ready');
		expect(list.setlists).toEqual([]);

		expect(await list.add([a, b])).toBe(2);
		expect(list.has('a1')).toBe(true);
		await list.toggle(a);
		expect(list.has('a1')).toBe(false);
		await list.toggle(a);
		await list.remove('b2');
		expect(list.setlists.map((s) => s.id)).toEqual(['a1']);
	});

	it('persists across instances sharing the store', async () => {
		const first = await fresh('persist');
		await first.add([a]);
		const second = await fresh('persist');
		expect(second.setlists).toEqual([a]);
		await second.clear();
	});

	it('serialises quick writes', async () => {
		const list = await fresh('queue');
		await Promise.all([list.add([a]), list.add([b]), list.remove('a1'), list.add([a])]);
		expect(list.setlists.map((s) => s.id).sort()).toEqual(['a1', 'b2']);
		await list.clear();
		expect(list.setlists).toEqual([]);
	});

	it('imports an export file, merging and reporting what was new', async () => {
		const list = await fresh('import');
		await list.add([a]);
		const result = await list.importText(JSON.stringify(buildExportFile([a, b])));
		expect(result).toMatchObject({ ok: true, added: 1 });
		expect(list.setlists).toHaveLength(2);
		expect(await list.importText('nope')).toEqual({ ok: false, code: 'not_json' });
		expect(list.exportFile().setlists).toHaveLength(2);
	});

	it('hides an artist from the visible shows, keeps it in the export, and shows it again', async () => {
		const list = await fresh('hide');
		const n = makeSetlist('n1', '2025-01-01', ['Névoa'], { artist: NEBLINA });
		await list.add([a, n]);
		await list.hide(n.artist);
		expect(list.isHidden(NEBLINA)).toBe(true);
		expect(list.visible.map((s) => s.id)).toEqual(['a1']);
		expect(list.setlists).toHaveLength(2);
		const file = list.exportFile();
		expect(file.setlists).toHaveLength(2);
		expect(file.hiddenArtists).toEqual([{ mbid: NEBLINA, name: 'Neblina' }]);

		// The hidden artist survives a new instance and a re-add of its shows.
		const again = await fresh('hide');
		await again.add([n]);
		expect(again.visible.map((s) => s.id)).toEqual(['a1']);

		await again.unhide(NEBLINA);
		expect(again.visible.map((s) => s.id)).toEqual(['a1', 'n1']);
		await again.clear();
	});

	it('merges the hidden artists of an imported file', async () => {
		const list = await fresh('import-hidden');
		const n = makeSetlist('n1', '2025-01-01', ['Névoa'], { artist: NEBLINA });
		const text = JSON.stringify(buildExportFile([a, n], new Date(), [n.artist]));
		expect(await list.importText(text)).toMatchObject({ ok: true, added: 2 });
		expect(list.visible.map((s) => s.id)).toEqual(['a1']);
		await list.clear();
	});
});
