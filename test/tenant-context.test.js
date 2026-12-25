const assert = require('node:assert/strict');
const { test } = require('node:test');
const { TenantContextService } = require('@/database/tenant-context.service');

const tenantId = '72b7f0f1-425c-4ce2-91ce-346bc1d3428e';

test('El contexto aplica rol e identificador local antes de entregar el manager transaccional', async t => {
  const manager = { query: t.mock.fn(async () => []) };
  const transaction = t.mock.fn(async work => work(manager));
  const context = new TenantContextService({ transaction });
  const result = await context.run(tenantId, async current => {
    assert.equal(current, manager);
    assert.deepEqual(manager.query.mock.calls.map(call => call.arguments), [
      ['SET LOCAL ROLE zoria_api'],
      ["SELECT set_config('app.tenant_id', $1, true)", [tenantId]],
    ]);
    return 42;
  });
  assert.equal(result, 42);
  assert.equal(transaction.mock.callCount(), 1);
});

test('Una empresa inválida se rechaza antes de abrir la transacción', async t => {
  const transaction = t.mock.fn();
  const context = new TenantContextService({ transaction });
  for (const id of [undefined, null, '', 'empresa', 123]) {
    await assert.rejects(context.run(id, async () => {}), /UUID/);
  }
  assert.equal(transaction.mock.callCount(), 0);
});

test('Si falla el rol o la configuración de empresa se cancela el trabajo', async t => {
  for (const failure of [0, 1]) {
    const query = t.mock.fn(async () => []);
    query.mock.mockImplementationOnce(async () => { throw new Error('contexto denegado'); }, failure);
    const context = new TenantContextService({ transaction: async work => work({ query }) });
    const task = t.mock.fn();
    await assert.rejects(context.run(tenantId, task), /contexto denegado/);
    assert.equal(task.mock.callCount(), 0);
  }
});

test('El error del trabajo llega a TypeORM para revertir la transacción', async () => {
  const error = new Error('operación cancelada');
  const context = new TenantContextService({
    transaction: async work => work({ query: async () => [] }),
  });
  await assert.rejects(context.run(tenantId, async () => { throw error; }), error);
});
