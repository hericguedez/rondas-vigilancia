# MVP — Monitoreo de Rondas de Vigilancia

Web app (sin instalar nada) donde el guardia escanea un QR de zona, ingresa **usuario + clave**,
la web captura el **GPS**, y todo se guarda en **Google Sheets**. Incluye un **dashboard** básico.
Costo: **$0** (todo sobre Google Sheets + Apps Script + GitHub Pages).

## Piezas

| Archivo | Qué es | Dónde va |
|---|---|---|
| `Codigo.gs` | Backend: crea las hojas, valida login, guarda check-ins, sirve métricas | Apps Script (dentro del Sheet) |
| `index.html` | La web que usa el guardia (login + GPS + check-in) | GitHub Pages |
| `dashboard.html` | Dashboard visual (KPIs y gráficos) | GitHub Pages |
| `qr.html` | Genera los 2 QR imprimibles de prueba | Abrir en tu navegador |

---

## Arquitectura (por qué así)

El GPS del navegador **NO funciona** si la web se sirve desde el propio Apps Script (Google la
mete en un iframe sin permiso de geolocalización). Por eso el **frontend va en GitHub Pages**
(HTTPS propio, GPS funciona) y **habla con el backend de Apps Script** por HTTP.

```
[Teléfono]  --escanea QR-->  index.html (GitHub Pages)  --POST-->  Apps Script  -->  Google Sheets
                                                                                        |
[Supervisor]  <--  dashboard.html (GitHub Pages)  <--GET métricas-- Apps Script  <------+
```

---

## Paso a paso (≈10 min)

### 1) Crear el Sheet y pegar el backend
1. Andá a https://sheets.google.com y creá una hoja nueva (nombrala p. ej. "Rondas").
2. En esa hoja: menú **Extensiones → Apps Script**.
3. Borrá el contenido de `Codigo.gs` que trae por defecto y pegá **todo** el contenido de este `Codigo.gs`.
4. Guardá (💾). Arriba, en el selector de función, elegí **`setup`** y apretá **▶ Run**.
   - La primera vez pide autorización → aceptá con tu cuenta Google (es TU script sobre TU hoja).
5. Volvé al Sheet: ya deberías ver las pestañas **Usuarios, Zonas, Registros, Dashboard** con datos de prueba.
   - Usuarios de prueba: `guardia1 / 1234` y `guardia2 / 5678`.

### 2) Publicar el backend como Web App
1. En el editor de Apps Script: **Deploy (Implementar) → New deployment**.
2. Tipo: **Web app**.
3. **Execute as:** *Yo (tu cuenta)*. **Who has access:** **Anyone** (para que el teléfono del guardia pueda postear).
4. **Deploy** y copiá la **URL que termina en `/exec`**.

### 3) Poner la URL en el frontend
- Abrí `index.html` y `dashboard.html` y reemplazá `PEGAR_AQUI_LA_URL_DEL_APPS_SCRIPT_TERMINADA_EN_exec`
  por la URL `/exec` del paso anterior (en los dos archivos).

### 4) Subir el frontend a GitHub Pages (gratis, HTTPS)
1. Creá un repo en GitHub (p. ej. `rondas`) y subí `index.html` y `dashboard.html`.
2. Repo → **Settings → Pages** → Source: **main / root** → Save.
3. En 1-2 min tenés la URL pública, p. ej.
   `https://TUUSUARIO.github.io/rondas/index.html` y `.../dashboard.html`.

### 5) Generar los 2 QR
1. Abrí `qr.html` en tu navegador (doble clic).
2. Pegá la URL de tu `index.html` de GitHub Pages y **Generar los 2 QR**.
3. **Ctrl+P** para imprimir los QR (Z1 y Z2). Pegá cada uno en su "zona".

### 6) Probar
- Escaneá un QR con la cámara del celular → se abre la web con la zona ya cargada.
- Ingresá `guardia1 / 1234`, aceptá el permiso de ubicación, **Registrar check-in**.
- Mirá la pestaña **Registros** del Sheet (o abrí `dashboard.html`) para ver el registro.

---

## Notas importantes

- **Seguridad:** las credenciales están en texto plano en la hoja `Usuarios` y viajan por HTTPS.
  Es suficiente para un MVP/piloto, **no** para producción con datos sensibles. Si el proyecto avanza,
  se cambia por PIN hasheado / token.
- **GPS opcional:** si el guardia niega el permiso de ubicación, el check-in igual se guarda (sin lat/lng).
  Si cargás `lat`/`lng` en la pestaña `Zonas`, el backend calcula distancia y marca **amarillo** cuando
  el escaneo cae fuera del `radio_m`.
- **Agregar guardias/zonas:** editá las pestañas `Usuarios` / `Zonas` a mano. No hace falta re-desplegar.
- **Cada vez que cambies `Codigo.gs`:** Deploy → **Manage deployments** → editá el deployment (lápiz) →
  New version → Deploy (la URL `/exec` se mantiene).
