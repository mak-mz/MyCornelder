-- Supabase security advisor fixes.
--
-- 1. public.rls_auto_enable() is Supabase's event-trigger function that turns
--    on row level security for every new table. It is SECURITY DEFINER and,
--    like every function, executable by PUBLIC, which exposes it through
--    /rest/v1/rpc to anon and authenticated. Event triggers fire without an
--    EXECUTE check, so revoking it changes nothing for the trigger itself.
--    Guarded: the function and the API roles exist only on Supabase.
DO $$
BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM authenticated;
    END IF;
  END IF;
END
$$;

-- 2. The append-only guard on gamification_points only compares NEW and OLD,
--    so it needs no schema at all: pin the search path so no caller can
--    shadow the operators it uses.
ALTER FUNCTION "gamification_points_immutable"() SET search_path = pg_catalog;
