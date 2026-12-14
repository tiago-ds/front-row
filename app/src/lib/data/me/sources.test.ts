import { describe, expect, it } from 'vitest';
import { ApiRequestError } from '#lib/api.ts';
import { cleanUsername, errorKind, retryAfter } from './sources.ts';

describe('cleanUsername', () => {
	it.each([
		['  demo-fan ', 'demo-fan'],
		['@demo-fan', 'demo-fan'],
		['https://www.setlist.fm/user/demo-fan', 'demo-fan'],
		['setlist.fm/user/demo%20fan/attended', 'demo fan']
	])('%s → %s', (input, expected) => {
		expect(cleanUsername(input)).toBe(expected);
	});
});

describe('errorKind', () => {
	it.each([
		[new ApiRequestError(404, 'not_found', 'x'), 'not_found'],
		[new ApiRequestError(429, 'rate_limited', 'x', 3), 'rate_limited'],
		[new ApiRequestError(0, 'network_error', 'x'), 'network'],
		[new ApiRequestError(501, 'not_implemented', 'x'), 'unavailable'],
		[new ApiRequestError(400, 'bad_request', 'x'), 'other'],
		[new Error('boom'), 'other']
	])('classifies %s', (error, kind) => {
		expect(errorKind(error)).toBe(kind);
	});

	it('reads Retry-After', () => {
		expect(retryAfter(new ApiRequestError(429, 'rate_limited', 'x', 3))).toBe(3);
		expect(retryAfter(new Error('x'))).toBeUndefined();
	});
});
