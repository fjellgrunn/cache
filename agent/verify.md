# Verify @fjell/cache 5.1.1

## Reproduce from source

[Baseline 5.1.0 at 1e9b2652290a](https://github.com/fjellgrunn/cache/tree/1e9b2652290a25e017183e8edb5958e5bdf6c78b) · [Evidence file](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/tests/ops/get.edge-cases.test.ts)

Run source checks only from a clean, trusted checkout. An installed package may omit the test suite. The linked baseline predates this documentation package. Repeat the check on the installed version before claiming it passed there. Read the test file, fixtures, hooks and service requirements before running any commands. Installation may download dependencies and execute project build steps.

Use Node.js 24 and the source lockfile. Run npm test separately for broader coverage. Some full test scripts also run formatting or generate output.

```sh
npm ci
npx --no-install vitest run tests/ops/get.edge-cases.test.ts
```

## Test the consumer separately

The following is a proposed application exercise. The linked source check covers one part of the problem. It cannot certify the consuming application.

1. Wrap a counting reader. Use two reads of A/0, a write, invalidation and another read. Repeat the same local ID as a different principal.
2. **Observe success.** With a valid cached value the second read avoids a load. After invalidation the returned amount reflects the update.
3. **Break one assumption.** Warm the cache as A, start another read, then remove access before it returns and request the same address as B. The old value must not appear. Also force a failed load followed by a clean retry.
4. **Check the boundary.** A miss, an expired value and an outage have different meanings. Neither an outage nor an eviction proves that the record was deleted.

Start with an assertion that fails for the intended reason. A missing tool, permission failure or skipped case cannot serve as that failure. Restore the correct implementation, repeat both checks and keep the failing fixture in the suite.

## Handoff

Show a timeline of reads, invalidations and source calls. Omit principal identifiers and raw cache keys from logs.

Record the revision, runtime, command, exit status and skipped services. Separate the observed baseline, the observed application result and what remains unverified. Stop when the version or surface differs from the one reviewed. Request an updated source reference before proceeding.

[Integration](use.md) · [Machine contract](../FJELL_AGENT.json)
