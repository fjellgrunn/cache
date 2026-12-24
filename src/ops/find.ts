import {
  FindOperationResult,
  FindOptions,
  Item,
  LocKeyArray
} from "@fjell/types";
import {
  createFindWrapper,
} from "@fjell/core";
import { CacheContext } from "../CacheContext.js";
import { loadPage, pageKey } from "./page.js";
import { createFinderHash } from "../normalization.js";
import LibLogger from "../logger.js";

const logger = LibLogger.get('find');

export const find = async <
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never
>(
  finder: string,
  params: Record<string, string | number | boolean | Date | Array<string | number | boolean | Date>> = {},
  locations: LocKeyArray<L1, L2, L3, L4, L5> | [] = [],
  context: CacheContext<V, S, L1, L2, L3, L4, L5>,
  findOptions?: FindOptions
): Promise<[CacheContext<V, S, L1, L2, L3, L4, L5>, FindOperationResult<V>]> => {
  const { coordinate } = context;
  logger.default('find', { finder, params, locations, findOptions });

  const wrappedFind = (createFindWrapper as any)(
    coordinate,
    async (f: string, p: any, locs: any, opts: any) => {
      return await executeFindLogic(f, p ?? {}, locs ?? [], context, opts);
    },
    {
      operationName: 'find',
      skipValidation: false, // Keep validation enabled, but ensure proper error handling
      debug: context.options?.enableDebugLogging
    }
  );

  const result = await (wrappedFind as any)(finder, params, locations, findOptions) as FindOperationResult<V>;
  return [context, result];
};

async function executeFindLogic<
  V extends Item<S, L1, L2, L3, L4, L5>,
  S extends string,
  L1 extends string = never,
  L2 extends string = never,
  L3 extends string = never,
  L4 extends string = never,
  L5 extends string = never
>(
  finder: string,
  params: Record<string, string | number | boolean | Date | Array<string | number | boolean | Date>>,
  locations: LocKeyArray<L1, L2, L3, L4, L5> | [],
  context: CacheContext<V, S, L1, L2, L3, L4, L5>,
  findOptions?: FindOptions
): Promise<FindOperationResult<V>> {
  const { api, pkType, coordinate, options } = context;
  const fetch = () => api.find(finder, params, locations, findOptions);
  if (options?.bypassCache) return fetch();
  const filter = createFinderHash(finder, params, locations);
  const paging = [findOptions?.limit ?? null, findOptions?.offset ?? 0];
  const hash = pageKey('find', JSON.stringify([filter, paging]), pkType, coordinate.scopes, options?.accessScope);
  return loadPage(context, hash, params, locations, fetch);
}
