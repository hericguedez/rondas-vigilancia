# Backend — Google Apps Script (v2)

## 1. Crear el proyecto de Apps Script

**Opción recomendada (contenedor-ligado a la planilla):**
1. Abrí tu Google Sheet (ver `sheets/SETUP.md`).
2. Extensiones > Apps Script.
3. Borrá el contenido de `Código.gs` y pegá el contenido de [`Code.gs`](./Code.gs).
4. Guardá (Ctrl+S).

Con esta opción no hace falta configurar `SHEET_ID`: el script usa la planilla activa.

**Opción standalone:** proyecto aparte en [script.google.com](https://script.google.com); configurá la propiedad de script `SHEET_ID` con el ID de tu planilla.

## 2. Correr `setup()` una vez

1. Elegí la función `setup` en el desplegable y hacé clic en "Ejecutar".
2. Autorizá los permisos cuando los pida. **Importante:** ahora el script pide también permisos de **Google Drive** (para guardar las fotos) y de **Gmail** (para enviar los informes). Son sobre tu propia cuenta.
3. Esto crea las hojas (`Config`, `Vigilantes`, `Secciones`, `Jornadas`, `Registros`, `Consignas`, `ResumenJornadas`, `IntentosLogin`), datos de prueba, y una **carpeta en tu Drive** llamada "Rondas - Evidencia Fotos".

## 3. Configurar el email del supervisor

En la hoja `Config`, completá la fila `supervisor_email` con el mail donde querés recibir los informes (jornada, semanal, mensual). Sin esto, los informes se generan igual en las pestañas pero no se envían por mail.

## 4. Desplegar como aplicación web

1. "Implementar" > "Nueva implementación" > Tipo "Aplicación web".
2. **Ejecutar como:** Yo. **Quién tiene acceso:** Cualquier usuario.
3. Implementar y copiar la **URL** (termina en `/exec`).

## 5. Conectar app y dashboard

Pegá la misma URL en dos lugares:
- [`app/config.js`](../app/config.js) → `BACKEND_URL`
- [`dashboard/config.js`](../dashboard/config.js) → `window.BACKEND_URL`

## 6. Informes automáticos (semanal / mensual)

`finalizarJornada` genera y envía el informe de esa jornada automáticamente. Para los periódicos:

- Corré a mano `generarInformeSemanal`, `generarInformeMensual` o `generarInformeGeneral` desde el editor, **o**
- Programalos: en Apps Script, ícono de reloj ("Activadores") > "Añadir activador" > elegí la función > "Basado en tiempo" > semanal/mensual.

Cada uno arma una tabla por guardia + los **patrones recurrentes** de novedades (agrupados por día de semana + sección + tipo), lo manda por mail y lo deja en una pestaña `Informe_semanal` / `Informe_mensual` / `Informe_general`.

## 7. Asistente inteligente (opcional, usa OpenAI)

El dashboard tiene un panel de preguntas sobre los datos ("¿qué guardia tiene más problemas?", etc.). Para activarlo:

1. En el editor de Apps Script: ícono de engranaje ⚙️ "Configuración del proyecto".
2. Bajá hasta "Propiedades del script" > "Añadir propiedad del script".
3. Nombre: `OPENAI_API_KEY`. Valor: tu clave de [platform.openai.com](https://platform.openai.com/api-keys).
4. Guardar.

**La clave nunca va en `Code.gs` ni en ningún archivo del dashboard** — vive solo ahí, del lado del servidor. Sin esta propiedad, el endpoint responde `ia_no_configurada` y el panel lo muestra como mensaje. El uso está limitado a 50 preguntas/día por defecto (se puede cambiar agregando la fila `ia_limite_diario` en la hoja `Config`) para controlar el gasto.

## Endpoints

`doPost` (body JSON, campo `accion`):

| accion | payload | efecto |
|---|---|---|
| `iniciar_jornada` | pin, device_id | abre jornada, devuelve consignas del día |
| `checkin` | pin, device_id, id_jornada, codigo_seccion, lat, lng, foto_selfie, foto_area, tipo_novedad, comentario_novedad | sube fotos a Drive, escribe registro, devuelve progreso (pasada X/Y) |
| `finalizar_jornada` | pin, device_id, id_jornada | cierra jornada, genera resumen + email |
| `marcar_consigna` | pin, device_id, id_consigna | marca consigna como hecha |
| `cargar_consigna` | pin(supervisor), device_id, destino, tipo, titulo, descripcion, fecha | agrega una consigna de turno |
| `login` | pin, device_id | valida PIN, devuelve rol (para vista supervisor) |
| `preguntar_ia` | pregunta, dias (opcional, default 30) | responde en base a los datos agregados del período, vía OpenAI (requiere `OPENAI_API_KEY`) |

`doGet`:
- `?data=mapa` → puntos con progreso por sección (hoy).
- `?data=resumen` → KPIs + puntos (lo que consume el dashboard).
- `?data=analitica&dias=30` → rankings por guardia/área, heatmap horario, categorías, eventos recientes.
- sin parámetros → health check.

## Notas del modelo v2

- **Sin device binding.** El teléfono es compartido; `device_id` solo se usa para limitar intentos de PIN fallidos (5 → bloqueo 10 min). La identidad se valida por PIN + selfie en cada ronda.
- **Fotos en Drive.** Se guardan comprimidas (la app redimensiona a 720px). El link queda en `Registros` (columnas `foto_selfie_url`, `foto_area_url`). Ojo: Drive comparte 15 GB con Gmail; para producción con muchos guardias, considerar limpieza periódica o una cuenta dedicada.
- **Fotos con acceso "cualquiera con el link"** para que el supervisor las abra sin fricción. Aceptable para piloto; revisar para producción.
