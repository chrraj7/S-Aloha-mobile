/**
 * HTTP layer of the API client. No React Native or Expo import: Node.js runs this file as it is,
 * for the tests in `tests/`.
 */

/** Error returned by the Tafarina API; `status` is 0 when the server gave no usable answer. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** A JSON answer and the total of its register (`X-Total-Count`), `null` when the server sent none. */
export type Answer<T> = { data: T; total: number | null };

export type Transport = {
  baseUrl: string;
  /** Replaced by the tests. */
  fetcher?: typeof fetch;
  /** Time allowed for the whole exchange, in milliseconds. */
  timeoutMs?: number;
};

export const DEFAULT_TIMEOUT_MS = 20000;

/**
 * Calls `<baseUrl>/api<path>`. Every failure is an `ApiError`: an unreachable server or one that
 * does not answer in time (status 0), an HTTP error (its status, with the message of the API when
 * it gives one), or an answer that is not JSON, as a wrong address returns (status 0).
 */
export async function send<T>(transport: Transport, path: string, token?: string | null, init?: RequestInit): Promise<Answer<T>> {
  const { baseUrl, fetcher = fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = transport;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetcher(`${baseUrl}/api${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
          'X-Tafarina': '1',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init?.headers,
        },
      });
    } catch {
      throw new ApiError(controller.signal.aborted
        ? `The API (${baseUrl}) did not answer in time. Check the network and try again.`
        : `Unable to reach the API (${baseUrl}). Check the address and network.`, 0);
    }

    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { message?: unknown } | null;
      const message = typeof body?.message === 'string' && body.message.trim() ? body.message : fallbackMessage(response.status);
      throw new ApiError(message, response.status);
    }

    if (response.status === 204) return { data: undefined as T, total: null };

    let data: T;
    try {
      data = await response.json() as T;
    } catch {
      throw new ApiError(controller.signal.aborted
        ? `The API (${baseUrl}) did not answer in time. Check the network and try again.`
        : `The server at ${baseUrl} did not answer as a Tafarina API. Check the address.`, 0);
    }
    const count = Number.parseInt(response.headers.get('X-Total-Count') ?? '', 10);
    return { data, total: Number.isFinite(count) ? count : null };
  } finally {
    clearTimeout(timer);
  }
}

/** Message for an HTTP error whose body carries none (the API answers 403 and 404 without a body). */
export function fallbackMessage(status: number): string {
  if (status === 401) return 'Session expired. Sign in again.';
  if (status === 403) return 'Your role does not allow this.';
  if (status === 404) return 'Not found, or outside your perimeters.';
  if (status >= 500) return `The server reported an error (${status}). Try again later.`;
  return `API error (${status}).`;
}

/** Query string of the given parameters; empty, `null` and `undefined` values are left out. */
export function query(params: Record<string, string | number | null | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

/** One page of a register, with its total when it is known. */
export type Page<T> = { items: T[]; total: number };

/**
 * The page of a register answer. A Tafarina version without pagination ignores `page` and returns
 * the whole register, without `X-Total-Count`: the page is then cut here.
 */
export function pageOf<T>(answer: Answer<T[]>, page: number, size: number): Page<T> {
  const rows = Array.isArray(answer.data) ? answer.data : [];
  if (answer.total !== null) return { items: rows, total: answer.total };
  return { items: rows.slice((page - 1) * size, page * size), total: rows.length };
}
