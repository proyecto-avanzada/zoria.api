const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Test } = require('@nestjs/testing');
const { DataSource } = require('typeorm');
const { AppModule } = require('@/app.module');
const { configureApp } = require('@/configure-app');
const { AppDataSource } = require('@/database/data-source');

test('TypeORM carga las entidades y migraciones compiladas sin sincronizar', async () => {
  assert.equal(AppDataSource.options.synchronize, false);
  await AppDataSource.buildMetadatas();
  assert.equal(AppDataSource.entityMetadatas.length, 14);
  assert.equal(AppDataSource.migrations.length, 5);
  assert.equal(AppDataSource.getMetadata('tenants').findColumnWithDatabaseName('encrypted_ai_api_key').isSelect, false);
  assert.equal(AppDataSource.hasMetadata('plans'), false);
  assert.equal(AppDataSource.hasMetadata('payment_transactions'), false);
  const inbox = AppDataSource.getMetadata('zoria_private.contact_requests');
  assert.equal(inbox.findColumnWithDatabaseName('status').default, 'pending');
  assert.ok(inbox.findColumnWithDatabaseName('tenant_id').isNullable);
  assert.equal(AppDataSource.getMetadata('tenant_interactions').findColumnWithDatabaseName('plan_id'), undefined);
  assert.ok(AppDataSource.migrations.some(m => m.constructor.name === 'ManualOnboarding1700000001000'));
  assert.ok(AppDataSource.migrations.some(m => m.name === 'InitialSchema1700000000000'));
  for (const entity of AppDataSource.entityMetadatas) {
    for (const column of entity.columns) {
      assert.match(column.databaseName, /^[a-z0-9_]+$/);
    }
  }
  const chunks = AppDataSource.getMetadata('document_chunks');
  assert.equal(chunks.findColumnWithDatabaseName('embedding').length, '768');
  assert.equal(chunks.relations[0].joinColumns[0].databaseName, 'source_id');
});

test('GET /api/health informa el estado de cada dependencia sin exponer errores', async (t) => {
  const db = { query: t.mock.fn(async () => [{ result: 1 }]) };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DataSource)
    .useValue(db)
    .compile();
  const app = moduleRef.createNestApplication();
  t.after(() => app.close());
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  const request = global.fetch;
  const env = process.env;
  process.env = { ...env, AI_SERVICE_URL: 'https://ai.test', INTERNAL_API_KEY: 'test-key' };
  t.after(() => { process.env = env; });
  const ai = t.mock.method(global, 'fetch', async () => new Response('ok'));

  async function check(status, database, aiService) {
    const response = await request(url + '/api/health');
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body, {
      status, database, aiService, timestamp: new Date(body.timestamp).toISOString(),
    });
  }

  await check('ok', 'up', 'up');
  assert.equal(db.query.mock.calls[0].arguments[0], 'SELECT 1');
  const [endpoint, options] = ai.mock.calls[0].arguments;
  assert.equal(endpoint.href, 'https://ai.test/health');
  assert.equal(options.headers['X-Internal-Key'], 'test-key');
  assert.equal(options.redirect, 'error');
  assert.ok(options.signal instanceof AbortSignal);

  db.query.mock.mockImplementationOnce(async () => { throw Error('private db error'); });
  await check('degraded', 'down', 'up');
  ai.mock.mockImplementationOnce(async () => new Response(null, { status: 503 }));
  await check('degraded', 'up', 'down');
  ai.mock.mockImplementationOnce(async () => { throw Error('private ai error'); });
  await check('degraded', 'up', 'down');
  delete process.env.INTERNAL_API_KEY;
  await check('degraded', 'up', 'down');
  assert.equal(ai.mock.callCount(), 4);
  assert.equal((await request(url + '/api/v1/health')).status, 404);
});
