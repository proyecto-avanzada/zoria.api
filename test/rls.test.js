const assert = require('node:assert/strict');
const { test } = require('node:test');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const { vector } = require('@electric-sql/pglite-pgvector');
const { AppDataSource } = require('@/database/data-source');

async function setup(t) {
  const db = await PGlite.create({ extensions: { pgcrypto, vector } });
  t.after(() => db.close());
  await AppDataSource.buildMetadatas();
  const timestamp = migration => Number(migration.constructor.name.slice(-13));
  const migrations = [...AppDataSource.migrations].sort((a, b) => timestamp(a) - timestamp(b));
  for (const migration of migrations) {
    await db.transaction(tx => migration.up({ query: sql => tx.exec(sql) }));
  }

  await db.exec(`
    INSERT INTO tenants (name, slug, tax_id) VALUES ('Empresa A', 'a', '101'), ('Empresa B', 'b', '102');
    INSERT INTO allowed_domains (tenant_id, domain)
      SELECT id, slug || '.example.org' FROM tenants;
    INSERT INTO knowledge_sources (tenant_id, type, title, source_hash, status)
      SELECT id, 'text', slug, repeat(slug, 64), 'approved' FROM tenants;
    INSERT INTO document_chunks (source_id, chunk_index, content)
      SELECT id, 0, title FROM knowledge_sources;
    INSERT INTO chat_sessions (tenant_id, session_id, slug)
      SELECT id, 'session-' || slug, slug FROM tenants;
    INSERT INTO chat_turns (session_id, client_message_id, message)
      SELECT id, 'message-' || slug, slug FROM chat_sessions;
  `);
  const { rows: [a, b] } = await db.query(`
    SELECT t.id, t.slug, s.id AS source, c.id AS session FROM tenants t
    JOIN chat_sessions c ON c.tenant_id = t.id
    JOIN knowledge_sources s ON s.tenant_id = t.id ORDER BY t.slug
  `);
  return { db, a, b };
}

function asApi(db, tenant, action) {
  return db.transaction(async tx => {
    await tx.exec('SET LOCAL ROLE zoria_api');
    if (tenant) await tx.query("SELECT set_config('app.tenant_id', $1, true)", [tenant.id]);
    return action(tx);
  });
}

async function checkVisibility(tx, tenant) {
  const queries = [
    'SELECT slug AS tag FROM tenants',
    'SELECT title AS tag FROM knowledge_sources',
    'SELECT content AS tag FROM document_chunks',
    'SELECT slug AS tag FROM chat_sessions',
    'SELECT message AS tag FROM chat_turns',
    "SELECT split_part(domain, '.', 1) AS tag FROM allowed_domains WHERE is_active",
  ];
  for (const sql of queries) {
    const { rows } = await tx.query(sql);
    assert.deepEqual(rows, tenant ? [{ tag: tenant.slug }] : [], sql);
  }
}

test('RLS de empresa y permisos de la bandeja de contacto', async t => {
  const { db, a, b } = await setup(t);

  await t.test('el contexto de una transacción no persiste tras COMMIT ni ROLLBACK', async () => {
    await asApi(db, null, tx => checkVisibility(tx, null));
    await asApi(db, a, tx => checkVisibility(tx, a));
    await asApi(db, null, tx => checkVisibility(tx, null));
    const rollback = new Error('Reversión de prueba');
    await assert.rejects(asApi(db, b, async tx => {
      await checkVisibility(tx, b);
      throw rollback;
    }), error => error === rollback);
    await asApi(db, null, tx => checkVisibility(tx, null));
  });

  await t.test('la API escribe datos propios sin poder trasladarlos ni modificar los ajenos', async () => {
    const insertSource = `INSERT INTO knowledge_sources (tenant_id, type, title, source_hash)
      VALUES ($1, 'text', 'local', repeat('c', 64))`;
    const insertChunk = `INSERT INTO document_chunks (source_id, chunk_index, content)
      VALUES ($1, 1, 'local')`;
    // Cada sentencia denegada aborta su propia transacción.
    for (const [sql, params] of [
      [insertSource, [b.id]],
      [insertChunk, [a.source]],
      ["UPDATE document_chunks SET content = 'cambio' WHERE source_id = $1", [a.source]],
      [`INSERT INTO knowledge_sources (tenant_id, type, title, source_hash, status)
        VALUES ($1, 'text', 'directa', repeat('d', 64), 'approved')`, [a.id]],
      ['UPDATE knowledge_sources SET tenant_id = $1, status = \'pending\' WHERE id = $2', [b.id, a.source]],
      ['UPDATE document_chunks SET source_id = $1 WHERE source_id = $2', [b.source, a.source]],
    ]) {
      await assert.rejects(asApi(db, a, tx => tx.query(sql, params)), { code: '42501' }, sql);
    }
    await asApi(db, a, async tx => {
      for (const [sql, own, other] of [
        ["UPDATE knowledge_sources SET title = 'editado', status = 'pending' WHERE tenant_id = $1 RETURNING id", a.id, b.id],
        ["UPDATE tenants SET phone = '123', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id", a.id, b.id],
      ]) {
        assert.equal((await tx.query(sql, [other])).rows.length, 0);
        assert.equal((await tx.query(sql, [own])).rows.length, 1);
      }
      await tx.query(insertSource, [a.id]);
    });
    await assert.rejects(asApi(db, a, tx => tx.query(
      "UPDATE knowledge_sources SET status = 'approved' WHERE id = $1", [a.source],
    )), { code: '42501' });
    await asApi(db, b, async tx => {
      assert.deepEqual((await tx.query('SELECT phone FROM tenants')).rows, [{ phone: null }]);
    });
    await asApi(db, b, tx => checkVisibility(tx, b));
  });

  await t.test('los turnos requieren una sesión propia y fechas del servidor', async () => {
    const turn = `INSERT INTO chat_turns (session_id, client_message_id, message)
      VALUES ($1, 'local-turn', 'hola')`;
    for (const [sql, id] of [
      [turn, b.session],
      [`INSERT INTO chat_turns (session_id, client_message_id, message, created_at)
        VALUES ($1, 'future', 'hola', now() + interval '1 day')`, a.session],
      [`INSERT INTO chat_sessions (tenant_id, session_id, slug, updated_at)
        VALUES ($1, 'future', 'a', now() + interval '1 day')`, a.id],
    ]) {
      await assert.rejects(asApi(db, a, tx => tx.query(sql, [id])), { code: '42501' });
    }
    await asApi(db, a, async tx => {
      await tx.query("INSERT INTO chat_sessions (tenant_id, session_id, slug) VALUES ($1, 'local', 'a')", [a.id]);
      await tx.query(turn, [a.session]);
    });
  });

  await t.test('la API empresarial no accede a respuestas privadas, BYOK ni solicitudes', async () => {
    for (const sql of [
      'SELECT response FROM idempotency_keys',
      'SELECT encrypted_ai_api_key FROM tenants',
      'SELECT email FROM zoria_private.contact_requests',
    ]) {
      await assert.rejects(asApi(db, a, tx => tx.query(sql)), { code: '42501' }, sql);
    }
  });

  await t.test('los roles son NOLOGIN y solo la plataforma lee las solicitudes', async () => {
    const { rows } = await db.query(`SELECT rolname FROM pg_roles
      WHERE rolname IN ('zoria_api', 'zoria_contact', 'zoria_platform') AND NOT rolcanlogin`);
    assert.equal(rows.length, 3);
    const inbox = 'zoria_private.contact_requests';
    const submit = `INSERT INTO ${inbox} (company_name, full_name, email, phone)
      VALUES ('Empresa', 'Contacto', 'contacto@example.org', '1234567')`;
    const asContact = sql => db.transaction(async tx => {
      await tx.exec('SET LOCAL ROLE zoria_contact');
      return tx.query(sql);
    });
    await asContact(submit);
    for (const sql of [
      submit + ' RETURNING id',
      `INSERT INTO ${inbox} (company_name, full_name, email, status)
        VALUES ('Empresa', 'Contacto', 'otro@example.org', 'pending')`,
      `SELECT email FROM ${inbox}`,
      `UPDATE ${inbox} SET status = 'contacted'`,
      `DELETE FROM ${inbox}`,
    ]) {
      await assert.rejects(asContact(sql), { code: '42501' }, sql);
    }
    await db.transaction(async tx => {
      await tx.exec('SET LOCAL ROLE zoria_platform');
      const { rows } = await tx.query(`SELECT email, status FROM ${inbox}`);
      assert.deepEqual(rows, [{ email: 'contacto@example.org', status: 'pending' }]);
    });
  });

  await t.test('la plataforma convierte una solicitud aceptada con un administrador invitado', async () => {
    const inbox = 'zoria_private.contact_requests';
    const { rows: [request] } = await db.query(`INSERT INTO ${inbox} (company_name, full_name, email)
      VALUES ('Empresa C', 'Ana', 'ana@example.org') RETURNING id`);
    const tenantId = await db.transaction(async tx => {
      await tx.exec('SET LOCAL ROLE zoria_platform');
      for (const status of ['contacted', 'meeting_held', 'accepted']) {
        await tx.query(`UPDATE ${inbox} SET status = $1 WHERE id = $2`, [status, request.id]);
      }
      const { rows: [accepted] } = await tx.query(
        `SELECT * FROM ${inbox} WHERE id = $1 AND status = 'accepted' FOR UPDATE`, [request.id],
      );
      const { rows: [tenant] } = await tx.query(
        "INSERT INTO tenants (name, slug, tax_id) VALUES ($1, 'c', '103') RETURNING id",
        [accepted.company_name],
      );
      const { rows: [admin] } = await tx.query(`INSERT INTO users (tenant_id, full_name, email, is_active)
        VALUES ($1, $2, $3, false) RETURNING id, role`, [tenant.id, accepted.full_name, accepted.email]);
      assert.equal(admin.role, 'company_admin');
      const { rows } = await tx.query(`UPDATE ${inbox} SET status = 'converted', tenant_id = $1
        WHERE id = $2 RETURNING status, tenant_id`, [tenant.id, accepted.id]);
      assert.deepEqual(rows, [{ status: 'converted', tenant_id: tenant.id }]);
      return tenant.id;
    });
    const { rows } = await db.query(`SELECT is_public_active, is_active, email_verified, password IS NULL AS invited
      FROM tenants t JOIN users u ON t.id = u.tenant_id WHERE t.id = $1`, [tenantId]);
    assert.deepEqual(rows, [{ is_public_active: false, is_active: false, email_verified: false, invited: true }]);
  });

  await t.test('ningún rol de la aplicación puede provisionar un super_admin', async () => {
    for (const role of ['zoria_api', 'zoria_contact', 'zoria_platform', 'zoria_maintenance']) {
      await assert.rejects(db.transaction(async tx => {
        await tx.exec(`SET LOCAL ROLE ${role}`);
        await tx.query(`INSERT INTO users (full_name, email, role, password)
          VALUES ('Admin', 'admin@example.org', 'super_admin', 'test')`);
      }), { code: '42501' }, role);
    }
  });
});
