import { Hono } from 'hono';
import { cacheKey, cachedJson, TTL } from '../cache';
import type { AppEnv } from '../env';
import { parsePage, parseUserId } from '../validate';

/** `/api/users` routes. */
export const users = new Hono<AppEnv>();

/** `GET /api/users/:userId/attended?page=` → `Page<Setlist>` (setlist.fm, 1 h). */
users.get('/:userId/attended', (c) => {
	const userId = parseUserId(c.req.param('userId'));
	const page = parsePage(c.req.query('page'));
	const path = `/api/users/${encodeURIComponent(userId)}/attended`;
	return cachedJson(c, cacheKey(c, path, { page }), TTL.attended, () =>
		c.var.setlistFm.userAttended(userId, page)
	);
});
