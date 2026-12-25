-- Ejecutar en una transacción. TypeORM y Supabase comparten este cambio.
-- Si hay datos históricos, aislarlos del modelo operativo sin perderlos.
LOCK TABLE public.tenants, public.users, public.plans, public.payment_transactions,
  public.tenant_interactions IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.plans)
     OR EXISTS (SELECT 1 FROM public.payment_transactions)
     OR EXISTS (SELECT 1 FROM public.tenants) THEN
    CREATE SCHEMA zoria_legacy;
    REVOKE ALL ON SCHEMA zoria_legacy FROM PUBLIC;
    CREATE TABLE zoria_legacy.plans AS TABLE public.plans;
    CREATE TABLE zoria_legacy.payment_transactions AS TABLE public.payment_transactions;
    CREATE TABLE zoria_legacy.tenant_plans AS
      SELECT id, subscription_status, trial_ends_at, grace_delete_at FROM public.tenants;
    CREATE TABLE zoria_legacy.interaction_plans AS
      SELECT id, plan_id FROM public.tenant_interactions;
    REVOKE ALL ON ALL TABLES IN SCHEMA zoria_legacy FROM PUBLIC;
  END IF;
END $$;

ALTER TABLE public.tenant_interactions DROP COLUMN plan_id;
ALTER TABLE public.tenants
  DROP COLUMN subscription_status,
  DROP COLUMN trial_ends_at,
  DROP COLUMN grace_delete_at;
DROP TABLE public.payment_transactions, public.plans;

-- Un rol de plataforma pertenece solo a ZORIA. Un administrador invitado
-- puede carecer de contraseña únicamente mientras no tenga acceso.
ALTER TABLE public.users
  ALTER COLUMN tenant_id DROP NOT NULL,
  ALTER COLUMN password DROP NOT NULL,
  ADD CONSTRAINT users_role_scope CHECK (
    (role = 'super_admin' AND tenant_id IS NULL) OR
    (role = 'company_admin' AND tenant_id IS NOT NULL)
  ),
  ADD CONSTRAINT users_invitation_password CHECK (
    password IS NOT NULL OR
    (role = 'company_admin' AND NOT is_active AND NOT email_verified)
  );
CREATE UNIQUE INDEX users_one_company_admin
  ON public.users (tenant_id) WHERE role = 'company_admin';

-- La bandeja es de plataforma. Ninguna solicitud se expone en la API
-- pública de Supabase. La autorización del personal corresponde al backend.
CREATE SCHEMA zoria_private;
REVOKE ALL ON SCHEMA zoria_private FROM PUBLIC;
CREATE TABLE zoria_private.contact_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name VARCHAR(200) NOT NULL CHECK (btrim(company_name) <> ''),
  full_name VARCHAR(200) NOT NULL CHECK (btrim(full_name) <> ''),
  email VARCHAR(200) NOT NULL CHECK (btrim(email) <> ''),
  phone VARCHAR(50),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','contacted','meeting_held','accepted','declined','converted')),
  tenant_id UUID UNIQUE REFERENCES public.tenants(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((status = 'converted') = (tenant_id IS NOT NULL))
);
ALTER TABLE zoria_private.contact_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON zoria_private.contact_requests FROM PUBLIC;
CREATE INDEX contact_requests_inbox
  ON zoria_private.contact_requests (status, created_at DESC);

CREATE FUNCTION zoria_private.check_contact_request()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending' THEN
      RAISE EXCEPTION 'A new contact request must be pending' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status <> OLD.status AND NOT (
    (OLD.status = 'pending' AND NEW.status = 'contacted') OR
    (OLD.status = 'contacted' AND NEW.status = 'meeting_held') OR
    (OLD.status = 'meeting_held' AND NEW.status = 'accepted') OR
    (OLD.status = 'accepted' AND NEW.status = 'converted') OR
    (OLD.status IN ('pending','contacted','meeting_held','accepted') AND NEW.status = 'declined')
  ) THEN
    RAISE EXCEPTION 'Invalid contact request transition' USING ERRCODE = '23514';
  END IF;

  IF OLD.status = 'converted' AND NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    RAISE EXCEPTION 'Cannot reassign a converted request' USING ERRCODE = '23514';
  END IF;

  IF NEW.status = 'converted' AND OLD.status <> 'converted' AND NOT EXISTS (
    SELECT 1 FROM public.users WHERE tenant_id = NEW.tenant_id AND role = 'company_admin'
  ) THEN
    RAISE EXCEPTION 'Conversion requires a company administrator' USING ERRCODE = '23514';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER check_contact_request BEFORE INSERT OR UPDATE
  ON zoria_private.contact_requests
  FOR EACH ROW EXECUTE FUNCTION zoria_private.check_contact_request();
