import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { getHttpApi } from '@fjell/http-api';
import { createPItemApi, isCreateOutcomeUnknown } from '@fjell/client-api';
import { createCoordinate } from '@fjell/core';
import { createCache, createOperations, createRegistry } from '@fjell/cache';
import { createCache as createBrowserCache } from '@fjell/cache/browser';

assert.equal(typeof createOperations, 'function');
assert.equal(createCache, createBrowserCache);
assert.equal(typeof createCache, 'function');

// A loopback service persists a team and loses the response. Retrying a
// non-idempotent create would insert another row.
const saved = [];
const requests = [];
let pages = 0;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  let data = '';
  for await (const chunk of req) data += chunk;
  if (req.method === 'POST' && path === '/teams') {
    const body = JSON.parse(data);
    requests.push(body);
    saved.push({
      name: body.name, key: body.key ?? { kt: 'team', pk: saved.length },
      events: { created: { at: '2020-01-01T00:00:00.000Z' }, updated: { at: '2020-01-01T00:00:00.000Z' }, deleted: { at: null } }
    });
    if (body.key) {
      res.writeHead(201, { 'content-type': 'application/json' }).end(JSON.stringify(saved.at(-1)));
    } else {
      req.socket.destroy();
    }
    return;
  }
  if (req.method === 'GET' && path === '/teams/8') {
    res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({
      success: false, error: { code: 'NOT_FOUND', message: 'Not Found' }
    }));
    return;
  }
  if (req.method === 'GET' && path === '/teams') {
    pages++;
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      items: saved, metadata: { total: saved.length, returned: saved.length, offset: 0, hasMore: false }
    }));
    return;
  }
  res.writeHead(400).end('unexpected request');
});
let cache;
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const http = getHttpApi({
    config: { url: 'http://127.0.0.1:' + server.address().port, clientName: 'cache-test', requestCredentials: 'omit' },
    populateAuthHeader: async () => {}, uploadAsyncFile: async () => assert.fail('unexpected upload')
  });
  const client = createPItemApi(http, 'team', 'teams', { writeRetryConfig: { maxRetries: 3, initialDelayMs: 1 } });
  cache = createCache(client, createCoordinate(['team'], []), createRegistry());
  const { operations } = cache;
  assert.deepEqual((await operations.all({})).items, []);
  assert.deepEqual((await operations.all({})).items, []);
  assert.equal(pages, 1);
  await assert.rejects(operations.create({ name: 'Storm' }), isCreateOutcomeUnknown);
  assert.equal(saved.length, 1);
  for (let i = 0; i < 2; ++i) {
    const { items, metadata } = await operations.all({});
    assert.equal(metadata.total, 1);
    assert.equal(items.length, 1);
    assert.equal(items[0].key.pk, 0);
    assert.equal(items[0].name, 'Storm');
  }
  assert.equal(pages, 2);
  assert.equal(saved.length, 1);
  console.log('Cache reconciliation passed. One POST, two page reads, recovered key 0.');
  const explicit = { kt: 'team', pk: 7 };
  const missing = { kt: 'team', pk: 8 };
  const created = await operations.create({ name: 'North' }, { key: explicit });
  assert.deepEqual(created.key, explicit);
  const inserted = await operations.upsert(missing, { name: 'South' });
  assert.deepEqual(inserted.key, missing);
  assert.deepEqual(requests, [
    { name: 'Storm' }, { name: 'North', key: explicit }, { name: 'South', key: missing }
  ]);
  assert.equal((await operations.get(explicit)).name, 'North');
  assert.equal((await operations.get(missing)).name, 'South');
  assert.equal(saved.length, 3);
  console.log('Cache explicit keys passed. One create and one missing-row upsert retained their requested keys.');
} finally {
  cache?.destroy();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

// Natural exit is part of the assertion: imported housekeeping must not retain Node.
console.log('PACKED_SMOKE_COMPLETE');