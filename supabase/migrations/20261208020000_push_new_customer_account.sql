-- Aviso al equipo cuando un cliente crea su cuenta en /pedir.
BEGIN;

ALTER TABLE fullchinavzla.push_notification_outbox
  DROP CONSTRAINT IF EXISTS push_notification_outbox_event_type_check;
ALTER TABLE fullchinavzla.push_notification_outbox
  ADD CONSTRAINT push_notification_outbox_event_type_check
  CHECK (event_type IN ('web_order_new', 'order_created', 'order_paid', 'order_delivered', 'order_fulfillment', 'admin_activity', 'customer_account_new'));

CREATE OR REPLACE FUNCTION fullchinavzla.fn_enqueue_customer_account_push()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = fullchinavzla, pg_temp
AS $$
DECLARE
  v_name TEXT;
BEGIN
  BEGIN
    SELECT left(COALESCE(NULLIF(btrim(customer.full_name), ''), 'Un cliente'), 70)
    INTO v_name
    FROM fullchinavzla.customers AS customer
    WHERE customer.id = NEW.customer_id;

    PERFORM fullchinavzla.fn_enqueue_push_event(
      'customer_account_new', ARRAY['owner', 'manager'],
      jsonb_build_object(
        'title', '¡Nuevo en la familia! 🎉',
        'body', COALESCE(v_name, 'Un cliente') || ' creó su cuenta y ya empieza a sumar visitas.',
        'url', '/fidelizacion',
        'tag', 'customer-account-' || NEW.customer_id::TEXT
      )
    );
  EXCEPTION WHEN OTHERS THEN
    -- Un fallo del aviso nunca debe impedir que el cliente se registre.
    RAISE WARNING 'No se pudo encolar el aviso de cuenta nueva: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION fullchinavzla.fn_enqueue_customer_account_push() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS push_customer_account_created ON fullchinavzla.customer_accounts;
CREATE TRIGGER push_customer_account_created
  AFTER INSERT ON fullchinavzla.customer_accounts
  FOR EACH ROW EXECUTE FUNCTION fullchinavzla.fn_enqueue_customer_account_push();

COMMIT;
