import type { Page } from '@front-row/core';
import { describe, expect, it, vi } from 'vitest';
import { fetchAllPages } from './paging.ts';

const pages = (total: number, perPage = 2) =>
	vi.fn(async (page: number): Promise<Page<number>> => {
		const start = (page - 1) * perPage;
		const items = Array.from(
			{ length: Math.max(0, Math.min(perPage, total - start)) },
			(_, i) => start + i
		);
		return { items, page, itemsPerPage: perPage, total };
	});

describe('fetchAllPages', () => {
	it('fetches every page in order and reports progress', async () => {
		const fetchPage = pages(5);
		const progress: string[] = [];
		const result = await fetchAllPages(fetchPage, {
			onPage: (_, p) => void progress.push(`${p.page}/${p.pages}:${p.loaded}/${p.total}`)
		});
		expect(result).toEqual({ items: [0, 1, 2, 3, 4], total: 5, complete: true });
		expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
		expect(progress).toEqual(['1/3:2/5', '2/3:4/5', '3/3:5/5']);
	});

	it('handles an empty list with one request', async () => {
		const fetchPage = pages(0);
		expect(await fetchAllPages(fetchPage)).toEqual({ items: [], total: 0, complete: true });
		expect(fetchPage).toHaveBeenCalledTimes(1);
	});

	it('stops at maxPages and says the list is incomplete', async () => {
		const fetchPage = pages(10);
		const result = await fetchAllPages(fetchPage, { maxPages: 2 });
		expect(result).toEqual({ items: [0, 1, 2, 3], total: 10, complete: false });
	});

	it('never runs two requests at once', async () => {
		let inFlight = 0;
		let maxInFlight = 0;
		const inner = pages(6);
		await fetchAllPages(async (page) => {
			maxInFlight = Math.max(maxInFlight, ++inFlight);
			await new Promise((r) => setTimeout(r, 1));
			inFlight--;
			return inner(page);
		});
		expect(maxInFlight).toBe(1);
	});

	it('propagates errors after delivering the pages already fetched', async () => {
		const seen: number[] = [];
		const fetchPage = vi.fn(async (page: number): Promise<Page<number>> => {
			if (page === 2) throw new Error('429');
			return { items: [1, 2], page, itemsPerPage: 2, total: 6 };
		});
		await expect(
			fetchAllPages(fetchPage, { onPage: (items) => void seen.push(...items) })
		).rejects.toThrow('429');
		expect(seen).toEqual([1, 2]);
	});

	it('stops when aborted', async () => {
		const controller = new AbortController();
		const fetchPage = pages(10);
		await expect(
			fetchAllPages(fetchPage, { signal: controller.signal, onPage: () => controller.abort() })
		).rejects.toThrow();
		expect(fetchPage).toHaveBeenCalledTimes(1);
	});
});
