# Activar «Visitas de la página»

Orden: respaldo → migración → prueba → publicar la app. Si un paso falla, no sigas.

Los comandos de los pasos 1 y 3 en adelante se escriben **dentro del VPS** (por SSH),
salvo donde dice «en tu computadora». Cambia `USUARIO@IP_DEL_VPS` por tus datos.

## 1. Respaldo (VPS)

```bash
docker exec supabase-db pg_dump -U supabase_admin -d postgres -Fc -f /tmp/antes_visitas.dump
docker cp supabase-db:/tmp/antes_visitas.dump /root/antes_visitas_$(date +%Y%m%d_%H%M).dump
docker exec supabase-db pg_restore -l /tmp/antes_visitas.dump | head -20
ls -lh /root/antes_visitas_*.dump
```

Debe mostrar una lista de objetos y un archivo con tamaño mayor que cero.

## 2. Subir los dos archivos (en tu computadora, desde la carpeta del proyecto)

```powershell
scp supabase/migrations/20261129000000_web_analytics.sql supabase/verify_web_analytics.sql USUARIO@IP_DEL_VPS:/root/
```

## 3. Aplicar la migración (VPS)

```bash
docker cp /root/20261129000000_web_analytics.sql supabase-db:/tmp/
docker exec supabase-db psql -U supabase_admin -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/20261129000000_web_analytics.sql
```

Debe terminar en `COMMIT`. La migración va en una sola transacción: si hay un error,
no queda nada aplicado.

## 4. Probar (VPS)

```bash
docker cp /root/verify_web_analytics.sql supabase-db:/tmp/
docker exec supabase-db psql -U supabase_admin -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/verify_web_analytics.sql
```

Resultado esperado:

- Permisos: `t`, `f`, `f`.
- Un reporte con `"visits"` de al menos 1.
- Termina en `ROLLBACK` (la visita de prueba no se guarda).

## 5. Publicar la app

Hace falta hacer commit, subir a `master` y que Vercel publique. La migración va
primero: la pestaña la necesita.

## 6. Comprobar en producción

1. Abre la página de pedidos desde un teléfono, entra a un plato y agrégalo.
2. Cambia de aplicación o cierra la pestaña.
3. En el administrador, abre **Visitas de la página** y elige **Hoy**.

## Deshacer

Borra solo lo que creó esta migración (se pierden las visitas registradas):

```bash
docker exec supabase-db psql -U supabase_admin -d postgres -X -v ON_ERROR_STOP=1 -c "BEGIN; DROP FUNCTION fullchinavzla.fn_track_web_analytics(jsonb,jsonb); DROP FUNCTION fullchinavzla.fn_admin_get_web_analytics(date,date); DROP TABLE fullchinavzla.web_analytics_events, fullchinavzla.web_analytics_sessions; COMMIT;"
```

La página de pedidos sigue funcionando sin estas funciones. No restaures el respaldo
completo para deshacer esto: borraría los pedidos hechos después.
