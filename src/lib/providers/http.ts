import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Provenance } from "@/lib/domain/types";
import { providerCache } from "@/lib/schema";

const USER_AGENT =
  "BioTargetAI/1.0 (research prototype; reproducible target prioritisation; +https://biotarget.ai)";

export interface ProviderResponse<T> {
  data: T;
  provenance: Provenance;
  fromCache: boolean;
}

interface FetchJsonOptions<T> {
  provider: string;
  endpoint: string;
  url: string;
  cacheKey: string;
  ttlSeconds: number;
  init?: RequestInit;
  parse?: (response: Response) => Promise<T>;
  version?: string;
  timeoutMs?: number;
  maxAttempts?: number;
}

async function readCache<T>(cacheKey: string): Promise<{ payload: T; fetchedAt: Date; version?: string } | null> {
  if (process.env.VITEST) return null;
  try {
    const rows = await db
      .select()
      .from(providerCache)
      .where(eq(providerCache.cacheKey, cacheKey))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    if (row.expiresAt.getTime() < Date.now()) return null;
    return {
      payload: row.payloadJson as T,
      fetchedAt: row.fetchedAt,
      ...(row.version ? { version: row.version } : {}),
    };
  } catch {
    // Cache is an optimisation; a missing database must not block a request.
    return null;
  }
}

async function writeCache<T>(
  cacheKey: string,
  provider: string,
  endpoint: string,
  payload: T,
  ttlSeconds: number,
  version?: string
): Promise<void> {
  if (process.env.VITEST) return;
  try {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    await db
      .insert(providerCache)
      .values({
        provider,
        endpoint,
        cacheKey,
        payloadJson: payload,
        version,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: providerCache.cacheKey,
        set: { payloadJson: payload, version, fetchedAt: new Date(), expiresAt },
      });
  } catch {
    // Fail soft: the response is still usable without a cache write.
  }
}

export async function fetchProviderJson<T>({
  provider,
  endpoint,
  url,
  cacheKey,
  ttlSeconds,
  init,
  parse,
  version,
  timeoutMs,
  maxAttempts,
}: FetchJsonOptions<T>): Promise<ProviderResponse<T>> {
  const cached = await readCache<T>(cacheKey);
  if (cached) {
    return {
      data: cached.payload,
      fromCache: true,
      provenance: {
        provider,
        ...(version ?? cached.version ? { version: version ?? cached.version } : {}),
        retrievedAt: cached.fetchedAt.toISOString(),
        sourceUrl: url,
        query: { endpoint },
      },
    };
  }

  let lastError: unknown;
  const attempts = maxAttempts ?? 3;
  const timeout = timeoutMs ?? 25_000;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
          ...(init?.headers ?? {}),
        },
        signal: AbortSignal.timeout(timeout),
        cache: "no-store",
      });

      if (response.status === 429 || response.status >= 500) {
        throw new Error(`Provider ${provider} returned ${response.status}`);
      }
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(
          `Provider ${provider} returned ${response.status}${body ? `: ${body.slice(0, 200)}` : ""}`
        );
      }

      const data = parse ? await parse(response) : ((await response.json()) as T);
      const retrievedAt = new Date().toISOString();
      await writeCache(cacheKey, provider, endpoint, data, ttlSeconds, version);
      return {
        data,
        fromCache: false,
        provenance: {
          provider,
          ...(version ? { version } : {}),
          retrievedAt,
          sourceUrl: url,
          query: { endpoint },
        },
      };
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`Provider ${provider} failed`);
}

export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index] as T, index);
    }
  });
  await Promise.all(workers);
  return results;
}

export function cacheKey(parts: unknown): string {
  return JSON.stringify(parts);
}
