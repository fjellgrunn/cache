# Source map · @fjell/cache 5.1.1

Resolve `@fjell/cache` in the consuming workspace. Check the exact export map, declarations and ESM entry point before generating an import.

## Start here

- [`EnhancedMemoryCacheMap`](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/src/memory/EnhancedMemoryCacheMap.ts#L35) · declaration

Use the map for explicit get, set and delete behavior. Test the higher-level read operation separately with two concurrent waiters, one failing loader and a later retry. Catch both caller errors and assert no extra rejection appears.

Use these anchors to inspect the declarations and the relevant examples in a single revision. A file path is a reference for reading source. It does not grant a supported deep import. Confirm argument and return types before editing the caller.

## Read a check before implementing

- [`get operation edge cases`](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/ops/get.edge-cases.test.ts#L9)
- [`cache hit scenarios`](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/ops/get.edge-cases.test.ts#L70)
- [`should return cached item when TTL is valid`](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/ops/get.edge-cases.test.ts#L71)
- [`should fetch from API when TTL is expired`](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/ops/get.edge-cases.test.ts#L83)
- [`cache miss scenarios`](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/ops/get.edge-cases.test.ts#L101)
- [`should fetch from API when item not in cache`](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/ops/get.edge-cases.test.ts#L102)

The [reference file](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/ops/get.edge-cases.test.ts) comes from `1e9b2652290a25e017183e8edb5958e5bdf6c78b`. Its SHA-256 is `3a0f22388573e2139afa762ecaf18cc7ecfc7f3670aaa6ba66d1272b18aef5b4`. Compare the complete file at that commit with the recorded bytes if there is a version discrepancy.

## Catch the wrong result

Warm the cache as A, start another read, then remove access before it returns and request the same address as B. The old value must not appear. Also force a failed load followed by a clean retry.

[Run the source checks](verify.md) · [Plan an integration](use.md)
