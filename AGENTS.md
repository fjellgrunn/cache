# Using @fjell/cache 5.1.1 with an agent

Repeated reads can share work only when they represent the same authorized view. Define the cache's lifetime and owner first.

**Read first.** Open [FJELL_AGENT.json](FJELL_AGENT.json) beside this file. Check `distribution` against the application before selecting `EnhancedMemoryCacheMap`. Check the installed version and integrity in the application's lockfile. A repository branch can predate the installed package.

Use the map for explicit get, set and delete behavior. Test the higher-level read operation separately with two concurrent waiters, one failing loader and a later retry. Catch both caller errors and assert no extra rejection appears.

**Skip it when appropriate.** A single read or a value that must always reflect the latest committed state can go directly to the authority.

**First test.** Warm the cache as A, start another read, then remove access before it returns and request the same address as B. The old value must not appear. Also force a failed load followed by a clean retry.

Choose the [API references](agent/api.md), [integration guide](agent/use.md), [verification steps](agent/verify.md) or [task instructions](agent/SKILL.md). Use the source instructions only in a matching checkout. This guidance grants no access or permission to change a service.

---

## Working in the source repository

The following project notes apply to the source checkout. Some commands and links refer to tests or tools omitted from installed packages. Check the cited revision before comparing results.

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
