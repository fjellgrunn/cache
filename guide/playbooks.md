# @fjell/cache playbook

[@fjell/cache@5.1.0](https://www.npmjs.com/package/@fjell/cache/v/5.1.0) · [source v5.1.0](https://github.com/fjellgrunn/cache/tree/1e9b2652290a25e017183e8edb5958e5bdf6c78b) · [field guide](https://getfjell.com/cache.html?language=typescript)

Use the verified tag for reproduction. Recheck the version in `package.json` before applying this to a newer checkout.

## 1. Decide before adding a dependency

Avoid repeating an authorized read while its scope, projection and freshness window remain valid. Keep the authoritative read if freshness cannot lag or a repeated call is already inexpensive.

Read the [decision record](https://getfjell.com/agents/cache.json) or run `node src/cli.mjs explain cache typescript` in [Navigator v0.2.0](https://github.com/fjellgrunn/navigator/tree/v0.2.0). The decision includes a proposed test. An adviser cannot certify the environment where your application will run.

## 2. Reproduce one behavior

Follow [the consumer run](usage.md). Match the package version, source SHA-256 and observation from `node scripts/run.mjs --json cache` with the [pinned recipe](https://github.com/fjellgrunn/example-node/blob/a67a9797ed28874a4d0cb6c7c2512ea2673ae076/recipes.json). If the dependency tree differs, record it before changing any code.

This checks the map. The full cache adds API calls, in-flight request handling, expiration and events. Test those independently, including numeric and string spellings.

## 3. Check the source

Use Node.js 22.14+ or 24 in a fresh folder. The checked source revision is `1e9b2652290a25e017183e8edb5958e5bdf6c78b`.

~~~sh
git clone --depth 1 --branch v5.1.0 https://github.com/fjellgrunn/cache.git inspect-cache
cd inspect-cache
test "$(git rev-parse HEAD)" = "1e9b2652290a25e017183e8edb5958e5bdf6c78b" || exit 1
npm ci
node node_modules/vitest/vitest.mjs run tests/ops/get.edge-cases.test.ts tests/Cache.string-number-keys.test.ts
~~~

This focused run passed **24 tests** on each of Node.js 22.24 and 24.24. The consumer above runs against npm. The tests here exercise a source checkout.

- [tests/ops/get.edge-cases.test.ts](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/ops/get.edge-cases.test.ts)
- [tests/Cache.string-number-keys.test.ts](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/Cache.string-number-keys.test.ts)

## 4. Extend the exercise

Run two simultaneous reads through the real cache operations. Interrupt the first backing GET. Both callers should observe the error, only one GET should have run, and the next deliberate read should start a fresh request.

This is a proposed application check. Record the setup, inputs, observations and any remaining differences. State whether the backing service was real, emulated or absent.
