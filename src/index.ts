// Core cache functionality
export { createCache, isCache } from './Cache.js';
export type { Cache, CacheInfo } from './Cache.js';
export { CacheMap } from './CacheMap.js';
export type { CachedQueryDetails } from './CacheMap.js';

// Cache statistics
export { CacheStatsManager } from './CacheStats.js';
export type { CacheStats } from './CacheStats.js';

// Cache implementations
export { MemoryCacheMap } from './memory/MemoryCacheMap.js';
export { EnhancedMemoryCacheMap } from './memory/EnhancedMemoryCacheMap.js';
export { LocalStorageCacheMap } from './browser/LocalStorageCacheMap.js';
export { SessionStorageCacheMap } from './browser/SessionStorageCacheMap.js';

// IndexedDB implementations - choose based on your needs:
// - IndexDBCacheMap: Synchronous API with background IndexedDB persistence (good for sync compatibility)
// - AsyncIndexDBCacheMap: Pure async API with direct IndexedDB operations (good for modern async apps)
export { IndexDBCacheMap } from './browser/IndexDBCacheMap.js';
export { AsyncIndexDBCacheMap } from './browser/AsyncIndexDBCacheMap.js';

// Configuration and options
export {
  createOptions,
  createCacheMap,
  validateOptions
} from './Options.js';
export type {
  Options,
  CacheType,
  EvictionPolicy,
  CacheSizeConfig,
  IndexedDBConfig,
  WebStorageConfig,
  MemoryConfig,
  CacheMapFactory
} from './Options.js';

// Instance factory and instance
// Note: Instance is a type alias for Cache - both represent the same cache interface
export { createInstanceFactory } from './InstanceFactory.js';
export type { InstanceFactory } from './InstanceFactory.js';
export { createInstance, isInstance } from './Instance.js';
export type { Instance } from './Instance.js';

// Utilities
export {
  normalizeKeyValue,
  createNormalizedHashFunction,
  isLocKeyArrayEqual,
  normalizeLocKeyItem
} from './normalization.js';
export {
  parseSizeString,
  formatBytes,
  estimateValueSize,
  validateSizeConfig
} from './utils/CacheSize.js';
export {
  createEvictionStrategy,
  EvictionManager
} from './eviction/index.js';
export type {
  CacheItemMetadata,
  CacheMapMetadataProvider,
  EvictionContext,
  EvictionStrategy
} from './eviction/index.js';

// TTL system
export { TTLManager } from './ttl/index.js';
export type { TTLConfig, TTLItemMetadata } from './ttl/index.js';
export {
  validateEvictionStrategyConfig,
  validateLFUConfig,
  validateARCConfig,
  validateTwoQueueConfig,
  createValidatedConfig
} from './eviction/EvictionStrategyValidation.js';

// Operations
export { createOperations } from './Operations.js';
export type { Operations } from './Operations.js';

// Event system
export * from './events/index.js';

// Aggregator functionality
export { createAggregator, toCacheConfig } from './Aggregator.js';
export type { Aggregator, CacheConfig, AggregateConfig } from './Aggregator.js';

// Two-layer cache (item + query layers)
export { TwoLayerFactory } from './cache/TwoLayerFactory.js';
export type { TwoLayerConfig } from './cache/TwoLayerFactory.js';
export { TwoLayerCacheMap } from './cache/layers/TwoLayerCacheMap.js';
export type { TwoLayerCacheOptions } from './cache/types/TwoLayerTypes.js';

export * from './Registry.js';
export * from './ownerInvalidation.js';
