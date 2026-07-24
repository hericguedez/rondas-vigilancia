# Setup de Google Sheets (v2)

## 1. Crear la planilla

1. En [sheets.google.com](https://sheets.google.com) creá una planilla nueva ("Rondas de Vigilancia").
2. La forma más fácil: **no crees las pestañas a mano**. Pegá `Code.gs` en Apps Script y corré `setup()` (ver `backend/README.md`); crea automáticamente todas las hojas con encabezados y datos de prueba.

Si preferís cargarlas manualmente, creá estas pestañas con estos nombres exactos y usá los CSV de esta carpeta como referencia:

| Pestaña | CSV | Contenido |
|---|---|---|
| `Config` | `config.csv` | supervisor_email, categorías de novedad, id de carpeta Drive |
| `Vigilantes` | `vigilantes.csv` | 2 guardias (PIN 1234 / 5678) + 1 supervisor (PIN 0000) |
| `Secciones` | `secciones.csv` | 3 secciones con `rondas_requeridas` |
| `Jornadas` | `jornadas.csv` | solo encabezados (se completa sola) |
| `Registros` | `registros.csv` | solo encabezados (se completa sola) |
| `Consignas` | `consignas.csv` | 1 consigna de ejemplo |
| `ResumenJornadas` | — | la crea `setup()` |
| `IntentosLogin` | `intentos_login.csv` | solo encabezados |

## 2. Cosas a completar

- **`Config` → `supervisor_email`**: el mail donde llegan los informes.
- **`Secciones` → `lat` / `lng`**: coordenadas reales de cada punto de tu predio. Paráte en el lugar, abrí Google Maps, mantené presionado para ver lat/lng, y cargalas.
- **`Secciones` → `rondas_requeridas`**: cuántas veces debe pasar el guardia por esa sección en una jornada (ej. 3).
- **`Secciones` → `radio_tolerancia_m`**: 40–60 m suele andar bien para GPS de celular en exteriores.
- **`Vigilantes`**: cargá los guardias reales con su PIN. Marcá `rol` = `guardia` o `supervisor`.

## 3. Novedades

Las categorías de novedad viven en `Config` → `categorias_novedad` (separadas por coma). La app móvil tiene su propia lista fija equivalente; si agregás categorías nuevas, actualizá también `app/imaging.js` (`CATEGORIAS_NOVEDAD`).

## 4. ID de la planilla

De la URL `https://docs.google.com/spreadsheets/d/ESTE_ID/edit`, copiá el ID solo si vas a usar el Apps Script en modo standalone (ver `backend/README.md`).
