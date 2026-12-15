/**
 * Grouping and collapsing for long lists shown under separators (one heading per show, per
 * count, per tour…), so the context they share is written once. Pure, unit tested.
 */

/** Items that share a key, in the order they came. */
export interface Group<K, T> {
	key: K;
	items: T[];
}

/** Groups `items` by `keyOf`, groups ordered by their first item, items kept in order. */
export function groupInOrder<K, T>(items: readonly T[], keyOf: (item: T) => K): Group<K, T>[] {
	const groups = new Map<K, Group<K, T>>();
	for (const item of items) {
		const key = keyOf(item);
		const group = groups.get(key);
		if (group) group.items.push(item);
		else groups.set(key, { key, items: [item] });
	}
	return [...groups.values()];
}

/** Total number of items in `groups`. */
export const countItems = (groups: readonly { items: readonly unknown[] }[]): number =>
	groups.reduce((sum, group) => sum + group.items.length, 0);

/**
 * The first groups, whole, as long as they hold at most `budget` items together (always at least
 * the first group, however long). For lists where cutting a group would mislead (a show's songs).
 */
export function wholeGroupsWithin<G extends { items: readonly unknown[] }>(
	groups: readonly G[],
	budget: number
): G[] {
	const kept: G[] = [];
	let used = 0;
	for (const group of groups) {
		if (kept.length > 0 && used + group.items.length > budget) break;
		kept.push(group);
		used += group.items.length;
	}
	return kept;
}

/**
 * The groups cut to their first `budget` items in all, the last kept group possibly shortened.
 * For lists where a long group can be cut (songs heard twice).
 */
export function firstItemsOfGroups<G extends { items: readonly unknown[] }>(
	groups: readonly G[],
	budget: number
): G[] {
	const kept: G[] = [];
	let left = budget;
	for (const group of groups) {
		if (left <= 0) break;
		kept.push(group.items.length <= left ? group : { ...group, items: group.items.slice(0, left) });
		left -= group.items.length;
	}
	return kept;
}
