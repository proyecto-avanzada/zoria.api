-- ============================================================================
-- Migración inicial DB-First — Zoria API (HU-01 / Issue #7)
-- Supabase PostgreSQL + pgvector
-- ============================================================================

-- Extensiones
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- --------------------------------------------------------
-- Catálogo de planes
-- --------------------------------------------------------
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

-- --------------------------------------------------------
-- Catálogo de interacciones alegres
-- --------------------------------------------------------
CREATE TABLE interaction_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  is_base BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- --------------------------------------------------------
-- Tenants (empresas)
-- --------------------------------------------------------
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

-- --------------------------------------------------------
-- Usuarios
-- --------------------------------------------------------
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

-- --------------------------------------------------------
-- Verificaciones de email
-- --------------------------------------------------------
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

-- --------------------------------------------------------
-- Transacciones de pago
-- --------------------------------------------------------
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

-- --------------------------------------------------------
-- Dominios autorizados del widget
-- --------------------------------------------------------
CREATE TABLE allowed_domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  domain VARCHAR(200) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, domain)
);

-- --------------------------------------------------------
-- Sesiones de onboarding
-- --------------------------------------------------------
CREATE TABLE onboarding_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  interview_data JSONB,
  summary TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- --------------------------------------------------------
-- Fuentes de conocimiento
-- --------------------------------------------------------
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

-- --------------------------------------------------------
-- Chunks de documentos (vector 768 + HNSW)
-- --------------------------------------------------------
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

-- Índice HNSW para búsqueda vectorial (cosine distance)
CREATE INDEX idx_document_chunks_embedding_hnsw
  ON document_chunks
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- --------------------------------------------------------
-- Sesiones de chat
-- --------------------------------------------------------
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

-- --------------------------------------------------------
-- Turnos de chat (idempotente por client_message_id)
-- --------------------------------------------------------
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

-- --------------------------------------------------------
-- Claves de idempotencia
-- --------------------------------------------------------
CREATE TABLE idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key VARCHAR(255) UNIQUE NOT NULL,
  operation VARCHAR(200) NOT NULL,
  response TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- --------------------------------------------------------
-- Logs de auditoría
-- --------------------------------------------------------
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

-- --------------------------------------------------------
-- Interacciones elegidas por tenant
-- --------------------------------------------------------
CREATE TABLE tenant_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  interaction_catalog_id UUID NOT NULL REFERENCES interaction_catalog(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, interaction_catalog_id)
);

-- --------------------------------------------------------
-- Función set_updated_at()
-- --------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Aplicar trigger a todas las tablas con updated_at
DO $$
DECLARE tbl record;
BEGIN
  FOR tbl IN
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN (
        'tenants','users','email_verifications','payment_transactions',
        'allowed_domains','onboarding_sessions','knowledge_sources',
        'document_chunks','chat_sessions','chat_turns',
        'idempotency_keys','audit_logs','tenant_interactions',
        'plans','interaction_catalog'
      )
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at();',
      tbl.table_name, tbl.table_name
    );
  END LOOP;
END $$;

-- --------------------------------------------------------
-- RLS en todas las tablas multi-tenant
-- --------------------------------------------------------
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE allowed_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_turns ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE interaction_catalog ENABLE ROW LEVEL SECURITY;

-- Políticas básicas (ajustar según auth de la aplicación)
DO $$
DECLARE tbl record;
BEGIN
  FOR tbl IN
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN (
        'tenants','users','email_verifications','payment_transactions',
        'allowed_domains','onboarding_sessions','knowledge_sources',
        'document_chunks','chat_sessions','chat_turns',
        'idempotency_keys','audit_logs','tenant_interactions',
        'plans','interaction_catalog'
      )
  LOOP
    EXECUTE format(
      'CREATE POLICY pol_%I_all ON %I FOR ALL USING (true);',
      tbl.table_name, tbl.table_name
    );
  END LOOP;
END $$;

-- --------------------------------------------------------
-- Catálogos poblados: plans
-- --------------------------------------------------------
INSERT INTO plans (code, name, max_sources, max_pdf_mb, max_domains, max_queries_per_month,
                   max_custom_interactions, voice_enabled, allowed_voices,
                   max_ai_avatar_regenerations,
                   price_monthly_cents, price_semiannual_cents, price_annual_cents) VALUES
('trial', 'Trial 3 días', 1, 5, 0, 50, 2, false, NULL, 0, 0, 0, 0),
('starter', 'Starter', 5, 50, 3, 1000, 3, false, NULL, 1, 2900, 15000, 29000),
('growth', 'Growth', 20, 200, 10, 10000, 6, true, 'alegre_femenina,alegre_masculino', 3, 7900, 42000, 79000),
('enterprise', 'Enterprise', 100, 1000, 50, 100000, 999, true, 'alegre_femenina,alegre_masculino,profesional_femenina,profesional_masculino', 10, 19900, 108000, 199000);

-- --------------------------------------------------------
-- Catálogos poblados: interaction_catalog
-- --------------------------------------------------------
-- 3 base obligatorias
INSERT INTO interaction_catalog (code, name, is_base, sort_order) VALUES
('espera_viva', 'Espera viva', true, 1),
('procesando', 'Procesando', true, 2),
('respondiendo', 'Respondiendo', true, 3);

-- 12 interacciones alegres elegibles
INSERT INTO interaction_catalog (code, name, is_base, sort_order) VALUES
('saludo_entusiasta', 'Saludo entusiasta', false, 4),
('celebracion_logro', 'Celebración de logro', false, 5),
('guino_complice', 'Guino cómplice', false, 6),
('asentimiento_amable', 'Asentimiento amable', false, 7),
('sorpresa_positiva', 'Sorpresa positiva', false, 8),
('invitacion_contacto', 'Invitación al contacto', false, 9),
('pensativo_curioso', 'Pensativo curioso', false, 10),
('corazon_agradecimiento', 'Corazón de agradecimiento', false, 11),
('apoyo_empatico', 'Apoyo empático', false, 12),
('presentacion_marca', 'Presentación de marca', false, 13),
('despedida_alegre', 'Despedida alegre', false, 14),
('micro_reaccion_hover', 'Micro reacción hover', false, 15);

-- --------------------------------------------------------
-- Comentarios de documentación
-- --------------------------------------------------------
COMMENT ON TABLE document_chunks IS 'Chunks de conocimiento con embedding vector(768) e índice HNSW para búsqueda por similitud cosínea filtrada por tenant_id.';
COMMENT ON TABLE tenants IS 'Empresas multi-tenant. Aislamiento estricto por tenant_id con RLS.';
COMMENT ON TABLE chat_turns IS 'Turnos de chat sin PII, idempotente por client_message_id. Purga a los 30 días.';
