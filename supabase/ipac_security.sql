-- =========================================================================
-- IPAC SECURITY RULES (run once in the Supabase SQL editor)
-- Replaces the old "anyone can read and write" policies.
-- Rule of thumb: the public may read club notices and routes only.
-- Everything about people (profiles, attendance, chats) needs a signed-in
-- coach. Phones without a Supabase sign-in keep working from their own
-- storage and the club server; they just cannot read other people's data.
-- =========================================================================

-- Helper: is the signed-in Supabase user an IPAC coach?
CREATE OR REPLACE FUNCTION public.ipac_is_coach() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.ipac_profiles p WHERE p.id = auth.uid() AND p.role = 'coach');
$$;
REVOKE ALL ON FUNCTION public.ipac_is_coach() FROM public;
GRANT EXECUTE ON FUNCTION public.ipac_is_coach() TO authenticated;

-- Drop every old open policy
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname, tablename FROM pg_policies
           WHERE schemaname = 'public' AND tablename LIKE 'ipac\_%' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

ALTER TABLE public.ipac_profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ipac_sessions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ipac_attendance    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ipac_routes        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ipac_alarms        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ipac_notices       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ipac_coach_chats   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ipac_club_settings ENABLE ROW LEVEL SECURITY;

-- Public: club notices, routes, training times and settings (settings never hold the AI key)
CREATE POLICY "ipac public read notices"  ON public.ipac_notices       FOR SELECT USING (true);
CREATE POLICY "ipac public read routes"   ON public.ipac_routes        FOR SELECT USING (true);
CREATE POLICY "ipac public read alarms"   ON public.ipac_alarms        FOR SELECT USING (true);
CREATE POLICY "ipac public read settings" ON public.ipac_club_settings FOR SELECT USING (true);

-- A signed-in person can see and edit only their own profile; coaches see all
CREATE POLICY "ipac own profile read"   ON public.ipac_profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.ipac_is_coach());
CREATE POLICY "ipac own profile update" ON public.ipac_profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR public.ipac_is_coach())
  WITH CHECK ((id = auth.uid() AND role <> 'coach') OR public.ipac_is_coach()); -- nobody makes themselves a coach
CREATE POLICY "ipac coach profile insert" ON public.ipac_profiles FOR INSERT TO authenticated WITH CHECK (public.ipac_is_coach());
CREATE POLICY "ipac coach profile delete" ON public.ipac_profiles FOR DELETE TO authenticated USING (public.ipac_is_coach());

-- Own chats only
CREATE POLICY "ipac own chats read"   ON public.ipac_coach_chats FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
CREATE POLICY "ipac own chats insert" ON public.ipac_coach_chats FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid()::text);
CREATE POLICY "ipac own chats delete" ON public.ipac_coach_chats FOR DELETE TO authenticated USING (user_id = auth.uid()::text OR public.ipac_is_coach());

-- Coaches run everything else
CREATE POLICY "ipac coach sessions"   ON public.ipac_sessions      FOR ALL TO authenticated USING (public.ipac_is_coach()) WITH CHECK (public.ipac_is_coach());
CREATE POLICY "ipac coach attendance" ON public.ipac_attendance    FOR ALL TO authenticated USING (public.ipac_is_coach()) WITH CHECK (public.ipac_is_coach());
CREATE POLICY "ipac coach routes"     ON public.ipac_routes        FOR ALL TO authenticated USING (public.ipac_is_coach()) WITH CHECK (public.ipac_is_coach());
CREATE POLICY "ipac coach alarms"     ON public.ipac_alarms        FOR ALL TO authenticated USING (public.ipac_is_coach()) WITH CHECK (public.ipac_is_coach());
CREATE POLICY "ipac coach notices"    ON public.ipac_notices       FOR ALL TO authenticated USING (public.ipac_is_coach()) WITH CHECK (public.ipac_is_coach());
CREATE POLICY "ipac coach settings"   ON public.ipac_club_settings FOR ALL TO authenticated USING (public.ipac_is_coach()) WITH CHECK (public.ipac_is_coach());

-- Remove any AI key that an older version stored in settings
UPDATE public.ipac_club_settings
SET value = jsonb_set(value::jsonb, '{apiKey}', '""')::text
WHERE key = 'club_ai_config' AND value::jsonb ? 'apiKey';

-- POPIA: a coach can erase one athlete everywhere in one call
CREATE OR REPLACE FUNCTION public.ipac_erase_athlete(target uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.ipac_is_coach() THEN RAISE EXCEPTION 'Only a coach can erase an athlete'; END IF;
  DELETE FROM public.ipac_coach_chats WHERE user_id = target::text;
  DELETE FROM public.ipac_attendance  WHERE runner_id = target::text;
  DELETE FROM public.ipac_profiles    WHERE id = target;
END $$;
REVOKE ALL ON FUNCTION public.ipac_erase_athlete(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.ipac_erase_athlete(uuid) TO authenticated;

-- Change log: who changed what, when (coach actions)
CREATE TABLE IF NOT EXISTS public.ipac_audit_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor uuid DEFAULT auth.uid(),
  table_name text NOT NULL,
  action text NOT NULL,
  row_id text,
  changes jsonb
);
ALTER TABLE public.ipac_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ipac coach read audit" ON public.ipac_audit_log FOR SELECT TO authenticated USING (public.ipac_is_coach());

CREATE OR REPLACE FUNCTION public.ipac_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.ipac_audit_log(table_name, action, row_id, changes)
  VALUES (TG_TABLE_NAME, TG_OP, COALESCE((to_jsonb(NEW)->>'id'), (to_jsonb(OLD)->>'id')),
          CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END);
  RETURN COALESCE(NEW, OLD);
END $$;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['ipac_profiles','ipac_sessions','ipac_attendance','ipac_routes','ipac_alarms','ipac_notices','ipac_club_settings'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS ipac_audit_trg ON public.%I', t);
    EXECUTE format('CREATE TRIGGER ipac_audit_trg AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.ipac_audit()', t);
  END LOOP;
END $$;

-- Club backups from the coach's phone (full export), coaches only. Keeps the last 60.
CREATE TABLE IF NOT EXISTS public.ipac_backups (
  id bigserial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  data jsonb NOT NULL
);
ALTER TABLE public.ipac_backups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ipac coach backups" ON public.ipac_backups FOR ALL TO authenticated USING (public.ipac_is_coach()) WITH CHECK (public.ipac_is_coach());
CREATE OR REPLACE FUNCTION public.ipac_trim_backups() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.ipac_backups WHERE id NOT IN (SELECT id FROM public.ipac_backups ORDER BY id DESC LIMIT 60);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS ipac_trim_backups_trg ON public.ipac_backups;
CREATE TRIGGER ipac_trim_backups_trg AFTER INSERT ON public.ipac_backups FOR EACH STATEMENT EXECUTE FUNCTION public.ipac_trim_backups();
