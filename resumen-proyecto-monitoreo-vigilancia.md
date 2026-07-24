# Resumen del Proyecto — Sistema de Monitoreo de Rondas de Vigilancia

> Este documento es autocontenido: no asume que quien lo lee tiene contexto previo de conversaciones anteriores. Está pensado para arrancar el desarrollo desde cero en Claude Code.

## 1. Qué hay que construir

Un sistema para verificar que los guardias de seguridad de un predio cumplen su recorrido de ronda por distintos puntos de control (secciones). Cada sección tiene un **código QR físico** pegado en el lugar. El guardia lo escanea, el sistema valida quién es y dónde está, y registra automáticamente el check-in en una planilla de Google Sheets, calculando métricas de cumplimiento.

**Cliente objetivo:** empresa de seguridad / administración de un predio, sin presupuesto para costos mensuales de software.

## 2. Restricción de negocio no negociable

**Cero costos recurrentes / mensuales.** El cliente paga una implementación única. Todo el sistema debe correr sobre infraestructura gratuita (Google Sheets, Google Apps Script). No usar servicios con planes pagos por uso mensual (ni APIs de mensajería de pago, ni servidores propios/VPS, ni suscripciones de terceros).

## 3. Dato crítico que define la arquitectura: teléfono compartido

Los guardias **no tienen un teléfono personal para esto** — comparten un único teléfono por puesto/turno (va pasando de mano en mano entre los guardias que rotan). Esto descarta cualquier esquema de "identidad = dispositivo" (no sirve vincular un guardia a un device_id fijo, porque el mismo teléfono lo usan varias personas distintas durante el día).

**Consecuencia de diseño:** la identidad del guardia se valida en **cada escaneo individual**, no una sola vez al abrir la app. El PIN se pide en cada check-in, no en un login único de sesión larga.

## 4. Decisión de plataforma: Web App, no APK instalable

Se descartó la app instalable (APK) a favor de una **página web liviana** a la que se llega directo escaneando el QR con la cámara nativa del teléfono (sin abrir ninguna app previamente, sin instalar nada).

**Por qué:**
- Cero fricción: cualquier teléfono Android funciona desde el día uno.
- Cero instalación y cero desconfianza por instalar un APK de fuera de la Play Store.
- Actualizable al instante sin redistribuir nada.
- Al ser un teléfono compartido entre varios guardias, no tiene sentido "instalar algo" pensado para un usuario fijo.

Si más adelante aparecen zonas del predio sin señal, se puede evaluar una PWA (versión instalable con caché offline) como mejora, pero no es el punto de partida.

## 5. Flujo funcional

1. Guardia escanea el QR de la sección con la cámara del teléfono.
2. Se abre una página web (un link único por sección, codificado en el QR).
3. La página pide **PIN** del guardia (4-6 dígitos, asignado de antemano por el administrador).
4. La página captura **GPS automáticamente** (con permiso del navegador) en el momento del escaneo.
5. Se envía el registro (PIN + código de sección + coordenadas + hora) al backend.
6. El backend valida y escribe la fila en Google Sheets, calculando si el check-in es válido o si hay alguna alerta.
7. La página muestra una confirmación simple: "Check-in registrado ✅" o alguna alerta visible si algo no coincide.

## 6. Modelo de datos (Google Sheets)

### Hoja "Guardias"
- id_guardia, nombre, pin, estado (activo/inactivo)

### Hoja "Secciones"
- codigo_seccion (único, es lo que codifica cada QR), nombre, lat, lng, radio_tolerancia_m, horario_desde, horario_hasta (si aplica)

### Hoja "Registros" (cada check-in)
- timestamp_servidor (generado por el backend, nunca por el celular del usuario)
- id_guardia
- codigo_seccion
- lat_capturada, lng_capturada
- distancia_m (calculada contra la sección)
- dentro_de_radio (booleano)
- dentro_de_horario (booleano)
- estado_alerta (verde / amarillo / rojo)

## 7. Reglas de validación (backend, nunca confiar en el cliente/navegador)

- PIN inválido → no se guarda el registro, se informa error.
- Distancia GPS mayor al radio de tolerancia de la sección → se guarda igual, pero queda marcado como alerta (no bloquear, para no frenar la operación).
- Fuera de la ventana horaria esperada de esa sección (si está definida) → se marca como alerta.
- Todo correcto → estado verde.
- Dos o más señales negativas simultáneas → estado rojo (revisión prioritaria).

## 8. Métricas y dashboard (esto es lo que más valora el cliente)

Sobre la hoja "Registros" armar, con fórmulas nativas de Sheets (QUERY, pivot tables, gráficos — sin plugins de pago):

**Por guardia:** % de cumplimiento de ronda, cantidad de alertas generadas, puntualidad promedio.

**Por sección:** frecuencia de incumplimiento, frecuencia de "fuera de rango GPS" (posible indicio de escaneo fraudulento), horario real vs esperado.

**Por turno:** cobertura total (todas las secciones cubiertas o quedaron huecos), comparativa entre turnos.

**Pestaña "Dashboard":** vista resumen con semáforo verde/amarillo/rojo, gráficos automáticos, pensada para que el supervisor la mire de un vistazo sin tener que leer fila por fila.

## 9. Stack tecnológico sugerido (todo gratuito)

- **Frontend:** página web simple (HTML/JS, o un framework liviano) — responsive, pensada para celular, sin necesidad de instalación.
- **Escaneo QR:** el QR simplemente contiene la URL de la sección; no hace falta una librería de escaneo propia si se usa la cámara nativa del teléfono para leer el QR (el QR mismo es el link).
- **Geolocalización:** Geolocation API del navegador (nativa, gratis, requiere HTTPS).
- **Backend:** Google Apps Script publicado como Web App (doPost).
- **Base de datos:** Google Sheets.
- **Hosting del frontend:** puede servirse directo desde el mismo Apps Script, o alojarse gratis en GitHub Pages si se prefiere separar frontend de backend.

## 10. Roadmap sugerido

1. Armar las 3 hojas de Sheets con datos de prueba (2-3 guardias, 2-3 secciones).
2. Apps Script: endpoint que reciba un POST y escriba en "Registros", con las validaciones de la sección 7.
3. Página web: formulario de PIN + captura de GPS + envío al endpoint.
4. Generar los QR reales (cada uno apunta a la URL de la web con el código de sección como parámetro).
5. Armar la pestaña "Dashboard" con las métricas de la sección 8.
6. Prueba piloto con 1-2 guardias reales antes de escalar a todo el predio.

## 11. Preguntas abiertas para definir durante el desarrollo

- ¿Cuántos dígitos debe tener el PIN y hay que bloquear tras intentos fallidos?
- ¿Radio de tolerancia GPS: igual para todas las secciones o varía según el lugar (interior vs exterior)?
- ¿Hay secciones con horario estricto de ronda o el check-in es válido en cualquier momento del turno?
- ¿Cuántas secciones y cuántos guardias en total (para dimensionar cuántas filas por día va a tener el Sheet)?
- ¿El cliente quiere loguear cada guardia con nombre completo o alcanza con un código/legajo?
