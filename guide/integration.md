# Connecting @fjell/cache

Use the verified tag for reproduction. Recheck the version in `package.json` before applying this to a newer checkout.

## Where it fits

Avoid repeating an authorized read while its scope, projection and freshness window remain valid. Separate principals, invalidate on writes and rotate instances when permissions change. Retain an authoritative store.

The [example](usage.md) makes one point observable. The memory map starts empty, retains an Item including its managed events, and misses again after explicit deletion. This checks the map. The full cache adds API calls, in-flight request handling, expiration and events. Test those independently, including numeric and string spellings.

## Two connections to consider

| Neighbor | How the application uses it |
| --- | --- |
| [@fjell/client-api](https://getfjell.com/client-api.html?language=typescript) | Refetch an expired entry through the same authorized reader as the first request. Count actual backing reads. |
| [@fjell/providers](https://getfjell.com/providers.html?language=typescript) | Dispose the old cache when the active club or signed-in user changes. Check the UI after a delayed result. |

These are design choices. The actual direct Fjell relationships in the [release manifest](https://github.com/fjellgrunn/cache/blob/1e9b2652290a25e017183e8edb5958e5bdf6c78b/package.json) are listed below.

[@fjell/client-api](https://getfjell.com/client-api.html?language=typescript), [@fjell/core](https://getfjell.com/core.html?language=typescript), [@fjell/http-api](https://getfjell.com/http-api.html?language=typescript), [@fjell/logging](https://getfjell.com/logging.html?language=typescript), [@fjell/registry](https://getfjell.com/registry.html?language=typescript), [@fjell/types](https://getfjell.com/types.html?language=typescript).

## Try the boundary in your application

Request the same key twice, change it, then request again. Check the backing read count, value and shutdown behavior.

Check an outcome and its side effects separately. Keep the authorization decision with the application. [Read the related chapters](https://getfjell.com/books.html#route-cache) or [run the focused checks](playbooks.md).
