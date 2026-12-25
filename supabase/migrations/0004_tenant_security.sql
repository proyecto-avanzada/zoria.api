-- Grupos sin credenciales. La asignación de logins pertenece al despliegue.
-- Un conflicto de nombres aborta antes de conceder acceso a un rol desconocido.
CREATE ROLE zoria_api NOLOGIN NOINHERIT;
CREATE ROLE zoria_contact NOLOGIN NOINHERIT;
CREATE ROLE zoria_platform NOLOGIN NOINHERIT;
CREATE ROLE zoria_maintenance NOLOGIN NOINHERIT;

-- Solo afecta a tablas de esta aplicación. Retira las políticas de 0001 y
-- las concesiones automáticas de las API de Supabase si existen esos roles.
DO $$
DECLARE
  tbl text;
  grantee_name text;
  targets text := 'PUBLIC';
BEGIN
  FOR grantee_name IN SELECT rolname FROM pg_roles
    WHERE rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    targets := targets || ', ' || quote_ident(grantee_name);
  END LOOP;
  FOREACH tbl IN ARRAY ARRAY[
    'tenants','users','email_verifications','allowed_domains','onboarding_sessions',
    'knowledge_sources','document_chunks','chat_sessions','chat_turns',
    'idempotency_keys','audit_logs','tenant_interactions','interaction_catalog'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'pol_' || tbl || '_all', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM %s', tbl, targets);
  END LOOP;
  EXECUTE format('REVOKE ALL ON SCHEMA zoria_private FROM %s', targets);
  EXECUTE format('REVOKE ALL ON zoria_private.contact_requests FROM %s', targets);
  IF to_regnamespace('zoria_legacy') IS NOT NULL THEN
    EXECUTE format('REVOKE ALL ON SCHEMA zoria_legacy FROM %s', targets);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA zoria_legacy FROM %s', targets);
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO zoria_api, zoria_platform;
GRANT USAGE ON SCHEMA zoria_private TO zoria_api, zoria_platform, zoria_contact, zoria_maintenance;

CREATE FUNCTION zoria_private.current_tenant_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog
AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;
REVOKE EXECUTE ON FUNCTION zoria_private.current_tenant_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION zoria_private.current_tenant_id() TO zoria_api;

-- El administrador empresarial no puede leer claves ni asignarse privilegios.
GRANT SELECT (id, name, slug, tax_id, country, sector, phone, website, ai_key_mode,
              is_public_active, is_suspended, created_at, updated_at)
  ON public.tenants TO zoria_api;
-- TypeORM incluye updated_at en UPDATE. El trigger de 0003 impone la hora de la base.
GRANT UPDATE (phone, website, sector, country, updated_at) ON public.tenants TO zoria_api;
CREATE POLICY tenant_self ON public.tenants TO zoria_api
  USING (id = (SELECT zoria_private.current_tenant_id()))
  WITH CHECK (id = (SELECT zoria_private.current_tenant_id()));

GRANT SELECT (id, tenant_id, full_name, email, role, token_version, email_verified,
              is_active, created_at, updated_at) ON public.users TO zoria_api;
CREATE POLICY own_admin ON public.users FOR SELECT TO zoria_api
  USING (tenant_id = (SELECT zoria_private.current_tenant_id()) AND role = 'company_admin');

-- Sin ámbito empresarial verificable, idempotency_keys y email_verifications
-- quedan cerradas para zoria_api. Las operaciones privadas requieren su propio rol.
GRANT SELECT ON public.interaction_catalog TO zoria_api;
CREATE POLICY catalog_read ON public.interaction_catalog FOR SELECT TO zoria_api USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.allowed_domains, public.onboarding_sessions,
  public.knowledge_sources, public.tenant_interactions TO zoria_api;
GRANT SELECT ON public.document_chunks TO zoria_api;
GRANT SELECT, INSERT ON public.chat_sessions, public.chat_turns TO zoria_api;
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'allowed_domains','onboarding_sessions','tenant_interactions','chat_sessions'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY tenant_scope ON public.%I TO zoria_api
       USING (tenant_id = (SELECT zoria_private.current_tenant_id()))
       WITH CHECK (tenant_id = (SELECT zoria_private.current_tenant_id()))', tbl
    );
  END LOOP;
END $$;

-- RN-03. La edición devuelve la fuente a revisión. Solo el futuro proceso de
-- validación podrá aprobarla e indexar fragmentos con permisos independientes.
CREATE POLICY tenant_scope ON public.knowledge_sources TO zoria_api
  USING (tenant_id = (SELECT zoria_private.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT zoria_private.current_tenant_id()) AND status = 'pending');

-- Las fechas que controlan la retención proceden de los DEFAULT del servidor.
CREATE POLICY session_dates ON public.chat_sessions AS RESTRICTIVE FOR INSERT TO zoria_api
  WITH CHECK (created_at = now() AND updated_at = now());
CREATE POLICY turn_dates ON public.chat_turns AS RESTRICTIVE FOR INSERT TO zoria_api
  WITH CHECK (created_at = now());

-- Las filas hijas requieren un padre visible en la misma empresa.
CREATE POLICY source_scope ON public.document_chunks FOR SELECT TO zoria_api USING (
  EXISTS (SELECT 1 FROM public.knowledge_sources s
          WHERE s.id = document_chunks.source_id
            AND s.tenant_id = (SELECT zoria_private.current_tenant_id()))
);
CREATE POLICY session_scope ON public.chat_turns TO zoria_api USING (
  EXISTS (SELECT 1 FROM public.chat_sessions s
          WHERE s.id = chat_turns.session_id
            AND s.tenant_id = (SELECT zoria_private.current_tenant_id()))
);
GRANT SELECT, INSERT ON public.audit_logs TO zoria_api;
CREATE POLICY audit_scope ON public.audit_logs TO zoria_api
  USING (tenant_id = (SELECT zoria_private.current_tenant_id())::text)
  WITH CHECK (tenant_id = (SELECT zoria_private.current_tenant_id())::text);

-- El formulario solo puede depositar solicitudes sin elegir estado, rol o empresa.
GRANT INSERT (company_name, full_name, email, phone)
  ON zoria_private.contact_requests TO zoria_contact;
CREATE POLICY submit_contact ON zoria_private.contact_requests FOR INSERT TO zoria_contact
  WITH CHECK (status = 'pending' AND tenant_id IS NULL);

-- Operador de plataforma. Nunca otorgar esta membresía al login empresarial.
GRANT SELECT, UPDATE (status, tenant_id) ON zoria_private.contact_requests TO zoria_platform;
CREATE POLICY inbox_read ON zoria_private.contact_requests FOR SELECT TO zoria_platform USING (true);
CREATE POLICY inbox_update ON zoria_private.contact_requests FOR UPDATE TO zoria_platform
  USING (status NOT IN ('converted', 'declined')) WITH CHECK (true);

GRANT INSERT (name, slug, tax_id, country, sector, phone, website), SELECT (id)
  ON public.tenants TO zoria_platform;
CREATE POLICY provision_tenant ON public.tenants FOR INSERT TO zoria_platform
  WITH CHECK (NOT is_public_active AND NOT is_suspended);
CREATE POLICY provision_tenant_id ON public.tenants FOR SELECT TO zoria_platform USING (true);
GRANT INSERT (tenant_id, full_name, email, is_active), SELECT (id, tenant_id, role)
  ON public.users TO zoria_platform;
CREATE POLICY provision_admin ON public.users FOR INSERT TO zoria_platform
  WITH CHECK (role = 'company_admin' AND NOT is_active AND NOT email_verified AND password IS NULL);
CREATE POLICY provision_check ON public.users FOR SELECT TO zoria_platform
  USING (role = 'company_admin');
GRANT INSERT ON public.audit_logs TO zoria_platform;
CREATE POLICY platform_audit ON public.audit_logs FOR INSERT TO zoria_platform WITH CHECK (true);
