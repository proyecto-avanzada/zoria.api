const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFile, readdir } = require('node:fs/promises');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const { vector } = require('@electric-sql/pglite-pgvector');
const { AppDataSource } = require('@/database/data-source');

async function viaTypeORM(db) {
  await AppDataSource.buildMetadatas();
  const timestamp = m => Number(m.constructor.name.slice(-13));
  for (const migration of [...AppDataSource.migrations].sort((a, b) => timestamp(a) - timestamp(b))) {
    await db.transaction(tx => migration.up({ query: sql => tx.exec(sql) }));
  }
}

async function viaSupabase(db) {
  await db.exec(`CREATE SCHEMA extensions; CREATE EXTENSION vector SCHEMA extensions;
    SET search_path = public, extensions; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    ALTER DEFAULT PRIVILEGES GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;`);
  const dir = 'supabase/migrations';
  let gestureId;
  for (const file of (await readdir(dir)).filter(f => f.endsWith('.sql')).sort()) {
    const sql = await readFile(`${dir}/${file}`, 'utf8');
    await db.transaction(tx => tx.exec(sql));
    if (file.startsWith('0001_')) {
      await db.exec(`INSERT INTO tenants (name, slug, tax_id) VALUES ('Histórica', 'original', '123');
        INSERT INTO tenant_interactions (tenant_id, plan_id, interaction_catalog_id)
          SELECT t.id, p.id, i.id FROM tenants t, plans p, interaction_catalog i
          WHERE p.code = 'starter' AND i.code = 'saludo_entusiasta';
        INSERT INTO payment_transactions (tenant_id, provider_tx_id, plan_code, billing_cycle, amount_cents)
          SELECT id, 'example', 'starter', 'monthly', 1 FROM tenants;`);
      gestureId = (await db.query('SELECT interaction_catalog_id FROM tenant_interactions')).rows[0].interaction_catalog_id;
    }
  }
  for (const role of ['anon', 'authenticated', 'service_role']) {
    assert.deepEqual((await db.query(`SELECT
        has_table_privilege($1, 'public.tenants', 'SELECT') AS tenants,
        has_table_privilege($1, 'zoria_private.contact_requests', 'SELECT') AS inbox,
        has_function_privilege($1, 'zoria_private.purge_expired_chats()', 'EXECUTE') AS purge`, [role])).rows,
      [{ tenants: false, inbox: false, purge: false }]);
  }
  assert.deepEqual((await db.query('SELECT interaction_catalog_id FROM tenant_interactions')).rows,
    [{ interaction_catalog_id: gestureId }]);
}

for (const migrate of [viaTypeORM, viaSupabase]) {
  test(`${migrate.name} conserva integridad, catálogo, índices y políticas`, async t => {
    const db = await PGlite.create({ extensions: { pgcrypto, vector } });
    t.after(() => db.close());
    await migrate(db);
    await t.test('búsqueda por similitud con fuentes aprobadas', () => checkSearch(db));
    await t.test('purga a 30 días con conservación de sesiones activas', () => checkRetention(db));
    const rows = async sql => (await db.query(sql)).rows;
    const duplicate = sql => assert.rejects(db.exec(sql), { code: '23505' });

    assert.deepEqual(await rows(`SELECT count(*) FILTER (WHERE is_base)::int AS base,
      count(*) FILTER (WHERE NOT is_base)::int AS optional FROM interaction_catalog`),
    [{ base: 3, optional: 12 }]);
    const indexes = await rows("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public'");
    const definitions = indexes.map(row => row.indexdef).join('\n');
    assert.match(definitions, /document_chunks USING hnsw .*embedding .*vector_cosine_ops/);
    assert.match(definitions, /audit_logs USING btree \(tenant_id, created_at\)/);
    assert.match(definitions, /email_verifications USING btree \(email\)/);

    const tenant = 'INSERT INTO tenants (name, slug, tax_id) VALUES ';
    await db.exec(tenant + "('Empresa Norte','norte','AB-123.4')");
    await duplicate(tenant + "(' empresa   NORTE ','sur','456')");
    await duplicate(tenant + "('Sur',' Norte ','456')");
    await duplicate(tenant + "('Sur','sur','ab 12/34')");
    const admin = "INSERT INTO users (full_name, role, password, email) VALUES ('ZORIA','super_admin','test',";
    await db.exec(admin + "'admin@example.org')");
    await duplicate(admin + "' Admin@EXAMPLE.org ')");
    const invite = "INSERT INTO email_verifications (email, expires_at, token) VALUES ('a@example.org',now(),";
    await db.exec(invite + "'first')");
    await db.exec(invite + "'second')");
    await duplicate(invite + "'second')");

    const triggers = await rows(`SELECT c.relname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
      WHERE c.relnamespace = 'public'::regnamespace AND t.tgfoid = 'public.set_updated_at()'::regprocedure
      AND t.tgenabled = 'O' ORDER BY c.relname`);
    assert.deepEqual(triggers, await rows(`SELECT table_name::text AS relname FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'updated_at' ORDER BY table_name`));
    assert.deepEqual(await rows(`UPDATE tenants SET updated_at = '2000-01-01' WHERE slug = 'norte'
      RETURNING updated_at > '2000-01-01' AS changed`), [{ changed: true }]);
    await db.exec(`INSERT INTO chat_sessions (tenant_id, session_id, slug)
        SELECT id, 'session', slug FROM tenants WHERE slug = 'norte';
      INSERT INTO chat_turns (session_id, client_message_id, message) SELECT id, 'message', 'test' FROM chat_sessions WHERE session_id = 'session';
      INSERT INTO idempotency_keys (key, operation, response, expires_at) VALUES ('test', 'test', '{}', now());
      INSERT INTO audit_logs (action, entity) VALUES ('test', 'test');
      INSERT INTO tenant_interactions (tenant_id, interaction_catalog_id)
        SELECT t.id, i.id FROM tenants t, interaction_catalog i WHERE t.slug = 'norte' AND i.code = 'espera_viva';`);
    for (const table of ['chat_turns', 'idempotency_keys', 'audit_logs', 'tenant_interactions']) {
      assert.ok((await rows(`UPDATE ${table} SET id = id RETURNING id`)).length > 0);
    }

    const tables = await rows("SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public'");
    assert.equal(tables.length, 13);
    assert.ok(tables.every(table => table.rowsecurity));
    assert.deepEqual(await rows(`SELECT tablename, policyname, grantee FROM pg_policies, unnest(roles) AS grantee
      WHERE schemaname IN ('public', 'zoria_private') AND (
        grantee IN ('public', 'anon', 'authenticated') OR
        (qual = 'true' AND grantee NOT IN ('zoria_platform', 'zoria_maintenance')
          AND NOT (grantee = 'zoria_api' AND tablename = 'interaction_catalog' AND cmd = 'SELECT'))
      )`), []);
  });
}

async function checkSearch(db) {
  const { rows: [a, b] } = await db.query(`INSERT INTO tenants (name, slug, tax_id)
    VALUES ('Primera', 'primera', '101'), ('Segunda', 'segunda', '102') RETURNING id`);
  const embedding = value => JSON.stringify([value, ...Array(767).fill(0)]);
  for (const [tenant, status, tag, value] of [
    [a, 'approved', 'cercano', 1], [a, 'approved', 'lejano', -1],
    [a, 'approved', 'cero', 0], [a, 'approved', 'sin-vector', null],
    [a, 'pending', 'pendiente', 1], [a, 'rejected', 'rechazada', 1],
    [b, 'approved', 'ajena', 1],
  ]) {
    await db.query(`WITH source AS (
      INSERT INTO knowledge_sources (tenant_id, type, title, source_hash, status)
      VALUES ($1, 'text', $2, $2, $3) RETURNING id, title
    ) INSERT INTO document_chunks (source_id, chunk_index, content, embedding)
      SELECT id, 0, title, $4::vector FROM source`, [tenant.id, tag, status, value === null ? null : embedding(value)]);
  }
  const search = (context, tenant, vector, limit) => db.transaction(async tx => {
    await tx.exec('SET LOCAL ROLE zoria_api');
    if (context) await tx.query("SELECT set_config('app.tenant_id', $1, true)", [context.id]);
    const args = [tenant.id, vector];
    if (limit !== undefined) args.push(limit);
    return (await tx.query(`SELECT content, similarity FROM
      zoria_private.match_document_chunks($1, $2${args.length === 3 ? ', $3' : ''})`, args)).rows;
  });
  const nearest = { content: 'cercano', similarity: 1 };
  assert.deepEqual(await search(a, a, embedding(1)), [nearest, { content: 'lejano', similarity: -1 }]);
  assert.deepEqual(await search(a, a, embedding(1), 1), [nearest]);
  assert.deepEqual(await search(b, b, embedding(1)), [{ content: 'ajena', similarity: 1 }]);
  for (const context of [null, b]) {
    await assert.rejects(search(context, a, embedding(1)), { code: '42501' });
  }
  for (const value of [null, '[1,2]', embedding(0)]) {
    await assert.rejects(search(a, a, value), { code: '22023' });
  }
  for (const limit of [null, 0, 101]) {
    await assert.rejects(search(a, a, embedding(1), limit), { code: '22023' });
  }
}

async function checkRetention(db) {
  await db.exec(`INSERT INTO chat_sessions (tenant_id, session_id, slug, created_at, updated_at)
    SELECT t.id, data.sid, t.slug, now() - data.age, now() - data.updated
    FROM tenants t CROSS JOIN (VALUES
      ('old', interval '31 days', interval '31 days'),
      ('mixed', interval '31 days', interval '31 days'),
      ('active', interval '31 days', interval '1 day'),
      ('new', interval '1 day', interval '1 day')
    ) AS data(sid, age, updated) WHERE t.slug = 'primera';
    INSERT INTO chat_turns (session_id, client_message_id, message, created_at)
      SELECT id, session_id, 'expirado', now() - interval '30 days' FROM chat_sessions
      WHERE session_id IN ('old', 'mixed');
    INSERT INTO chat_turns (session_id, client_message_id, message)
      SELECT id, 'recent', 'actual' FROM chat_sessions WHERE session_id = 'mixed';`);
  const purge = role => db.transaction(async tx => {
    await tx.exec('SET LOCAL ROLE ' + role);
    return (await tx.query('SELECT * FROM zoria_private.purge_expired_chats()')).rows;
  });
  for (const role of ['zoria_api', 'zoria_platform', 'zoria_contact']) {
    await assert.rejects(purge(role), { code: '42501' });
  }
  assert.deepEqual(await purge('zoria_maintenance'), [{ deleted_turns: 2, deleted_sessions: 1 }]);
  assert.deepEqual(await purge('zoria_maintenance'), [{ deleted_turns: 0, deleted_sessions: 0 }]);
  assert.deepEqual((await db.query('SELECT message FROM chat_turns')).rows, [{ message: 'actual' }]);
  assert.deepEqual((await db.query('SELECT session_id FROM chat_sessions ORDER BY session_id')).rows
    .map(row => row.session_id), ['active', 'mixed', 'new']);
}
