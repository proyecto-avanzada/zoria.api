-- pgvector puede estar en public (instalación nueva) o en extensions (Supabase).
SET LOCAL search_path = pg_catalog, public, extensions, pg_temp;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension
             WHERE extname = 'vector' AND extnamespace = to_regnamespace('extensions')) THEN
    GRANT USAGE ON SCHEMA extensions TO zoria_api;
  END IF;
END $$;

CREATE FUNCTION zoria_private.match_document_chunks(
  p_tenant_id uuid, p_embedding vector, p_limit integer DEFAULT 5
) RETURNS TABLE (chunk_id uuid, source_id uuid, content text, similarity double precision)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path FROM CURRENT AS $$
BEGIN
  IF p_tenant_id IS NULL OR p_tenant_id IS DISTINCT FROM zoria_private.current_tenant_id() THEN
    RAISE EXCEPTION 'Invalid tenant context' USING ERRCODE = '42501';
  END IF;
  IF p_embedding IS NULL OR vector_dims(p_embedding) <> 768 OR vector_norm(p_embedding) = 0
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid embedding or result limit' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    SELECT c.id, c.source_id, c.content, 1 - (c.embedding <=> p_embedding)
    FROM public.document_chunks c
    JOIN public.knowledge_sources s ON s.id = c.source_id
    WHERE s.tenant_id = p_tenant_id AND s.status = 'approved'
      AND c.embedding IS NOT NULL AND vector_norm(c.embedding) > 0
    ORDER BY c.embedding <=> p_embedding
    LIMIT p_limit;
END $$;

CREATE INDEX chat_turns_created_at ON public.chat_turns (created_at);
CREATE INDEX chat_turns_session ON public.chat_turns (session_id);
CREATE INDEX chat_sessions_created_at ON public.chat_sessions (created_at);

-- Solo mantenimiento puede purgar todas las empresas. El propietario debe tener
-- acceso a ambas tablas. El criterio temporal no es configurable por el llamador.
CREATE FUNCTION zoria_private.purge_expired_chats()
RETURNS TABLE (deleted_turns bigint, deleted_sessions bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  cutoff CONSTANT timestamptz := now() - interval '30 days';
  candidate uuid;
BEGIN
  DELETE FROM public.chat_turns WHERE created_at <= cutoff;
  GET DIAGNOSTICS deleted_turns = ROW_COUNT;

  -- Bloquear la sesión y volver a comprobar antes del DELETE evita arrastrar
  -- por CASCADE un turno reciente insertado mientras se buscaban candidatas.
  deleted_sessions := 0;
  FOR candidate IN
    SELECT s.id FROM public.chat_sessions s
    WHERE s.created_at <= cutoff AND s.updated_at <= cutoff
      AND NOT EXISTS (SELECT 1 FROM public.chat_turns t WHERE t.session_id = s.id)
    FOR UPDATE SKIP LOCKED
  LOOP
    DELETE FROM public.chat_sessions s WHERE s.id = candidate
      AND NOT EXISTS (SELECT 1 FROM public.chat_turns t WHERE t.session_id = s.id);
    IF FOUND THEN
      deleted_sessions := deleted_sessions + 1;
    END IF;
  END LOOP;
  RETURN NEXT;
END $$;

-- Retirar también concesiones explícitas de los privilegios predeterminados
-- antes de habilitar cada función para su grupo.
DO $$
DECLARE
  targets text := 'PUBLIC';
  grantee_name text;
BEGIN
  FOR grantee_name IN SELECT rolname FROM pg_roles
    WHERE rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    targets := targets || ', ' || quote_ident(grantee_name);
  END LOOP;
  EXECUTE format('REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA zoria_private FROM %s', targets);
END $$;
GRANT EXECUTE ON FUNCTION zoria_private.match_document_chunks(uuid, vector, integer) TO zoria_api;
GRANT EXECUTE ON FUNCTION zoria_private.purge_expired_chats() TO zoria_maintenance;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('zoria-purge-expired-chats', '0 3 * * *',
      'SELECT * FROM zoria_private.purge_expired_chats()');
  ELSE
    RAISE NOTICE 'pg_cron unavailable: schedule zoria_private.purge_expired_chats() separately';
  END IF;
END $$;
