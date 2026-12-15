import type { ApiErrorBody, ApiErrorCode } from '@front-row/core';
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Default HTTP status of each error code. */
const STATUS: Record<ApiErrorCode, ContentfulStatusCode> = {
	bad_request: 400,
	forbidden: 403,
	not_found: 404,
	rate_limited: 429,
	upstream_error: 502,
	not_implemented: 501,
	internal_error: 500
};

/** An error that becomes a JSON error response; throw it from any handler. */
export class ApiError extends Error {
	/** HTTP status sent to the client. */
	readonly status: ContentfulStatusCode;
	/** Extra response headers (e.g. `Retry-After` on 429). */
	readonly headers: Record<string, string>;

	constructor(
		readonly code: ApiErrorCode,
		message: string,
		options: {
			status?: ContentfulStatusCode;
			headers?: Record<string, string>;
			cause?: unknown;
		} = {}
	) {
		super(message, { cause: options.cause });
		this.name = 'ApiError';
		this.status = options.status ?? STATUS[code];
		this.headers = options.headers ?? {};
	}
}

/** Builds the JSON error response `{ error: { code, message } }`. */
export function errorResponse(
	c: Context,
	code: ApiErrorCode,
	message: string,
	status: ContentfulStatusCode = STATUS[code],
	headers: Record<string, string> = {}
): Response {
	const body: ApiErrorBody = { error: { code, message } };
	for (const [name, value] of Object.entries(headers)) c.header(name, value);
	c.header('Cache-Control', 'no-store');
	return c.json(body, status);
}

/** Hono `onError` handler: ApiError becomes its response, anything else a 500. */
export function handleError(err: Error, c: Context): Response {
	if (err instanceof ApiError) {
		if (err.status >= 500) console.error(err.message, err.cause ?? '');
		return errorResponse(c, err.code, err.message, err.status, err.headers);
	}
	console.error(err);
	return errorResponse(c, 'internal_error', 'Unexpected error');
}

/** Placeholder response for routes that are not implemented yet. */
export const notImplemented = (c: Context): Response =>
	errorResponse(c, 'not_implemented', `${c.req.method} ${c.req.path} is not implemented yet`);
