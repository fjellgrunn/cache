# @fjell/cache · Integration

Caches individual records and query results in a client. Use the full record key and keep results separate when the caller, requested fields or permissions change.

[npm 5.1.1](https://www.npmjs.com/package/@fjell/cache/v/5.1.1) · [Release source](https://github.com/fjellgrunn/cache/tree/4afc16193d3ec8906b8c45f602e68dfb9a02f219) · [Manifest](https://github.com/fjellgrunn/cache/blob/4afc16193d3ec8906b8c45f602e68dfb9a02f219/package.json)

[Run the example](https://github.com/fjellgrunn/cache/blob/working/.github/README.md) · [Source](cache.mjs)

## Cache Item reads

Include the complete key, access scope and projection in each cached lookup. Give collection pages separate entries for their filters, sort order and page parameters. Revalidate the affected results after a write.

| API | Use |
| --- | --- |
| `createCache` | Configure the client API, key types, storage and cache options together. |
| `MemoryCacheMap` | Store and invalidate individual entries in a process. A cache miss requires an authoritative read. |
| `EnhancedMemoryCacheMap` | Use the extra cache controls only where the application can define a lifetime and memory budget. |

Invalidating a local value cannot invalidate copies in other processes. Recheck the backing store when freshness matters.

## Direct dependencies

Declared Fjell dependencies in the [release manifest](https://github.com/fjellgrunn/cache/blob/4afc16193d3ec8906b8c45f602e68dfb9a02f219/package.json).

- [`@fjell/client-api`](https://getfjell.com/client-api.html?language=typescript) · `5.1.1`
- [`@fjell/core`](https://getfjell.com/core.html?language=typescript) · `5.0.3`
- [`@fjell/http-api`](https://getfjell.com/http-api.html?language=typescript) · `5.0.2`
- [`@fjell/logging`](https://getfjell.com/logging.html?language=typescript) · `5.0.2`
- [`@fjell/registry`](https://getfjell.com/registry.html?language=typescript) · `5.0.3`
- [`@fjell/types`](https://getfjell.com/types.html?language=typescript) · `5.0.1`

## Verify the release

1. Use an empty directory and the [example program](https://github.com/fjellgrunn/cache/blob/working/docs/cache.mjs). Check the output against the expected output.
2. Inspect the dependency tree with `npm ls @fjell/cache` and confirm `5.1.1`. Match the installed version to the [release source](https://github.com/fjellgrunn/cache/tree/4afc16193d3ec8906b8c45f602e68dfb9a02f219) before comparing behavior.
3. Prime A/0 and request B/0. Verify that the second read cannot reuse the first response. Update the source, expire or evict the old copy and confirm that the next read retrieves the new value.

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

## Related APIs

- [React context and asynchronous results](https://getfjell.com/providers.html?language=typescript)
- [Client requests and response identity](https://getfjell.com/client-api.html?language=typescript)
- [Key equality and store behavior](https://getfjell.com/core.html?language=typescript)
- [Selection and access checks](https://getfjell.com/graph.html?language=typescript)

[API reference](https://getfjell.com/cache.html?language=typescript) · [Diagram](https://getfjell.com/diagrams.html?language=typescript#flow-cache) · [Dependencies](https://getfjell.com/architecture.html?language=typescript#part-cache) · [Tests](https://getfjell.com/cache.html?language=typescript#reference-check)

<details>
<summary>Earlier API examples and project notes</summary>

## Installation

```bash
npm install @fjell/cache
# or
npm install @fjell/cache
# or
yarn add @fjell/cache
```

## Quick Start

```typescript
import { createCache } from '@fjell/cache';
import { createCoordinate, createRegistry } from '@fjell/registry';
import { ClientApi } from '@fjell/client-api';

// Create a registry for cache management
const registry = createRegistry();

// Create a cache instance with API integration
const userApi = createUserApi(); // Your API implementation
const userCache = await createCache(userApi, createCoordinate('user'), registry);

// Perform cache operations
const [cacheMap, allUsers] = await userCache.operations.all();
const [, cachedUser] = await userCache.operations.get(userKey);
const [, retrievedUser] = await userCache.operations.retrieve(userKey); // Cache hit!

await userCache.operations.set(userKey, updatedUser);
```

## Core Components

### Basic Caching
- **Cache Operations**: Get, set, retrieve, and manage cached data
- **Cache-as-Instance**: Caches extend Instance from fjell-registry
- **Performance Monitoring**: Track cache hits, misses, and efficiency

### Advanced Aggregation
- **Entity Relationships**: Automatic population of related entities
- **Required vs Optional**: Flexible relationship management
- **Business Logic**: Complex business scenarios with interconnected data

### Direct Cache Management
- **CacheMap**: Low-level cache operations and management
- **Location Filtering**: Filter contained items by location hierarchy
- **Bulk Operations**: Efficient processing of multiple cache operations

## Examples

Comprehensive examples are available in the [examples directory](../examples/):

- **[Basic Cache Example](../examples/basic-cache-example.ts)** - Start here! Fundamental caching operations
- **[Aggregator Example](../examples/aggregator-example.ts)** - Advanced business relationships
- **[Cache Map Example](../examples/cache-map-example.ts)** - Low-level cache operations

## Documentation

For detailed documentation, examples, and API reference, visit our [documentation site](https://getfjell.github.io/fjell-cache/).

## Dependencies

Fjell Cache builds on the Fjell ecosystem:
- `@fjell/core` - Core framework functionality
- `@fjell/registry` - Registry and coordinate management
- `@fjell/client-api` - API integration layer
- `@fjell/http-api` - HTTP API capabilities
- `@fjell/logging` - Structured logging

## License

Apache-2.0

## Contributing

We welcome contributions! Please see our contributing guidelines for more information.

</details>
