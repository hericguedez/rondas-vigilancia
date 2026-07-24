# Dashboard web del supervisor

Mapa interactivo (Leaflet) con anillos de progreso por sección. Lee los datos del backend de Apps Script (`?data=resumen`) y se refresca cada 30 s.

## Configurar

Editá `config.js` y pegá la misma URL `/exec` del Web App de Apps Script que usa la app móvil:

```js
window.BACKEND_URL = 'https://script.google.com/macros/s/AKfycb.../exec';
```

## Probar localmente

Abrí `index.html` en el navegador (doble clic). Necesita internet para cargar Leaflet desde CDN y para llegar al backend.

## Publicar gratis en GitHub Pages

1. Creá un repo en GitHub (ej. `rondas-dashboard`) y subí los archivos de esta carpeta (`index.html`, `config.js`, `README.md`).
2. En el repo: Settings > Pages > Source: "Deploy from a branch" > Branch: `main` / `/root` > Save.
3. En un minuto queda en `https://TU_USUARIO.github.io/rondas-dashboard/`.

> El Apps Script debe estar desplegado con acceso "Cualquier usuario" para que el navegador pueda leer los datos. Las peticiones son solo `GET` de lectura.

## Anillos de progreso

Por cada sección se compara **pasadas hechas hoy** vs **rondas requeridas**:

- verde claro → 1/3
- verde medio → 2/3
- verde pleno → 3/3 (completo)
- borde rojo → hay una alerta grave registrada en esa sección hoy
