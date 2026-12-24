import type { ClientApi } from '@fjell/client-api';
import { createCoordinate } from '@fjell/core';
import { createRegistry } from '@fjell/registry';
import type { ComKey, Item, ItemQuery, LocKeyArray } from '@fjell/types';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCache } from '../../src/Cache.js';

type Player = Item<'player', 'parent', 'team'> & { name: string };
type Client = ClientApi<Player, 'player', 'parent', 'team'>;
const events = () => ({ created: { at: new Date(0) }, updated: { at: new Date(0) }, deleted: { at: null } });
type Path = LocKeyArray<'parent', 'team'>;
const path = (team = 7): Path => [{ kt: 'parent', lk: 0 }, { kt: 'team', lk: team }];
let db = 0;

function response(loc: Path, offset: number, limit = 1, name = 'alpha') {
  return {
    items: offset >= 2 ? [] : [{ key: { kt: 'player' as const, pk: offset + 1, loc }, name, events: events() }],
    metadata: { total: 2, returned: offset >= 2 ? 0 : 1, offset, limit, hasMore: offset === 0 }
  };
}

// Override the test harness's shared Map mock with real IndexedDB transactions
// and independent database names. Multiple instances in one test share a factory.
beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); });

const disposers: (() => void)[] = [];
afterEach(() => {
  disposers.splice(0).forEach(destroy => destroy());
  vi.unstubAllGlobals();
});

function setup(cacheType: 'memory' | 'indexedDB' = 'memory', scope = 'public', twoLayer = false,
  name = 'pages-' + ++db) {
  if (cacheType === 'indexedDB') vi.stubGlobal('window', globalThis);
  const all = vi.fn<Client['all']>(async (query = {}, loc = [], opts) => {
    if (loc.length !== 2) throw new Error('test requires a parent path');
    return response(loc, opts?.offset ?? query.offset ?? 0, opts?.limit ?? query.limit, scope);
  });
  const find = vi.fn<Client['find']>(async (_finder, _params, loc = [], opts) => {
    if (loc.length !== 2) throw new Error('test requires a parent path');
    return response(loc, opts?.offset ?? 0, opts?.limit, scope);
  });
  const get = vi.fn(async (key: Player['key']) => ({ key, name: scope, events: events() }));
  const reads: Pick<Client, 'all' | 'get' | 'find'> = { all, get, find };
  const cache = createCache<Player, 'player', 'parent', 'team'>(reads as Client,
    createCoordinate(['player', 'parent', 'team'], [scope]), createRegistry('cache'), {
      cacheType, indexedDBConfig: { dbName: name, version: 5 },
      twoLayer: twoLayer ? { queryTTL: 120, facetTTL: 60 } : void 0
    });
  disposers.push(() => cache.destroy());
  return { cache, all, find, get };
}

describe.each(['memory', 'indexedDB'] as const)('%s page identity', type => {
  it.each([false, true])('keeps the original total, order and hasMore, including empty pages (two layers %s)', async two => {
    const { all, cache } = setup(type, 'alpha', two);
    expect(cache.cacheMap.implementationType.toLowerCase()).toContain(type.toLowerCase());
    for (const offset of [0, 0, 1, 1, 2, 2]) {
      const result = await cache.operations.all({}, path(), { limit: 1, offset });
      expect(result).toEqual(response(path(), offset));
      result.metadata.total = 123; // A caller cannot rewrite the stored metadata.
    }
    expect(all).toHaveBeenCalledTimes(3);
  });

  it('separates find pages from one another and from all()', async () => {
    const { cache, find } = setup(type, 'alpha');
    for (const offset of [0, 0, 1, 1]) {
      const result = await cache.operations.find('byPosition', { position: 'G' }, path(), { limit: 1, offset });
      expect(result).toEqual(response(path(), offset));
    }
    expect(find).toHaveBeenCalledTimes(2);
  });

  it('coalesces identical reads only and uses the effective pagination, filters, sort and complete location', async () => {
    const { cache, all } = setup(type, 'alpha');
    const read = cache.operations.all.bind(cache.operations);
    const first = { offset: 0, limit: 1 };
    const pages = await Promise.all([
      read({}, path(), first), read({}, path(), { limit: 1, offset: 1 }),
      read({ offset: 1, limit: 9 }, path(), first), read({ limit: 1 }, path())
    ]);
    expect(pages.map(p => p.items[0].key.pk)).toEqual([1, 2, 1, 1]);
    expect(all).toHaveBeenCalledTimes(2);
    await read({}, path(), { limit: 2 });
    await read({}, path(0), first);
    const filter: ItemQuery = { compoundCondition: { compoundType: 'AND', conditions: [{ column: 'name', value: 'alpha', operator: '==' }] } };
    await read(filter, path(), first);
    await read({ ...filter, orderBy: [{ field: 'name', direction: 'asc' }] }, path(), first);
    await read({ ...filter, orderBy: [{ field: 'name', direction: 'desc' }] }, path(), first);
    expect(all).toHaveBeenCalledTimes(7);
  });

  it('isolates cache instances including overlapping reads for the same identifiers', async () => {
    const dbName = 'scopes-' + ++db;
    const left = setup(type, 'alpha', false, dbName);
    const right = setup(type, 'beta', false, dbName);
    const read = ({ cache }: ReturnType<typeof setup>) => cache.operations.all({}, path());
    for (let i = 0; i < 2; i++) {
      const pages = await Promise.all([read(left), read(right)]);
      expect(pages.map(p => p.items[0].name)).toEqual(['alpha', 'beta']);
    }
    const key: ComKey<'player', 'parent', 'team'> = { kt: 'player', pk: 99, loc: path() };
    const items = await Promise.all([left.cache.operations.get(key), right.cache.operations.get(key)]);
    expect(items.map(item => item?.name)).toEqual(['alpha', 'beta']);
  });

  it('refetches if an indexed row is unreadable or has a different parent', async () => {
    const { cache, all } = setup(type, 'alpha');
    const read = () => cache.operations.all({}, path(), { limit: 1 });
    const first = await read();
    const lookup = vi.spyOn(cache.cacheMap, 'get');
    lookup.mockRejectedValueOnce(new Error('read failed'));
    expect(await read()).toEqual(first);
    lookup.mockResolvedValueOnce(response(path(123), 0).items[0]);
    expect(await read()).toEqual(first);
    expect(await read()).toEqual(first);
    expect(all).toHaveBeenCalledTimes(3);
  });

  it('refetches old key-only entries, malformed metadata, and missing rows even for filtered queries', async () => {
    const { cache, all } = setup(type, 'alpha');
    const map = cache.cacheMap;
    const store = vi.spyOn(map, 'setQueryResult');
    const read = () => cache.operations.all({ compoundCondition: { compoundType: 'AND', conditions: [{ column: 'name', value: 'alpha', operator: '==' }] } }, path(), { limit: 1 });
    const first = await read();
    const [hash, keys] = store.mock.calls[0];
    await map.setQueryResult(hash, keys);
    expect(await read()).toEqual(first);
    await map.setQueryResult(hash, keys, { pagination: { ...first.metadata, returned: 0 } });
    expect(await read()).toEqual(first);
    await map.delete(keys[0]);
    expect(await read()).toEqual(first);
    expect(all).toHaveBeenCalledTimes(4);
  });
});

describe.each([false, true])('persisted IndexedDB pages (two layers %s)', two => {
  it('removes invalidated empty pages from disk and preserves unrelated pages', async () => {
    const name = 'reopen-' + ++db;
    const first = setup('indexedDB', 'alpha', two, name);
    const store = vi.spyOn(first.cache.cacheMap, 'setQueryResult');
    const blank = { offset: 2, limit: 1 };
    await first.cache.operations.all({}, path(1), blank);
    await first.cache.operations.all({}, path(2), blank);
    const hash = store.mock.calls[0][0];
    await first.cache.cacheMap.deleteQueryResult(hash);

    const second = setup('indexedDB', 'alpha', two, name);
    await second.cache.operations.all({}, path(1), blank);
    await second.cache.operations.all({}, path(2), blank);
    expect(second.all).toHaveBeenCalledExactlyOnceWith({}, path(1), blank);

    await second.cache.cacheMap.clearQueryResults();
    const third = setup('indexedDB', 'alpha', two, name);
    await third.cache.operations.all({}, path(2), blank);
    expect(third.all).toHaveBeenCalledOnce();
  });

  it('restores ordered rows together with their server metadata', async () => {
    const name = 'warm-' + ++db;
    const first = setup('indexedDB', 'alpha', two, name);
    const expected = await first.cache.operations.all({}, path(), { offset: 1, limit: 1 });
    const second = setup('indexedDB', 'alpha', two, name);
    expect(await second.cache.operations.all({}, path(), { offset: 1, limit: 1 })).toEqual(expected);
    expect(second.all).not.toHaveBeenCalled();
    expect(await second.cache.cacheMap.keys()).toEqual([expected.items[0].key]);
  });
});

it('does not cache a failed page or leave a rejected flight behind', async () => {
  const { all, cache } = setup();
  const failure = new Error('offline');
  all.mockRejectedValueOnce(failure);
  const read = () => cache.operations.all({}, path());
  expect(await Promise.allSettled([read(), read()])).toEqual([
    { status: 'rejected', reason: expect.objectContaining({ message: '[all] Operation failed: offline', cause: failure }) },
    { status: 'rejected', reason: expect.objectContaining({ message: '[all] Operation failed: offline', cause: failure }) }
  ]);
  expect(all).toHaveBeenCalledOnce();
  expect((await read()).items).toHaveLength(1);
  expect(all).toHaveBeenCalledTimes(2);
});

it('removes query references from IndexedDB even across a fresh cache instance', async () => {
  const dbName = 'invalidate-keys-' + ++db;
  const { cache } = setup('indexedDB', 'alpha', false, dbName);
  const item = response(path(), 0).items[0];
  const other = response(path(8), 0).items[0];
  await cache.cacheMap.set(item.key, item);
  await cache.cacheMap.set(other.key, other);
  await cache.cacheMap.setQueryResult('main', [item.key]);
  await cache.cacheMap.setQueryResult('other', [other.key]);
  await cache.cacheMap.invalidateItemKeys([item.key]);
  const reloaded = setup('indexedDB', 'alpha', false, dbName).cache.cacheMap;
  expect(await reloaded.getQueryResultWithMetadata?.('main')).toBeNull();
  expect(await reloaded.getQueryResultWithMetadata?.('other')).toMatchObject({ itemKeys: [other.key] });
});

it('keeps a persisted page lookup live when another query is changed', async () => {
  const name = 'pending-index-' + ++db;
  const initial = setup('indexedDB', 'alpha', false, name).cache.cacheMap;
  await initial.setQueryResult('other', [], { pagination: response(path(8), 2).metadata });
  await initial.setQueryResult('target', [], { pagination: response(path(), 2).metadata });
  const restored = setup('indexedDB', 'alpha', false, name).cache.cacheMap;
  const other = restored.getQueryResultWithMetadata?.('other');
  const target = restored.getQueryResultWithMetadata?.('target');
  const removed = restored.deleteQueryResult('target');
  const changed = restored.setQueryResult('first', [], { pagination: response(path(), 2).metadata });
  await Promise.all([removed, changed]);
  expect(await other).toMatchObject({ metadata: { pagination: { offset: 2 } } });
  expect(await target).toBeNull();
  expect(await restored.getQueryResultWithMetadata?.('target')).toBeNull();
});
