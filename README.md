[![Fjell Cache · TypeScript. Fresh reads and invalidation.](https://raw.githubusercontent.com/fjellgrunn/.github/852d51c72c2be6148576036a765d66b113c54f45/art/cache.jpg)](https://getfjell.com/cache.html?language=typescript)

[Field guide](https://getfjell.com/cache.html?language=typescript) · [Diagram](https://getfjell.com/diagrams.html?language=typescript#flow-cache) · [Connections](https://getfjell.com/architecture.html?language=typescript#part-cache) · [For agents](https://getfjell.com/agents.html)

# Fjell Cache

> Reuse reads within a single scope. Test an initial miss, a hit, a failed read and a clean retry. Clear the session before changing readers.

## Can an invalidated roster still return a hit?

**[@fjell/cache@5.1.0](https://github.com/fjellgrunn/cache/tree/1e9b2652290a25e017183e8edb5958e5bdf6c78b) · Node.js 22 + 24**

The roster cache missed, hit and missed again after invalidation.

[Run the example](guide/usage.md) · [View source](https://github.com/fjellgrunn/example-node/blob/a67a9797ed28874a4d0cb6c7c2512ea2673ae076/examples/cache.mts) · [Agent playbook](guide/playbooks.md) · [When to use it](guide/index.md)

This checks the map. The full cache adds API calls, in-flight request handling, expiration and events. Test those independently, including numeric and string spellings.

> The project notes below span earlier releases. Use the pinned example for a clean install.

Cache for Fjell - A powerful caching framework for TypeScript applications

## Overview

Fjell Cache provides intelligent caching capabilities for complex data models and business relationships. Built on the Fjell framework architecture, it offers high-performance caching with automatic relationship management and business logic integration.

## Features

- **Smart Caching**: Intelligent cache operations with automatic cache hits/misses
- **Multiple Cache Implementations**: In-memory, localStorage, sessionStorage, and IndexedDB support
- **Comprehensive Configuration**: Rich options system for performance tuning and environment optimization
- **Business Relationships**: Automatic population of related entities through aggregation
- **Performance Optimized**: High-performance cache operations with bulk processing
- **Environment Aware**: Automatic environment detection with fallback strategies
- **Location-Based**: Support for contained items with location hierarchies
- **Browser-Ready**: Native browser storage implementations for client-side caching
- **Framework Integration**: Seamless integration with Fjell Core, Registry, and Client API
- **TypeScript First**: Full TypeScript support with comprehensive type safety
- **Cache Size Limits**: Configure maximum cache size in bytes or item count with automatic eviction
- **Advanced Eviction Policies**: LRU, LFU, FIFO, MRU, Random, ARC, and 2Q strategies for optimal performance
- **Performance Monitoring**: Built-in cache statistics and utilization tracking
- **Cache Introspection**: Runtime visibility into cache implementation type, eviction policies, and capabilities
- **Automatic Cache Invalidation**: Smart cache invalidation for actions that automatically clears related caches based on affected items

## v3.0.0 Breaking Changes

Version 3.0 adopts the centralized Operations interface from `@fjell/core`, providing:
- **Consistent interface** across all Fjell packages
- **Better type safety** with shared validation logic
- **New `upsert` method** for update-or-create operations
- **Updated `create` signature** using `CreateOptions` parameter

### Migration Required

The `create` operation now accepts `CreateOptions` instead of a direct locations array:

```typescript
// Before (v2.x)
await cache.operations.create(item, locations);

// After (v3.0)
await cache.operations.create(item, { locations });
```

All other operations remain **backward compatible**. Cache-specific methods (`retrieve`, `set`, `reset`) work identically.

For detailed migration instructions, see [MIGRATION_v3.md](./MIGRATION_v3.md).

## Installation

```bash
npm install @fjell/cache
# or
npm install @fjell/cache
# or
yarn add @fjell/cache
```

## Quick Start

The cache wraps a typed client. Register each coordinate that should participate in invalidation. For example, a player belongs to a team, and the same player number can appear on different teams.

```typescript
import { createCache, createRegistry, invalidateOwner } from '@fjell/cache';
import type { ClientApi } from '@fjell/client-api';
import { createCoordinate } from '@fjell/core';
import type { Item } from '@fjell/types';

type Player = Item<'player', 'team'> & { name: string };

export async function readRoster(api: ClientApi<Player, 'player', 'team'>) {
  const registry = createRegistry();
  const scopes = ['member'];
  const accessScope = 'roster-view-7';
  const coordinate = createCoordinate<'player', 'team'>(['player', 'team'], scopes);
  const players = createCache<Player, 'player', 'team'>(api, coordinate, registry, { accessScope });
  registry.register(['player', 'team'], players, { scopes });
  try {
    const page = await players.operations.all({}, [{ kt: 'team', lk: 0 }], { limit: 10, offset: 0 });
    const { total, hasMore } = page.metadata;

    // After a change to player 9 on team 0, await eviction before re-reading.
    await invalidateOwner(registry, {
      kt: 'player', pk: 9, loc: [{ kt: 'team', lk: 0 }]
    }, { scopes, accessScope });

    return { names: page.items.map(player => player.name), total, hasMore };
  } finally {
    players.destroy();
  }
}
```

When using `operations.create(item, { key })` the requested key is passed
to the client. If `operations.upsert(key, item)` finds no record, its create
uses the same key. This read followed by an insert is not atomic. The server
must authorize the key and enforce uniqueness. A lost response requires
reconciliation before sending another create.

### Paging, identity and invalidation

- `all` and `find` keep the ordered keys and the server's pagination metadata together. A missing row or missing metadata causes a refetch. Use `metadata.hasMore` to decide whether to request another page. An empty page or a short page alone cannot determine completeness.
- Pending reads and page lookups distinguish operation, filters, sort, effective limit and offset, full parent path and scope. Number `0` is a valid ID. As in other cache operations, normalized numeric and string representations of the same ID share a key.
- Choose a stable, **non-secret** `accessScope` per permission partition. Recreate the cache with a fresh partition when access changes. Use separate registries for independent sessions. Built-in persistent stores partition their rows and queries. Custom adapters must isolate their own storage. Authorization remains the server's responsibility.
- Pass the complete owner key with the nearest parent first. `invalidateOwner` matches the exact registry scopes and access scope, defaulting to unscoped. It removes the owner row, its embedded aggregates, descendant rows and affected lists, including empty lists. A membership change can invalidate sibling pages in that collection. Pass the team key itself to clear its whole roster.
- When a create loses its response, `isCreateOutcomeUnknown(error)` from `@fjell/client-api` works through the cache. The cache clears affected query results for reconciliation and preserves the original error and request ID. Confirm the outcome with the server before creating again.
- Await mutations before requesting the updated page. A completed create, update, remove, local set or action prevents an older read from restoring stale rows or page metadata on that cache map. A request already in progress can still resolve to its original caller.
- Invalidation coordinates reads in the registered maps. Superseded calls can still return to their original callers, but cannot repopulate the invalidated cache. It does not broadcast to other tabs, other registries or unregistered caches. Propagate changes to those clients separately.
- Custom `CacheMap` implementations should retain `CachedQueryDetails` in `setQueryResult` and implement `getQueryResultWithMetadata`. Without metadata the cache fetches a fresh page. Owner invalidation also needs `getQueryHashes` to enumerate affected queries and rejects when the index is unavailable.

## Configuration Options

Fjell Cache provides comprehensive configuration options to optimize caching behavior for your specific environment and performance requirements.

### Basic Configuration

```typescript
import { createInstanceFactory, createCache, Options } from '@fjell/cache';

// Configure cache with options
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  enableDebugLogging: true,
  autoSync: true,
  maxRetries: 3,
  retryDelay: 1000,
  ttl: 300000 // 5 minutes
};

// Use with InstanceFactory (recommended)
const factory = createInstanceFactory(userApi, options);
const cache = factory(coordinate, { registry });

// Or directly with createCache
const cache = createCache(userApi, coordinate, registry, options);
```

### Cache Types

#### Memory Cache (Default)
Fast in-memory caching with optional size limits, TTL, and advanced eviction policies:

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    maxItems: 1000,     // Maximum number of items to cache
    ttl: 300000,        // Time-to-live in milliseconds (5 minutes)
    size: {
      maxSizeBytes: '10MB',      // Maximum cache size in bytes
      maxItems: 1000,            // Alternative/additional item limit
      evictionPolicy: 'lru'      // Eviction strategy when limits exceeded
    }
  }
};
```

#### Browser localStorage (Persistent)
Persistent storage that survives page reloads and browser restarts:

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'localStorage',
  webStorageConfig: {
    keyPrefix: 'myapp:users:',  // Namespace your cache keys
    compress: false             // Enable/disable compression
  }
};
```

#### Browser sessionStorage (Session-only)
Session-based storage that's cleared when the tab closes:

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'sessionStorage',
  webStorageConfig: {
    keyPrefix: 'session:users:',
    compress: true              // Compress data to save space
  }
};
```

#### IndexedDB (Large-scale, Synchronous)
For large amounts of structured data with synchronous API:

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'indexedDB',
  indexedDBConfig: {
    dbName: 'MyAppCache',       // Database name
    version: 2,                 // Database version
    storeName: 'users'          // Object store name
  }
};
```

#### Direct asynchronous IndexedDB access

Use `AsyncIndexDBCacheMap` directly when every operation should go through IndexedDB.

```typescript
import { AsyncIndexDBCacheMap } from '@fjell/cache';
import type { Item } from '@fjell/types';

const store = new AsyncIndexDBCacheMap<Item<'team'>, 'team'>(['team'], 'roster', 'teams');
const team = await store.get({ kt: 'team', pk: 0 });
```

A lookup returns `null` for a missing row or an unavailable database. Opening can be retried on the next call. Invalid item keys, failed transactions, failed metadata writes and failed key enumeration reject so callers can distinguish storage failures from an empty result. A cached page with an unreadable or mismatched row is fetched again.

Run `npm run test:storage` to exercise the browser storage adapters with their isolated fixtures. The default `npm test` runs these checks after the main suite.

#### Custom Cache Implementation
Bring your own cache implementation:

```typescript
import { CacheMap } from '@fjell/cache';

const customCacheFactory = (kta) => {
  // Return your custom CacheMap implementation
  return new MyCustomCacheMap(kta);
};

const options: Partial<Options<User, 'user'>> = {
  cacheType: 'custom',
  customCacheMapFactory: customCacheFactory
};
```

### Cache Size Limits and Eviction Policies

Fjell Cache supports sophisticated cache size management with automatic eviction when limits are exceeded. You can configure both byte-based and item-count-based limits, along with various eviction strategies to optimize performance for your specific use case.

#### Size Configuration

Configure cache limits using flexible size formats:

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    size: {
      // Byte-based limits (decimal units)
      maxSizeBytes: '10MB',    // 10 megabytes
      maxSizeBytes: '500KB',   // 500 kilobytes
      maxSizeBytes: '2GB',     // 2 gigabytes

      // Byte-based limits (binary units)
      maxSizeBytes: '10MiB',   // 10 mebibytes (1024^2)
      maxSizeBytes: '500KiB',  // 500 kibibytes (1024)
      maxSizeBytes: '2GiB',    // 2 gibibytes (1024^3)

      // Raw bytes
      maxSizeBytes: '1048576', // 1MB in bytes

      // Item count limit
      maxItems: 1000,          // Maximum number of cached items

      // Eviction policy (required when limits are set)
      evictionPolicy: 'lru'    // Strategy for removing items
    }
  }
};
```

#### Eviction Policies

Choose from several battle-tested eviction strategies:

##### LRU (Least Recently Used) - Default
Removes the item that was accessed longest ago. Best general-purpose strategy.

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    size: {
      maxItems: 1000,
      evictionPolicy: 'lru'  // Remove least recently accessed items
    }
  }
};
```

##### LFU (Least Frequently Used)
Removes the item with the lowest access count. Good for workloads with stable access patterns.

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    size: {
      maxItems: 1000,
      evictionPolicy: 'lfu'  // Remove least frequently accessed items
    }
  }
};
```

##### FIFO (First-In, First-Out)
Removes the oldest added item regardless of usage. Simple and predictable.

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    size: {
      maxItems: 1000,
      evictionPolicy: 'fifo'  // Remove oldest items first
    }
  }
};
```

##### MRU (Most Recently Used)
Removes the most recently accessed item. Useful for specific access patterns.

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    size: {
      maxItems: 1000,
      evictionPolicy: 'mru'  // Remove most recently accessed items
    }
  }
};
```

##### Random Replacement
Evicts a random item. Fast and low-overhead for uniform workloads.

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    size: {
      maxItems: 1000,
      evictionPolicy: 'random'  // Remove random items
    }
  }
};
```

##### ARC (Adaptive Replacement Cache)
Balances between recency (LRU) and frequency (LFU) dynamically. Adapts to workload patterns.

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    size: {
      maxItems: 1000,
      evictionPolicy: 'arc'  // Adaptive replacement cache
    }
  }
};
```

##### 2Q (Two Queues)
Maintains separate queues for recent and frequently accessed items. Reduces cache pollution.

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    size: {
      maxItems: 1000,
      evictionPolicy: '2q'  // Two-queue algorithm
    }
  }
};
```

#### Combined Size and Item Limits

You can specify both size and item limits. The cache will respect whichever limit is reached first:

```typescript
const options: Partial<Options<User, 'user'>> = {
  cacheType: 'memory',
  memoryConfig: {
    size: {
      maxSizeBytes: '50MB',     // Size limit
      maxItems: 10000,          // Item count limit
      evictionPolicy: 'lru'     // Eviction strategy
    }
  }
};
```

#### Performance Monitoring

Monitor cache performance and utilization:

```typescript
import { createCache, formatBytes } from '@fjell/cache';

const cache = createCache(/* ... */);

// Get cache statistics
const stats = cache.getStats();
console.log(`Items: ${stats.currentItemCount}/${stats.maxItems}`);
console.log(`Size: ${formatBytes(stats.currentSizeBytes)}/${formatBytes(stats.maxSizeBytes)}`);
console.log(`Item utilization: ${stats.utilizationPercent.items?.toFixed(1)}%`);
console.log(`Size utilization: ${stats.utilizationPercent.bytes?.toFixed(1)}%`);
```

### Performance and Reliability Options

Configure retry logic, synchronization, and debugging:

```typescript
const options: Partial<Options<User, 'user'>> = {
  // Retry configuration
  maxRetries: 5,              // Number of retry attempts
  retryDelay: 2000,           // Delay between retries (ms)

  // Synchronization
  autoSync: true,             // Auto-sync with API
  ttl: 600000,  // Default expiration (10 minutes)

  // Debugging
  enableDebugLogging: true    // Enable detailed debug logs
};
```

### Environment-based Configuration

Automatically adapt cache strategy based on environment:

```typescript
const getOptimalCacheOptions = (): Partial<Options<User, 'user'>> => {
  // Browser environment with IndexedDB support
  if (typeof window !== 'undefined' && 'indexedDB' in window) {
    return {
      cacheType: 'indexedDB',
      indexedDBConfig: {
        dbName: 'MyAppCache',
        version: 1,
        storeName: 'users'
      },
      enableDebugLogging: false
    };
  }

  // Browser environment with localStorage
  if (typeof window !== 'undefined' && 'localStorage' in window) {
    return {
      cacheType: 'localStorage',
      webStorageConfig: {
        keyPrefix: 'myapp:',
        compress: true
      }
    };
  }

  // Node.js or other environments - use memory
  return {
    cacheType: 'memory',
    memoryConfig: {
      maxItems: 5000,
      ttl: 300000
    },
    enableDebugLogging: true
  };
};

const factory = createInstanceFactory(userApi, getOptimalCacheOptions());
```

### Complete Options Reference

```typescript
interface Options<V extends Item<S>, S extends string> {
  // Cache type selection
  cacheType: 'memory' | 'localStorage' | 'sessionStorage' |
             'indexedDB' | 'custom';

  // Memory cache configuration
  memoryConfig?: {
    maxItems?: number;          // Maximum items to store
    ttl?: number;              // Time-to-live in milliseconds
  };

  // Web storage configuration (localStorage/sessionStorage)
  webStorageConfig?: {
    keyPrefix?: string;         // Key prefix for namespacing
    compress?: boolean;         // Enable compression
  };

  // IndexedDB configuration
  indexedDBConfig?: {
    dbName?: string;           // Database name
    version?: number;          // Database version
    storeName?: string;        // Object store name
  };

  // Custom cache factory
  customCacheMapFactory?: (kta: AllItemTypeArrays) => CacheMap;

  // Performance and reliability
  maxRetries?: number;          // Retry attempts (default: 3)
  retryDelay?: number;          // Retry delay in ms (default: 1000)
  autoSync?: boolean;           // Auto-sync with API (default: true)
  ttl?: number;   // Default expiration in ms
  enableDebugLogging?: boolean; // Debug logging (default: false)
}
```

### Validation and Error Handling

The Options system includes automatic validation:

- **Environment Checks**: Validates browser API availability
- **Configuration Validation**: Ensures required options are provided
- **Type Safety**: Full TypeScript support with compile-time checks
- **Runtime Errors**: Clear error messages for invalid configurations

```typescript
// This will throw a clear error in Node.js environment:
const options = { cacheType: 'localStorage' as const };
// Error: localStorage is not available in non-browser environments

// This will throw an error:
const options = {
  cacheType: 'custom' as const
  // Missing: customCacheMapFactory
};
// Error: customCacheMapFactory is required when cacheType is "custom"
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

### Cache Implementations
- **MemoryCacheMap**: Fast in-memory caching (default)
- **LocalStorageCacheMap**: Persistent browser caching with localStorage
- **SessionStorageCacheMap**: Session-based browser caching with sessionStorage
- **AsyncIndexDBCacheMap**: Large-scale browser caching with IndexedDB
- **IndexDBCacheMap**: Synchronous wrapper for IndexedDB (throws errors, use async version)

### Direct Cache Management
- **CacheMap Interface**: Abstract interface for all cache implementations
- **Location Filtering**: Filter contained items by location hierarchy
- **Bulk Operations**: Efficient processing of multiple cache operations
- **Key Normalization**: Consistent string/number key handling across implementations

## Examples

Comprehensive examples are available in the [examples directory](./examples/):

- **[Basic Cache Example](./examples/basic-cache-example.ts)** - Start here! Fundamental caching operations
- **[Cache Configuration Example](./examples/cache-configuration-example.ts)** - Complete guide to cache options and configuration
- **[Cache Type Configurations Example](./examples/cache-type-configurations-example.ts)** - Practical setup for Memory, IndexedDB, and localStorage
- **[Aggregator Example](./examples/aggregator-example.ts)** - Advanced business relationships
- **[Cache Map Example](./examples/cache-map-example.ts)** - Low-level cache operations

## Browser Cache Implementations

Fjell Cache provides multiple cache implementations optimized for different environments:

### In-Memory Caching (Default)
```typescript
import { MemoryCacheMap } from '@fjell/cache';

const cache = new MemoryCacheMap<MyItem>(['myitem']);
cache.set(key, item);
const item = cache.get(key);
```

### Browser localStorage (Persistent)
```typescript
import { LocalStorageCacheMap } from '@fjell/cache';

// Survives page reloads and browser restarts
const cache = new LocalStorageCacheMap<MyItem>(['myitem'], 'my-app-cache');
cache.set(key, item);
const item = cache.get(key); // Retrieved from localStorage
```

### Browser sessionStorage (Session-only)
```typescript
import { SessionStorageCacheMap } from '@fjell/cache';

// Lost when tab is closed
const cache = new SessionStorageCacheMap<MyItem>(['myitem'], 'session-cache');
cache.set(key, item);
const item = cache.get(key); // Retrieved from sessionStorage
```

### IndexedDB (Large-scale, Asynchronous)
```typescript
import { AsyncIndexDBCacheMap } from '@fjell/cache';

// For large amounts of structured data
const cache = new AsyncIndexDBCacheMap<MyItem>(['myitem'], 'MyAppDB', 'items', 1);

// All operations are async
await cache.set(key, item);
const item = await cache.get(key);
const allItems = await cache.values();
```

### Cache Implementation Comparison

| Implementation | Storage | Persistence | Size Limit | Sync/Async | Use Case |
|---|---|---|---|---|---|
| MemoryCacheMap | Memory | None | RAM | Sync | Default, fast access |
| LocalStorageCacheMap | localStorage | Permanent | ~5-10MB | Sync | User preferences, settings |
| SessionStorageCacheMap | sessionStorage | Session only | ~5MB | Sync | Temporary session data |
| AsyncIndexDBCacheMap | IndexedDB | Permanent | Hundreds of MB+ | Async | Large datasets, offline apps |

## Documentation

For detailed documentation, examples, and API reference, visit our [documentation site](https://getfjell.com/cache.html).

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

Built with love by the Fjell team.
