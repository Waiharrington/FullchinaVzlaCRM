-- Ingresos al sistema en el historial general. Migracion local: requiere backup y
-- autorizacion explicita antes de aplicarse al VPS.
--
-- 1. Deja de guardar el ruido tecnico del PIN (pin_credentials y pin_rate_limits).
-- 2. Guarda un registro claro cada vez que alguien entra con su PIN: quien y cuando.
--    No copia el PIN, su hash ni datos del equipo.
-- No cubre el ingreso con correo y clave. No borra registros anteriores.

BEGIN;

SET LOCAL ROLE supabase_admin;

DROP TRIGGER IF EXISTS trg_system_activity ON fullchinavzla.pin_credentials;
DROP TRIGGER IF EXISTS trg_system_activity ON fullchinavzla.pin_rate_limits;

CREATE OR REPLACE FUNCTION fullchinavzla.fn_log_pin_login()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, fullchinavzla, pg_temp
AS $$
DECLARE
  v_name TEXT;
BEGIN
  SELECT NULLIF(full_name, '') INTO v_name
  FROM fullchinavzla.profiles WHERE id = NEW.user_id;
  v_name := COALESCE(v_name, 'Usuario');

  INSERT INTO fullchinavzla.system_activity_logs (
    actor_id, actor_name, module, action, entity_table, entity_id, entity_label
  ) VALUES (
    NEW.user_id, v_name, 'Accesos', 'INSERT', 'pin_login', NEW.user_id::TEXT, v_name
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION fullchinavzla.fn_log_pin_login() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_pin_login_history ON fullchinavzla.pin_credentials;
CREATE TRIGGER trg_pin_login_history
  AFTER UPDATE OF last_used_at ON fullchinavzla.pin_credentials
  FOR EACH ROW
  WHEN (NEW.last_used_at IS DISTINCT FROM OLD.last_used_at)
  EXECUTE FUNCTION fullchinavzla.fn_log_pin_login();

COMMIT;
