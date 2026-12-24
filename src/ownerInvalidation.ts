import type { Registry } from '@fjell/registry';
import { isInstance } from './Instance.js';
import { CacheEventFactory } from './events/CacheEventFactory.js';
import { invalidateReads } from './ops/requestScope.js';
import { normalizeKeyValue } from './normalization.js';

type Parent = { readonly kt: string; readonly lk: number | string };
export type CacheOwner = {
  readonly kt: string;
  readonly pk: number | string;
  readonly loc?: readonly Parent[];
};
export interface OwnerInvalidationOptions {
  /** Exactly the coordinate scopes registered for these caches. Defaults to unscoped. */
  scopes?: readonly string[];
  /** The non-secret permission partition used at cache construction. */
  accessScope?: string;
}

const pathOf = (key: CacheOwner): Parent[] => [{ kt: key.kt, lk: key.pk }, ...(key.loc ?? [])];

// Match the storage adapter's normalized identifier semantics, including zero.
// An equal primary key under a different ancestor belongs to a different owner.
function within(path: readonly Parent[], owner: readonly Parent[]) {
  const start = path.length - owner.length;
  return start >= 0 && owner.every(({ kt, lk }, i) =>
    path[start + i]?.kt === kt && normalizeKeyValue(path[start + i].lk) === normalizeKeyValue(lk));
}

/**
 * Invalidate one full owner path across an exact registry and permission scope.
 * The owner's row includes its embedded aggregates. Descendants are identified
 * by their coordinate suffix. Never clear an entire map as a fallback.
 */
export async function invalidateOwner(
  registry: Registry, key: CacheOwner, options: OwnerInvalidationOptions = {}
): Promise<void> {
  const owner = pathOf(key).map(({ kt, lk }) => ({ kt, lk }));
  if (owner.some(({ kt, lk }) => !kt || (typeof lk !== 'string' && !Number.isFinite(lk)) || lk === '')) {
    throw new Error('A complete owner key is required');
  }
  const scopes = [...(options.scopes ?? [])].sort();
  const matching = (values: readonly string[]) => values.length === scopes.length &&
    [...values].sort().every((s, i) => s === scopes[i]);
  const seen = new Set<object>();
  const jobs: Promise<void>[] = [];
  for (const { kta, scopes: registered } of registry.getCoordinates()) {
    const start = kta.length - owner.length;
    if (start < 0 || !matching(registered ?? []) || owner.some((p, i) => kta[start + i] !== p.kt)) continue;
    const cache = registry.get(kta, { scopes });
    if (!isInstance(cache) || !matching(cache.coordinate.scopes ?? []) ||
      cache.options?.accessScope !== options.accessScope || seen.has(cache.cacheMap)) continue;
    const map = cache.cacheMap;
    seen.add(map);
    jobs.push(invalidateReads(map, async () => {
      if (!map.getQueryHashes || !map.getQueryResultWithMetadata) {
        throw new Error('Owner invalidation requires an enumerable cache query index');
      }
      const hashes = await map.getQueryHashes();
      const invalidated: string[] = [];
      for (const hash of hashes) {
        const entry = await map.getQueryResultWithMetadata(hash);
        if (!entry) continue;
        const locations = entry.metadata?.locations ?? [];
        const sharesParent = start === 0 && locations.length === owner.length - 1 &&
          within(locations, owner.slice(1));
        if (sharesParent || within(locations, owner) ||
          entry.itemKeys.some(item => within(pathOf(item), owner))) {
          await map.deleteQueryResult(hash);
          // Web Storage deletion is best-effort. In particular a stale empty
          // page would have no missing rows to force a later refetch.
          if (await map.hasQueryResult(hash)) throw new Error('Query removal failed');
          invalidated.push(hash);
        }
      }
      for (const item of await map.keys()) {
        if (!within(pathOf(item), owner)) continue;
        await map.delete(item);
        const id = JSON.stringify(item);
        await map.deleteMetadata(id);
        cache.evictionManager.onItemRemoved(id, map);
      }
      cache.eventEmitter.emit(CacheEventFactory.createQueryInvalidatedEvent(invalidated, 'location_changed'));
    }));
  }
  const results = await Promise.allSettled(jobs);
  const failures = results.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Owner invalidation failed');
}
