-- Adjuntos (fotos, videos y documentos) en las campañas de WhatsApp.
--
-- - Cada mensaje en cola puede llevar un archivo: media_path apunta a un
--   objeto del bucket privado 'fullchina-whatsapp-media'. El texto del
--   mensaje se envía como pie de foto/video.
-- - El bucket es PRIVADO: el panel (owner/manager) sube y el bot lo descarga
--   con service_role. Nada queda expuesto con un enlace público.
-- - claim_next_whatsapp_message() devuelve to_jsonb(m.*), así que las nuevas
--   columnas llegan al bot sin cambiar la función.
--
-- NO ejecutar en el VPS sin autorización explícita y backup previo.
BEGIN;

ALTER TABLE fullchinavzla.whatsapp_messages
  ADD COLUMN IF NOT EXISTS media_path TEXT,
  ADD COLUMN IF NOT EXISTS media_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS media_file_name TEXT;

ALTER TABLE fullchinavzla.whatsapp_messages
  DROP CONSTRAINT IF EXISTS whatsapp_messages_media_consistency_check;
ALTER TABLE fullchinavzla.whatsapp_messages
  ADD CONSTRAINT whatsapp_messages_media_consistency_check
  CHECK (media_path IS NULL OR (media_mime_type IS NOT NULL AND media_path ~ '^campaigns/[0-9a-f-]{36}/[^/]+$'));

COMMENT ON COLUMN fullchinavzla.whatsapp_messages.media_path IS
  'Ruta del adjunto en el bucket privado fullchina-whatsapp-media (NULL = solo texto).';

-- Por si los permisos de la tabla llegan a ser por columna (como los del bot).
GRANT INSERT (media_path, media_mime_type, media_file_name) ON fullchinavzla.whatsapp_messages TO authenticated;
GRANT SELECT (media_path, media_mime_type, media_file_name) ON fullchinavzla.whatsapp_messages TO authenticated, service_role;

-- 16 MiB: el límite práctico de WhatsApp para fotos y videos.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'fullchina-whatsapp-media',
  'Full China WhatsApp media',
  FALSE,
  16777216,
  ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/3gpp', 'video/quicktime',
    'application/pdf'
  ]::TEXT[]
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS fullchina_whatsapp_media_read ON storage.objects;
CREATE POLICY fullchina_whatsapp_media_read
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'fullchina-whatsapp-media'
    AND fullchinavzla.get_current_user_role() IN ('owner', 'manager')
  );

DROP POLICY IF EXISTS fullchina_whatsapp_media_upload ON storage.objects;
CREATE POLICY fullchina_whatsapp_media_upload
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'fullchina-whatsapp-media'
    AND name ~ '^campaigns/[0-9a-f-]{36}/[^/]+$'
    AND fullchinavzla.get_current_user_role() IN ('owner', 'manager')
  );

DROP POLICY IF EXISTS fullchina_whatsapp_media_delete ON storage.objects;
CREATE POLICY fullchina_whatsapp_media_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'fullchina-whatsapp-media'
    AND fullchinavzla.get_current_user_role() IN ('owner', 'manager')
  );

NOTIFY pgrst, 'reload schema';
COMMIT;
