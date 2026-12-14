/**
 * Plural choice for messages that count things ("1 show" / "2 shows"). Messages come in pairs
 * of keys ending in `_one` and `_other`; this picks one with the active locale's plural rules.
 */
import { getLocale } from '#lib/paraglide/runtime.js';

/** Returns `one` when `count` takes the singular form in the active locale, else `other`. */
export function plural<T>(count: number, one: T, other: T): T {
	return new Intl.PluralRules(getLocale()).select(count) === 'one' ? one : other;
}
