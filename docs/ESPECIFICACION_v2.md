# Especificación v2 — Sistema de Monitoreo de Rondas

Ampliación acordada tras la sesión con el cliente. Complementa la spec original; donde hay conflicto, manda esta.

## Decisiones clave de esta versión

| Tema | Decisión |
|---|---|
| Identidad | Teléfono **compartido** entre guardias. **Sin device binding.** Identidad = PIN al iniciar jornada + **selfie obligatoria en cada ronda**. |
| Jornada | Se delimita con botones **Iniciar / Finalizar jornada**. Al finalizar se genera el informe y se envía por email. |
| Evidencia por ronda | Selfie + foto del área + GPS + código QR. Fotos guardadas en **Google Drive**, link en Sheets. |
| Rondas requeridas | Cada sección tiene N pasadas requeridas por jornada (ej. 3). |
| Novedades | En cada ronda: "Todo OK" o reportar novedad (categoría + comentario). |
| Consignas de turno | El supervisor carga tareas normales, tareas extra e info importante; el guardia las ve al iniciar jornada. |
| Informes | Jornada, por guardia, semanal, mensual, general. Entrega por **email + pestañas en Sheets**. |
| Dashboard supervisor | **Web (GitHub Pages + Leaflet)** con mapa y anillos de progreso, **y** vista resumida dentro de la app. |

## 1. Flujo del guardia (app)

1. **Iniciar jornada** — elige su nombre/PIN, toca "Iniciar jornada". El backend abre una jornada y devuelve las **consignas del turno**.
2. **Ver consignas** — tareas y avisos del supervisor (ej. "no entrar a IT, hay subida a producción de madrugada"). Puede marcar tareas como hechas.
3. **Ronda (por cada sección):**
   - Escanea el QR de la sección → obtiene `codigo_seccion`.
   - Toma **foto del área** (cámara trasera).
   - Toma **selfie** (cámara frontal).
   - El GPS se captura automáticamente.
   - Elige **"Todo OK"** o **reporta una novedad** (categoría + comentario).
   - Envía. El backend valida, guarda fotos en Drive, escribe el registro y devuelve el resultado + **progreso de esa sección** (ej. 2/3).
4. **Finalizar jornada** — genera el resumen de la jornada, lo guarda y lo envía por email al supervisor.

## 2. Categorías de novedad (para detección de patrones)

`intento_robo`, `puerta_abierta`, `luces_encendidas`, `aire_encendido`, `equipos_encendidos`, `persona_no_autorizada`, `dano_infraestructura`, `otro`. Configurables en la hoja `Config`.

## 3. Anillos de progreso (dashboard)

Por sección y jornada, se comparan las **pasadas hechas** contra las **requeridas**:

- 0 pasadas → gris (pendiente)
- 1 de 3 → verde claro (llenado 33%)
- 2 de 3 → verde medio (66%)
- 3 de 3 → verde pleno (100%)

El degradado se calcula `hechas / requeridas`. Si hay una novedad roja en la sección, el anillo se marca con borde rojo.

## 4. Informes y detección de patrones

- **Por jornada** (automático al finalizar): pasadas por sección vs requeridas, novedades, cobertura %, alertas.
- **Por guardia** (semanal/mensual): jornadas cubiertas, % de cumplimiento, novedades reportadas.
- **Semanal / mensual / general**: agregados + **patrones recurrentes** — novedades agrupadas por día de semana + área + categoría (ej. "sábados, Contabilidad, aire_encendido: 4 de las últimas 5 semanas").
- Entrega: email al supervisor (`Config.supervisor_email`) + pestañas de resumen en la planilla.

## 5. Modelo de datos (ver sheets/SETUP.md para detalle de columnas)

- `Vigilantes` — se agrega `rol` (guardia/supervisor) y `email`. Se **quita** el uso de `device_id` para binding (la columna puede quedar como referencia informativa).
- `Secciones` — se agrega `rondas_requeridas`.
- `Jornadas` — id_jornada, id_vigilante, inicio, fin, estado (abierta/cerrada).
- `Registros` — se agregan `id_jornada`, `pasada_nro`, `foto_selfie_url`, `foto_area_url`, `tipo_novedad`, `comentario_novedad`.
- `Consignas` — id, fecha, destino (todos / id_vigilante), tipo (tarea_normal/tarea_extra/info), titulo, descripcion, estado, cargada_por.
- `Config` — pares clave/valor (supervisor_email, drive_folder_id, categorías de novedad, etc.).
- `ResumenJornadas` — una fila por jornada cerrada con los agregados (base de los informes).
- `IntentosLogin` — control de PIN fallidos (por PIN, ya que no hay device fijo).

## 6. Fuera de alcance de esta versión

- Notificaciones push en tiempo real (Firebase) — el aviso al supervisor es por email al cerrar jornada / alertas rojas.
- Biometría facial automática — la selfie es verificación **manual** del supervisor.
- iOS.
