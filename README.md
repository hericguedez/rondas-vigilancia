# Sistema de Monitoreo de Rondas de Vigilancia

App móvil (Android) + backend en Google + dashboard web para verificar, con escaneo de QR, selfie y GPS, que los guardias cumplen su ronda. Costo: $0/mes.

Especificación acordada con el cliente: [`docs/ESPECIFICACION_v2.md`](docs/ESPECIFICACION_v2.md).

```
backend/    Google Apps Script (Code.gs) — API, validaciones, fotos a Drive, informes por email
sheets/     Plantillas CSV + guía de setup de la planilla
app/        App Expo (React Native) — jornada, escaneo, foto+selfie+GPS, novedades
dashboard/  Web (GitHub Pages + Leaflet) — mapa con anillos de progreso para el supervisor
docs/       Especificación v2
```

## Cómo funciona (v2)

- **Teléfono compartido, sin device binding.** La identidad se valida con **PIN al iniciar jornada + selfie en cada ronda**.
- **Jornada por botones:** el guardia toca *Iniciar jornada* (ve las consignas del turno) y *Finalizar jornada* (se genera el informe y se manda al supervisor por email).
- **Cada ronda:** escanea el QR → foto del área → selfie → GPS automático → elige *Todo OK* o reporta una **novedad** (categoría + comentario). El backend guarda las fotos en Drive y registra todo en Sheets.
- **Rondas requeridas:** cada sección exige N pasadas por jornada (ej. 3). El dashboard las muestra como **anillos de progreso** (1/3 verde claro → 3/3 verde pleno).
- **Consignas de turno:** el supervisor carga tareas e info importante; el guardia las ve al iniciar.
- **Informes:** por jornada, por guardia, semanal, mensual y general, con **detección de patrones** (novedades recurrentes por día/área). Llegan por email + quedan en pestañas de la planilla.

## Orden de puesta en marcha

1. **Google Sheets** — [`sheets/SETUP.md`](sheets/SETUP.md): crear la planilla (o dejar que `setup()` la arme sola).
2. **Apps Script** — [`backend/README.md`](backend/README.md): pegar `Code.gs`, correr `setup()` (autoriza Drive + Gmail), completar `supervisor_email`, desplegar como Web App. Salís con una URL `.../exec`.
3. **App móvil** — pegá esa URL en [`app/config.js`](app/config.js) y corré la app (abajo).
4. **Dashboard** — pegá la misma URL en [`dashboard/config.js`](dashboard/config.js) y publicá en GitHub Pages ([`dashboard/README.md`](dashboard/README.md)).

## Correr la app en desarrollo (Expo Go)

```bash
cd app
npx expo start
```

Escaneá el QR con **Expo Go** (Android). PINs de prueba: `1234` / `5678` (guardias), `0000` (supervisor).
Para probar el escaneo, generá un QR con el texto de un `codigo_seccion` (ej. `A1`).

> Nota: la cámara, la selfie y el GPS **no funcionan en emulador**; probá en un teléfono real.

## Generar el APK (EAS Build)

```bash
cd app
npm install -g eas-cli
eas login
eas build:configure
eas build -p android --profile preview
```

Al terminar te da un link de descarga directa del `.apk` (sin Play Store).

## Estado / pendientes de tu lado

Todo el código está escrito y la app compila (bundle verificado). Falta lo que solo podés hacer vos (requiere tu cuenta de Google y un teléfono real):

1. Crear la planilla y desplegar el Apps Script (autorizando Drive + Gmail).
2. Pegar la URL `/exec` en `app/config.js` y `dashboard/config.js`.
3. Publicar el dashboard en GitHub Pages.
4. Probar el flujo completo en un Android físico (cámara/selfie/GPS).

Esto **no se probó end-to-end contra un backend real todavía** — la verificación fue de compilación de la app y de render del dashboard con datos de prueba.

## Fuera de alcance de esta versión

Notificaciones push en tiempo real (el aviso es por email), biometría facial automática (la selfie es verificación manual del supervisor), iOS.
