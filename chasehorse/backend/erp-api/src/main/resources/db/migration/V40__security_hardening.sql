-- Security advisor: fix the only function without a fixed search_path.
ALTER FUNCTION public.random_uuid() SET search_path = pg_catalog, public;
