-- Prueba de la analítica de /pedir después de aplicar 20261129000000_web_analytics.
-- Termina en ROLLBACK: no deja datos.
--
--   docker cp /root/verify_web_analytics.sql supabase-db:/tmp/
--   docker exec supabase-db psql -U supabase_admin -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/verify_web_analytics.sql
\set ON_ERROR_STOP on
BEGIN;

-- 1. La página (anon) puede registrar, pero no leer.
SELECT
  has_function_privilege('anon', 'fullchinavzla.fn_track_web_analytics(jsonb,jsonb)', 'EXECUTE') AS anon_registra_debe_ser_t,
  has_function_privilege('anon', 'fullchinavzla.fn_admin_get_web_analytics(date,date)', 'EXECUTE') AS anon_lee_reporte_debe_ser_f,
  has_table_privilege('anon', 'fullchinavzla.web_analytics_sessions', 'SELECT') AS anon_lee_tabla_debe_ser_f;

-- 2. Registrar una visita de prueba como la página.
SET LOCAL ROLE anon;
SELECT fullchinavzla.fn_track_web_analytics(
  '{"id":"00000000-0000-4000-8000-000000000001","visitorId":"00000000-0000-4000-8000-000000000002","device":"Teléfono","os":"Android","browser":"Chrome","source":"Directo","activeSeconds":42}'::jsonb,
  '[{"event":"product_view","detail":"Prueba"},{"event":"add_to_cart","detail":"Prueba"},{"event":"step","detail":"details"}]'::jsonb
);
RESET ROLE;

-- 3. Leer el reporte como el dueño.
SELECT set_config('request.jwt.claim.sub', id::text, true) IS NOT NULL AS dueno_encontrado,
       set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true) IS NOT NULL AS sesion_simulada
FROM fullchinavzla.profiles WHERE role = 'owner' LIMIT 1;
SET LOCAL ROLE authenticated;
SELECT jsonb_pretty(fullchinavzla.fn_admin_get_web_analytics(
  (now() AT TIME ZONE 'America/Caracas')::date,
  (now() AT TIME ZONE 'America/Caracas')::date
));

ROLLBACK;
