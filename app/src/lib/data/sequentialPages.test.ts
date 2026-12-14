import type { Page } from '@front-row/core';
import { describe, expect, it, vi } from 'vitest';
import { fetchPagesSequentially, pageCount } from './sequentialPages.ts';

const page = (n: number, total: number, per = 20): Page<number> => ({
	items: Array.from({ length: Math.max(0, Math.min(per, total - (n - 1) * per)) }, (_, i) => i),
	page: n,
	itemsPerPage: per,
	total
});

describe('pageCount', () => {
	it('rounds up and never returns 0', () => {
		expect(pageCount({ total: 41, itemsPerPage: 20 })).toBe(3);
		expect(pageCount({ total: 40, itemsPerPage: 20 })).toBe(2);
		expect(pageCount({ total: 0, itemsPerPage: 20 })).toBe(1);
	});
});

describe('fetchPagesSequentially', () => {
	it('never has two requests in flight', async () => {
		let inFlight = 0;
		let maxInFlight = 0;
		const fetchPage = vi.fn(async (n: number) => {
			inFlight++;
			maxInFlight = Math.max(maxInFlight, inFlight);
			await new Promise((r) => setTimeout(r, 1));
			inFlight--;
			return page(n, 100);
		});
		const seen: number[] = [];
		const result = await fetchPagesSequentially({
			fetchPage,
			from: 1,
			to: 25,
			signal: new AbortController().signal,
			onPage: (p) => seen.push(p.page)
		});
		expect(maxInFlight).toBe(1);
		expect(seen).toEqual([1, 2, 3, 4, 5]);
		expect(result).toEqual({ lastPage: 5, totalPages: 5 });
	});

	it('stops at the page limit', async () => {
		const fetchPage = vi.fn(async (n: number) => page(n, 1000));
		const result = await fetchPagesSequentially({
			fetchPage,
			from: 3,
			to: 4,
			signal: new AbortController().signal,
			onPage: () => {}
		});
		expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([3, 4]);
		expect(result).toEqual({ lastPage: 4, totalPages: 50 });
	});

	it('stops at an empty page', async () => {
		const fetchPage = vi.fn(async (n: number) => ({ ...page(n, 1000), items: [] }));
		const result = await fetchPagesSequentially({
			fetchPage,
			from: 1,
			to: 25,
			signal: new AbortController().signal,
			onPage: () => {}
		});
		expect(fetchPage).toHaveBeenCalledTimes(1);
		expect(result.lastPage).toBe(1);
	});

	it('rejects on errors, keeping the pages already delivered', async () => {
		const seen: number[] = [];
		const fetchPage = async (n: number) => {
			if (n === 3) throw new Error('429');
			return page(n, 1000);
		};
		await expect(
			fetchPagesSequentially({
				fetchPage,
				from: 1,
				to: 25,
				signal: new AbortController().signal,
				onPage: (p) => seen.push(p.page)
			})
		).rejects.toThrow('429');
		expect(seen).toEqual([1, 2]);
	});

	it('stops when aborted', async () => {
		const controller = new AbortController();
		const fetchPage = vi.fn(async (n: number) => {
			if (n === 2) controller.abort();
			return page(n, 1000);
		});
		const seen: number[] = [];
		await expect(
			fetchPagesSequentially({
				fetchPage,
				from: 1,
				to: 25,
				signal: controller.signal,
				onPage: (p) => seen.push(p.page)
			})
		).rejects.toThrow();
		expect(seen).toEqual([1]);
	});
});
