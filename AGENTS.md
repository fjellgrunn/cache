# Working on @fjell/cache

[@fjell/cache@5.1.0](https://www.npmjs.com/package/@fjell/cache/v/5.1.0) · [source v5.1.0](https://github.com/fjellgrunn/cache/tree/1e9b2652290a25e017183e8edb5958e5bdf6c78b) · [field guide](https://getfjell.com/cache.html?language=typescript)

Avoid repeating an authorized read while its scope, projection and freshness window remain valid.

**When to skip it.** Keep the authoritative read if freshness cannot lag or a repeated call is already inexpensive.

## Before editing

Use the verified tag for reproduction. Recheck the version in `package.json` before applying this to a newer checkout.

1. Read the [local decision](guide/index.md) and [integration boundaries](guide/integration.md). Confirm the application's actual version and dependencies.
2. Start with the [consumer example](guide/usage.md). Can an invalidated roster still return a hit? Compare the program's last line with the expected observation.
3. Reproduce against the [focused source tests](guide/playbooks.md) and report the exact revision and Node version. Exercise any new behavior in the application as well as in the library.

Separate principals, invalidate on writes and rotate instances when permissions change. Retain an authoritative store.

## Evidence for the change

Request the same key twice, change it, then request again. Check the backing read count, value and shutdown behavior.

Include the failing assertion, the smallest change, the passing check and what remains unverified. Keep synthetic fixtures separate from customer data. If you only read the [machine-readable decision](https://getfjell.com/agents/cache.json), label the result as a proposal.
