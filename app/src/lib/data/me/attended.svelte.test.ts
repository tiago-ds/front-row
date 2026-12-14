import 'fake-indexeddb/auto';
import { createStore } from 'idb-keyval';
import { describe, expect, it } from 'vitest';
import { AttendedList } from './attended.svelte.ts';
import { buildExportFile } from './exchange.ts';
import { makeSetlist } from './testing.ts';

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
});
