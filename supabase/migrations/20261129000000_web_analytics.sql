-- Analítica de la página pública de pedidos (/pedir).
--
-- Guarda visitas anónimas y los pasos que recorre cada una. No se guardan
-- nombre, teléfono, cédula, dirección ni IP.
-- La página escribe solo mediante fn_track_web_analytics; el personal lee solo
-- mediante fn_admin_get_web_analytics (dueño y encargado).
--
-- Migración local: aplicar en el VPS solo con autorización explícita y backup.
BEGIN;

CREATE TABLE IF NOT EXISTS fullchinavzla.web_analytics_sessions (
  id UUID PRIMARY KEY,
  visitor_id UUID NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_returning BOOLEAN NOT NULL DEFAULT FALSE,
  device_type TEXT,
  os TEXT,
  browser TEXT,
  screen_size TEXT,
  language TEXT,
  connection TEXT,
  source TEXT,
  campaign TEXT,
  installed_app BOOLEAN NOT NULL DEFAULT FALSE,
  active_seconds INTEGER NOT NULL DEFAULT 0,
  max_stage SMALLINT NOT NULL DEFAULT 0,
  event_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS fullchinavzla.web_analytics_events (
  id BIGSERIAL PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES fullchinavzla.web_analytics_sessions(id) ON DELETE CASCADE,
  event TEXT NOT NULL CHECK (event IN (
    'tab', 'product_view', 'add_to_cart', 'step', 'order_sent', 'error', 'search_empty', 'store_closed'
  )),
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS web_analytics_sessions_started_idx ON fullchinavzla.web_analytics_sessions (started_at);
CREATE INDEX IF NOT EXISTS web_analytics_events_session_idx ON fullchinavzla.web_analytics_events (session_id);

-- Sin políticas: nadie accede a las tablas directamente.
ALTER TABLE fullchinavzla.web_analytics_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE fullchinavzla.web_analytics_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fullchinavzla.web_analytics_sessions, fullchinavzla.web_analytics_events FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION fullchinavzla.fn_track_web_analytics(p_session JSONB, p_events JSONB DEFAULT '[]'::jsonb)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = fullchinavzla, pg_temp AS $$
DECLARE
  v_id UUID := (p_session->>'id')::UUID;
  v_count INTEGER;
  v_item JSONB;
  v_event TEXT;
  v_detail TEXT;
  v_stage SMALLINT;
BEGIN
  IF v_id IS NULL OR jsonb_typeof(p_events) <> 'array' OR jsonb_array_length(p_events) > 40 THEN RETURN; END IF;

  IF NOT EXISTS (SELECT 1 FROM web_analytics_sessions WHERE id = v_id) THEN
    -- Freno contra abuso: tope global de visitas nuevas por minuto.
    IF (SELECT count(*) FROM web_analytics_sessions WHERE started_at > now() - interval '1 minute') >= 300 THEN RETURN; END IF;
    INSERT INTO web_analytics_sessions (
      id, visitor_id, is_returning, device_type, os, browser, screen_size, language, connection, source, campaign, installed_app
    ) VALUES (
      v_id,
      (p_session->>'visitorId')::UUID,
      COALESCE((p_session->>'returning')::BOOLEAN, FALSE),
      left(p_session->>'device', 20), left(p_session->>'os', 30), left(p_session->>'browser', 30),
      left(p_session->>'screen', 20), left(p_session->>'language', 20), left(p_session->>'connection', 20),
      left(p_session->>'source', 80), left(p_session->>'campaign', 80),
      COALESCE((p_session->>'installed')::BOOLEAN, FALSE)
    ) ON CONFLICT (id) DO NOTHING;
  END IF;

  SELECT event_count INTO v_count FROM web_analytics_sessions WHERE id = v_id FOR UPDATE;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_events) LOOP
    EXIT WHEN v_count >= 400;
    v_event := v_item->>'event';
    v_detail := left(v_item->>'detail', 160);
    CONTINUE WHEN v_event IS NULL OR v_event NOT IN (
      'tab', 'product_view', 'add_to_cart', 'step', 'order_sent', 'error', 'search_empty', 'store_closed'
    );
    INSERT INTO web_analytics_events (session_id, event, detail) VALUES (v_id, v_event, v_detail);
    v_count := v_count + 1;
    v_stage := CASE
      WHEN v_event = 'order_sent' THEN 7
      WHEN v_event = 'step' THEN CASE v_detail
        WHEN 'cart' THEN 3 WHEN 'delivery' THEN 4 WHEN 'pickup' THEN 4 WHEN 'address' THEN 4
        WHEN 'details' THEN 5 WHEN 'confirm' THEN 6 WHEN 'sent' THEN 7 ELSE 0 END
      WHEN v_event = 'add_to_cart' THEN 2
      WHEN v_event = 'product_view' THEN 1
      ELSE 0 END;
    UPDATE web_analytics_sessions SET max_stage = GREATEST(max_stage, v_stage) WHERE id = v_id;
  END LOOP;

  UPDATE web_analytics_sessions SET
    last_seen_at = now(),
    event_count = v_count,
    active_seconds = GREATEST(active_seconds, LEAST(GREATEST(COALESCE((p_session->>'activeSeconds')::INTEGER, 0), 0), 14400))
  WHERE id = v_id;
END;
$$;

CREATE OR REPLACE FUNCTION fullchinavzla.fn_admin_get_web_analytics(p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = fullchinavzla, pg_temp AS $$
DECLARE
  v_start TIMESTAMPTZ := p_from::timestamp AT TIME ZONE 'America/Caracas';
  v_end TIMESTAMPTZ := (p_to + 1)::timestamp AT TIME ZONE 'America/Caracas';
  v_result JSONB;
BEGIN
  IF COALESCE(get_current_user_role()::text, '') NOT IN ('owner', 'manager') THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  WITH s AS (
    SELECT *, started_at AT TIME ZONE 'America/Caracas' AS local_at
    FROM web_analytics_sessions WHERE started_at >= v_start AND started_at < v_end
  ),
  e AS (SELECT ev.* FROM web_analytics_events ev JOIN s ON s.id = ev.session_id),
  o AS (SELECT * FROM web_order_requests WHERE created_at >= v_start AND created_at < v_end)
  SELECT jsonb_build_object(
    'trackingSince', (SELECT min(started_at) FROM web_analytics_sessions),
    'totals', (SELECT jsonb_build_object(
      'visits', count(*),
      'visitors', count(DISTINCT visitor_id),
      'returningVisitors', count(DISTINCT visitor_id) FILTER (WHERE is_returning),
      'orderingVisits', count(*) FILTER (WHERE max_stage = 7),
      'bounces', count(*) FILTER (WHERE max_stage = 0 AND active_seconds < 10),
      'avgSeconds', COALESCE(round(avg(active_seconds)), 0),
      'installedVisits', count(*) FILTER (WHERE installed_app)
    ) FROM s),
    'orders', (SELECT jsonb_build_object(
      'total', count(*),
      'confirmed', count(*) FILTER (WHERE status = 'confirmed'),
      'pending', count(*) FILTER (WHERE status = 'pending_confirmation'),
      'rejected', count(*) FILTER (WHERE status = 'rejected'),
      'expired', count(*) FILTER (WHERE status = 'expired'),
      'delivery', count(*) FILTER (WHERE order_type = 'delivery'),
      'takeaway', count(*) FILTER (WHERE order_type = 'takeaway'),
      'confirmedAmount', COALESCE(sum(subtotal) FILTER (WHERE status = 'confirmed'), 0)
    ) FROM o),
    'stages', (SELECT COALESCE(jsonb_agg(jsonb_build_object('stage', max_stage, 'visits', n) ORDER BY max_stage), '[]'::jsonb)
      FROM (SELECT max_stage, count(*) n FROM s GROUP BY max_stage) x),
    'daily', (SELECT COALESCE(jsonb_agg(jsonb_build_object('date', d, 'visits', v, 'orders', r) ORDER BY d), '[]'::jsonb)
      FROM (
        SELECT d::date AS d,
          (SELECT count(*) FROM s WHERE s.local_at::date = d::date) AS v,
          (SELECT count(*) FROM o WHERE (o.created_at AT TIME ZONE 'America/Caracas')::date = d::date) AS r
        FROM generate_series(p_from, p_to, interval '1 day') d
      ) x),
    'hours', (SELECT COALESCE(jsonb_agg(jsonb_build_object('label', k, 'count', n) ORDER BY k), '[]'::jsonb)
      FROM (SELECT extract(hour FROM local_at)::int k, count(*) n FROM s GROUP BY 1) x),
    'weekdays', (SELECT COALESCE(jsonb_agg(jsonb_build_object('label', k, 'count', n) ORDER BY k), '[]'::jsonb)
      FROM (SELECT extract(isodow FROM local_at)::int k, count(*) n FROM s GROUP BY 1) x),
    'breakdowns', (SELECT COALESCE(jsonb_object_agg(kind, items), '{}'::jsonb) FROM (
      SELECT kind, jsonb_agg(jsonb_build_object('label', label, 'count', n, 'orders', r) ORDER BY n DESC) AS items
      FROM (
        SELECT kind, COALESCE(NULLIF(label, ''), 'Sin dato') AS label, count(*) n, count(*) FILTER (WHERE max_stage = 7) r,
          row_number() OVER (PARTITION BY kind ORDER BY count(*) DESC) AS pos
        FROM s CROSS JOIN LATERAL (VALUES
          ('device', device_type), ('os', os), ('browser', browser), ('screen', screen_size),
          ('language', language), ('connection', connection), ('source', source), ('campaign', campaign)
        ) AS b(kind, label)
        WHERE NOT (kind = 'campaign' AND label IS NULL)
        GROUP BY kind, COALESCE(NULLIF(label, ''), 'Sin dato')
      ) ranked WHERE pos <= 10 GROUP BY kind
    ) grouped),
    'events', (SELECT COALESCE(jsonb_object_agg(event, items), '{}'::jsonb) FROM (
      SELECT event, jsonb_agg(jsonb_build_object('label', label, 'count', n, 'visits', v) ORDER BY n DESC) AS items
      FROM (
        SELECT event, COALESCE(detail, '') AS label, count(*) n, count(DISTINCT session_id) v,
          row_number() OVER (PARTITION BY event ORDER BY count(*) DESC) AS pos
        FROM e GROUP BY event, COALESCE(detail, '')
      ) ranked WHERE pos <= 15 GROUP BY event
    ) grouped),
    'recent', (SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x."startedAt" DESC), '[]'::jsonb) FROM (
      SELECT id, started_at AS "startedAt", device_type AS device, os, browser, source,
        is_returning AS returning, active_seconds AS seconds, max_stage AS stage,
        (SELECT ev.detail FROM web_analytics_events ev WHERE ev.session_id = s.id AND ev.event = 'error'
          ORDER BY ev.id DESC LIMIT 1) AS "lastError"
      FROM s ORDER BY started_at DESC LIMIT 100
    ) x)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION fullchinavzla.fn_track_web_analytics(JSONB, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION fullchinavzla.fn_admin_get_web_analytics(DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fullchinavzla.fn_track_web_analytics(JSONB, JSONB) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION fullchinavzla.fn_admin_get_web_analytics(DATE, DATE) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
