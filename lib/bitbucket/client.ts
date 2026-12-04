const API = "https://api.bitbucket.org/2.0";

export class BitbucketError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    message: string,
  ) {
    super(message);
  }
}

type Page<T> = { values: T[]; next?: string };

export type BitbucketClient = {
  get<T>(path: string, params?: Record<string, string | string[]>): Promise<T>;
  /** Yields one page of values at a time, following `next` links. */
  pages<T>(
    path: string,
    params?: Record<string, string | string[]>,
    maxPages?: number,
  ): AsyncGenerator<T[]>;
  requestCount(): number;
};

function buildUrl(path: string, params: Record<string, string | string[]> = {}) {
  const url = new URL(path.startsWith("http") ? path : `${API}${path}`);
  for (const [key, value] of Object.entries(params)) {
    for (const v of Array.isArray(value) ? value : [value]) url.searchParams.append(key, v);
  }
  return url.toString();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createClient(authorization: string): BitbucketClient {
  let requests = 0;

  async function request<T>(url: string, attempt = 0): Promise<T> {
    requests += 1;
    const res = await fetch(url, {
      headers: { Authorization: authorization, Accept: "application/json" },
      cache: "no-store",
    });
    if (res.status === 429 && attempt < 4) {
      const retryAfter = Number(res.headers.get("retry-after")) || 2 ** attempt * 5;
      await sleep(retryAfter * 1000);
      return request(url, attempt + 1);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      let message = body.slice(0, 300);
      try {
        message = JSON.parse(body)?.error?.message ?? message;
      } catch {}
      throw new BitbucketError(res.status, new URL(url).pathname, message || res.statusText);
    }
    return res.json() as Promise<T>;
  }

  return {
    get: (path, params) => request(buildUrl(path, params)),
    async *pages<T>(path: string, params?: Record<string, string | string[]>, maxPages = 50) {
      let url: string | undefined = buildUrl(path, params);
      for (let i = 0; url && i < maxPages; i++) {
        const page: Page<T> = await request<Page<T>>(url);
        yield page.values ?? [];
        url = page.next;
      }
    },
    requestCount: () => requests,
  };
}

export function bearer(token: string) {
  return `Bearer ${token}`;
}

export function basic(username: string, secret: string) {
  return `Basic ${Buffer.from(`${username}:${secret}`).toString("base64")}`;
}

/** Runs `fn` over `items` with at most `limit` in flight. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
