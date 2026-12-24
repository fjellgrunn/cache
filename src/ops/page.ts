import type { AllOperationResult, Item, ItemQuery, LocKeyArray, PaginationMetadata } from '@fjell/types';
import type { CacheContext } from '../CacheContext.js';
import { CacheEventFactory } from '../events/CacheEventFactory.js';
import { unrefTimer } from '../utils/unrefTimer.js';
import { readScope } from './requestScope.js';
import { createNormalizedHashFunction } from '../normalization.js';

const normalizeKey = createNormalizedHashFunction<unknown>();

// Keys are namespaced per cache instance. A one()/findOne() result can never
// serve as a page. Keep lookup, network read and population in one flight.
const pending = new Map<string, { promise: Promise<AllOperationResult<unknown>>; started: number }>();
const maxAge = 25_000;
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of pending) {
    if (now - entry.started >= maxAge) pending.delete(key);
  }
}, 30_000);
unrefTimer(cleanupInterval);

export const clearInFlightRequests = () => pending.clear();

export function pageKey(
  operation: 'all' | 'find', hash: string, pkType: string, scopes: string[] = [],
  accessScope?: string
) {
  return `${operation}:${JSON.stringify([pkType, scopes, accessScope ?? null])}:${hash}`;
}

function isPage(value: PaginationMetadata | undefined, count: number): value is PaginationMetadata {
  return !!value && Number.isSafeInteger(value.total) && value.total >= count &&
    value.returned === count && typeof value.hasMore === 'boolean' &&
    Number.isSafeInteger(value.offset) && value.offset >= 0 &&
    (value.limit == null || (Number.isSafeInteger(value.limit) && value.limit > 0));
}

export function loadPage<
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string, L2 extends string, L3 extends string, L4 extends string, L5 extends string
>(
  context: CacheContext<V, S, L1, L2, L3, L4, L5>,
  hash: string,
  query: ItemQuery,
  locations: LocKeyArray<L1, L2, L3, L4, L5> | [],
  fetch: () => Promise<AllOperationResult<V>>
): Promise<AllOperationResult<V>> {
  const { cacheMap, ttlManager, evictionManager, eventEmitter } = context;
  const scope = readScope(cacheMap);
  const key = scope.key(hash);
  const previous = pending.get(key);
  // A cache map has a single item type. Only the same map can join this read.
  if (previous && Date.now() - previous.started < maxAge) {
    return previous.promise as Promise<AllOperationResult<V>>;
  }

  async function read(): Promise<AllOperationResult<V>> {
    if (scope.barrier) await scope.barrier;
    // Local filtering over a partial set of rows cannot establish the total,
    // order, access decisions, or even whether a page should be empty.
    let entry;
    try {
      entry = await cacheMap.getQueryResultWithMetadata?.(hash);
    } catch {
      // An unreadable query index is a cache miss. Network errors still propagate.
      entry = null;
    }
    if (entry) {
      const pagination = entry.metadata?.pagination;
      if (Array.isArray(entry.itemKeys) && isPage(pagination, entry.itemKeys.length)) {
        const items: V[] = [];
        for (const itemKey of entry.itemKeys) {
          try {
            const item = await cacheMap.get(itemKey);
            if (!item || normalizeKey(item.key) !== normalizeKey(itemKey)) break;
            if (ttlManager.isTTLEnabled() && !await ttlManager.validateItem(JSON.stringify(item.key), cacheMap)) break;
            items.push(item);
          } catch {
            // A partial read must not be returned as a complete page.
            break;
          }
        }
        if (items.length === entry.itemKeys.length) return { items, metadata: { ...pagination } };
      }
      await scope.commit(() => cacheMap.deleteQueryResult(hash));
    }

    const result = await fetch();
    // A timed-out request may finish after its replacement.
    if (pending.get(key)?.promise !== request) return result;
    await scope.commit(async () => {
      for (const item of result.items) {
        await cacheMap.set(item.key, item);
        const itemKey = JSON.stringify(item.key);
        await ttlManager.onItemAdded(itemKey, cacheMap);
        const evicted = await evictionManager.onItemAdded(itemKey, item, cacheMap);
        for (const evictedKey of evicted) await cacheMap.delete(JSON.parse(evictedKey));
      }
      if (isPage(result.metadata, result.items.length)) {
        await cacheMap.setQueryResult(hash, result.items.map(item => item.key), {
          pagination: { ...result.metadata }, locations: locations.map(({ kt, lk }) => ({ kt, lk }))
        });
      }
      eventEmitter.emit(CacheEventFactory.createQueryEvent<V, S, L1, L2, L3, L4, L5>(query, locations, result.items));
    });
    return result;
  }

  const request = read();
  pending.set(key, { promise: request, started: Date.now() });
  const cleanup = () => {
    if (pending.get(key)?.promise === request) pending.delete(key);
  };
  request.then(cleanup, cleanup);
  return request;
}
