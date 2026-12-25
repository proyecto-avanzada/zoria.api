import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;
      CREATE EXTENSION IF NOT EXISTS vector;
    `);

    await queryRunner.query(`
      CREATE TABLE plans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(100) NOT NULL,
        max_sources INT NOT NULL DEFAULT 0,
        max_pdf_mb INT NOT NULL DEFAULT 0,
        max_domains INT NOT NULL DEFAULT 0,
        max_queries_per_month INT NOT NULL DEFAULT 0,
        max_custom_interactions INT NOT NULL DEFAULT 0,
        voice_enabled BOOLEAN NOT NULL DEFAULT false,
        allowed_voices TEXT,
        max_ai_avatar_regenerations INT NOT NULL DEFAULT 0,
        price_monthly_cents DECIMAL(10,2) NOT NULL DEFAULT 0,
        price_semiannual_cents DECIMAL(10,2) NOT NULL DEFAULT 0,
        price_annual_cents DECIMAL(10,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE interaction_catalog (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(100) NOT NULL,
        is_base BOOLEAN NOT NULL DEFAULT false,
        sort_order INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE tenants (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(200) NOT NULL,
        slug VARCHAR(100) UNIQUE NOT NULL,
        tax_id VARCHAR(50) UNIQUE NOT NULL,
        country VARCHAR(100),
        sector VARCHAR(100),
        phone VARCHAR(50),
        website VARCHAR(200),
        subscription_status VARCHAR(50) NOT NULL DEFAULT 'trial',
        trial_ends_at TIMESTAMPTZ,
        grace_delete_at TIMESTAMPTZ,
        ai_key_mode VARCHAR(20) NOT NULL DEFAULT 'platform',
        encrypted_ai_api_key TEXT,
        is_public_active BOOLEAN NOT NULL DEFAULT false,
        is_suspended BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        full_name VARCHAR(200) NOT NULL,
        email VARCHAR(200) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'company_admin',
        token_version INT NOT NULL DEFAULT 1,
        email_verified BOOLEAN NOT NULL DEFAULT false,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE email_verifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(200) NOT NULL,
        token VARCHAR(255) UNIQUE NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        used BOOLEAN NOT NULL DEFAULT false,
        tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE payment_transactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        provider_tx_id VARCHAR(100) UNIQUE NOT NULL,
        plan_code VARCHAR(50) NOT NULL,
        billing_cycle VARCHAR(20) NOT NULL,
        amount_cents INT NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        ai_key_mode VARCHAR(20),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE allowed_domains (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        domain VARCHAR(200) NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (tenant_id, domain)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE onboarding_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        interview_data JSONB,
        summary TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE knowledge_sources (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        type VARCHAR(100) NOT NULL,
        title VARCHAR(200) NOT NULL,
        source_hash VARCHAR(64) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        rejection_reason TEXT,
        file_size_bytes BIGINT NOT NULL DEFAULT 0,
        storage_path TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (tenant_id, source_hash)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE document_chunks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        source_id UUID NOT NULL REFERENCES knowledge_sources(id) ON DELETE CASCADE,
        chunk_index INT NOT NULL,
        content TEXT NOT NULL,
        embedding vector(768),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (source_id, chunk_index)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX idx_document_chunks_embedding_hnsw
        ON document_chunks
        USING hnsw (embedding vector_cosine_ops)
        WITH (m = 16, ef_construction = 64);
    `);

    await queryRunner.query(`
      CREATE TABLE chat_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        session_id VARCHAR(100) NOT NULL,
        slug VARCHAR(100) NOT NULL,
        channel VARCHAR(20) NOT NULL DEFAULT 'web',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (tenant_id, session_id)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE chat_turns (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
        client_message_id VARCHAR(100) UNIQUE NOT NULL,
        message TEXT NOT NULL,
        answer TEXT,
        abstained BOOLEAN NOT NULL DEFAULT false,
        interaction_code VARCHAR(100),
        latency_ms INT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE idempotency_keys (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        key VARCHAR(255) UNIQUE NOT NULL,
        operation VARCHAR(200) NOT NULL,
        response TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE audit_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id VARCHAR(100),
        user_id VARCHAR(100),
        action VARCHAR(100) NOT NULL,
        entity VARCHAR(200) NOT NULL,
        entity_id VARCHAR(100),
        metadata JSONB,
        ip_address VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE tenant_interactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
        interaction_catalog_id UUID NOT NULL REFERENCES interaction_catalog(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (tenant_id, interaction_catalog_id)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS tenant_interactions;`);
    await queryRunner.query(`DROP TABLE IF EXISTS audit_logs;`);
    await queryRunner.query(`DROP TABLE IF EXISTS idempotency_keys;`);
    await queryRunner.query(`DROP TABLE IF EXISTS chat_turns;`);
    await queryRunner.query(`DROP TABLE IF EXISTS chat_sessions;`);
    await queryRunner.query(`DROP TABLE IF EXISTS document_chunks;`);
    await queryRunner.query(`DROP TABLE IF EXISTS knowledge_sources;`);
    await queryRunner.query(`DROP TABLE IF EXISTS onboarding_sessions;`);
    await queryRunner.query(`DROP TABLE IF EXISTS allowed_domains;`);
    await queryRunner.query(`DROP TABLE IF EXISTS payment_transactions;`);
    await queryRunner.query(`DROP TABLE IF EXISTS email_verifications;`);
    await queryRunner.query(`DROP TABLE IF EXISTS users;`);
    await queryRunner.query(`DROP TABLE IF EXISTS tenants;`);
    await queryRunner.query(`DROP TABLE IF EXISTS interaction_catalog;`);
    await queryRunner.query(`DROP TABLE IF EXISTS plans;`);
    await queryRunner.query(`DROP EXTENSION IF EXISTS vector;`);
    await queryRunner.query(`DROP EXTENSION IF EXISTS pgcrypto;`);
  }
}
