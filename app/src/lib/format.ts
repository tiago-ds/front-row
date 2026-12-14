import { getLocale } from '#lib/paraglide/runtime.js';

/** Formats a number with the active locale (e.g. 1,234 or 1.234). */
export const formatNumber = (value: number, options?: Intl.NumberFormatOptions): string =>
	new Intl.NumberFormat(getLocale(), options).format(value);

/** Formats a 0..1 share as a percentage with the active locale. */
export const formatPercent = (share: number, maximumFractionDigits = 0): string =>
	formatNumber(share, { style: 'percent', maximumFractionDigits });

/** Formats an ISO `YYYY-MM-DD` date with the active locale (no time zone shifts). */
export const formatDate = (
	iso: string,
	options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }
): string =>
	new Intl.DateTimeFormat(getLocale(), { timeZone: 'UTC', ...options }).format(
		new Date(`${iso}T00:00:00Z`)
	);
