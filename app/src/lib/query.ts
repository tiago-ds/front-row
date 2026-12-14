import { QueryClient } from '@tanstack/svelte-query';
import { ApiRequestError } from './api';

/** The app-wide TanStack Query client: cached for the session, no retries on 4xx. */
export function createQueryClient(): QueryClient {
	return new QueryClient({
		defaultOptions: {
			queries: {
				staleTime: 5 * 60 * 1000,
				gcTime: 60 * 60 * 1000,
				refetchOnWindowFocus: false,
				retry: (failures, error) =>
					!(error instanceof ApiRequestError && error.status >= 400 && error.status < 500) &&
					failures < 2
			}
		}
	});
}
