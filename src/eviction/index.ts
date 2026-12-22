// Core eviction strategy interfaces and base class
export {
  EvictionStrategy
} from './EvictionStrategy.js';
export type {
  CacheItemMetadata,
  CacheMapMetadataProvider,
  EvictionContext
} from './EvictionStrategy.js';
export { createEvictionStrategy } from './EvictionStrategyFactory.js';
export { EvictionManager } from './EvictionManager.js';

// Individual eviction strategy implementations
export { LRUEvictionStrategy } from './strategies/LRUEvictionStrategy.js';
export { LFUEvictionStrategy } from './strategies/LFUEvictionStrategy.js';
export { FIFOEvictionStrategy } from './strategies/FIFOEvictionStrategy.js';
export { MRUEvictionStrategy } from './strategies/MRUEvictionStrategy.js';
export { RandomEvictionStrategy } from './strategies/RandomEvictionStrategy.js';
export { ARCEvictionStrategy } from './strategies/ARCEvictionStrategy.js';
export { TwoQueueEvictionStrategy } from './strategies/TwoQueueEvictionStrategy.js';
