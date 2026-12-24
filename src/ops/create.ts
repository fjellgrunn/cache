import { isCreateOutcomeUnknown } from '@fjell/client-api';
import { invalidateReads } from './requestScope.js';
import {
  CreateOptions,
  Item
} from "@fjell/types";
import {
  createCreateWrapper,
} from "@fjell/core";
import { CacheContext } from "../CacheContext.js";
import { CacheEventFactory } from "../events/CacheEventFactory.js";
import LibLogger from "../logger.js";

const logger = LibLogger.get('create');

export const create = async <
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never
>(
  v: Partial<Item<S, L1, L2, L3, L4, L5>>,
  options: CreateOptions<S, L1, L2, L3, L4, L5> | undefined,
  context: CacheContext<V, S, L1, L2, L3, L4, L5>
): Promise<[CacheContext<V, S, L1, L2, L3, L4, L5>, V]> => {
  const { coordinate } = context;
  const locations = options?.locations ?? options?.key?.loc ?? [];
  logger.default('create', { locationCount: locations.length });

  const wrappedCreate = createCreateWrapper(
    coordinate,
    async (item, createOptions) => executeCreateLogic(item, createOptions, context)
  );

  try {
    const constraints = options?.key || locations.length ? options : void 0;
    return [context, await wrappedCreate(v, constraints)];
  } catch (error) {
    // The Core operation wrapper retains the original client error as its cause.
    const cause = error instanceof Error ? error.cause : void 0;
    const original = isCreateOutcomeUnknown(error) ? error : cause;
    if (!isCreateOutcomeUnknown(original)) throw error;
    // The server may already have committed. Do not let an old empty page
    // hide that record, or let an adapter error hide the reconciliation ID.
    try {
      await invalidateReads(context.cacheMap, () => context.cacheMap.clearQueryResults());
    } catch {
      logger.warning('Could not clear query results after an uncertain create');
    }
    throw original;
  }
};

async function executeCreateLogic<
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never
>(
  v: Partial<Item<S, L1, L2, L3, L4, L5>>,
  options: CreateOptions<S, L1, L2, L3, L4, L5> | undefined,
  context: CacheContext<V, S, L1, L2, L3, L4, L5>
): Promise<V> {
  const startTime = Date.now();
  const locations = options?.locations ?? options?.key?.loc ?? [];
  const { api, cacheMap, pkType, eventEmitter, ttlManager, evictionManager } = context;

  try {
    logger.debug('CACHE_OP: create() started', {
      operation: 'create',
      itemType: pkType,
      hasLocations: locations.length > 0,
      locationCount: locations.length
    });

    const created = await api.create(v, options);
    const apiDuration = Date.now() - startTime;
    
    const { keyStr, evictedKeys } = await invalidateReads(cacheMap, async () => {
      await cacheMap.clearQueryResults();
      await cacheMap.set(created.key, created);

      // Set TTL metadata for the newly cached item
      const keyStr = JSON.stringify(created.key);
      await ttlManager.onItemAdded(keyStr, cacheMap);

      // Handle eviction for the newly cached item
      const evictedKeys = await evictionManager.onItemAdded(keyStr, created, cacheMap);
      // Remove evicted items from cache
      for (const evictedKey of evictedKeys) {
        const parsedKey = JSON.parse(evictedKey);
        await cacheMap.delete(parsedKey);
      }
      return { keyStr, evictedKeys };
    });

    // Emit events
    const itemEvent = CacheEventFactory.itemCreated(created.key, created as V, 'api');
    eventEmitter.emit(itemEvent);

    const queryInvalidatedEvent = CacheEventFactory.createQueryInvalidatedEvent(
      [], // We don't track which specific queries were invalidated
      'item_changed',
      { source: 'operation', context: { operation: 'create' } }
    );
    eventEmitter.emit(queryInvalidatedEvent);

    const totalDuration = Date.now() - startTime;
    logger.debug('CACHE_OP: create() completed successfully', {
      operation: 'create',
      itemType: pkType,
      key: keyStr,
      evictedCount: evictedKeys.length,
      apiDuration,
      totalDuration
    });

    return created;
  } catch (e: any) {
    const duration = Date.now() - startTime;
    logger.error('CACHE_OP: create() operation failed', {
      operation: 'create',
      itemType: pkType,
      locationCount: locations.length,
      duration,
      errorType: e?.constructor?.name || typeof e,
      errorCode: e?.code || e?.errorInfo?.code,
      cacheType: cacheMap.implementationType,
      suggestion: 'Check validation errors, duplicate constraints, required fields, and API connectivity'
    });
    throw e;
  }
}
