// A map is a cache boundary. Never share an in-flight read with a different
// cache instance or with a read that started before a registry invalidation.
interface State {
  id: number;
  revision: number;
  writing: Set<Promise<void>>;
  barrier?: Promise<void>;
}
const instances = new WeakMap<object, State>();
let nextId = 0;

function stateFor(map: object): State {
  let state = instances.get(map);
  if (!state) {
    state = { id: ++nextId, revision: 0, writing: new Set() };
    instances.set(map, state);
  }
  return state;
}

export function readScope(map: object) {
  const state = stateFor(map);
  const { revision, id, barrier } = state;
  return {
    barrier,
    key: (key: string) => `${id}:${revision}:${key}`,
    async commit(write: () => Promise<void>) {
      if (revision !== state.revision) return;
      // Register the entire write before entering a potentially asynchronous
      // storage adapter. An invalidation racing this commit will run after it.
      const pending = Promise.resolve().then(write);
      state.writing.add(pending);
      try {
        await pending;
      } finally {
        state.writing.delete(pending);
      }
    }
  };
}

// Do not wait for the network. Callers of a superseded read still receive its
// result, but its cache commit is discarded. New reads wait for storage cleanup.
export function invalidateReads(map: object, remove: () => Promise<void>): Promise<void> {
  const state = stateFor(map);
  state.revision++;
  const pending = Promise.allSettled([...state.writing, state.barrier]).then(remove);
  state.barrier = pending;
  const clear = () => {
    if (state.barrier === pending) delete state.barrier;
  };
  pending.then(clear, clear);
  return pending;
}
