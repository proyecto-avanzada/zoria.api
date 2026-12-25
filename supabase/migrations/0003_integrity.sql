-- Ejecutar en una transacción tras el alta manual. Los índices conservan los
-- valores originales y abortan la migración si hay identidades en conflicto.
CREATE UNIQUE INDEX tenants_name_normalized
  ON public.tenants (lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX tenants_tax_id_normalized
  ON public.tenants (lower(regexp_replace(tax_id, '[[:space:]./-]+', '', 'g')));
CREATE UNIQUE INDEX tenants_slug_normalized
  ON public.tenants (lower(regexp_replace(slug, '^[[:space:]]+|[[:space:]]+$', '', 'g')));
CREATE UNIQUE INDEX users_email_normalized
  ON public.users (lower(regexp_replace(email, '^[[:space:]]+|[[:space:]]+$', '', 'g')));

CREATE INDEX audit_logs_tenant_created_at ON public.audit_logs (tenant_id, created_at);
-- Los reenvíos pueden compartir correo. El token conserva su unicidad.
CREATE INDEX email_verifications_email ON public.email_verifications (email);

-- El primer SQL de Supabase aplicaba el trigger también a tablas sin updated_at.
DROP TRIGGER IF EXISTS trg_chat_turns_updated_at ON public.chat_turns;
DROP TRIGGER IF EXISTS trg_idempotency_keys_updated_at ON public.idempotency_keys;
DROP TRIGGER IF EXISTS trg_audit_logs_updated_at ON public.audit_logs;
DROP TRIGGER IF EXISTS trg_tenant_interactions_updated_at ON public.tenant_interactions;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'tenants', 'users', 'email_verifications', 'allowed_domains', 'onboarding_sessions',
    'knowledge_sources', 'document_chunks', 'chat_sessions', 'interaction_catalog'
  ] LOOP
    EXECUTE format(
      'CREATE OR REPLACE TRIGGER %I BEFORE UPDATE ON public.%I
       FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      'trg_' || tbl || '_updated_at', tbl
    );
  END LOOP;
END $$;

-- Reutilizar el UUID de cada gesto conserva las FK de tenant_interactions.
INSERT INTO public.interaction_catalog AS catalog (code, name, is_base, sort_order) VALUES
  ('espera_viva', 'Espera viva', true, 1),
  ('procesando', 'Procesando', true, 2),
  ('respondiendo', 'Respondiendo', true, 3),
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
  ('micro_reaccion_hover', 'Micro reacción hover', false, 15)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name, is_base = EXCLUDED.is_base, sort_order = EXCLUDED.sort_order
WHERE (catalog.name, catalog.is_base, catalog.sort_order)
  IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.is_base, EXCLUDED.sort_order);
