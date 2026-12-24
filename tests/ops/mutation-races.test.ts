import type { ClientApi } from '@fjell/client-api';
import { createCoordinate } from '@fjell/core';
import type { Item } from '@fjell/types';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCache, createRegistry } from '../../src/index.js';

type Team = Item<'team'> & { label: string };
type Api = ClientApi<Team, 'team'>;
const key = { kt: 'team' as const, pk: 0 };
const team = (label: string): Team => ({
  key, label, events: { created: { at: new Date(0) }, updated: { at: new Date(0) }, deleted: { at: null } }
});
const page = (items: Team[]) => ({
  items, metadata: { offset: 0, total: items.length, returned: items.length, hasMore: false }
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => { resolve = res; });
  return { promise, resolve };
}

const cleanup: (() => void)[] = [];
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('window', { ...window, indexedDB: globalThis.indexedDB });
});
afterEach(() => {
  cleanup.splice(0).forEach(fn => fn());
  vi.unstubAllGlobals();
});

function setup(store: 'memory' | 'indexedDB' = 'memory') {
  const fresh = team('new');
  const get = vi.fn<Api['get']>(async () => fresh);
  const create = vi.fn<Api['create']>(async () => fresh);
  const update = vi.fn<Api['update']>(async () => fresh);
  const all = vi.fn<Api['all']>(async () => page([fresh]));
  const find = vi.fn<Api['find']>(async () => page([fresh]));
  const client: Pick<Api, 'all' | 'find' | 'get' | 'update' | 'create' | 'remove' | 'action' | 'allAction'> = {
    all, find, get, update, create, remove: async () => {},
    action: async () => [fresh, []], allAction: async () => [[fresh], []]
  };
  const cache = createCache<Team, 'team'>(client as Api,
    createCoordinate(['team'], []), createRegistry(), {
      cacheType: store, indexedDBConfig: { dbName: 'race', version: 5 }
    });
  cleanup.push(() => cache.destroy());
  const ops = cache.operations;
  const mutate = {
    create: () => ops.create({ label: 'new' }),
    update: () => ops.update(key, { label: 'new' }),
    upsert: () => ops.upsert(key, { label: 'new' }),
    remove: () => ops.remove(key),
    set: () => ops.set(key, fresh),
    action: () => ops.action(key, 'rename', {}),
    allAction: () => ops.allAction('rename', {})
  };
  return { cache, ops, mutate, get, create, update, all, find, fresh };
}

describe('reads spanning a cache mutation', () => {
  it.each(['create', 'update', 'upsert', 'remove', 'set', 'action', 'allAction'] as const)(
    'does not repopulate an old page after %s', async op => {
      const { ops, all, mutate, fresh } = setup();
      const old = deferred<ReturnType<typeof page>>();
      all.mockImplementationOnce(() => old.promise);
      const pending = ops.all({});
      await vi.waitFor(() => expect(all).toHaveBeenCalledOnce());
      await mutate[op]();
      const later = op === 'remove' ? [] : [fresh];
      all.mockResolvedValue(page(later));
      old.resolve(page(op === 'create' ? [] : [team('old')]));
      await pending;
      expect(await ops.all({})).toMatchObject(page(later));
      expect(await ops.all({})).toMatchObject(page(later));
      expect(all).toHaveBeenCalledTimes(2);
    });

  it.each(['memory', 'indexedDB'] as const)(
    'keeps the committed row and separates subsequent requests in %s', async store => {
      const { ops, get, find, mutate, fresh, cache } = setup(store);
      const old = deferred<Team>();
      get.mockImplementationOnce(() => old.promise);
      find.mockImplementationOnce(async () => page([await old.promise]));
      const first = ops.get(key);
      const list = ops.find('active', {});
      await vi.waitFor(() => {
        expect(get).toHaveBeenCalledOnce();
        expect(find).toHaveBeenCalledOnce();
      });
      await mutate.update();
      const next = ops.find('active', {});
      old.resolve(team('old'));
      expect((await first)?.label).toBe('old');
      expect((await list).items[0].label).toBe('old');
      expect((await next).items).toEqual([fresh]);
      expect(find).toHaveBeenCalledTimes(2);
      expect(await cache.cacheMap.get(key)).toEqual(fresh);
    });

  it('keeps a lost create response reconcilable and forgets an older empty page', async () => {
    const { all, create, ops, fresh } = setup();
    all.mockResolvedValueOnce(page([]));
    expect((await ops.all({})).items).toEqual([]);
    const error = Object.assign(new Error('lost response'), { outcome: 'unknown', requestId: 'team-create' });
    create.mockRejectedValueOnce(error);
    await expect(ops.create({ label: 'new' })).rejects.toBe(error);
    expect(create).toHaveBeenCalledOnce();
    expect((await ops.all({})).items).toEqual([fresh]);
    expect(all).toHaveBeenCalledTimes(2);
  });

  it('retains the ambiguous outcome even when clearing cached pages fails', async () => {
    const { cache, create, ops, fresh } = setup();
    const error = Object.assign(new Error('lost response'), { outcome: 'unknown' });
    vi.spyOn(cache.cacheMap, 'clearQueryResults').mockRejectedValueOnce(new Error('unavailable'));
    create.mockRejectedValueOnce(error);
    await expect(ops.create({ label: 'new' })).rejects.toBe(error);
    expect(create).toHaveBeenCalledOnce();
    expect((await ops.all({})).items).toEqual([fresh]);
  });

  it('waits for an older storage commit before publishing a new value', async () => {
    const { cache, all, ops, mutate, fresh } = setup();
    const waiting = deferred<void>();
    const store = cache.cacheMap.set.bind(cache.cacheMap);
    const setter = vi.spyOn(cache.cacheMap, 'set').mockImplementationOnce(async (k, v) => {
      await waiting.promise;
      return store(k, v);
    });
    all.mockResolvedValueOnce(page([team('old')]));
    const read = ops.all({});
    await vi.waitFor(() => expect(setter).toHaveBeenCalledOnce());
    const write = mutate.set();
    waiting.resolve();
    await Promise.all([read, write]);
    expect(await cache.cacheMap.get(key)).toEqual(fresh);
    expect((await ops.all({})).items).toEqual([fresh]);
    expect(all).toHaveBeenCalledTimes(2);
  });

  it('invalidates reads started while a remote update was pending', async () => {
    const { ops, update, all, mutate, fresh } = setup();
    const response = deferred<Team>();
    update.mockImplementationOnce(() => response.promise);
    const write = mutate.update();
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
    all.mockResolvedValueOnce(page([]));
    expect((await ops.all({})).items).toEqual([]);
    response.resolve(fresh);
    await write;
    expect((await ops.all({})).items).toEqual([fresh]);
    expect(all).toHaveBeenCalledTimes(2);
  });
});

describe('explicit identity on create', () => {
  it('passes a requested key of zero to the client and caches the created item', async () => {
    const { ops, create, get, fresh } = setup();
    const input = { label: 'new' };
    await expect(ops.create(input, { key })).resolves.toEqual(fresh);
    expect(create).toHaveBeenCalledExactlyOnceWith(input, { key });
    await expect(ops.get(key)).resolves.toEqual(fresh);
    expect(get).not.toHaveBeenCalled();
  });

  it('rejects an input key that conflicts with the requested key before POST', async () => {
    const { ops, create } = setup();
    await expect(ops.create({ key: { ...key, pk: 2 } }, { key })).rejects.toThrow(/conflict/i);
    expect(create).not.toHaveBeenCalled();
  });

  it('preserves the target on a missing-item upsert', async () => {
    const { ops, get, create, update, fresh } = setup();
    get.mockResolvedValueOnce(null);
    await expect(ops.upsert(key, { label: 'new' })).resolves.toEqual(fresh);
    expect(create).toHaveBeenCalledExactlyOnceWith({ label: 'new' }, { key });
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects an inconsistent upsert before reading or writing', async () => {
    const { ops, get, create, update } = setup();
    await expect(ops.upsert(key, { key: { ...key, pk: 2 } })).rejects.toThrow(/conflict/i);
    expect(get).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});
