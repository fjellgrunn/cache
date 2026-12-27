# @fjell/cache

Caches individual records and query results in a client. Use the full record key and keep results separate when the caller, requested fields or permissions change.

[npm 5.1.1](https://www.npmjs.com/package/@fjell/cache/v/5.1.1) · [Release source](https://github.com/fjellgrunn/cache/tree/4afc16193d3ec8906b8c45f602e68dfb9a02f219) · [Manifest](https://github.com/fjellgrunn/cache/blob/4afc16193d3ec8906b8c45f602e68dfb9a02f219/package.json)

## Read, populate and invalidate an entry

A missing cache entry says nothing about whether the row exists in storage. This example exercises the in-memory map only. Keep separate caches for callers with different permissions.

Save [cache.mjs](https://github.com/fjellgrunn/cache/blob/working/docs/cache.mjs) in an empty directory. Run the following with Node.js 22.14+ or 24 and npm.

```sh
npm install --save-exact @fjell/cache@5.1.1
node cache.mjs
```

```js
import { EnhancedMemoryCacheMap } from "@fjell/cache";

const cache = new EnhancedMemoryCacheMap(["account"]);
const key = { kt: "account", pk: 0 };
const at = new Date("2026-01-01T00:00:00Z");
const events = { created: { at }, updated: { at }, deleted: { at: null } };

try {
  console.log(await cache.get(key));
  await cache.set(key, { key, events, cents: 1250 });
  console.log((await cache.get(key)).cents);
  await cache.delete(key);
  console.log(await cache.get(key));
} finally {
  await cache.clear();
}
```

Expected output

```text
null
1250
null
```

## Cache Item reads

Include the complete key, access scope and projection in each cached lookup. Give collection pages separate entries for their filters, sort order and page parameters. Revalidate the affected results after a write.

| API | Use |
| --- | --- |
| `createCache` | Configure the client API, key types, storage and cache options together. |
| `MemoryCacheMap` | Store and invalidate individual entries in a process. A cache miss requires an authoritative read. |
| `EnhancedMemoryCacheMap` | Use the extra cache controls only where the application can define a lifetime and memory budget. |

Invalidating a local value cannot invalidate copies in other processes. Recheck the backing store when freshness matters.

## Application checks

Prime A/0 and request B/0. Verify that the second read cannot reuse the first response. Update the source, expire or evict the old copy and confirm that the next read retrieves the new value.

## Documentation

[API reference](https://getfjell.com/cache.html?language=typescript) · [Diagram](https://getfjell.com/diagrams.html?language=typescript#flow-cache) · [Dependencies](https://getfjell.com/architecture.html?language=typescript#part-cache) · [Tests](https://getfjell.com/cache.html?language=typescript#reference-check)

[Integration and tests](https://github.com/fjellgrunn/cache/blob/working/docs/README.md) · [More examples](https://getfjell.com/example-node.html#sample-cache) · [Agent guide](https://getfjell.com/agents.html#guide-cache)
