/**
 * MVP Monitoreo de Rondas de Vigilancia — Backend (Google Apps Script)
 * -------------------------------------------------------------------
 * Un solo archivo. Hace 3 cosas:
 *   1) setup()        -> crea las pestañas del Sheet con datos de prueba (correr UNA vez).
 *   2) doPost(e)      -> recibe {accion:'checkin', usuario, clave, zona, lat, lng} desde la web,
 *                        valida credenciales y escribe el registro.
 *   3) doGet(e)       -> ?accion=dashboard devuelve las métricas en JSON (para la web de dashboard).
 *                        sin parámetros devuelve un "ok" de salud.
 *
 * IMPORTANTE: este script debe estar ENLAZADO a un Google Sheet (Extensiones > Apps Script
 * desde una hoja nueva). Así SpreadsheetApp.getActive() apunta a esa hoja.
 */

// ------------------------- CONFIG -------------------------
var TZ = Session.getScriptTimeZone(); // zona horaria del script (la de tu cuenta Google)

// ------------------------- SETUP (correr una sola vez) -------------------------
function setup() {
  var ss = SpreadsheetApp.getActive();

  // --- Usuarios (credenciales de prueba) ---
  var usuarios = getOrCreateSheet_(ss, 'Usuarios');
  usuarios.clear();
  usuarios.getRange(1, 1, 1, 4).setValues([['id_guardia', 'usuario', 'clave', 'estado']]);
  usuarios.getRange(2, 1, 2, 4).setValues([
    ['G01', 'guardia1', '1234', 'activo'],
    ['G02', 'guardia2', '5678', 'activo']
  ]);
  usuarios.getRange(1, 1, 1, 4).setFontWeight('bold');
  usuarios.setFrozenRows(1);

  // --- Zonas (cada QR apunta a una de estas) ---
  var zonas = getOrCreateSheet_(ss, 'Zonas');
  zonas.clear();
  zonas.getRange(1, 1, 1, 5).setValues([['codigo_zona', 'nombre', 'lat', 'lng', 'radio_m']]);
  zonas.getRange(2, 1, 2, 5).setValues([
    ['Z1', 'Zona 1 - Porton principal', '', '', 60],
    ['Z2', 'Zona 2 - Deposito trasero', '', '', 60]
  ]);
  zonas.getRange(1, 1, 1, 5).setFontWeight('bold');
  zonas.setFrozenRows(1);

  // --- Registros (cada check-in) ---
  var reg = getOrCreateSheet_(ss, 'Registros');
  reg.clear();
  reg.getRange(1, 1, 1, 9).setValues([[
    'timestamp', 'fecha', 'hora', 'usuario', 'zona', 'lat', 'lng', 'estado', 'mapa'
  ]]);
  reg.getRange(1, 1, 1, 9).setFontWeight('bold');
  reg.setFrozenRows(1);

  // --- Dashboard (métricas con fórmulas nativas) ---
  crearDashboard_(ss);

  SpreadsheetApp.getActive().toast('Setup completo. Pestañas creadas.', 'OK', 5);
}

function crearDashboard_(ss) {
  var d = getOrCreateSheet_(ss, 'Dashboard');
  d.clear();

  d.getRange('A1').setValue('DASHBOARD — Monitoreo de Rondas').setFontWeight('bold').setFontSize(14);

  // Totales
  d.getRange('A3').setValue('Total de escaneos').setFontWeight('bold');
  d.getRange('B3').setFormula('=COUNTA(Registros!A2:A)');

  d.getRange('A4').setValue('Escaneos hoy').setFontWeight('bold');
  d.getRange('B4').setFormula('=COUNTIF(Registros!B2:B, TEXT(TODAY(),"yyyy-mm-dd"))');

  d.getRange('A5').setValue('Ultimo escaneo').setFontWeight('bold');
  d.getRange('B5').setFormula('=IFERROR(INDEX(Registros!A2:A, COUNTA(Registros!A2:A)), "—")');

  // Escaneos por guardia
  d.getRange('A7').setValue('Escaneos por guardia').setFontWeight('bold');
  d.getRange('A8').setFormula(
    '=IFERROR(QUERY(Registros!D2:D, "select D, count(D) where D is not null group by D label D \'Guardia\', count(D) \'Escaneos\'"), "sin datos")'
  );

  // Escaneos por zona
  d.getRange('D7').setValue('Escaneos por zona').setFontWeight('bold');
  d.getRange('D8').setFormula(
    '=IFERROR(QUERY(Registros!E2:E, "select E, count(E) where E is not null group by E label E \'Zona\', count(E) \'Escaneos\'"), "sin datos")'
  );

  // Escaneos por hora del dia
  d.getRange('A14').setValue('Escaneos por hora del dia').setFontWeight('bold');
  d.getRange('A15').setFormula(
    '=IFERROR(QUERY(Registros!C2:C, "select left(C,2), count(C) where C is not null group by left(C,2) label left(C,2) \'Hora\', count(C) \'Escaneos\'"), "sin datos")'
  );

  // Escaneos por guardia hoy (puntualidad simple: primer/ultimo del dia)
  d.getRange('D14').setValue('Alertas (estado != verde)').setFontWeight('bold');
  d.getRange('D15').setFormula('=COUNTIF(Registros!H2:H, "amarillo") + COUNTIF(Registros!H2:H, "rojo")');

  d.setColumnWidth(1, 200);
  d.setColumnWidth(4, 200);
}

function getOrCreateSheet_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  return sh;
}

// ------------------------- doPost: recibe check-in -------------------------
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.accion !== 'checkin') {
      return json_({ ok: false, error: 'accion desconocida' });
    }

    var usuario = String(body.usuario || '').trim();
    var clave = String(body.clave || '').trim();
    var zona = String(body.zona || '').trim();
    var lat = body.lat;
    var lng = body.lng;

    // 1) Validar credenciales
    var guardia = buscarGuardia_(usuario, clave);
    if (!guardia) {
      return json_({ ok: false, error: 'Usuario o clave incorrectos' });
    }

    // 2) Validar zona
    var zonaRow = buscarZona_(zona);
    if (!zonaRow) {
      return json_({ ok: false, error: 'Zona no reconocida: ' + zona });
    }

    // 3) Calcular estado (verde/amarillo) segun GPS si la zona tiene coordenadas cargadas
    var estado = 'verde';
    if (zonaRow.lat !== '' && zonaRow.lng !== '' && lat != null && lng != null) {
      var dist = haversine_(Number(lat), Number(lng), Number(zonaRow.lat), Number(zonaRow.lng));
      if (dist > Number(zonaRow.radio_m || 60)) estado = 'amarillo';
    }

    // 4) Escribir registro (timestamp del SERVIDOR)
    var now = new Date();
    var reg = SpreadsheetApp.getActive().getSheetByName('Registros');
    // Link a Google Maps (formula HYPERLINK) solo si hay coordenadas
    var mapa = '';
    if (lat != null && lng != null) {
      mapa = '=HYPERLINK("https://www.google.com/maps?q=' + lat + ',' + lng + '","📍 Ver mapa")';
    }
    reg.appendRow([
      Utilities.formatDate(now, TZ, "yyyy-MM-dd HH:mm:ss"),
      Utilities.formatDate(now, TZ, "yyyy-MM-dd"),
      Utilities.formatDate(now, TZ, "HH:mm:ss"),
      guardia.usuario,
      zonaRow.codigo_zona,
      (lat != null ? lat : ''),
      (lng != null ? lng : ''),
      estado,
      mapa
    ]);

    return json_({
      ok: true,
      mensaje: 'Check-in registrado',
      guardia: guardia.usuario,
      zona: zonaRow.nombre,
      estado: estado,
      hora: Utilities.formatDate(now, TZ, "HH:mm:ss")
    });
  } catch (err) {
    return json_({ ok: false, error: 'Error servidor: ' + err.message });
  }
}

// ------------------------- doGet: salud + dashboard JSON -------------------------
function doGet(e) {
  var accion = (e && e.parameter && e.parameter.accion) || '';
  if (accion === 'dashboard') {
    return json_(metricas_());
  }
  return json_({ ok: true, servicio: 'Monitoreo de rondas — backend activo' });
}

function metricas_() {
  var reg = SpreadsheetApp.getActive().getSheetByName('Registros');
  var data = reg.getDataRange().getValues();
  data.shift(); // saca encabezado

  var hoyStr = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd");
  var total = 0, hoy = 0;
  var porZona = {}, porGuardia = {}, porHora = {};
  var ultimo = '—';

  data.forEach(function (r) {
    if (r[0] === '' || r[0] == null) return;
    total++;

    // Normalizar el timestamp (col A) a Date, sin importar si Sheets lo guardo
    // como texto o como fecha interna. Todo se recalcula desde aca.
    var ts = (r[0] instanceof Date) ? r[0] : new Date(r[0]);
    var fechaStr, horaStr;
    if (!isNaN(ts.getTime())) {
      fechaStr = Utilities.formatDate(ts, TZ, "yyyy-MM-dd");
      horaStr = Utilities.formatDate(ts, TZ, "HH") + ":00";
      ultimo = Utilities.formatDate(ts, TZ, "yyyy-MM-dd HH:mm:ss");
    } else {
      // fallback: usar columnas fecha/hora crudas
      fechaStr = String(r[1]).substring(0, 10);
      horaStr = String(r[2]).substring(0, 2) + ":00";
      ultimo = String(r[0]);
    }

    if (fechaStr === hoyStr) hoy++;
    porZona[r[4]] = (porZona[r[4]] || 0) + 1;
    porGuardia[r[3]] = (porGuardia[r[3]] || 0) + 1;
    porHora[horaStr] = (porHora[horaStr] || 0) + 1;
  });

  return {
    ok: true,
    total: total,
    hoy: hoy,
    ultimo: ultimo,
    porZona: porZona,
    porGuardia: porGuardia,
    porHora: porHora
  };
}

// ------------------------- helpers -------------------------
function buscarGuardia_(usuario, clave) {
  var sh = SpreadsheetApp.getActive().getSheetByName('Usuarios');
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][1]).trim() === usuario &&
        String(data[i][2]).trim() === clave &&
        String(data[i][3]).trim().toLowerCase() === 'activo') {
      return { id: data[i][0], usuario: data[i][1] };
    }
  }
  return null;
}

function buscarZona_(codigo) {
  var sh = SpreadsheetApp.getActive().getSheetByName('Zonas');
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === codigo) {
      return {
        codigo_zona: data[i][0],
        nombre: data[i][1],
        lat: data[i][2],
        lng: data[i][3],
        radio_m: data[i][4]
      };
    }
  }
  return null;
}

function haversine_(lat1, lon1, lat2, lon2) {
  var R = 6371000; // metros
  var toRad = function (d) { return d * Math.PI / 180; };
  var dLat = toRad(lat2 - lat1);
  var dLon = toRad(lon2 - lon1);
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
          Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
