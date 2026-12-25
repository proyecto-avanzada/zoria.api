const assert = require('node:assert/strict');
const { X509Certificate } = require('node:crypto');
const { test } = require('node:test');
const { databaseSsl } = require('@/database/database-ssl');

test('PostgreSQL carga la CA de Supabase y verifica el servidor', () => {
  const ssl = databaseSsl({ DB_SSL: 'true', DB_SSL_CA_PATH: './certs/prod-ca-2021.crt' });
  assert.equal(ssl.rejectUnauthorized, true);
  assert.equal(new X509Certificate(ssl.ca).ca, true);
});

test('SSL usa la confianza de Node sin ruta y falla si la CA indicada no existe', () => {
  const missing = { DB_SSL_CA_PATH: './certs/no-existe.crt' };
  assert.deepEqual(databaseSsl({ DB_SSL: 'true' }), { rejectUnauthorized: true });
  assert.throws(() => databaseSsl({ ...missing, DB_SSL: 'true' }), { code: 'ENOENT' });
  assert.equal(databaseSsl({ ...missing, DB_SSL: 'false' }), false);
});
