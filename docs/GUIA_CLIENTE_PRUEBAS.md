# Guía rápida — Sistema de Rondas de Vigilancia

Esta guía te ayuda a probar el sistema: la app de los guardias, el panel del
supervisor (dashboard) y los códigos QR de cada sección.

---

## 1. Instalar la app en el celular (Android)

1. Desde el navegador del teléfono, abrí este link:

   **https://expo.dev/accounts/hericguedez/projects/rondas-vigilancia/builds/a28cc43a-3453-4977-ad74-800cb48d3284**

2. Tocá **"Instalar"** / descargá el archivo `.apk`.
3. Si Android muestra un aviso de "instalar apps de fuentes desconocidas",
   aceptalo — es normal, la app no viene de Google Play porque todavía está
   en etapa de prueba.
4. Abrí la app **"Rondas Vigilancia"** una vez instalada.
5. Cuando la app pida permisos de **cámara** y **ubicación**, aceptalos —
   sin eso no puede escanear el QR ni registrar el check-in.

### PINs de prueba

| PIN | Usuario | Rol |
|---|---|---|
| `1234` | Juan Perez | Guardia |
| `5678` | Maria Gomez | Guardia |
| `0000` | Supervisor | Supervisor |

---

## 2. Probar el flujo de un guardia

1. Ingresá el PIN (`1234`) y tocá **Iniciar jornada**.
2. Revisá las consignas del turno (si no hay ninguna cargada, vas a ver
   "No hay consignas cargadas para hoy") y tocá **Continuar**.
3. En la pantalla principal tenés dos botones:
   - **Escanear QR** → registrá tu paso por una sección (ver punto 3 para
     los códigos QR).
   - **Reportar incidente** → para algo que ves *fuera* de una sección
     mientras caminás (ej. un vidrio roto). No necesita escanear nada: la
     cámara queda encendida y vos elegís cuándo tomar la foto.
4. Al escanear un QR, la app toma automáticamente una foto del área y una
   selfie (sirve para verificar quién hizo la ronda). Después marcás
   **"Todo OK"** o una **novedad** (podés elegir varias a la vez) y un
   comentario opcional.
5. Repetí con distintas secciones.
6. Al terminar, tocá **Finalizar jornada** — esto cierra el turno y le
   manda un informe por email al supervisor (si el mail está configurado).

---

## 3. Códigos QR de las secciones

Abrí esta página desde una computadora o tablet (para tener una pantalla
más grande) y usá la cámara del celular para escanear cada QR:

**https://hericguedez.github.io/rondas-vigilancia/dashboard/qr.html**

Ahí podés generar el QR de cada sección (por defecto salen A1, A2, A3) y
también **imprimirlos** para pegarlos en el lugar físico real. El QR
solo contiene el código de la sección — nada más.

---

## 4. Panel del supervisor (dashboard)

**https://hericguedez.github.io/rondas-vigilancia/dashboard/index.html**

Este es el panel que ve el supervisor. Al entrar, arranca en modo
**"DATOS DE DEMOSTRACIÓN"** (un badge naranja arriba lo indica) — son 30
días de datos simulados para que se vea cómo luce el sistema con uso real,
sin depender de que ya haya rondas hechas.

Incluye:
- **Mapa** con el progreso de cada sección hoy.
- **Ranking de guardias** con más incidencias y **de áreas** con más
  eventos.
- **Incidentes por horario** — en qué franjas pasan más cosas.
- **Galería de fotos** de las rondas, con filtros por guardia, área,
  categoría, fecha y hora.
- **Línea de tiempo** de una jornada elegida: un punto por cada check-in,
  con foto y novedad si la hubo.
- **Asistente inteligente**: preguntas en lenguaje natural sobre los datos
  (ej. "¿qué guardia tiene más problemas?"). *Solo responde con datos
  reales* — no funciona en modo demo.
- **Informe técnico**: botón arriba a la derecha, genera un resumen
  imprimible / PDF con los hallazgos principales del período.

Para ver **datos reales** (los que va generando la app a medida que se
usa) en vez de la demo, tocá el botón **"Ver datos reales"** arriba a la
derecha.

---

## 5. Qué es demo y qué es real

- Los **PINs y las secciones A1-A5** son datos de prueba cargados en el
  Google Sheet.
- Los **30 días de historial** que ves por defecto en el dashboard son
  **simulados**, generados en el navegador — no corresponden a rondas
  reales.
- Cualquier check-in que hagas **desde la app** sí queda guardado de
  verdad en el Google Sheet y vas a poder verlo en el dashboard tocando
  "Ver datos reales".
- La base de datos completa (el Google Sheet) está acá:
  **https://docs.google.com/spreadsheets/d/1ylNjSZk61cY2ziW197upUuleaBHR_2tZ-Hhdt57WrlA/edit?usp=sharing**

---

## 6. Si algo no funciona

- **La cámara no escanea nada**: fijate que le hayas dado permiso de
  cámara a la app (Configuración del teléfono → Apps → Rondas Vigilancia →
  Permisos).
- **El check-in da "fuera de radio"**: las coordenadas de las secciones en
  el Sheet todavía pueden ser de prueba; no es necesariamente un error.
- **El asistente del dashboard no responde**: solo funciona con "Ver datos
  reales" activado.
