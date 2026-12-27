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
