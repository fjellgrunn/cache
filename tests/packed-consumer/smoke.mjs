import assert from 'node:assert/strict';
import { createCache, createOperations } from '@fjell/cache';
import { createCache as createBrowserCache } from '@fjell/cache/browser';

assert.equal(typeof createOperations, 'function');
assert.equal(createCache, createBrowserCache);
assert.equal(typeof createCache, 'function');
// Natural exit is part of the assertion: imported housekeeping must not retain Node.
console.log('PACKED_SMOKE_COMPLETE');