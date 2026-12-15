# Estado y continuidad de FullChinaVzla

## Esqueletos y ventanas del administrador (2026-12-15, sin publicar)

- **Revisado** con sesión de prueba y consultas retenidas/vacías (sin tocar datos reales): las 27 pantallas en 768×1024 (esqueletos) y las ventanas de cada una en 768×1024, 1024×768 y 390×844, con medición de contraste de todo el texto, desbordes y textos cortados.
- **Esqueletos de página**: ya eran oscuros y coherentes en todas las pantallas; no se tocaron. Las ventanas siguen el modelo único de papel crema con toldo rojo (decisión previa, intacta).
- **Corregido**: estado vacío (`EmptyState.css`) hereda el color de su superficie (el título salía blanco sobre crema en la ventana «Clientes» del Inicio); texto gris tenue en estados vacíos de Inventario dentro de ventanas (`InventarioV2.css`); esqueleto del Historial de comandas era un bloque negro sobre papel crema, ahora es un fantasma tostado del mismo papel (`Comandas.css`); Nueva compra: el buscador de proveedor cortaba su texto (el botón «Nuevo proveedor» pasa debajo si no cabe) y la fila Tipo/Cantidad/Unidad/Costo da más ancho a Unidad (`ComprasReal.css`).
- **Teléfono (390×844)**: «Nuevo lote» partía «Disponible en Almacén» palabra por palabra; el aviso de stock insuficiente ahora va en su propia línea (`ProduccionReal.css`). En «Nueva compra» el botón «Nuevo proveedor» queda justo debajo del buscador (`ComprasReal.css`). Queda el selector «Unidad» con su placeholder recortado en teléfono.
- **Títulos de promociones cortados en /pedir (escritorio)**: el componente `Fit` (`pedir-v2/ui.tsx`) medía mal porque el `<h3>` se ensanchaba hasta el ancho de su texto dentro de la cuadrícula; ahora los títulos con `.pd-fit` tienen `min-width:0; max-width:100%` (`night.css`) y se encogen hasta caber. Verificado sin desbordes de 390 a 1920 px. En Nueva compra (teléfono) «Unidad» ocupa la fila completa (`ComprasReal.css`).
- **Sin arreglar a propósito**: botones deshabilitados con letra tenue (indican que falta algo) y días futuros del calendario atenuados.
- Pendiente: revisar con datos reales (cuenta del dueño) los esqueletos dentro de ventanas con listas largas.

## /pedir en tablet vertical y horizontal (2026-12-15, sin publicar)

- **Revisado** con capturas reales a 768×1024, 820×1180, 600×960, 1024×768, 1180×820 y 960×600: bienvenida, inicio, menú, detalle del plato, presentaciones, carrito y pasos, revisión, pedido enviado, contacto y registro.
- **Detalle del plato (vertical)**: medía el 100 % de la pantalla dentro de un margen de 16 px y se salía por abajo; ahora es una tarjeta flotante (640 px, esquinas suaves, zona segura) con la X alineada. `src/pedir-v2/vitrina.css`.
- **Presentaciones y «quitar proteína» (vertical)**: pasan de hoja pegada abajo a tarjeta centrada con aire. `vitrina.css`.
- **Horizontal 900–1180**: el título del héroe ya no toca la foto, el precio «Desde USD x» no toca el borde de la tarjeta y la barra de categorías no parte ni pega nombres (se desliza). `vitrina.css`.
- **Contacto (vertical)**: la foto llena todo el ancho (antes tenía un borde duro a la derecha). `src/pedir-v2/street.css`.
- Solo CSS; build, lint y 359 pruebas pasan. Pendiente: perfil con fidelidad ya con sesión iniciada y aviso del food truck, no revisados en tablet por requerir cuenta.

## Aviso de actualización y food truck del inicio (2026-12-08, publicado)
- El aviso «Actualizando la app…» se va solo a los 4 s; recarga forzada a los 8 s y sin bucle (no repite en 5 min).
- Food truck del dashboard (`TruckScene playful`): ya no recorre la calle; cada toque hace un truco (caballito, salto del wok, baile, fuego al wok, vuelo). CSS en `src/pedir-v2/street.css`.

## Emojis con tono de piel (2026-12-08, publicado y aplicado)
- Notificaciones: «¡Pa' la cocina!» usa 👨🏻‍🍳 y «¡Entregada!» usa 🙌🏻 (migración `20261208030000_push_emoji_skin_tone.sql`, aplicada en el VPS).
- Mensaje de promoción por WhatsApp: 👋 pasa a 👋🏻.
- Regla: se pueden usar personas y manos, siempre con tono de piel, nunca amarillas.

## Aviso «¡Cuenta creada!» en el perfil (2026-12-08)

Tras `17767d2` la clienta entra directo al perfil al crear su cuenta, pero el aviso solo se dibujaba en el
formulario y nunca se veía. Ahora sale en el perfil, cuando ya cargó (`src/components/CustomerLoyaltyProfile.tsx`).
Commit `a02a1e4` (firma de Wai), publicado con `vercel --prod`. Lint, build y 358 pruebas pasan.
Lámina 7 del carrusel regrabada con el flujo nuevo (borradores en `carrusel-instagram/out/v4/`).

## Avisos, toasts, actualización sola y registro (2026-12-08, app publicada y base de datos aplicada)

- **Avisos del teléfono** con emojis (elegido por la usuaria): migración `20261208010000_push_titles_personality.sql`
  (solo títulos). Aplicada el 2026-12-08 junto con `20261208020000_push_new_customer_account.sql` (aviso al crear cuenta). Respaldo previo: `/root/backups/pre_push_titles_20261208_160857.dump`; las funciones vivas coinciden con el repo. Acceso: carpeta `Downloads/Inicia Aqui`. Ícono pequeño de Android:
  `public/icons/notification-badge.png` (silueta blanca).
- **Toasts** (`Toast.tsx`): estilo iPhone, desde arriba, con sonido (`lib/toastSound.ts`). Los mensajes que estaban
  metidos en pantallas y ventanas ahora son toasts. Siguen fijos: errores de carga con «Reintentar» y las guías junto a un campo.
- **Actualización sola** (`lib/appUpdate.tsx` + `/version.json`): revisa cada 30 s, avisa «Actualizando la app…»,
  recarga y confirma «¡App actualizada!». Si la persona está escribiendo o con una ventana abierta, espera.
- **Registro de fidelidad:** al crear la cuenta entra directo al perfil; la cédula se elige con V / E / J.
- Build, lint y 358 pruebas pasan. No probado: sonido, animación en un teléfono real, registro contra el servidor
  real y la actualización entre dos versiones publicadas.

## Tipos del correo diario de ventas (2026-12-08)

`src/lib/dailySalesEmail.ts` importa los tipos desde `./data/types.js` para quitar los errores
de TypeScript del despliegue en Vercel.

Fotos del reporte: las guardadas en la base (base64) ahora van adjuntas en el correo (`cid:`) y las
que no cargan muestran el cuadro del plato, no una imagen rota (`src/lib/dailySalesImages.ts`).
Antes se asumía una copia en `/optimized/productos/` que los productos nuevos no tienen.
Publicado en Vercel y GitHub. Comprobado el 2026-12-08 con un correo de prueba del 06-12: todas las fotos salieron bien. Para pruebas: `scripts/enviar_reporte_prueba.ps1 -Correo ... -Fecha aaaa-mm-dd` (rota `CRON_SECRET` y republica; sin subir a GitHub).

## /pedir sin zoom en la foto del plato (2026-12-08)

Se quitó el letrero «Toca para verlo de cerca» de la foto del detalle del plato
(`src/pedir-v2/Photo.tsx` y `vitrina.css`). También se quitó el acercamiento al tocar la foto.
Publicado en producción (Vercel CLI) y en GitHub (`master`).

## Carrusel de Instagram Full China × Somos Dos (2026-12-07)

Tutorial en video de 8 láminas para pedir desde `/pedir`, en `carrusel-instagram/`
(excluida de git; su contexto completo está en `carrusel-instagram/CONTEXTO.md`). Se grabó la
página publicada con un navegador que bloquea toda escritura: el pedido de prueba y la clienta de
demostración solo existieron en ese navegador; no se creó nada en la base. Borradores 1080×1350 en
`carrusel-instagram/out/v2/`. Pendiente: aprobación de la usuaria antes de exportar en 4K.

**2026-12-08, cambios en /pedir publicados en producción** (commits `767063c`, `4f2f57c`, `1f74eb1`):
el envío del pedido es un botón «Enviar pedido» (se quitó el deslizador `SendSlider`); el aviso
«Toca para verlo de cerca» del detalle del plato respeta la zona segura superior; la pantalla final dice
«¡Pedido enviado! Ahora te escribimos por WhatsApp» y que el cliente no tiene que escribir ni enviar nada.
Vercel no desplegó solo esos pushes (su conexión con GitHub respondió «rate limit exceeded»); se publicó con
`vercel deploy --prod` desde la carpeta (deployment `fullchina-vzla-1fr6t1q59`, alias `fullchinavzla.vercel.app`).
`.vercelignore` ahora excluye `carrusel-instagram`. Lint, build y 355 pruebas pasan.

**2026-12-08 (tarde), commit `514e8c9` publicado** (con `vercel deploy --prod` desde una copia limpia de master):
en el teléfono, «Nombre y apellido» del registro borraba cada espacio al escribir, el apellido quedaba vacío y
«Crear cuenta» no hacía nada ni avisaba (un campo oculto obligatorio bloqueaba el envío). Ahora guarda lo escrito
tal cual y, si falta el apellido, avisa «Escribe tu nombre y tu apellido.». El buscador de dirección del delivery
también borraba los espacios; ya no. Se revisaron todos los campos de /pedir (escribir con espacios, borrar,
corregir) en teléfono y computadora. 358 pruebas pasan. Respaldo del carrusel en
`Downloads/Carrusel Full China x Somos Dos - Respaldo y contexto/`.

## Nuevo texto de confirmación por WhatsApp (2026-11-26)

Se aplicó y registró `20261126000000_whatsapp_order_confirmation_copy.sql` en
`fullchinavzla`, después del respaldo
`/root/fullchina-backups/fullchinavzla-pre-whatsapp-confirmation-copy-20261126.dump`
(7.938.669 bytes, solo esquema `fullchinavzla`, 1.723 entradas de `pg_restore --list`;
SHA-256 `6f297b4594c765b9b650eec4eb6d7bbf3def0568e1f827b703807719c3690136`).
Antes se ensayó en una transacción revertida. Solo cambia la redacción del
mensaje para pedidos nuevos; la función del servidor coincide con el repositorio
y el trigger sigue activo. No se crearon pedidos ni mensajes de prueba.

## Endurecimiento del pedido web /pedir (2026-11-22)

Se aplicó y registró `20261122000000_harden_public_web_orders.sql` en
`fullchinavzla`, después del respaldo
`/root/fullchina-backups/fullchinavzla-pre-harden-public-web-orders-20261122.dump`
(7.646.982 bytes, solo esquema `fullchinavzla`, 1.702 entradas de `pg_restore --list`;
SHA-256 `2c5109c5c4e3d0a406f5bb1d0fecf21f51ee54253481e385252524a472ce81c2`).
Antes se ensayó en una transacción revertida.

- Las versiones antiguas de `fn_create_web_order` (8 y 11 argumentos) ya no son
  públicas; solo queda la de 12 (con cédula y tarifa de delivery validada).
- El servidor rechaza pedidos con la tienda cerrada (`fn_public_order_store_is_open`),
  productos ocultos, subtotal menor a USD 1 y abusos: 3 pendientes por cédula
  cada 30 min, 8 por teléfono al día, 40 pedidos globales cada 10 min.
- La tasa BCV del navegador se reemplaza por la última del personal (3 días) si
  se desvía más de 5 %.
- RIF jurídico: `J` + 9 dígitos. Cédulas V/E: 6–8 dígitos.
- Las solicitudes sin confirmar vencen a la medianoche de Caracas
  (`fn_expire_stale_web_order_requests` + trigger que impide confirmarlas).
  Comandas solo lista las pendientes del día.
- El WhatsApp al cliente muestra la hora de retiro elegida («Lo antes posible»
  o una hora del horario) y ya no repite los metadatos en las indicaciones.
- En la página, la tarifa de delivery usa la misma regla que el servidor
  (línea recta × factor); OSRM solo dibuja la ruta.

## Confirmación automática de pedidos públicos por WhatsApp (2026-11-20)

Al enviar un pedido en `/pedir`, la solicitud pública encola una sola
confirmación en `whatsapp_messages`, ligada al pedido para impedir duplicados.
El bot envía al número del cliente la comanda detallada, con su primer nombre,
la modalidad, el detalle y el total; el mensaje cierra con «Nos lo confirmas
por favor». El checkout ya no redirige a WhatsApp. Las confirmaciones web se
permiten también durante el horario nocturno.

Se integró `origin/master` hasta `854be10`, incluida la migración de estado
manual de la tienda `20261120100000_public_order_store_status_override.sql`.
Se aplicaron y registraron las migraciones `20261120100000` y
`20261120120000` en `fullchinavzla`. Antes se creó el respaldo completo
`/root/fullchina-backups/fullchinavzla-pre-public-whatsapp-order-confirmation-20261120.dump`
(30.508.599 bytes, 10.972 objetos restaurables; SHA-256
`f45e86eca384b16e9ffe263f96d5d36e4c4dc2dfbb12a40c8cd03332bf060250`).
Una transacción de verificación comprobó saludo, cierre, formato monetario,
método de pago y normalización del teléfono; se revirtió sin dejar pedido ni
mensaje de prueba.

El bot corre como
`fullchina-whatsapp-bot:20261120-public-order-confirmation`; su healthcheck
responde `connected: true`. El contenedor, la imagen, la configuración y la
fuente anteriores se conservaron para rollback en
`/root/fullchina-backups/fullchina-whatsapp-pre-public-order-confirmation-20261120`.
La carpeta de sesión persistente se mantuvo; solo se apartaron los tres enlaces
de bloqueo de Chromium que pertenecían al contenedor ya detenido.

Build y lint pasan. Las 16 pruebas del bot pasan. En la suite principal, 170 de
171 pruebas pasaron; una prueba de Inicio agotó el timeout de 5 s al correr la
suite, aunque pasó al ejecutarla por separado. El commit `7358e99` quedó en
`master`; Vercel publicó el deployment de producción
`dpl_8G5LwQ3691CHEzyVYDDKW8U77uEY` (`READY`) y el alias `/pedir` respondió HTTP
200 con el bundle actualizado. Las dos migraciones están registradas en el VPS
y el estado del bot confirma `connected` tras reemplazar su imagen, con el
contenedor y la imagen anteriores preservados para rollback.

## Cobro exacto en efectivo (2026-11-17)

El cobro de efectivo convertido de VES a USD podía mostrar “El efectivo
recibido no cubre el total” cuando el monto exacto, redondeado a centavos en
bolívares, producía una diferencia fraccionaria de centavo al dividirlo por la
tasa BCV. Caja y Comandas comparan ahora los importes en centavos, igual que la
precisión `NUMERIC(12,2)` del flujo de pagos. El reporte de la clienta mostró
que el primer ajuste había llegado a Caja, mientras Comandas conservaba la
comparación antigua; ambos flujos quedaron corregidos. Build y prebuild Vercel
pasaron; el último deployment es `dpl_9VBfxv4R42WrR9ZnY5GLoRQCAk14` (`READY`)
y el bundle actualizado de Comandas respondió HTTP 200 en el alias oficial. No
hubo cambios de base de datos.

## Filtro nocturno del bot de WhatsApp (2026-11-16)

Se desplegó la imagen `fullchina-whatsapp-bot:20261116-quiet-hours-v2` en el VPS,
conservando la sesión montada y la configuración previa. Entre las 10:00 p. m.
y las 8:00 a. m. de Caracas el bot cancela campañas pendientes y solo envía
mensajes individuales de postcompra (`post_purchase`) y confirmaciones web
(`web_order_confirmation`). Al reanudar el horario
diurno también cancela campañas antiguas anteriores a las 8:00 a. m., para que
no se envíen después por un reinicio nocturno. Las campañas nuevas entre las
8:00 a. m. y las 10:00 p. m. siguen la cola normal.

Se agregó `/health` en el puerto 3034, que faltaba aunque la imagen previa ya
lo comprobaba. Su healthcheck usa 15 segundos y termina explícitamente al
recibir el estado. Verificado: el bot quedó `healthy`, `/health` responde
`connected: true` y el evento `ready` se registró. Se conservaron
`WHATSAPP_SEND_QUEUE=true`, `WHATSAPP_QUEUE_AUTOMATIONS=true` y
`WHATSAPP_AUTO_REPLY=false`. La cola estaba vacía al activar el filtro y no se
ejecutó ninguna migración de Supabase. Respaldos previos del contenedor, imagen
y código fuente:

- `/root/fullchina-backups/fullchina-whatsapp-pre-quiet-hours-20261116`
- `/root/fullchina-backups/fullchina-whatsapp-pre-health-timeout-20261116`

## Fechas de gastos y compras (2026-11-17)

La base guarda `expense_date` y `purchase_date` como `DATE`; una consulta
read-only confirmó que el gasto de almuerzo y la compra del día 17 mantienen
esa fecha, y los gastos del domingo mantienen el día 15. El desfase estaba en
la interfaz: `new Date('YYYY-MM-DD')` interpreta el valor a medianoche UTC y
en Caracas lo presenta como el día anterior. Se añadió `formatDateOnly()` y se
ajustaron Gastos, Compras y sus resúmenes mensuales para interpretar fechas sin
desplazarlas. Publicado en Vercel `dpl_8kFaP3PXcBo2vTNgbq31Pqrb52B5` (`READY`);
verificación HTTP 200 de los bundles de ambas páginas. No se modificaron datos
ni se aplicó migración de base de datos.

## Panel de conexión y QR de WhatsApp (2026-11-16)

El panel de Marketing por WhatsApp muestra la conexión y se actualiza cada 15
segundos; presenta el QR temporal cuando la cuenta requiere vinculación. Solo
`owner` puede consultar la función `fn_get_whatsapp_bot_status()` y el QR; se
verificó que `cashier` recibe `42501` y que el rol `authenticated` no puede
leer directamente la tabla. Se aplicó la migración
`20261116110000_whatsapp_bot_admin_status.sql` después de validar el backup
completo `/root/fullchina-backups/fullchinavzla-pre-whatsapp-bot-admin-status-20261116_1821.dump`
(37.243.671 bytes, 10.499 entradas; SHA-256
`7cbd1f103d535115ac4d17bde8227fc548624e3baa68ab42a3ea4aa97aa77eaf`).

El bot corre como `fullchina-whatsapp-bot:20261116-admin-status-v1`, está
`healthy`, conserva la sesión en `/opt/fullchina-whatsapp-session` y publica
`connected` en la tabla de estado. El contenedor previo se conserva como
`fullchina-whatsapp-bot-pre-admin-status-20261116`; respaldo de configuración y
receta de rollback en `/root/fullchina-backups/fullchina-whatsapp-pre-admin-status-20261116_1824`.
La PWA se publicó a Vercel en el deployment `dpl_GXQzM3sTQztCzLRS2ZnCkrgv3LSE`
(estado `READY`, alias `https://fullchinavzla.vercel.app`). Se verificaron HTTP
200 para la app y sus bundles WhatsApp, con la función RPC y etiqueta del QR
incluidas. `npm run build` pasó; permanece la advertencia existente de bundle
grande para `xlsx`.

## Proteínas opcionales en el pedido web (2026-11-07)

Se aplicó `20261107000000_allow_removing_included_proteins.sql` al VPS tras validar el respaldo completo `/root/fullchina-backups/fullchinavzla-pre-remove-proteins-20261107.dump` (34.830.717 bytes; SHA-256 `0d58e6c0fd7baeaa615c79a5b4b3426568e179771fbcd7991f9e9fbecdd8b22b`). El grupo **Proteínas incluidas · Full Kilo** quedó con mínimo 0 y máximo 4, y se verificó activo `trg_reconcile_web_order_protein_stock`. En la página pública se muestran todas incluidas por defecto; el cliente puede quitar una sin sustituirla. Al confirmar el pedido web, un ajuste de inventario en la misma transacción compensa la proteína quitada de la receta fija. Pendiente: comprobar un pedido real elegido por la clienta de punta a punta.

Última actualización: 2026-11-20.

## Historial detallado por cuenta y ajuste del correo diario (2026-11-04)

Las ventanas de cuenta en Finanzas ahora incluyen entradas y salidas detalladas del día, con filtros y paginación de 10 o 20 movimientos. El resumen conserva los subtotales por tipo de operación y el saldo inicial/final, facilitando rastrear conceptos como adelantos, comisiones o ajustes. También se integraron desde `master` los cambios `7b93bf8` y `37d2bf9`: el correo diario apila sus secciones para lectura móvil, usa imágenes públicas y ajusta el encabezado/resumen para clientes de correo estrechos. Build y lint pasan; pendiente revisar la ventana con una sesión autenticada.

## Corrección del cobro y aviso de pago (2026-11-03)

La migración `20261102050000_detailed_internal_order_push.sql` tenía un alias SQL incorrecto en el disparador diferido del aviso de cobro: `rows.order_id` no existe en esa consulta. PostgreSQL lanzaba `42P01` al confirmar la transacción y revertía el pago. Se aplicó `20261103010000_fix_paid_order_push_payment_alias.sql` al VPS después de validar el backup `/root/fullchina-backups/fullchinavzla-pre-payment-push-fix-20261103.dump` (6.712.282 bytes, formato custom, 1.659 entradas; SHA-256 `38108ce2eea57fa7bc49045269718fa87bef21315ef00d4846e1e7c61d48f0c8`). Se confirmó el alias corregido, el permiso de ejecución de `service_role` y el trigger `push_order_paid_after_payment` habilitado. El flujo real de pago queda pendiente de confirmación en la operación normal.

## Detalle de notificaciones de comandas internas (2026-11-02)

Se aplicó `20261102050000_detailed_internal_order_push.sql` después de validar `/root/fullchina-backups/fullchinavzla-pre-detailed-internal-order-push-20261102_122301.dump` (33.246.659 bytes; SHA-256 `6d92ff623a6d6a172bd89c03043a6dccd848c6b4246e1bbdf6d08fd653d653f7`; 8.569 entradas de `pg_restore --list`).

El aviso de nueva comanda ahora se genera al terminar la transacción que guarda sus productos, con nombre, cantidades, importes por producto y total USD. El aviso de pago se difiere hasta el commit para incluir método(s) y llegar después del aviso de creación. Se verificaron ambos disparadores diferidos y los estados de fulfillment.

## Filtro de notificaciones operativas (2026-11-02)

Se aplicó `20261102040000_business_push_notifications_only.sql` al VPS después de validar el respaldo completo `/root/fullchina-backups/fullchinavzla-pre-business-push-filter-20261102_121332.dump` (33.248.757 bytes; SHA-256 `e9de613ce4996765509ed2eaa68857b3cb958f0eaa9c76c3fa789cb57debc3f8`; 8.581 entradas de `pg_restore --list`).

Se desactivaron las notificaciones genéricas de auditoría por crear, editar o eliminar registros. Se conservaron las notificaciones específicas de pedidos web y comandas; el cobro ahora detalla los métodos y montos, y los cambios de etapa notifican preparación, pedido listo y entrega. Se verificó que ya no existan los triggers genéricos y que la función de comanda soporte `order_fulfillment`.

## Notificaciones push (2026-11-02)

Se aplicó al VPS `20261102020000_push_notifications.sql` en el esquema
`fullchinavzla`, después de crear y validar el backup completo
`/root/fullchina-backups/fullchinavzla-pre-push-notifications-20261102_054028.dump`
(6.656.937 bytes; `pg_restore --list` verificado). SHA-256:
`70184ea0fc4ce662afad0c3b9c208acc6fad6b9346e1c7fdf1dc6b3522b1d47c`.

El VPS tiene `pg_net` 0.20.3. Se verificaron las tablas, las funciones y sus
permisos: `authenticated` puede registrar/quitar su propia suscripción; solo
`service_role` puede reclamar eventos; `anon` no tiene acceso. Un evento de
prueba fue revertido y se confirmó que no dejó filas ni envió notificaciones.

Antes de completar la activación se creó un segundo backup completo:
`/root/fullchina-backups/fullchinavzla-pre-push-activate-20261102_045111.dump`
(33.229.991 bytes, SHA-256
`f7ec4bb602da32e1c57203813ee84a4313c43703fe3db69d1e458f2aa51f2771`; 8.570
entradas de `pg_restore --list`, validado con la versión del contenedor de BD).
Se completaron los triggers de actividad para las tablas que no tienen el
trigger común de auditoría.

El commit `fe71b48` se publicó en `master` y Vercel terminó el deployment de
producción `READY`. Las variables VAPID quedaron guardadas en Vercel Production;
las claves privadas no están en el repositorio. Se validó la ruta API con
peticiones inválida (400) y UUID inexistente (200, sin reclamar evento). El
dispatcher quedó **activado** (`enabled=true`); un evento técnico sin roles
destinatarios recorrió `pg_net` y la API, y se completó una vez sin enviar aviso.
Hay **0 dispositivos suscritos** al momento de la activación. Cada persona debe
abrir Campana → Notificaciones en este dispositivo → Activar y aceptar el
permiso del navegador para recibir avisos en ese dispositivo.
## Resumen

FullChinaVzla es una PWA React/Vite con Supabase self-hosted. El acuerdo inicial
de USD 450 fue aceptado y el contrato está listo; el alcance completo se
entregará por fases y superará USD 1000.

## Favoritos de clientes autenticados (2026-10-29)

Se aplicó al VPS `20261029000000_customer_favorites.sql` en `fullchinavzla`.
Antes se creó el backup completo `/root/fullchina-backups/fullchinavzla-pre-customer-favorites-20261029-145532Z.dump`
(31.953.217 bytes; formato custom; `pg_restore --list` verificado). SHA-256:
`95c8d7fc1dfaec4bc1f90d0b7f66d46c8698622a24f46a9346c70c02bf6dba20`.

Verificación posterior: tabla `customer_favorites` con RLS habilitado y sin
privilegios directos para `anon` ni `authenticated`; `fn_get_customer_favorites()`
y `fn_sync_customer_favorites(TEXT[])` son `SECURITY DEFINER`, ejecutables solo
por `authenticated`; PostgREST recibió `NOTIFY pgrst, 'reload schema'`. La
interfaz de `/pedir` fusiona favoritos locales y de cuenta, y el perfil muestra
separadamente `Platos favoritos` y `Pedidos recientes`. El frontend está
modificado localmente; no se hizo commit, push ni deploy.

## Migración de celebraciones de fidelidad (2026-10-18)

Se aplicó al VPS `20261018150000_customer_loyalty_stamp_celebration.sql` en
`fullchinavzla`, después de crear el backup completo
`/root/fullchina-backups/fullchina-pre-stamp-celebration-20261018.dump`
(30.686.982 bytes; formato custom, lista de restauración verificada con
`pg_restore --list`). SHA-256 del backup:
`c89af9c7367864004b27119b46ab725b68f6904a84fbe6ff4cefd1b32b53ae36`.

Verificación posterior: columna `customer_loyalty_visits.celebration_seen_at`
presente; `fn_claim_customer_loyalty_celebration()` devuelve `stamp_pending`;
ejecución permitida a `authenticated` y denegada a `anon`; función propiedad
de `supabase_admin` y `SECURITY DEFINER`. La aplicación local muestra el sello
más reciente y luego el premio cuando ambos están pendientes. La migración no
despliega el frontend.

## Corrección de sellos de cuentas nuevas (2026-10-18)

Se confirmó que un cliente activo tenía contador de ciclo positivo sin visitas
pagadas ni recompensas desde la fecha de creación de su cuenta. La función de
registro reiniciaba los contadores generales, pero no `loyalty_cycle_visits`;
por eso podía verse un sello sin visita en el historial ni pedido en Favoritos.

Se aplicó `20261018160000_reset_unbacked_customer_loyalty_cycle.sql` al esquema
`fullchinavzla`, después de crear el backup completo
`/root/fullchina-backups/fullchinavzla-pre-loyalty-cycle-reset-20261018-090346.dump`
(30.689.345 bytes; formato custom y lista verificada con `pg_restore --list`).
SHA-256 del backup: `429c2264f61aeda5c738dcff23e9c04ba01b44c854cfafd837d48235f5490a4b`.

La migración puso en cero el ciclo huérfano existente y añadió un trigger para
que cada cuenta de fidelidad nueva comience en cero. Verificación posterior:
no quedan cuentas activas con sellos de ciclo sin visita/recompensa posterior
al registro; el trigger está habilitado y el perfil afectado quedó en cero.

La infraestructura de demo (datos hardcodeados, modo demo, `DemoDataProvider`)
fue eliminada en la fase de integración. El estado actual por módulo es:

- **Real (persistencia completa contra `fullchinavzla`)**: Caja, Comandas, Equipo,
  Compras, Producción, Recetas, Nómina, Auditoría, Almacén, Fidelización, Gastos,
  Menú semanal, Promociones.
- **Marketing/WhatsApp**: cola real (`whatsapp_messages`) y envío real desde el
  bot (`whatsapp-web.js`), un mensaje cada 8-14 s, con confirmación "Enviar
  ahora" y botón "Detener envío". La migración
  `20261001010000_whatsapp_queue_sender_access.sql` **se aplicó en el VPS el
  2026-10-01** (backup previo `pre_whatsapp_sender_20261001_202527.dump`;
  verificada: grants, policy `whatsapp_messages_update`, índice de cola,
  `anon` sigue sin acceso). El bot quedó desplegado como imagen
  `fullchina-whatsapp-bot:v8` con `WHATSAPP_SEND_QUEUE=true`.
  **Endurecimiento aplicado en el VPS el 2026-10-01 (con autorización)**:
  migración `20261001020000_whatsapp_queue_claims.sql` (reclamo atómico con
  `SKIP LOCKED`, estados `sending`, `batch_id`, RPC solo `service_role`),
  imagen **`fullchina-whatsapp-bot:v10`** (v10 además **deshabilita cualquier
  respuesta a mensajes entrantes**: `WHATSAPP_AUTO_REPLY` apagado por defecto,
  la dueña pidió que el bot solo envíe campañas), token QR rotado a 64
  caracteres (guardado en `/root/.fullchina-qr-token`, permisos 600, no
  copiarlo a docs) y QR publicado **solo en `127.0.0.1:3033` del host**
  (acceso por túnel SSH).
  **El contenedor está DETENIDO a petición de la dueña ("apágalo mientras");
  para reanudar: `docker start fullchina-whatsapp-bot` (cola vacía, no hay
  nada pendiente de enviar).**
  Seguimiento de revisión (2026-10-02): `releaseClaim()` escribe `claimed_at`;
  se comprobó con `SET ROLE service_role + ROLLBACK` que el UPDATE funcionaba
  **solo** por el grant de UPDATE a nivel tabla preexistente (la migración
  `...010000` solo cubría 4 columnas). Se hizo explícito con la migración
  `20261001030000_whatsapp_claimed_at_grant.sql` (aplicada con backup
  `pre_claimed_at_grant_20261002_135214.dump`) y se agregó
  `supabase/verify_whatsapp_sender.sql`: verificación **repetible contra la
  BD real** (grants por columna vía `pg_attribute.attacl`, los 4 UPDATE del
  bot como `service_role` y la RPC de reclamo, todo con ROLLBACK). Ejecutada
  sin errores; conteos idénticos antes/después.
  Backup previo: `pre_queue_claims_20261001_224910.dump` (27 MB, PGDMP).
  Verificado: RPC reclama con `full_name`, cola terminó sin filas atascadas
  en `sending`, QR 404 con token inválido / 200 con token válido / inaccesible
  desde la IP pública.

## Estado verificado

- Producción: `https://fullchina-vzla-crm.vercel.app` en el proyecto Vercel
  `fullchina-vzla-crm`.
- Inicio de sesión por PIN de Dueña verificado directamente en producción el
  2026-08-08. La configuración alojada contiene solo URL, anon key y modo real;
  no contiene contraseñas ni PIN.
- Esquema remoto: `fullchinavzla`.
- Inventario al 2026-08-08 después de caja y PIN seguro: 32 tablas, 40 funciones,
  34 triggers, 11 vistas y 75 políticas RLS.
- Acceso `anon`: sin `USAGE` del esquema y sin privilegios sobre tablas.
- Acceso autenticado: Caja y Comandas usan RPC protegidas por rol.
- Build, lint y 11 pruebas automatizadas pasan. También se probó el flujo real
  de caja y los permisos de los tres roles en navegador.
- PWA generada correctamente con carga diferida por módulo. El archivo inicial
  bajó de aproximadamente 1.37 MB a alrededor de 59 KB; las dependencias
  pesadas se cargan en chunks separados.

## Cambios de la fase 0 aplicados al VPS

Se creó y verificó un backup antes de los cambios. Después se aplicaron:

1. `20260808000000_harden_anon_access.sql`: elimina acceso anónimo.
2. `20260808001000_atomic_order_payments.sql`: pagos simples/combinados,
   referencias obligatorias y cierre exacto de la orden.
3. `20260808002000_order_payment_view.sql`: vista de órdenes con pagos y
   `security_invoker=true`.
4. `20260808003000_atomic_checkout.sql`: crea orden, items y pagos en una sola
   transacción y toma el precio vigente del catálogo.
5. `20260808004000_cash_register_sessions.sql`: apertura, movimientos, arqueo,
   cierre operativo y asociación obligatoria de pagos a un turno.
6. `20260808005000_secure_pin_login.sql`: PIN bcrypt por usuario, límite de
   intentos y cambio de PIN autorizado. La Edge Function `pin-login` canjea un
   PIN válido por un token Supabase de un solo uso; no expone contraseñas.

Los tres roles reales fueron probados también mediante PIN. Tras cinco intentos
fallidos, el mismo cliente queda bloqueado durante quince minutos.

## Corrección del catálogo público aplicada al VPS

El 2026-09-02 se aplicó
`20260902190000_respect_public_catalog_product_images.sql` para que
`fn_get_public_catalog()` devuelva siempre la foto guardada en
`sellable_products.image_url`. La función anterior sustituía las fotos de 39
productos con código `M*` por archivos estáticos antiguos, por lo que Menú y
Pedir mostraban imágenes diferentes.

Antes de la migración se creó y verificó el backup completo
`/root/fullchina-backups/pre_product_image_fix_20260902_185838.dump`
(16.031.415 bytes). Después se verificó el RPC con acceso público: 68 productos,
68 imágenes cargadas y ninguna ruta estática `/productos/M*.jpg`.

No se confirmó una fuga de filas antes del endurecimiento: RLS devolvía cero
filas en las pruebas anónimas. El problema corregido fue el exceso de grants y
la dependencia innecesaria de una sola capa de defensa.

Pruebas SQL locales realizadas:

- pago móvil con referencia;
- pago combinado efectivo + segundo método;
- rechazo sin referencia;
- rechazo por pago incompleto;
- rollback completo: una falla no deja órdenes huérfanas.

## Flujos reales hoy

### Caja

- Selecciona productos desde `sellable_products`.
- Agrupa visualmente las presentaciones de una misma familia (por ejemplo,
  Arroz Frito Especial y Arroz Cantonés) en una sola tarjeta con selector de
  variantes. Cada variante conserva el ID y precio real del catálogo.
- Los productos sin familia continúan como tarjetas directas independientes.
- En tablet (768–1366 px) el catálogo permanece a la izquierda y el pedido a
  la derecha: dos tarjetas por fila, o una entre 768–900 px.
- Admite efectivo, pago móvil, punto, transferencia y pago combinado.
- Pago móvil/transferencia exige referencia.
- Efectivo conserva monto recibido.
- No aplica cargo de servicio automático.
- El checkout real usa `fn_checkout_order`.

### Comandas

- Lista órdenes desde `v_orders_with_items`.
- Conserva pagos y referencias registrados.
- Cobra una orden abierta mediante `fn_record_order_payments`.
- El backend evita sobrepago y solo marca `paid` con cobertura exacta.
- Una orden impaga aparece en Cuentas por cobrar sin importar la etapa operativa.
- Entregar una orden ya no crea un crédito automáticamente. El método Crédito pide autorización y crea la cuenta por cobrar; los abonos se registran desde Créditos.

### Referencia BCV

- Los importes principales en USD muestran debajo su referencia en bolívares
  en Caja, cobro, recibo, Comandas, Menú semanal, Inicio y Clientes.
- Toda la aplicación consume una sola tasa compartida desde
  `https://ve.dolarapi.com/v1/dolares/oficial` y valida que corresponda a la
  fuente `oficial`.
- La tasa se conserva durante 30 minutos y las consultas simultáneas se
  unifican para evitar llamadas duplicadas.
Si la consulta falla, se usa la última tasa válida guardada y la interfaz la
identifica como `referencia guardada`. Si no existe una tasa válida, no se
inventa una conversión.
- El recibo PDF conserva la tasa usada para calcular su referencia en Bs.
- Verificación del 2026-08-08: `756.7083 Bs/USD`, fecha informada por el
  proveedor `2026-08-07T00:00:00-04:00`.

### Campañas de WhatsApp

- La dueña elige público (segmento o un destinatario), redacta el mensaje y
  pulsa **Enviar ahora**; un modal pide confirmación y muestra el conteo y el
  tiempo estimado (unos 11 s por mensaje).
- Al confirmar, la app inserta filas en `whatsapp_messages` con
  `status='queued'`, `batch_id` propio de la campaña y reemplaza `[Nombre]`
  por el nombre de cada cliente.
- El bot consume la cola con la RPC **`claim_next_whatsapp_message`**
  (`UPDATE … FOR UPDATE SKIP LOCKED`): la fila pasa `queued → sending` de
  forma atómica **antes** de enviar, así dos instancias jamás envían la misma
  fila. Luego envía, marca `sent` (o `failed` con el error, con reintentos de
  confirmación) y espera 8-14 s.
- **Sin reenvíos tras reinicio**: si el bot muere con filas en `sending`, al
  arrancar (y en cada ciclo) las cierra como `failed` con el aviso
  "Envío interrumpido… pudo haberse enviado" — nunca vuelven a `queued`.
- **Detener envío** cancela solo el `batch_id` de la campaña activa (o el
  lote activo más reciente si la página se recargó), incluida la fila
  `sending` en curso: el bot re-verifica el estado justo antes de `sendMessage`
  y la omite si fue cancelada.
- La cola está **apagada por defecto**: requiere `WHATSAPP_SEND_QUEUE=true`
  explícito (en el VPS ya lo está), para que un reinicio nunca dispare un
  envío masivo accidental.
- **QR endurecido**: token obligatorio de ≥32 caracteres aleatorios (si es
  débil, p. ej. `change-me`, el servidor QR no arranca y el bot avisa),
  comparación en tiempo constante, rate limit por IP (20 fallos/10 min) y
  bind por defecto en `127.0.0.1` (acceso externo vía
  `ssh -L 3033:127.0.0.1:3033 root@<vps>`; `WHATSAPP_QR_HOST=0.0.0.0` solo
  detrás de un proxy con HTTPS).
- Mientras hay mensajes en cola, la app muestra **Detener envío** y refresca
  el historial cada 6 s. El historial es clicable: muestra el mensaje completo
  y, si falló, `error_message`.
- Variables del bot: `WHATSAPP_SEND_QUEUE` (apagado salvo que sea `true`),
  `WHATSAPP_QUEUE_AUTOMATIONS` sigue en `false` por defecto, `WHATSAPP_QR_HOST`,
  `WHATSAPP_AUTO_REPLY` (apagado: **el bot nunca responde mensajes entrantes,
  solo envía campañas**; el handler de saludos/menú/promos quedó detrás de esta
  variable y solo se activa con `true`).
- Destinatarios: todo cliente con teléfono registrado (el consentimiento se
  otorga físicamente en el local al registrar el número).
- `client.getState()` de whatsapp-web.js devuelve el estado del **socket**
  (`WAWebSocketModel.Socket.state`), no `'READY'`: condicionar el envío a
  `'READY'` hace que el loop salga en silencio sin enviar nada (bug
  corregido el 2026-10-01). La comprobación válida es `client.info` más los
  estados caídos (`closed`, `opening`, `pairing`, etc.).
- Lógica de envío extraída a `whatsapp-bot/queue.js` con pruebas propias
  (`whatsapp-bot` → `npm test`, `node --test`, 15 casos: reclamo único,
  ventana de detención, fallo de envío, cierre de `sending` obsoleto,
  confirmación fallida, cola deshabilitada, etc.).
- Despliegue verificado el 2026-10-01: imagen **`v10`** (antes `v8`→`v9`) en
  `/opt/fullchina-whatsapp-bot-src`, contenedor recreado conservando
  `/opt/fullchina-whatsapp-session` (si Chromium deja `Singleton*` stale hay
  que borrarlos antes de arrancar, o el navegador no abre el perfil).
  Rollback: `docker inspect` de la v8 guardado en `/tmp/bot_v8_inspect.json`
  (temporal) y la configuración original en el env del contenedor.
  **La dueña había pedido detenerlo; en una revisión posterior (2026-10-02) se observó `fullchina-whatsapp-bot` en ejecución. No se modificó su estado durante esta publicación. Verificarlo antes de iniciarlo o detenerlo.**

## Estado de persistencia por módulo

La infraestructura de demo (datos hardcodeados, modo demo, `DemoDataProvider`)
fue eliminada en la fase de integración. El estado actual por módulo es:

- **Real (persistencia completa contra `fullchinavzla`)**: Caja, Comandas, Equipo,
  Compras, Producción, Recetas, Nómina, Auditoría, Almacén, Fidelización, Gastos,
  Menú semanal, Promociones.
- **Marketing/WhatsApp**: cola y envío reales desde el bot; permisos y RPC
  verificados en VPS el 2026-10-02. Estado del contenedor anotado arriba.

## Pendientes prioritarios

1. ~~Completar múltiples comandas abiertas por mesa y permitir agregar consumos.~~ **Cancelado**: la regla es una orden abierta por mesa. Si la mesa está ocupada, el botón queda bloqueado en Caja.
2. Bloquear visualmente mesas ocupadas en el selector de Caja (`table-picker-btn` disabled cuando `occupiedTables.has(n)`).
3. ~~Implementar regla delivery: pago móvil confirmado antes de cocina; efectivo puede llegar a cocina pendiente de pago.~~ (Pendiente, fuera del alcance de esta sesión.)
4. ~~Capturar moneda física y tasa en pagos en efectivo USD/VES.~~ (Pendiente, fuera del alcance de esta sesión.)
5. ~~Sustituir datos demo por persistencia real módulo por módulo.~~ **Completado en esta sesión**:
   - **Almacén**: ❌→✅ Ya usa `getIngredients()`, `getStockMovements()`, `adjustStock()` desde la BD.
   - **Fidelización**: ❌→✅ Ya usa `getCustomers()`, `registerCustomerVisit()` desde la BD.
   - **Gastos**: ❌→✅ Ya usa `getExpenses()`, `createExpense()` contra `fullchinavzla.expenses` (verificado que la tabla existe).
   - **Menú semanal**: ❌→✅ Ya usa `getWeeklyDishes()` y CRUD completo contra `weekly_menu_items` y `weekly_menu_activations`.
   - **Promociones**: ❌→✅ Ya usa CRUD contra `promotions`.
   - **Marketing/WhatsApp** — cola y envío reales desde el bot; permisos y RPC verificados en VPS.
6. ~~Recibir menú, variantes, extras, producción en Excel, categorías de gastos, proveedores, reglas de fidelización y permisos finales.~~ (Pendiente, fuera del alcance de esta sesión.)
7. ~~Implementar Almacén separado del inventario operativo, producción, compras, gastos, finanzas, nómina, clientes/crédito, fidelización y WhatsApp.~~ (Pendiente, fuera del alcance de esta sesión.)
8. Ejecutar migración `20260811000000_audit_logs.sql` en VPS (requiere autorización y backup previo).
9. Ejecutar migración `20260825000000_block_duplicate_open_table_order.sql` en VPS (requiere autorización y backup previo) — _trigger que bloquea dos órdenes dine-in abiertas para la misma mesa_.
10. ~~Ejecutar migración `20261001010000_whatsapp_queue_sender_access.sql` en VPS.~~ **Aplicada el 2026-10-01** (backup previo verificado; bot desplegado como `fullchina-whatsapp-bot:v8`).
11. ~~Ejecutar migración `20261001020000_whatsapp_queue_claims.sql` en VPS y desplegar el bot endurecido.~~ **Aplicada y desplegada el 2026-10-01** (backup `pre_queue_claims_20261001_224910.dump`; imagen `v9`; token QR rotado a 64 chars; QR solo en `127.0.0.1:3033` — acceso con `ssh -L 3033:127.0.0.1:3033 root@<vps>`).
12. Campaña de delivery: antes de reanudar se corrigió el vencimiento de los **21 mensajes pendientes** a "02 de octubre" (los 378 ya enviados conservan "01 de octubre", decisión de la dueña: "los que ya se mandaron ya ni modo").
13. ~~Ajustar el permiso de `claimed_at` y comprobar la migración contra la BD real (revisión externa).~~ **Completado 2026-10-02**: grant explícito en `20261001030000_whatsapp_claimed_at_grant.sql` (backup previo) y verificación real con `supabase/verify_whatsapp_sender.sql` (grants + los 4 UPDATE del bot como `service_role` + RPC, todo con ROLLBACK, sin errores).

Los requisitos completos están en `docs/REQUIREMENTS_REUNION_1.md`.

## Reglas para continuar

- Leer `AGENTS.md` antes de editar.
- No hacer commit, push o deploy sin autorización explícita.
- Antes de cualquier operación futura en VPS: autorización, backup, aplicación
  transaccional y verificación posterior.
- Los dos SQL iniciales conservan `foodtruck` en sus nombres y contenido por
  razones históricas. No ejecutarlos directamente contra producción.
- No incluir secretos, credenciales, IP ni datos reales de la clienta en docs.

## Validación local

```powershell
npm run build
npm test
npm run lint
cd whatsapp-bot; npm test   # pruebas del ciclo de envío (node --test)
```

Para verificar los **permisos reales** del bot contra PostgreSQL (las pruebas
unitarias usan una BD simulada y no cubren grants):

```powershell
docker cp supabase/verify_whatsapp_sender.sql supabase-db:/tmp/
docker exec supabase-db psql -U supabase_admin -d postgres -X -v ON_ERROR_STOP=1 -f /tmp/verify_whatsapp_sender.sql
```

Para probar persistencia real debe usarse una sesión autenticada con PIN y la
configuración local autorizada, sin copiar secretos a la documentación.

## Corrección de sincronización de alertas del dashboard (2026-11-02)

Se aplicó al VPS la migración `20261102010000_fix_dashboard_alert_key_ambiguity.sql` en el esquema `fullchinavzla`, después de crear y validar el backup completo:
`/root/fullchina-backups/fullchinavzla-pre-dashboard-alert-fix-20261102_051321.dump`.

El backup tiene 6.656.649 bytes, formato custom y su lista de restauración fue validada con `pg_restore` del contenedor PostgreSQL (1.613 entradas). SHA-256:
`9f920f8e53842a64b2d1af750a2fdcfa1835e9cfdbb114473dc961cebb170b8b`.

Verificación posterior: la función `fn_sync_dashboard_alerts(jsonb,jsonb)` contiene la directiva `#variable_conflict use_column`; una llamada autenticada con arreglos vacíos completó y se revirtió en una transacción, sin insertar ni resolver alertas. `authenticated` conserva EXECUTE y `anon` no tiene EXECUTE.
## Administrador de Página de pedir (2026-11-07)

Se integraron los cambios remotos `29be756`, `a926b57` y `151db92` que separan la PWA pública de clientes de la PWA administrativa. Se añadió el módulo `/pagina-pedir` para owner/manager, con búsqueda, filtros, visibilidad exclusiva del catálogo público, etiquetas existentes, selección de hasta ocho productos para el carrusel y orden manual. Las recetas y el precio/costo no se editan desde este módulo. La migración `20261107100000_public_order_page_controls.sql` se aplicó después de validar el backup completo `/root/fullchina-backups/fullchinavzla-pre-public-order-page-controls-20261107.dump` (34.911.114 bytes; SHA-256 `99df1556ff682ae8162efe2be083e8a09cbf37026057222c49bf3bf1dc0f9fb2`). Se verificó que el catálogo RPC devuelve las tres opciones para los 72 productos públicos. El carrusel respeta la selección y el orden; si aún no se configura ninguno, conserva las recomendaciones anteriores. Pendiente: validación visual autenticada del módulo publicado por la dueña.

## Portada editable de Página de pedir (2026-11-07)

Trabajo local en curso: añade edición de título móvil, texto de búsqueda, frase pequeña, título y descripción de escritorio, y selección de una imagen de portada entre cuatro recursos locales aprobados. Incluye vista previa adaptable para teléfono y escritorio; el carrusel de platos y el estado/horario dinámico no se reemplazan. El contenido se lee desde `fn_get_public_order_page_settings()` y se guarda mediante `fn_admin_update_public_order_page_settings()`, limitado a `owner` y `manager`. La migración `20261107110000_public_order_page_content.sql` crea la tabla aislada en `fullchinavzla` y un disparador para refresco en vivo.

Se creó y validó el backup completo `/root/fullchina-backups/fullchinavzla-pre-public-order-page-content-20261107.dump` (34.914.190 bytes; 9.508 entradas de restauración; SHA-256 `4f4ffe2ff3e52bb0ba4b2703eca4abc71457d670aeb885552db6ed3ba9ba95da`). Con autorización se aplicó `20261107110000_public_order_page_content.sql` en el VPS. La verificación confirmó los valores predeterminados, RLS activa, sin SELECT directo para `anon`, RPC de lectura permitido a `anon`, y edición RPC disponible solo a `authenticated`/`service_role` (la función restringe la escritura a `owner` y `manager`). La tabla está conectada al refresco en vivo. Build, lint y 23 pruebas enfocadas pasan localmente. Pendiente tras publicar: confirmar visualmente con una sesión autenticada de dueña/gerente y comprobar el cambio reflejado en `/pedir`.

## Selección actual del carrusel de Página de pedir (2026-11-08)

El módulo ahora calcula y muestra como seleccionados los mismos productos que sirven de recomendación automática cuando aún no existe una selección manual. Al primer cambio, una RPC transaccional guarda el orden completo; quitar todos los productos deja el carrusel intencionalmente sin productos, sin reactivar el fallback automático. La lista inicial replica los filtros, agrupación, orden alfabético y variantes recomendadas que usa `PublicMenu`.

Se creó y validó el backup `/root/fullchina-backups/fullchinavzla-pre-public-order-carousel-config-20261108.dump` (34.956.182 bytes; 9.521 entradas de restauración; SHA-256 `5fcba9c19af822208760ee20d62ab453a3806808d4af7c22945763305710e0dc`). Se aplicó `20261108100000_configure_public_order_carousel.sql`. Verificación remota: la selección actual es automática (cero marcas manuales); prueba transaccional de la RPC como `owner` exitosa con rollback; llamada como `cashier` rechazada con `42501`; `anon` no tiene EXECUTE y `authenticated` sí. Build, lint y 14 pruebas enfocadas pasan.

## Actualización 2026-11-22 a 2026-11-25

- **Proteínas quitables en /pedir** (migraciones `20261122000000` a `20261122000002`): Clásico, Cantonés y 3 Potes de Arroz Chino tienen sus propios grupos "Proteínas incluidas". Aplicadas al VPS con backup previo en `/root/fullchina-backups/`.
- **Trío con camarón +USD 2** (`20261122000003`) y **Extra de Lumpia** como extra del catálogo (`20261122000004`). Aplicadas al VPS.
- **Menú público**: abre en Promociones y el chip "Todos" va al final.
- **Bot de WhatsApp** (`whatsapp-bot/`): verifica con `getNumberId` que el número tenga WhatsApp antes de enviar, `protocolTimeout` de 10 min para sesiones lentas, y las confirmaciones `web_order_confirmation` ya no se cancelan por la limpieza nocturna de la cola (antes solo se respetaba `post_purchase`). Imágenes desplegadas: `20261123-send-hardening` y `20261124-web-confirmation-night`. El contenedor anterior queda como `fullchina-whatsapp-bot-pre-20261124-web-confirmation-night` para rollback. Si el bot no arranca con "profile appears to be in use", borrar `Singleton*` en `/opt/fullchina-whatsapp-session/session-fullchina/`.
- **Pedido web por bot**: al enviar el pedido, el cliente ve "¡Pedido recibido!" y el bot le escribe la comanda por WhatsApp (trigger `enqueue_public_order_whatsapp_confirmation`). Probado el envío real el 2026-11-24 creando el pedido con `fn_create_web_order` (WEB-000085, marcado `rejected`). **Falta** probarlo desde /pedir con la tienda abierta, en retiro y delivery.
- **Marketing WhatsApp**: aviso del horario de campañas (8:00 a. m. a 10:00 p. m. Caracas) y arreglo del scroll de "Crear mensaje" en pantallas táctiles (por confirmar con la dueña).
- **Correo diario** (`src/lib/dailySalesEmail.ts`): ya no fuerza fondos claros (Gmail oscuro invierte todo de forma coherente), la tasa BCV usa fondo liso, los montos largos se achican y la fecha usa todo el ancho. Falta revisarlo en Gmail Android. Para pruebas manuales el endpoint pide `CRON_SECRET`, que es sensible en Vercel (no se puede leer): hubo que rotarlo y quedó uno nuevo sin guardar.
- **Pruebas del bot**: ya no dependen de la hora real (`quietHours` fijo en las pruebas). `npm run lint`, `npm run build` y `npm test` pasan.
- **Pendientes**: pedido web real desde /pedir; plan B visible si el mensaje no llega; confirmar si existen backups automáticos del VPS (hoy todos son manuales); limpiar contenedores de rollback viejos.

### 2026-12-04 — Pantalla negra en teléfonos con copia vieja de la PWA

- **Síntoma**: tras una campaña de WhatsApp, algunas personas que ya habían entrado antes veían la pantalla en negro; quienes nunca habían entrado veían la carta bien.
- **Causa**: un service worker de un deploy anterior servía su `index.html` guardado, que pedía JS con hashes viejos. Vercel respondía esos archivos inexistentes con `index.html` (200, por la reescritura SPA), el módulo fallaba sin `vite:preloadError` y el SW nuevo quedaba esperando (`registerType: 'prompt'`) porque el aviso de actualización vive en el JS que no cargaba.
- **Arreglo** (sin publicar): `vercel.json` excluye `/assets/` de la reescritura SPA (404 real); `vite.config.ts` activa `skipWaiting` + `clientsClaim`; `index.html` y `pedir.html` tienen un guardián inline que, si la app no marca `window.__fullChinaBooted` (en `main.tsx` y `public-menu-entry.ts`) o un módulo falla, borra SW y cachés y recarga una vez por sesión con `?_fc_recover=`. Probado en local con `vite preview`; build, lint y 302 tests pasan.
- **Siguiente paso**: commit + deploy (requiere autorización). Los afectados pueden abrir en Safari o borrar los datos del sitio mientras tanto.

### 2026-12-04 — Samsung Internet oscurecía /pedir

- **Síntoma**: en un Galaxy A14 con Samsung Internet, el botón amarillo "Abrir la carta" salía café con letra blanca y los rojos apagados.
- **Causa**: el "modo oscuro para sitios" de Samsung Internet filtra colores aunque la página declare `color-scheme`.
- **Arreglo**: `pedir.html` e `index.html` incluyen un `@media (prefers-color-scheme: dark)` que repite exactamente los mismos colores (no cambia el diseño); sirve de señal para que Samsung Internet use el tema del sitio. Pendiente que el amigo lo confirme en su A14; en versiones viejas del navegador puede no bastar (desactivar el tema oscuro del navegador).

## Bitácora de Cambios
* **[2026-12-15]:** revisión de /pedir en tablet (ver sección arriba); solo CSS en `vitrina.css` y `street.css`. Siguiente: probar en un iPad real y, si se aprueba, publicar (requiere autorización).
* **[2026-12-08]:** avisos con emojis, toasts con sonido, actualización sola con aviso, entrada directa al registrarse y cédula V/E/J. Publicado (commit 17767d2) y migraciones aplicadas en el VPS. Siguiente: probar sonido y avisos en un teléfono real.
* **[2026-12-08]:** emojis de personas y manos con tono de piel (notificaciones y promoción). Publicado y aplicado con respaldo (`pre_emoji_skin_20261208_172604.dump`). Siguiente: probar avisos en un teléfono real.
* **[2026-12-08]:** el aviso de actualización se cierra solo y el food truck ya no va en reversa ni sale disparado. Siguiente: publicar y probar en el teléfono.
* **[2026-12-08]:** el recorrido del food truck se cambió por cinco trucos. Aprobado y publicado. Siguiente: probarlo en el teléfono.
* **[2026-12-08]:** corregido el salto del food truck a la derecha al mantenerlo presionado (el `:active` global de `motion.css` pisaba el `translateX(-50%)`; ahora se centra con `translate`). Publicado. Siguiente: probarlo en el teléfono.
