# Can an invalidated roster still return a hit?

[@fjell/cache@5.1.0](https://www.npmjs.com/package/@fjell/cache/v/5.1.0) · [source v5.1.0](https://github.com/fjellgrunn/cache/tree/1e9b2652290a25e017183e8edb5958e5bdf6c78b) · [field guide](https://getfjell.com/cache.html?language=typescript)

The memory map starts empty, retains an Item including its managed events, and misses again after explicit deletion.

## Run with a checked lockfile

Use Node.js 22.14+ or 24. In a fresh parent directory run the following. The lab's checkout contains all sixteen exercises. The standalone variant below installs just this example’s inputs.

~~~sh
git clone --depth 1 --branch v0.1.0 https://github.com/fjellgrunn/example-node.git fjell-node-lab
cd fjell-node-lab
node scripts/run.mjs --describe cache
npm ci
npm test
node scripts/run.mjs --json cache
~~~

Look for this observation in the JSON result.

> The roster cache missed, hit and missed again after invalidation.

This checks the map. The full cache adds API calls, in-flight request handling, expiration and events. Test those independently, including numeric and string spellings.

## Run only this program

Start in a new empty directory outside the lab. Save the following as `package.json`. Keep the resulting lockfile for a repeatable run. It pins transitive versions that can change on a new resolution.

~~~json
{
  "name": "club-cache",
  "private": true,
  "type": "module",
  "version": "0.0.0",
  "dependencies": {
    "@fjell/cache": "5.1.0",
    "@fjell/types": "5.0.0"
  },
  "devDependencies": {
    "typescript": "5.9.3",
    "@types/node": "22.20.8"
  }
}
~~~

Save [cache.mts](https://github.com/fjellgrunn/example-node/blob/a67a9797ed28874a4d0cb6c7c2512ea2673ae076/examples/cache.mts) alongside the manifest. This listing matches its source at `a67a9797ed28`.

~~~ts
import assert from "node:assert/strict";
import { EnhancedMemoryCacheMap } from "@fjell/cache";
import type { Item } from "@fjell/types";

type Player = Item<"player"> & { name: string };
const key = { kt: "player", pk: 0 } as const;
const at = new Date("2026-04-19T15:00:00Z");
const player: Player = {
  key,
  name: "Mira",
  events: { created: { at }, updated: { at }, deleted: { at: null } },
};
const cache = new EnhancedMemoryCacheMap<Player, "player">(["player"]);
try {
  assert.equal(await cache.get(key), null);
  await cache.set(key, player);
  assert.equal((await cache.get(key))?.name, "Mira");
  await cache.delete(key);
  assert.equal(await cache.get(key), null);
} finally {
  await cache.clear();
}
console.log("The roster cache missed, hit and missed again after invalidation.");
~~~

The two compiler invocations check Bundler resolution and produce a NodeNext build. Check the audit output, including any advisories below the failure threshold.

~~~sh
npm install --package-lock-only
npm ci
npm ls --all
npm audit --audit-level=high
node node_modules/typescript/bin/tsc cache.mts --strict --noUncheckedIndexedAccess --verbatimModuleSyntax --noEmitOnError --target ES2022 --types node --outDir build --noEmit --module ESNext --moduleResolution Bundler
node node_modules/typescript/bin/tsc cache.mts --strict --noUncheckedIndexedAccess --verbatimModuleSyntax --noEmitOnError --target ES2022 --types node --outDir build --module NodeNext
node build/cache.mjs
~~~

Both variants used synthetic data. The stand-alone program prints the observation above. [Try a related failure case](playbooks.md) or [review the integration](integration.md).
