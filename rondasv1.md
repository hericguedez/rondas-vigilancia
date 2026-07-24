# Traspaso de contexto — Sistema de Monitoreo de Rondas de Vigilancia (v1)

> Documento para retomar el proyecto en una sesión nueva sin perder contexto.
> Última actualización: 2026-07-18

---

## 1. Objetivo principal

Construir un **sistema de monitoreo de rondas de vigilancia** que verifique que los guardias de seguridad realmente pasan por cada sección de un predio.

**Cómo funciona:** cada sección tiene un **código QR físico**. El guardia lo escanea con una app Android; la app captura **automáticamente** foto del área + selfie + GPS, el guardia marca "Todo OK" o reporta novedades, y todo se registra en Google Sheets con validación de distancia, horario e identidad. Un supervisor ve el avance en un dashboard web con mapa y recibe informes por email.

**Restricción innegociable del proyecto: costo $0/mes.** Todo el stack usa tiers gratuitos permanentes (Google Sheets, Apps Script, Google Drive, GitHub Pages, EAS Build free tier).

---

## 2. Estado actual del proyecto

### ✅ Completado y funcionando

| Componente | Estado |
|---|---|
| Backend Apps Script v2 | **Desplegado y probado end-to-end** (login, iniciar jornada, checkin, resumen) |
| Google Sheet | Creado; `setup()` ejecutado; 8 pestañas generadas con datos de prueba |
| App Android (APK) | **v4 compilada** con tema oscuro; instalable |
| Dashboard web | Construido y probado con datos reales (local) — **NO publicado aún** |
| Generador de QR de secciones | `dashboard/qr.html` listo para imprimir |
| Prueba real | Se hizo 1 check-in real: sección A3, pasada 1/2, alerta amarilla (GPS fuera de radio por coordenadas de prueba) |

### ⏳ Pendiente

1. **Redeploy del Apps Script** con la última versión de `backend/Code.gs` (tiene fixes para novedades múltiples: alerta crítica + detección de patrones por categoría). El código está actualizado en el repo pero **no desplegado**.
2. **Cargar coordenadas reales** (`lat`/`lng`) de cada sección en la pestaña `Secciones` — ahora tiene coordenadas de prueba de Buenos Aires, por eso los check-ins salen amarillos.
3. **Completar `supervisor_email`** en la pestaña `Config` (sin esto no llegan los informes por email).
4. **Publicar el dashboard en GitHub Pages** (para que el supervisor lo vea desde cualquier lado).
5. **Probar el APK v4** (tema oscuro) en el teléfono.
6. **Nunca probado todavía:** informe automático al finalizar jornada (email), informes semanal/mensual, consignas de turno cargadas por supervisor, detección de patrones.

---

## 3. Reglas e instrucciones técnicas acordadas

### Restricciones de producto
- **Costo $0/mes obligatorio.** No proponer servicios de pago ni con trial.
- **El teléfono es COMPARTIDO entre guardias.** NO hay device binding.
- **Identidad = PIN al iniciar jornada + selfie obligatoria en cada ronda.** La selfie es la prueba de quién hizo cada check-in (el supervisor la verifica manualmente; no hay biometría automática).
- **Las fotos se toman AUTOMÁTICAMENTE** al escanear el QR (foto del área con cámara trasera + selfie con frontal). El guardia NO toca botones de cámara. Esto es un requisito explícito del cliente.
- **Las novedades son multi-selección** (se pueden marcar varias categorías a la vez).
- **Estética: tema OSCURO, sobrio y profesional** (seguridad/vigilancia). **Sin emojis** — usar íconos vectoriales (`@expo/vector-icons`). Un tema claro con violeta y emojis fue rechazado por "comic/infantil".

### Restricciones técnicas
- **Expo SDK 54 (NO 57).** Se bajó de 57 a 54 porque el teléfono del cliente solo puede instalar Expo Go 54.0.8. ⚠️ Ojo: el número de versión de las librerías NO sigue al del SDK — expo 54.0.36 usa `expo-camera ~17.0.10`, `expo-location ~19.0.8`, etc. Verificar siempre contra `node_modules/expo/bundledNativeModules.json`.
- **`device_id` NO identifica al guardia.** Identifica al teléfono y se usa **solo** para limitar intentos de PIN fallidos (5 intentos → bloqueo 10 min).
- **Todas las validaciones (distancia, horario, alertas) se calculan en el backend**, nunca en el cliente.
- **El timestamp lo genera Apps Script** (`new Date()`), nunca el celular.
- **POST a Apps Script con `Content-Type: text/plain`** — es un "simple request" y evita el preflight CORS.
- **El GPS del navegador se bloquea** si la web se sirve dentro del iframe de Apps Script → el dashboard debe ir en **GitHub Pages**, no en HtmlService.
- **`curl -L` falla con POST a Apps Script** (error 411 en el redirect). Para probar endpoints usar Node `fetch`, que maneja el redirect igual que la app.

### Límites operativos
- **No pedir ni manejar credenciales de Google/Expo del cliente.** Él hace el deploy del Apps Script y el `eas login` en su propia terminal. La sesión de EAS queda disponible para el Bash del mismo usuario de Windows.
- Las credenciales/PIN en texto plano en el Sheet son aceptables **solo para piloto**, no producción.
- Las fotos en Drive quedan con permiso "cualquiera con el link" para que el supervisor las abra sin fricción — revisar para producción.
- Drive comparte 15 GB con Gmail: con muchos guardias hará falta limpieza periódica o cuenta dedicada.

---

## 4. Documentos, esquemas y datos clave

### 4.1 Estructura de carpetas

```
C:\Users\heric\.claude\projects\Vigilantes QR\
├── app/                  App Expo/React Native (SDK 54) — es un repo git propio
│   ├── App.js            Orquestador de pantallas (máquina de estados)
│   ├── api.js            Llamadas al backend
│   ├── config.js         BACKEND_URL
│   ├── storage.js        device_id + jornada activa (AsyncStorage)
│   ├── imaging.js        Compresión de fotos + CATEGORIAS_NOVEDAD
│   ├── theme.js          Sistema de diseño (tema oscuro)
│   ├── components/ui.js  Card, PrimaryButton, GhostButton, Pill
│   ├── screens/          Inicio, Consignas, Home, Ronda, Confirmation, Supervisor
│   ├── app.json          Config Expo (package, permisos, plugins, projectId EAS)
│   └── eas.json          Perfiles de build (preview = APK)
├── backend/Code.gs       Backend completo de Apps Script
├── backend/README.md     Guía de deploy del Apps Script
├── sheets/               Plantillas CSV + SETUP.md
├── dashboard/            index.html (mapa Leaflet), qr.html, config.js
├── docs/ESPECIFICACION_v2.md
└── README.md
```

### 4.2 Datos de conexión

```
Backend Apps Script (Web App /exec):
https://script.google.com/macros/s/AKfycbwxAZMDHXLvxP4v9mTxhKbSZqAFC-kOrTH2x8_-3Xy6HUW2xbWeRayeZqf0nXhlgCOPJg/exec

Cuenta Expo:        hericguedez
Proyecto EAS:       @hericguedez/rondas-vigilancia
projectId:          ef73774f-36ea-40a0-9139-63727f9d182b
Package Android:    com.hericj.rondasvigilancia
Último APK (v4):    https://expo.dev/accounts/hericguedez/projects/rondas-vigilancia/builds/2e17c2d1-0438-4ca1-a61c-70ed1475e5b1

PINs de prueba:     1234 (Juan Perez, guardia) · 5678 (Maria Gomez, guardia) · 0000 (Supervisor)
Códigos de sección: A1, A2, A3
```

Esa URL `/exec` está pegada en `app/config.js` y `dashboard/config.js`.

### 4.3 Esquema de Google Sheets (8 pestañas)

```
Config              clave | valor
                    (supervisor_email, categorias_novedad, drive_folder_id)

Vigilantes          id_vigilante | nombre | pin | rol | email | estado | foto_referencia_url
                    rol = guardia | supervisor ; estado = activo | inactivo

Secciones           codigo_seccion | nombre | lat | lng | radio_tolerancia_m |
                    horario_desde | horario_hasta | rondas_requeridas

Jornadas            id_jornada | id_vigilante | nombre | inicio | fin | estado
                    estado = abierta | cerrada ; id = J{yyyyMMdd-HHmmss}

Registros           timestamp_servidor | id_jornada | id_vigilante | codigo_seccion |
                    pasada_nro | lat_capturada | lng_capturada | distancia_m |
                    dentro_de_radio | dentro_de_horario | estado_alerta |
                    tipo_novedad | comentario_novedad | foto_selfie_url | foto_area_url

Consignas           id_consigna | fecha | destino | tipo | titulo | descripcion |
                    estado | cargada_por | marcada_por
                    tipo = tarea_normal | tarea_extra | info ; destino = todos | {id_vigilante}

ResumenJornadas     id_jornada | id_vigilante | nombre | inicio | fin | duracion_min |
                    total_checkins | secciones_cubiertas | secciones_totales |
                    cobertura_pct | novedades | alertas_rojas

IntentosLogin       device_id | intentos_fallidos | bloqueado_hasta
```

**Nota:** `tipo_novedad` guarda **varias categorías separadas por coma** (ej. `aire_encendido,luces_encendidas`), o `ok` si no hay novedad.

### 4.4 Endpoints del backend

`doPost` — body JSON, se enruta por el campo `accion`:

```jsonc
// Abrir jornada (devuelve consignas del día + secciones)
{ "accion": "iniciar_jornada", "pin": "1234", "device_id": "uuid" }

// Registrar paso por una sección
{ "accion": "checkin", "pin": "1234", "device_id": "uuid",
  "id_jornada": "J20260717-174817", "codigo_seccion": "A1",
  "lat": -34.60, "lng": -58.38,
  "foto_selfie": "<base64>", "foto_area": "<base64>",
  "tipo_novedad": "aire_encendido,luces_encendidas",   // o "ok"
  "comentario_novedad": "texto libre" }

// Cerrar jornada -> genera resumen + email al supervisor
{ "accion": "finalizar_jornada", "pin": "1234", "device_id": "uuid",
  "id_jornada": "J20260717-174817" }

{ "accion": "marcar_consigna", "pin": "...", "device_id": "...", "id_consigna": "C..." }
{ "accion": "cargar_consigna", "pin": "<supervisor>", "device_id": "...",
  "destino": "todos", "tipo": "info", "titulo": "...", "descripcion": "...", "fecha": "..." }
{ "accion": "login", "pin": "0000", "device_id": "..." }   // valida y devuelve rol
```

`doGet` — para el dashboard:
```
?data=mapa      -> puntos con progreso por sección (hoy)
?data=resumen   -> KPIs + puntos  (lo que consume dashboard/index.html)
(sin params)    -> health check {"ok":true}
```

Respuesta típica de `checkin`:
```json
{ "ok": true, "seccion": "Perímetro Sur", "distancia_m": 12,
  "dentro_de_radio": true, "dentro_de_horario": true,
  "estado_alerta": "verde", "pasada_nro": 2,
  "rondas_requeridas": 3, "progreso_texto": "2/3" }
```

### 4.5 Reglas de negocio (implementadas en `backend/Code.gs`)

```
PIN inválido                      -> rechazado, no se escribe registro
5 intentos fallidos (por device)  -> bloqueo de 10 minutos
Distancia > radio_tolerancia_m    -> dentro_de_radio = false
Fuera de ventana horaria          -> dentro_de_horario = false
Novedad de categoría CRÍTICA      -> estado_alerta = rojo  (directo)
   críticas: intento_robo, persona_no_autorizada, dano_infraestructura
0 señales negativas               -> verde
1 señal negativa                  -> amarillo
2+ señales negativas              -> rojo
   (señales negativas = fuera de radio, fuera de horario, hay novedad)
```

Categorías de novedad:
```
intento_robo, puerta_abierta, luces_encendidas, aire_encendido,
equipos_encendidos, persona_no_autorizada, dano_infraestructura, otro
```

**Detección de patrones:** agrupa novedades por `(día de semana + sección + categoría)` y reporta las que se repiten ≥2 veces. Sirve para detectar cosas como "todos los sábados Contabilidad deja el aire encendido".

### 4.6 Flujo de la app (máquina de estados en `App.js`)

```
inicio  --PIN + Iniciar jornada-->  consignas  --Continuar-->  home
home    --Escanear QR-->  ronda  --resultado-->  confirmacion  --volver-->  home
home    --Finalizar jornada-->  (informe por email)  -->  inicio
inicio  --PIN supervisor-->  supervisor
```

Dentro de `ronda` (RondaScreen) hay una sub-máquina:
```
scan -> disparo_area (auto) -> disparo_selfie (auto) -> novedad -> enviando
```
La captura automática se dispara con un `useEffect` sobre `[paso, camaraLista]`; `onCameraReady` marca la cámara lista tras el cambio de `facing` de trasera a frontal. Hay refs (`scanBloqueado`, `capturando`) para evitar disparos duplicados.

### 4.7 Sistema de diseño (`app/theme.js`) — tema oscuro

```js
primary: '#3E7BF5'   // azul acero (acento de acciones)
success: '#15B877'   warning: '#F5A524'   danger: '#F0483B'
bg: '#0A0E16'        card: '#141A26'      cardAlt/input: '#1B2331'
border: '#28313F'    borderStrong: '#3A4557'
text: '#E7EBF2'      textMuted: '#939DB0'  textFaint: '#5C6678'
radius: card 16 · btn 12 · pill 999 · sm 10
```
Íconos: `@expo/vector-icons` (Ionicons + MaterialCommunityIcons). **Sin emojis.**

### 4.8 Comandos útiles

```bash
# Verificar que la app compila (rápido, sin build en la nube)
cd "C:\Users\heric\.claude\projects\Vigilantes QR\app"
npx expo export --platform android

# Generar un APK nuevo (~10-15 min en la nube)
npx eas-cli@latest build -p android --profile preview --non-interactive

# Probar el backend (usar Node, NO curl -L)
node -e "fetch('<URL_EXEC>?data=resumen').then(r=>r.json()).then(console.log)"

# Ver el dashboard localmente con datos reales
cd "..\dashboard" && npx --yes serve -l 4173 .
```

---

## 5. Siguientes pasos

**Prioridad inmediata (bloquean el piloto real):**
1. **Redesplegar el Apps Script** con el `backend/Code.gs` actual → Extensiones > Apps Script > pegar > Guardar > Implementar > Administrar implementaciones > ✏️ > Nueva versión > Implementar. (Mantiene la misma URL.)
2. **Cargar coordenadas reales** de cada sección en la pestaña `Secciones` y ajustar `radio_tolerancia_m` (40–60 m exteriores) y `rondas_requeridas`.
3. **Completar `supervisor_email`** en `Config`.
4. **Probar el APK v4** en el teléfono: ronda completa parado en el punto real → debería dar **verde**.
5. **Probar "Finalizar jornada"** y confirmar que llega el email con el resumen.

**Después:**
6. Publicar el dashboard en **GitHub Pages** (requiere cuenta de GitHub del cliente).
7. Imprimir y pegar los QR físicos de cada sección (`dashboard/qr.html`).
8. Programar triggers de tiempo en Apps Script para `generarInformeSemanal` / `generarInformeMensual`.
9. Probar el flujo de **consignas**: cargar una desde el supervisor y verla en la app al iniciar jornada.
10. Cargar los guardias reales en `Vigilantes` con sus PINs.

**Ajustes de diseño abiertos (a decisión del cliente):**
- Color de acento: azul acero actual vs. dorado/ámbar tipo placa, verde táctico o rojo institucional.
- Texto de marca en la pantalla de acceso: hoy dice "CONTROL DE RONDAS" (podría ser el nombre de la empresa).

**Fuera de alcance por ahora:** notificaciones push (Firebase), biometría facial automática, iOS (requiere cuenta Apple de USD 99/año), integración WhatsApp.
