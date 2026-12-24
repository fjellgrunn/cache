import type { ClientApi } from '@fjell/client-api';
import { createCoordinate } from '@fjell/core';
import type { ComKey, Item, LocKeyArray, PriKey } from '@fjell/types';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCache, createRegistry, invalidateOwner } from '../../src/index.js';
import { AsyncIndexDBCacheMap } from '../../src/browser/AsyncIndexDBCacheMap.js';

type Team = Item<'team'> & { label: string };
type Player = Item<'player', 'team'> & { label: string };
type Goal = Item<'goal', 'player', 'team'> & { label: string };
type TeamClient = ClientApi<Team, 'team'>;
type PlayerClient = ClientApi<Player, 'player', 'team'>;
type GoalClient = ClientApi<Goal, 'goal', 'player', 'team'>;
type Store = 'memory' | 'indexedDB' | 'enhanced' | 'localStorage' | 'sessionStorage';
const events = () => ({ created: { at: new Date(0) }, updated: { at: new Date(0) }, deleted: { at: null } });
const team = (pk: number): PriKey<'team'> => ({ kt: 'team', pk });
const path = (lk: number): LocKeyArray<'team'> => [{ kt: 'team', lk }];
const player = (id: number): ComKey<'player', 'team'> => ({ kt: 'player', pk: 9, loc: path(id) });
const goals = (id: number): LocKeyArray<'player', 'team'> => [{ kt: 'player', lk: 9 }, ...path(id)];
function page<T>(items: T[]) {
  return { items, metadata: { offset: 0, total: items.length, returned: items.length, hasMore: false } };
}
const cleanup: (() => void)[] = [];
let sequence = 0;
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('window', { ...window, indexedDB: globalThis.indexedDB });
  sequence++;
});
afterEach(() => {
  cleanup.splice(0).forEach(fn => fn());
  vi.unstubAllGlobals();
});

function setup(store: Store = 'memory', twoLayer = false, scopes: string[] = [], accessScope?: string,
  registry = createRegistry(), dataset = 's' + sequence) {
  const config = (name: string) => ({
    cacheType: store === 'enhanced' ? 'memory' as const : store, accessScope,
    memoryConfig: store === 'enhanced' ? { size: { maxItems: 20, maxSizeBytes: '1MB' } } : void 0,
    twoLayer: twoLayer ? { queryTTL: 600, facetTTL: 120 } : void 0,
    indexedDBConfig: { dbName: dataset + name, version: 5 },
    webStorageConfig: { keyPrefix: dataset + name }
  });
  const getTeam = vi.fn<TeamClient['get']>(async key => ({
    key, events: events(), label: 'fresh', aggs: { totals: [{ key: { kt: 'stat', pk: 1 }, count: 2 }] }
  }));
  const getPlayer = vi.fn<PlayerClient['get']>(async key => ({ key, events: events(), label: 'fresh' }));
  const list = vi.fn<PlayerClient['all']>(async (_q, loc) => {
    if (!loc?.length) throw new Error('expected team');
    return page([{ key: player(Number(loc[0].lk)), events: events(), label: 'fresh' }]);
  });
  const empty = vi.fn<PlayerClient['find']>(async () => page<Player>([]));
  const one = vi.fn<PlayerClient['one']>(async () => null);
  const findOne = vi.fn<PlayerClient['findOne']>(async () => ({ key: player(0), events: events(), label: 'fresh' }));
  const listGoals = vi.fn<GoalClient['all']>(async (_q, loc) => {
    if (!loc?.length) throw new Error('expected player');
    return page([{ key: { kt: 'goal' as const, pk: 3, loc }, events: events(), label: 'fresh' }]);
  });
  const teamReads: Pick<TeamClient, 'get'> = { get: getTeam };
  const playerReads: Pick<PlayerClient, 'get' | 'all' | 'find' | 'one' | 'findOne'> =
    { get: getPlayer, all: list, find: empty, one, findOne };
  const goalReads: Pick<GoalClient, 'all'> = { all: listGoals };
  const teams = createCache<Team, 'team'>(teamReads as TeamClient,
    createCoordinate(['team'], scopes), registry, config('teams'));
  const players = createCache<Player, 'player', 'team'>(playerReads as PlayerClient,
    createCoordinate(['player', 'team'], scopes), registry, config('players'));
  const shots = createCache<Goal, 'goal', 'player', 'team'>(goalReads as GoalClient,
    createCoordinate(['goal', 'player', 'team'], scopes), registry, config('goals'));
  registry.register(['team'], teams, { scopes });
  registry.register(['player', 'team'], players, { scopes });
  registry.register(['goal', 'player', 'team'], shots, { scopes });
  cleanup.push(() => { teams.destroy(); players.destroy(); shots.destroy(); });
  const read = async (id: number) => {
    await teams.operations.get(team(id));
    await players.operations.all({}, path(id));
    await players.operations.find('inactive', {}, path(id));
    await shots.operations.all({}, goals(id));
  };
  return { registry, teams, players, shots, read, getTeam, getPlayer, list, listGoals, empty, one, findOne };
}

describe('registry owner invalidation', () => {
  it.each(['memory', 'indexedDB', 'enhanced', 'localStorage', 'sessionStorage'] as const)(
    'evicts rows, aggregates, pages and empty results for only one team with %s', async store => {
      const w = setup(store);
      await w.read(0);
      await w.read(1);
      expect((await w.teams.cacheMap.get(team(0)))?.aggs).toMatchObject({ totals: [{ count: 2 }] });
      await invalidateOwner(w.registry, team(0));
      expect(await w.teams.cacheMap.get(team(0))).toBeNull();
      expect(await w.players.cacheMap.get(player(0))).toBeNull();
      expect((await w.shots.cacheMap.keys()).map(k => k.loc)).toEqual([goals(1)]);
      await w.read(1);
      for (const fn of [w.getTeam, w.list, w.empty, w.listGoals]) expect(fn).toHaveBeenCalledTimes(2);
      await w.read(0);
      for (const fn of [w.getTeam, w.list, w.empty, w.listGoals]) expect(fn).toHaveBeenCalledTimes(3);
    });

  it('removes matching legacy local rows without deleting a sibling with the same child ID', async () => {
    const dataset = 'legacy' + sequence;
    const w = setup('localStorage', false, [], void 0, createRegistry(), dataset);
    const store = w.players.cacheMap;
    const oldKey = dataset + 'players:player:9';
    const first = { key: player(0), label: 'old', events: events() };
    const other = { key: player(1), label: 'other', events: events() };
    localStorage.setItem(oldKey, JSON.stringify({ originalKey: first.key, value: first }));
    expect(await store.get(first.key)).toEqual(first);
    expect(await store.includesKey(first.key)).toBe(true);
    expect(await store.includesKey(other.key)).toBe(false);
    await store.set(other.key, other);
    await invalidateOwner(w.registry, team(1));
    expect(await store.get(first.key)).toEqual(first);
    expect(await store.get(other.key)).toBeNull();
    await store.set(first.key, { ...first, label: 'new' });
    await invalidateOwner(w.registry, team(0));
    expect(localStorage.getItem(oldKey)).toBeNull();
    expect(await store.get(first.key)).toBeNull();
    expect(await store.includesKey(first.key)).toBe(false);
  });

  it('invalidates persisted indexes when the async adapter is used directly', async () => {
    const name = 'async-invalidate-' + sequence;
    const open = () => new AsyncIndexDBCacheMap<Player, 'player', 'team'>(['player', 'team'], name);
    const map = open();
    const records = [player(0), player(1)];
    for (const key of records) {
      await map.set(key, { key, events: events(), label: 'current' });
      await map.setQueryResult('page-' + key.loc[0].lk, [key], { pagination: page([key]).metadata });
    }
    await map.invalidateItemKeys([player(0)]);
    const restored = open();
    expect(await restored.getQueryHashes()).toEqual(['page-1']);
    expect(await restored.getQueryResult('page-1')).toEqual([player(1)]);
    expect(await restored.keys()).toEqual([player(1)]);
  });

  it.each(['localStorage', 'sessionStorage'] as const)(
    'preserves event dates and removes only related page indexes in %s', async store => {
      const w = setup(store);
      const map = w.players.cacheMap;
      const record = { key: player(0), events: events(), label: '2026-01-31T00:00:00.000Z' };
      await map.set(player(0), record);
      await map.set(player(1), { ...record, key: player(1) });
      await map.setQueryResult('main', [player(0)], { pagination: page([record]).metadata });
      await map.setQueryResult('other', [player(1)], { pagination: page([record]).metadata });
      expect(await map.get(player(0))).toEqual(record);
      expect((await map.values())[0].events.created.at).toBeInstanceOf(Date);
      await map.invalidateItemKeys([player(0)]);
      expect(await map.hasQueryResult('main')).toBe(false);
      expect(await map.getQueryResult('other')).toEqual([player(1)]);
    });

  it('invalidates delayed one and findOne operations as well as negative lookups', async () => {
    const w = setup();
    const old = { key: player(0), events: events(), label: 'old' };
    const pending = deferred<Player>();
    w.one.mockImplementationOnce(() => pending.promise);
    w.findOne.mockImplementationOnce(() => pending.promise);
    const one = w.players.operations.one({}, path(0));
    const find = w.players.operations.findOne('opening', {}, path(0));
    await vi.waitFor(() => {
      expect(w.one).toHaveBeenCalledOnce();
      expect(w.findOne).toHaveBeenCalledOnce();
    });
    await invalidateOwner(w.registry, team(0));
    pending.resolve(old);
    await expect(one).resolves.toEqual(old);
    await expect(find).resolves.toEqual(old);
    expect(await w.players.cacheMap.get(player(0))).toBeNull();
    expect(await w.players.cacheMap.getQueryHashes?.()).toEqual([]);
    await w.players.operations.one({}, path(0));
    await w.players.operations.one({}, path(1));
    await invalidateOwner(w.registry, team(0));
    await w.players.operations.one({}, path(1));
    expect(w.one).toHaveBeenCalledTimes(3);
    await w.players.operations.one({}, path(0));
    expect(w.one).toHaveBeenCalledTimes(4);
  });

  it('matches the whole path when the same player ID is used twice', async () => {
    const w = setup('memory', true);
    await w.read(0);
    await w.read(1);
    await invalidateOwner(w.registry, player(0));
    await w.read(1);
    expect(w.list).toHaveBeenCalledTimes(2);
    expect(w.listGoals).toHaveBeenCalledTimes(2);
    await w.read(0);
    expect(w.list).toHaveBeenCalledTimes(3);
    expect(w.listGoals).toHaveBeenCalledTimes(3);
    expect(w.getTeam).toHaveBeenCalledTimes(2);
  });

  it('matches exact registry and access scopes without falling back to another client', async () => {
    const a = setup('memory', false, ['member'], 'v1');
    const b = setup('memory', false, ['staff'], 'v1', a.registry);
    await a.read(0);
    await b.read(0);
    await invalidateOwner(a.registry, team(0));
    await invalidateOwner(a.registry, team(0), { scopes: ['member'], accessScope: 'v2' });
    await a.read(0);
    expect(a.list).toHaveBeenCalledOnce();
    await invalidateOwner(a.registry, team(0), { scopes: ['member'], accessScope: 'v1' });
    await a.read(0);
    await b.read(0);
    expect(a.list).toHaveBeenCalledTimes(2);
    expect(b.list).toHaveBeenCalledOnce();
  });

  it('does not resurrect outstanding GET or page reads or deduplicate new callers against them', async () => {
    const w = setup();
    const old = { key: player(0), events: events(), label: 'old' };
    const pending = deferred<Player>();
    w.getPlayer.mockImplementationOnce(() => pending.promise);
    w.list.mockImplementationOnce(async () => page([await pending.promise]));
    const first = w.players.operations.get(player(0));
    const firstList = w.players.operations.all({}, path(0));
    await vi.waitFor(() => {
      expect(w.getPlayer).toHaveBeenCalledOnce();
      expect(w.list).toHaveBeenCalledOnce();
    });
    await invalidateOwner(w.registry, team(0));
    expect(await w.players.operations.get(player(0))).toMatchObject({ label: 'fresh' });
    expect((await w.players.operations.all({}, path(0))).items[0].label).toBe('fresh');
    pending.resolve(old);
    await expect(first).resolves.toEqual(old);
    await expect(firstList).resolves.toEqual(page([old]));
    expect((await w.players.cacheMap.get(player(0)))?.label).toBe('fresh');
    expect((await w.players.operations.all({}, path(0))).items[0].label).toBe('fresh');
    expect(w.list).toHaveBeenCalledTimes(2);
  });

  it('waits for a write in progress and blocks new readers until removal finishes', async () => {
    const w = setup();
    const map = w.players.cacheMap;
    const started = deferred<void>();
    const unblock = deferred<void>();
    const save = map.set.bind(map);
    vi.spyOn(map, 'set').mockImplementationOnce(async (key, value) => {
      started.resolve();
      await unblock.promise;
      await save(key, value);
    });
    const first = w.players.operations.all({}, path(0));
    await started.promise;
    let done = false;
    const clearing = invalidateOwner(w.registry, team(0)).then(() => { done = true; });
    const second = w.players.operations.all({}, path(0));
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(done).toBe(false);
    expect(w.list).toHaveBeenCalledOnce();
    unblock.resolve();
    await Promise.all([clearing, first, second]);
    expect(w.list).toHaveBeenCalledTimes(2);
    expect(await map.get(player(0))).toMatchObject({ label: 'fresh' });
  });

  it.each(['localStorage', 'sessionStorage'] as const)(
    'does not report success if %s silently fails to remove an empty query', async store => {
      const w = setup(store);
      await w.players.operations.find('inactive', {}, path(0));
      const map = w.players.cacheMap;
      const [hash] = await map.getQueryHashes!();
      expect(await map.getQueryResult(hash)).toEqual([]);
      vi.spyOn(map, 'deleteQueryResult').mockResolvedValueOnce();
      await expect(invalidateOwner(w.registry, team(0))).rejects.toThrow(/invalidation failed/i);
      expect(await map.hasQueryResult(hash)).toBe(true);
      await invalidateOwner(w.registry, team(0));
      expect(await map.hasQueryResult(hash)).toBe(false);
    });

  it('reopens a failed IndexedDB connection and distinguishes a failed metadata write from a miss', async () => {
    const map = new AsyncIndexDBCacheMap<Player, 'player', 'team'>(['player', 'team'], 'retry-' + sequence);
    const key = player(0);
    const record = { key, label: 'recovered', events: events() };
    const open = vi.spyOn(indexedDB, 'open');
    open.mockImplementationOnce(() => { throw new Error('Unavailable'); });
    expect(await map.get(key)).toBeNull();
    open.mockImplementationOnce(() => { throw new Error('Still unavailable'); });
    await expect(map.getWithMetadata(key)).rejects.toThrow('Still unavailable');
    await map.set(key, record);
    expect(await map.get(key)).toEqual(record);
    expect(open).toHaveBeenCalledTimes(3);
  });

  it('surfaces a failed adapter and releases the read barrier', async () => {
    const w = setup();
    await w.read(0);
    vi.spyOn(w.players.cacheMap, 'delete').mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(invalidateOwner(w.registry, team(0))).rejects.toThrow(/invalidation failed/i);
    expect(await w.teams.cacheMap.get(team(0))).toBeNull();
    await invalidateOwner(w.registry, team(0));
    expect(await w.players.cacheMap.get(player(0))).toBeNull();
    await expect(invalidateOwner(w.registry, team(NaN))).rejects.toThrow(/complete owner/i);
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => { resolve = res; });
  return { promise, resolve };
}
