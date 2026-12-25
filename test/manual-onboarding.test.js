const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const { vector } = require('@electric-sql/pglite-pgvector');
const { InitialSchema1700000000000 } = require('@/database/migrations/1700000000000-initial-schema');
const { ManualOnboarding1700000001000 } = require('@/database/migrations/1700000001000-manual-onboarding');

async function database(t, legacy = false) {
  const db = await PGlite.create({ extensions: { pgcrypto, vector } });
  t.after(() => db.close());
  const apply = migration => db.transaction(tx => migration.up({ query: sql => tx.exec(sql) }));
  if (legacy) {
    await db.exec(await readFile('supabase/migrations/0001_initial_schema.sql', 'utf8'));
    await db.exec(`
      INSERT INTO tenants (name, slug, tax_id) VALUES ('Histórica', 'original', '123');
      INSERT INTO tenant_interactions (tenant_id, plan_id, interaction_catalog_id)
        SELECT t.id, p.id, i.id FROM tenants t, plans p, interaction_catalog i
        WHERE p.code = 'starter' AND i.code = 'saludo_entusiasta';
      INSERT INTO payment_transactions (tenant_id, provider_tx_id, plan_code, billing_cycle, amount_cents)
        SELECT id, 'example', 'starter', 'monthly', 1 FROM tenants;
    `);
  } else {
    await apply(new InitialSchema1700000000000());
  }
  await apply(new ManualOnboarding1700000001000());
  return db;
}

async function scalar(db, sql) {
  const { rows } = await db.query(sql);
  return Object.values(rows[0])[0];
}

const inbox = 'zoria_private.contact_requests';
const submit = `INSERT INTO ${inbox} (company_name, full_name, email)
  VALUES ('Empresa', 'Contacto', 'contacto@example.org')`;
const accept = `
  UPDATE ${inbox} SET status = 'contacted' WHERE status = 'pending';
  UPDATE ${inbox} SET status = 'meeting_held' WHERE status = 'contacted';
  UPDATE ${inbox} SET status = 'accepted' WHERE status = 'meeting_held';`;
const convert = `UPDATE ${inbox} SET status = 'converted', tenant_id = (SELECT id FROM tenants)`;
const invite = `INSERT INTO users (tenant_id, full_name, email, is_active)
  SELECT id, 'Responsable', 'admin@example.org', false FROM tenants`;

test('La solicitud privada no crea cuentas y la conversión exige aceptación y administrador', async t => {
  const db = await database(t);
  await db.exec(submit);
  assert.equal(await scalar(db, `SELECT status FROM ${inbox}`), 'pending');
  await assert.rejects(db.exec(`UPDATE ${inbox} SET status = 'accepted'`), { code: '23514' });
  await db.exec(accept);
  assert.equal(await scalar(db, 'SELECT count(*) FROM tenants'), 0);
  assert.equal(await scalar(db, 'SELECT count(*) FROM users'), 0);
  const createTenant = "INSERT INTO tenants (name, slug, tax_id) VALUES ('Empresa','empresa','123')";
  await assert.rejects(db.transaction(async tx => {
    await tx.exec(createTenant);
    await tx.exec(convert);
  }), { code: '23514' });
  assert.equal(await scalar(db, 'SELECT count(*) FROM tenants'), 0);
  assert.equal(await scalar(db, `SELECT status FROM ${inbox}`), 'accepted');
  await db.transaction(async tx => {
    await tx.exec(createTenant);
    await tx.exec(invite);
    await tx.exec(convert);
  });
  assert.equal(await scalar(db, `SELECT status FROM ${inbox}`), 'converted');
  assert.equal(await scalar(db, 'SELECT is_public_active FROM tenants'), false);
  assert.equal(await scalar(db, 'SELECT is_active FROM users'), false);
  await assert.rejects(db.exec(invite.replace('admin@', 'otro@')), { code: '23505' });
  await assert.rejects(db.exec('UPDATE users SET is_active = true'), { code: '23514' });
  await assert.rejects(db.exec(`UPDATE ${inbox} SET status = 'declined', tenant_id = null`), { code: '23514' });
  await db.exec(submit);
  await db.exec(accept);
  await assert.rejects(db.exec(convert + ' WHERE tenant_id IS NULL'), { code: '23505' });
});

test('El rechazo cierra la solicitud y la bandeja no es pública', async t => {
  const db = await database(t);
  await db.exec(submit);
  await db.exec(`UPDATE ${inbox} SET status = 'declined'`);
  await assert.rejects(db.exec(`UPDATE ${inbox} SET status = 'contacted'`), { code: '23514' });
  await db.exec("INSERT INTO users (full_name, email, role, password) VALUES ('ZORIA', 'equipo@example.org', 'super_admin', 'test')");
  await assert.rejects(db.exec("UPDATE users SET role = 'company_admin'"), { code: '23514' });
  await db.exec('CREATE ROLE visitor; SET ROLE visitor');
  await assert.rejects(db.query(`SELECT * FROM ${inbox}`), { code: '42501' });
  await db.exec(`RESET ROLE;
    GRANT USAGE ON SCHEMA zoria_private TO visitor;
    GRANT SELECT ON ${inbox} TO visitor;
    SET ROLE visitor`);
  assert.equal(await scalar(db, `SELECT count(*) FROM ${inbox}`), 0);
  await db.exec('RESET ROLE');
  assert.equal(await scalar(db, "SELECT to_regclass('public.plans')"), null);
  assert.equal(await scalar(db, "SELECT to_regclass('public.payment_transactions')"), null);
});

test('La actualización desde el SQL anterior conserva gestos y archiva datos históricos', async t => {
  const db = await database(t, true);
  assert.equal(await scalar(db, 'SELECT count(*) FROM tenant_interactions'), 1);
  assert.equal(await scalar(db, 'SELECT count(*) FROM interaction_catalog'), 15);
  assert.equal(await scalar(db, 'SELECT provider_tx_id FROM zoria_legacy.payment_transactions'), 'example');
  assert.equal(await scalar(db, 'SELECT count(*) FROM zoria_legacy.interaction_plans'), 1);
  assert.equal(await scalar(db, `SELECT count(*) FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name IN
      ('plan_id', 'subscription_status', 'grace_delete_at', 'trial_ends_at')`), 0);
});
