# @fjell/cache in a team roster

[@fjell/cache@5.1.0](https://www.npmjs.com/package/@fjell/cache/v/5.1.0) · [source v5.1.0](https://github.com/fjellgrunn/cache/tree/1e9b2652290a25e017183e8edb5958e5bdf6c78b) · [field guide](https://getfjell.com/cache.html?language=typescript)

Use the verified tag for reproduction. Recheck the version in `package.json` before applying this to a newer checkout.

## Can an invalidated roster still return a hit?

The memory map starts empty, retains an Item including its managed events, and misses again after explicit deletion.

| Decision | Criterion |
| --- | --- |
| Choose this library | Avoid repeating an authorized read while its scope, projection and freshness window remain valid. |
| Keep it simpler | Keep the authoritative read if freshness cannot lag or a repeated call is already inexpensive. |
| Responsibility of the caller | Separate principals, invalidate on writes and rotate instances when permissions change. Retain an authoritative store. |

## Choose a starting point

- [Run one program](usage.md) from a clean consumer. Expected result — The roster cache missed, hit and missed again after invalidation.
- [Trace the interfaces](integration.md) to see what belongs in the surrounding application.
- [Check the source and plan a failure case](playbooks.md) against the verified release.
- [Read the field books](https://getfjell.com/books.html#route-cache) · Which copies need to change when an edit succeeds?

[Decision data](https://getfjell.com/agents/cache.json) · [All sixteen exercises](https://github.com/fjellgrunn/example-node/blob/a67a9797ed28874a4d0cb6c7c2512ea2673ae076/recipes.json)
