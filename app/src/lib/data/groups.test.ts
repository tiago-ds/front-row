import { describe, expect, it } from 'vitest';
import { countItems, firstItemsOfGroups, groupInOrder, wholeGroupsWithin } from './groups.ts';

const groups = [
	{ key: 'a', items: [1, 2, 3] },
	{ key: 'b', items: [4, 5] },
	{ key: 'c', items: [6, 7, 8, 9] }
];

describe('groupInOrder', () => {
	it('groups by key in order of first appearance, keeping item order', () => {
		expect(groupInOrder(['b1', 'a1', 'b2', 'c1', 'a2'], (s) => s[0])).toEqual([
			{ key: 'b', items: ['b1', 'b2'] },
			{ key: 'a', items: ['a1', 'a2'] },
			{ key: 'c', items: ['c1'] }
		]);
	});

	it('gives no groups for no items', () => {
		expect(groupInOrder([], String)).toEqual([]);
	});
});

describe('countItems', () => {
	it('adds up the items of every group', () => {
		expect(countItems(groups)).toBe(9);
	});
});

describe('wholeGroupsWithin', () => {
	it('keeps whole groups while they fit in the budget', () => {
		expect(wholeGroupsWithin(groups, 6).map((g) => g.key)).toEqual(['a', 'b']);
		expect(wholeGroupsWithin(groups, 9).map((g) => g.key)).toEqual(['a', 'b', 'c']);
	});

	it('always keeps the first group, even when it is over the budget', () => {
		expect(wholeGroupsWithin(groups, 2)).toEqual([groups[0]]);
	});
});

describe('firstItemsOfGroups', () => {
	it('cuts the groups to the first items, shortening the last one', () => {
		expect(firstItemsOfGroups(groups, 4)).toEqual([groups[0], { key: 'b', items: [4] }]);
	});

	it('returns everything when the budget is large enough', () => {
		expect(firstItemsOfGroups(groups, 20)).toEqual(groups);
	});

	it('returns no groups for a zero budget', () => {
		expect(firstItemsOfGroups(groups, 0)).toEqual([]);
	});
});
