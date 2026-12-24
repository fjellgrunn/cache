import {
  AllOperationResult,
  AllOptions,
  Item,
  ItemQuery,
  LocKeyArray
} from "@fjell/types";
import {
  createAllWrapper,
} from "@fjell/core";
import { NotFoundError } from "@fjell/http-api";
import { CacheContext } from "../CacheContext.js";
import { createQueryHash } from "../normalization.js";
import { loadPage, pageKey } from "./page.js";
import LibLogger from "../logger.js";
export { clearInFlightRequests } from "./page.js";

const logger = LibLogger.get('all');

export const all = async <
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never
>(
  query: ItemQuery = {},
  locations: LocKeyArray<L1, L2, L3, L4, L5> | [] = [],
  context: CacheContext<V, S, L1, L2, L3, L4, L5>,
  allOptions?: AllOptions
): Promise<[CacheContext<V, S, L1, L2, L3, L4, L5>, AllOperationResult<V>]> => {
  const { coordinate } = context;
  logger.default('all', { query, locations, allOptions });

  // Use wrapper for validation
  const wrappedAll = createAllWrapper(
    coordinate,
    async (q, locs, opts) => {
      return await executeAllLogic(q ?? {}, locs ?? [], context, opts);
    }
  );

  const result = await wrappedAll(query, locations, allOptions);
  return [context, result];
};

async function executeAllLogic<
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never
>(
  query: ItemQuery,
  locations: LocKeyArray<L1, L2, L3, L4, L5> | [],
  context: CacheContext<V, S, L1, L2, L3, L4, L5>,
  allOptions?: AllOptions
): Promise<AllOperationResult<V>> {
  const { api, pkType, coordinate, options } = context;
  if (options?.bypassCache) return api.all(query, locations, allOptions);

  const limit = allOptions?.limit ?? query.limit;
  const offset = allOptions?.offset ?? query.offset ?? 0;
  const hash = pageKey('all', createQueryHash(pkType, { ...query, limit, offset }, locations),
    pkType, coordinate.scopes, options?.accessScope);
  return loadPage(context, hash, query, locations, async () => {
    try {
      return await api.all(query, locations, allOptions);
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
      // Preserve the existing all() contract for a missing collection.
      return { items: [], metadata: { total: 0, returned: 0, limit, offset, hasMore: false } };
    }
  });
}
