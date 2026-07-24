/**
 * Sistema de Monitoreo de Rondas de Vigilancia — Backend v2 (Google Apps Script)
 *
 * Modelo: teléfono COMPARTIDO, sin device binding. Identidad = PIN al iniciar
 * jornada + selfie por ronda. Jornada delimitada por botones Iniciar/Finalizar.
 * Fotos → Google Drive. Informes → email + pestañas de Sheets.
 *
 * Puesta en marcha (detalle en backend/README.md):
 *   1) Pegar este archivo, guardar.
 *   2) Correr setup() una vez (crea hojas, Config y carpeta de Drive).
 *   3) Completar en la hoja Config: supervisor_email.
 *   4) Implementar > Nueva implementación > Aplicación web
 *        Ejecutar como: Yo | Acceso: Cualquier usuario.
 *   5) Pegar la URL /exec en app/config.js y dashboard/config.js.
 */

// ---- Nombres de hojas y constantes --------------------------------------

const SH = {
  CONFIG: 'Config',
  VIGILANTES: 'Vigilantes',
  SECCIONES: 'Secciones',
  JORNADAS: 'Jornadas',
  REGISTROS: 'Registros',
  CONSIGNAS: 'Consignas',
  RESUMEN: 'ResumenJornadas',
  INTENTOS: 'IntentosLogin',
};

const MAX_INTENTOS_FALLIDOS = 5;
const MINUTOS_BLOQUEO = 10;

const CATEGORIAS_NOVEDAD_DEFAULT = [
  'intento_robo', 'puerta_abierta', 'luces_encendidas', 'aire_encendido',
  'equipos_encendidos', 'persona_no_autorizada', 'dano_infraestructura', 'otro'
];

// ---- Acceso a la planilla -----------------------------------------------

function getSS_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet_(nombre) {
  const ss = getSS_();
  return ss.getSheetByName(nombre) || ss.insertSheet(nombre);
}

/** Devuelve { headers, rows, col } donde col es un mapa nombre->índice. */
function leerHoja_(nombre) {
  const sheet = getSheet_(nombre);
  const data = sheet.getDataRange().getValues();
  const headers = data.length ? data[0] : [];
  const col = {};
  headers.forEach((h, i) => { col[String(h).trim()] = i; });
  return { sheet, headers, rows: data.slice(1), col };
}

// ---- Setup inicial (correr a mano una vez) ------------------------------

function setup() {
  const defs = {
    [SH.CONFIG]: ['clave', 'valor'],
    [SH.VIGILANTES]: ['id_vigilante', 'nombre', 'pin', 'rol', 'email', 'estado', 'foto_referencia_url'],
    [SH.SECCIONES]: ['codigo_seccion', 'nombre', 'lat', 'lng', 'radio_tolerancia_m', 'horario_desde', 'horario_hasta', 'rondas_requeridas'],
    [SH.JORNADAS]: ['id_jornada', 'id_vigilante', 'nombre', 'inicio', 'fin', 'estado'],
    [SH.REGISTROS]: ['timestamp_servidor', 'id_jornada', 'id_vigilante', 'codigo_seccion', 'pasada_nro', 'lat_capturada', 'lng_capturada', 'distancia_m', 'dentro_de_radio', 'dentro_de_horario', 'estado_alerta', 'tipo_novedad', 'comentario_novedad', 'foto_selfie_url', 'foto_area_url'],
    [SH.CONSIGNAS]: ['id_consigna', 'fecha', 'destino', 'tipo', 'titulo', 'descripcion', 'estado', 'cargada_por', 'marcada_por'],
    [SH.RESUMEN]: ['id_jornada', 'id_vigilante', 'nombre', 'inicio', 'fin', 'duracion_min', 'total_checkins', 'secciones_cubiertas', 'secciones_totales', 'cobertura_pct', 'novedades', 'alertas_rojas'],
    [SH.INTENTOS]: ['device_id', 'intentos_fallidos', 'bloqueado_hasta'],
  };

  Object.keys(defs).forEach((nombre) => {
    const sheet = getSheet_(nombre);
    if (sheet.getLastRow() === 0) sheet.appendRow(defs[nombre]);
  });

  // Config por defecto
  seedConfigSiVacio_('supervisor_email', '');
  seedConfigSiVacio_('categorias_novedad', CATEGORIAS_NOVEDAD_DEFAULT.join(','));
  seedConfigSiVacio_('drive_folder_id', '');

  // Datos de prueba mínimos si Vigilantes/Secciones están vacíos
  const vig = leerHoja_(SH.VIGILANTES);
  if (vig.rows.length === 0) {
    vig.sheet.appendRow(['V001', 'Juan Perez', '1234', 'guardia', '', 'activo', '']);
    vig.sheet.appendRow(['V002', 'Maria Gomez', '5678', 'guardia', '', 'activo', '']);
    vig.sheet.appendRow(['S001', 'Supervisor', '0000', 'supervisor', '', 'activo', '']);
  }
  const sec = leerHoja_(SH.SECCIONES);
  if (sec.rows.length === 0) {
    sec.sheet.appendRow(['A1', 'Portón Principal', -34.603722, -58.381592, 40, '', '', 3]);
    sec.sheet.appendRow(['A2', 'Depósito Norte', -34.602500, -58.380000, 40, '', '', 3]);
    sec.sheet.appendRow(['A3', 'Perímetro Sur', -34.605000, -58.383000, 40, '', '', 2]);
  }

  getDriveFolder_(); // crea la carpeta de fotos y guarda su id
  Logger.log('Setup v2 listo. Spreadsheet ID: ' + getSS_().getId());
}

function seedConfigSiVacio_(clave, valor) {
  if (getConfig_(clave) === null) setConfig_(clave, valor);
}

// ---- Config -------------------------------------------------------------

function getConfig_(clave) {
  const { rows, col } = leerHoja_(SH.CONFIG);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.clave]).trim() === clave) return rows[i][col.valor];
  }
  return null;
}

function setConfig_(clave, valor) {
  const { sheet, rows, col } = leerHoja_(SH.CONFIG);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.clave]).trim() === clave) {
      sheet.getRange(i + 2, col.valor + 1).setValue(valor);
      return;
    }
  }
  sheet.appendRow([clave, valor]);
}

// ---- Drive (fotos) ------------------------------------------------------

function getDriveFolder_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('DRIVE_FOLDER_ID') || getConfig_('drive_folder_id');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* recrear */ }
  }
  const folder = DriveApp.createFolder('Rondas - Evidencia Fotos');
  props.setProperty('DRIVE_FOLDER_ID', folder.getId());
  setConfig_('drive_folder_id', folder.getId());
  return folder;
}

function subirFotoDrive_(base64, nombre) {
  if (!base64) return '';
  try {
    const clean = String(base64).replace(/^data:image\/\w+;base64,/, '');
    const bytes = Utilities.base64Decode(clean);
    const blob = Utilities.newBlob(bytes, 'image/jpeg', nombre + '.jpg');
    const file = getDriveFolder_().createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return 'https://drive.google.com/file/d/' + file.getId() + '/view';
  } catch (e) {
    return 'ERROR_UPLOAD';
  }
}

// ---- Entry points -------------------------------------------------------

function doGet(e) {
  const data = e && e.parameter ? e.parameter.data : null;
  if (data === 'mapa') return jsonResponse_(dashboardMapa_());
  if (data === 'resumen') return jsonResponse_(dashboardResumen_());
  if (data === 'analitica') return jsonResponse_(dashboardAnalitica_(Number(e.parameter.dias) || 30));
  if (data === 'fotos') return jsonResponse_(dashboardFotos_(e.parameter));
  if (data === 'jornadas') return jsonResponse_(dashboardJornadas_(Number(e.parameter.dias) || 30));
  if (data === 'jornada_detalle') return jsonResponse_(dashboardJornadaDetalle_(e.parameter.id_jornada));
  return jsonResponse_({ ok: true, mensaje: 'Backend de rondas v2 activo' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents);
    switch (body.accion) {
      case 'login': return jsonResponse_(handleLogin_(body));
      case 'iniciar_jornada': return jsonResponse_(handleIniciarJornada_(body));
      case 'finalizar_jornada': return jsonResponse_(handleFinalizarJornada_(body));
      case 'checkin': return jsonResponse_(handleCheckin_(body));
      case 'marcar_consigna': return jsonResponse_(handleMarcarConsigna_(body));
      case 'cargar_consigna': return jsonResponse_(handleCargarConsigna_(body));
      case 'preguntar_ia': return jsonResponse_(handlePreguntarIA_(body));
      default: return jsonResponse_({ ok: false, error: 'accion_invalida' });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'error_servidor', detalle: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---- Identidad / bloqueo ------------------------------------------------

function buscarVigilantePorPin_(pin) {
  const { rows, col } = leerHoja_(SH.VIGILANTES);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.pin]) === String(pin)) {
      return {
        rowIndex: i + 2,
        id_vigilante: rows[i][col.id_vigilante],
        nombre: rows[i][col.nombre],
        rol: rows[i][col.rol] || 'guardia',
        email: rows[i][col.email] || '',
        estado: rows[i][col.estado],
      };
    }
  }
  return null;
}

function checkBloqueo_(deviceId) {
  if (!deviceId) return { bloqueado: false };
  const { rows, col } = leerHoja_(SH.INTENTOS);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.device_id]) === deviceId) {
      const hasta = rows[i][col.bloqueado_hasta];
      if (hasta && new Date(hasta) > new Date()) return { bloqueado: true, hasta };
      return { bloqueado: false };
    }
  }
  return { bloqueado: false };
}

function registrarIntentoFallido_(deviceId) {
  if (!deviceId) return;
  const { sheet, rows, col } = leerHoja_(SH.INTENTOS);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.device_id]) === deviceId) {
      const n = Number(rows[i][col.intentos_fallidos] || 0) + 1;
      sheet.getRange(i + 2, col.intentos_fallidos + 1).setValue(n);
      if (n >= MAX_INTENTOS_FALLIDOS) {
        sheet.getRange(i + 2, col.bloqueado_hasta + 1).setValue(new Date(Date.now() + MINUTOS_BLOQUEO * 60000));
      }
      return;
    }
  }
  sheet.appendRow([deviceId, 1, '']);
}

function resetIntentos_(deviceId) {
  if (!deviceId) return;
  const { sheet, rows, col } = leerHoja_(SH.INTENTOS);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.device_id]) === deviceId) {
      sheet.getRange(i + 2, col.intentos_fallidos + 1, 1, 2).setValues([[0, '']]);
      return;
    }
  }
}

/** Valida PIN + bloqueo. Devuelve {vigilante} o {error}. */
function autenticar_(body) {
  const pin = String(body.pin || '');
  const deviceId = String(body.device_id || '');
  if (!pin) return { error: 'faltan_datos' };

  const bloqueo = checkBloqueo_(deviceId);
  if (bloqueo.bloqueado) return { error: 'dispositivo_bloqueado', bloqueado_hasta: bloqueo.hasta };

  const vigilante = buscarVigilantePorPin_(pin);
  if (!vigilante) { registrarIntentoFallido_(deviceId); return { error: 'pin_invalido' }; }
  if (vigilante.estado !== 'activo') return { error: 'vigilante_inactivo' };

  resetIntentos_(deviceId);
  return { vigilante };
}

// ---- Login (para vista supervisor en la app) ----------------------------

function handleLogin_(body) {
  const auth = autenticar_(body);
  if (auth.error) return { ok: false, error: auth.error, bloqueado_hasta: auth.bloqueado_hasta };
  return {
    ok: true,
    vigilante: {
      id_vigilante: auth.vigilante.id_vigilante,
      nombre: auth.vigilante.nombre,
      rol: auth.vigilante.rol,
    },
  };
}

// ---- Jornadas -----------------------------------------------------------

function handleIniciarJornada_(body) {
  const auth = autenticar_(body);
  if (auth.error) return { ok: false, error: auth.error, bloqueado_hasta: auth.bloqueado_hasta };
  const v = auth.vigilante;

  // ¿Ya tiene una jornada abierta? La reanudamos.
  const abierta = jornadaAbiertaDeVigilante_(v.id_vigilante);
  const idJornada = abierta || crearJornada_(v);

  return {
    ok: true,
    id_jornada: idJornada,
    reanudada: !!abierta,
    vigilante: { id_vigilante: v.id_vigilante, nombre: v.nombre, rol: v.rol },
    consignas: consignasDelDia_(v.id_vigilante),
    secciones: seccionesResumen_(),
  };
}

function jornadaAbiertaDeVigilante_(idVig) {
  const { rows, col } = leerHoja_(SH.JORNADAS);
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][col.id_vigilante]) === String(idVig) && rows[i][col.estado] === 'abierta') {
      return rows[i][col.id_jornada];
    }
  }
  return null;
}

function estadoJornada_(idJornada) {
  const { rows, col } = leerHoja_(SH.JORNADAS);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.id_jornada]) === idJornada) return rows[i][col.estado];
  }
  return null;
}

function crearJornada_(v) {
  const id = 'J' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  getSheet_(SH.JORNADAS).appendRow([id, v.id_vigilante, v.nombre, new Date(), '', 'abierta']);
  return id;
}

function handleFinalizarJornada_(body) {
  const auth = autenticar_(body);
  if (auth.error) return { ok: false, error: auth.error };
  const idJornada = String(body.id_jornada || '');
  if (!idJornada) return { ok: false, error: 'faltan_datos' };

  const { sheet, rows, col } = leerHoja_(SH.JORNADAS);
  let jornadaRow = -1, inicio = null;
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.id_jornada]) === idJornada) {
      jornadaRow = i + 2; inicio = rows[i][col.inicio]; break;
    }
  }
  if (jornadaRow === -1) return { ok: false, error: 'jornada_inexistente' };

  const fin = new Date();
  sheet.getRange(jornadaRow, col.fin + 1).setValue(fin);
  sheet.getRange(jornadaRow, col.estado + 1).setValue('cerrada');

  const resumen = construirResumenJornada_(idJornada, auth.vigilante, inicio, fin);
  guardarResumenJornada_(resumen);
  enviarEmailResumenJornada_(resumen);

  return { ok: true, resumen };
}

// ---- Check-in -----------------------------------------------------------

// Código especial: incidente reportado FUERA de una sección (ej. caminando
// entre dos puntos). No cuenta como pasada de ronda ni valida radio/horario.
const CODIGO_INCIDENTE_LIBRE = 'LIBRE';

function nombreSeccionAmigable_(cod, mapaNombres) {
  if (mapaNombres && mapaNombres[cod]) return mapaNombres[cod];
  if (cod === CODIGO_INCIDENTE_LIBRE) return 'Incidente en tránsito';
  return cod;
}

function handleCheckin_(body) {
  const auth = autenticar_(body);
  if (auth.error) return { ok: false, error: auth.error, bloqueado_hasta: auth.bloqueado_hasta };
  const v = auth.vigilante;

  const idJornada = String(body.id_jornada || '');
  const codigo = String(body.codigo_seccion || '');
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (!idJornada || !codigo || isNaN(lat) || isNaN(lng)) return { ok: false, error: 'faltan_datos' };

  const estado = estadoJornada_(idJornada);
  if (estado === null) return { ok: false, error: 'jornada_inexistente' };
  if (estado !== 'abierta') return { ok: false, error: 'jornada_cerrada' };

  const esIncidenteLibre = codigo === CODIGO_INCIDENTE_LIBRE;
  let seccion, distancia, dentroDeRadio, dentroDeHorario;

  if (esIncidenteLibre) {
    seccion = { codigo_seccion: CODIGO_INCIDENTE_LIBRE, nombre: 'Incidente en tránsito', rondas_requeridas: 0 };
    distancia = 0;
    dentroDeRadio = true;
    dentroDeHorario = true;
  } else {
    seccion = buscarSeccion_(codigo);
    if (!seccion) return { ok: false, error: 'seccion_invalida' };
    distancia = haversineMetros_(lat, lng, seccion.lat, seccion.lng);
    dentroDeRadio = distancia <= seccion.radio_tolerancia_m;
    dentroDeHorario = estaEnHorario_(seccion.horario_desde, seccion.horario_hasta);
  }

  const tipoNovedad = String(body.tipo_novedad || 'ok');
  const comentario = String(body.comentario_novedad || '');
  const hayNovedad = tipoNovedad && tipoNovedad !== 'ok';

  const estadoAlerta = calcularAlerta_(dentroDeRadio, dentroDeHorario, hayNovedad, tipoNovedad);

  const pasadaNro = esIncidenteLibre ? 0 : contarPasadas_(idJornada, codigo) + 1;

  const fotoArea = subirFotoDrive_(body.foto_area, `${idJornada}_${codigo}_area_${pasadaNro}`);
  const fotoSelfie = subirFotoDrive_(body.foto_selfie, `${idJornada}_${codigo}_selfie_${pasadaNro}`);

  getSheet_(SH.REGISTROS).appendRow([
    new Date(), idJornada, v.id_vigilante, codigo, pasadaNro,
    lat, lng, Math.round(distancia), dentroDeRadio, dentroDeHorario,
    estadoAlerta, hayNovedad ? tipoNovedad : 'ok', comentario, fotoSelfie, fotoArea,
  ]);

  return {
    ok: true,
    es_incidente_libre: esIncidenteLibre,
    seccion: seccion.nombre,
    distancia_m: Math.round(distancia),
    dentro_de_radio: dentroDeRadio,
    dentro_de_horario: dentroDeHorario,
    estado_alerta: estadoAlerta,
    pasada_nro: pasadaNro,
    rondas_requeridas: seccion.rondas_requeridas,
    progreso_texto: esIncidenteLibre ? 'Incidente registrado' : (pasadaNro + '/' + seccion.rondas_requeridas),
  };
}

function contarPasadas_(idJornada, codigo) {
  const { rows, col } = leerHoja_(SH.REGISTROS);
  let n = 0;
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.id_jornada]) === idJornada && String(rows[i][col.codigo_seccion]) === codigo) n++;
  }
  return n;
}

function buscarSeccion_(codigo) {
  const { rows, col } = leerHoja_(SH.SECCIONES);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.codigo_seccion]) === codigo) {
      return {
        codigo_seccion: codigo,
        nombre: rows[i][col.nombre],
        lat: Number(rows[i][col.lat]),
        lng: Number(rows[i][col.lng]),
        radio_tolerancia_m: Number(rows[i][col.radio_tolerancia_m]),
        horario_desde: rows[i][col.horario_desde],
        horario_hasta: rows[i][col.horario_hasta],
        rondas_requeridas: Number(rows[i][col.rondas_requeridas]) || 1,
      };
    }
  }
  return null;
}

function calcularAlerta_(dentroDeRadio, dentroDeHorario, hayNovedad, tipoNovedad) {
  const criticas = ['intento_robo', 'persona_no_autorizada', 'dano_infraestructura'];
  // tipoNovedad puede traer varias categorías separadas por coma.
  const tipos = String(tipoNovedad || '').split(',').map((t) => t.trim());
  if (hayNovedad && tipos.some((t) => criticas.indexOf(t) !== -1)) return 'rojo';

  let negativos = (dentroDeRadio ? 0 : 1) + (dentroDeHorario ? 0 : 1) + (hayNovedad ? 1 : 0);
  if (negativos === 0) return 'verde';
  if (negativos === 1) return 'amarillo';
  return 'rojo';
}

// ---- Geo / horario ------------------------------------------------------

function haversineMetros_(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function estaEnHorario_(desde, hasta) {
  if (!desde || !hasta) return true;
  const ahora = new Date();
  const m = ahora.getHours() * 60 + ahora.getMinutes();
  const d = horaAMinutos_(desde), h = horaAMinutos_(hasta);
  if (d === null || h === null) return true;
  return d <= h ? (m >= d && m <= h) : (m >= d || m <= h);
}

function horaAMinutos_(v) {
  if (v instanceof Date) return v.getHours() * 60 + v.getMinutes();
  const p = String(v).split(':');
  if (p.length < 2) return null;
  const h = Number(p[0]), m = Number(p[1]);
  return (isNaN(h) || isNaN(m)) ? null : h * 60 + m;
}

// ---- Consignas ----------------------------------------------------------

function consignasDelDia_(idVig) {
  const { rows, col } = leerHoja_(SH.CONSIGNAS);
  const hoy = fechaSoloDia_(new Date());
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const fecha = fechaSoloDia_(new Date(rows[i][col.fecha]));
    const destino = String(rows[i][col.destino] || 'todos');
    if (fecha === hoy && (destino === 'todos' || destino === String(idVig))) {
      out.push({
        id_consigna: rows[i][col.id_consigna],
        tipo: rows[i][col.tipo],
        titulo: rows[i][col.titulo],
        descripcion: rows[i][col.descripcion],
        estado: rows[i][col.estado] || 'pendiente',
      });
    }
  }
  return out;
}

function handleMarcarConsigna_(body) {
  const auth = autenticar_(body);
  if (auth.error) return { ok: false, error: auth.error };
  const id = String(body.id_consigna || '');
  const { sheet, rows, col } = leerHoja_(SH.CONSIGNAS);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.id_consigna]) === id) {
      sheet.getRange(i + 2, col.estado + 1).setValue('hecha');
      sheet.getRange(i + 2, col.marcada_por + 1).setValue(auth.vigilante.id_vigilante);
      return { ok: true };
    }
  }
  return { ok: false, error: 'consigna_inexistente' };
}

function handleCargarConsigna_(body) {
  const auth = autenticar_(body);
  if (auth.error) return { ok: false, error: auth.error };
  if (auth.vigilante.rol !== 'supervisor') return { ok: false, error: 'no_autorizado' };

  const id = 'C' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  const fecha = body.fecha ? new Date(body.fecha) : new Date();
  getSheet_(SH.CONSIGNAS).appendRow([
    id, fecha, String(body.destino || 'todos'), String(body.tipo || 'info'),
    String(body.titulo || ''), String(body.descripcion || ''), 'pendiente',
    auth.vigilante.id_vigilante, '',
  ]);
  return { ok: true, id_consigna: id };
}

// ---- Resumen de jornada + email -----------------------------------------

function construirResumenJornada_(idJornada, vigilante, inicio, fin) {
  const { rows, col } = leerHoja_(SH.REGISTROS);
  const secciones = seccionesResumen_();
  const porSeccion = {};
  secciones.forEach((s) => { porSeccion[s.codigo_seccion] = { nombre: s.nombre, requeridas: s.rondas_requeridas, hechas: 0 }; });

  const novedades = [];
  let alertasRojas = 0, totalCheckins = 0;

  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.id_jornada]) !== idJornada) continue;
    totalCheckins++;
    const cod = String(rows[i][col.codigo_seccion]);
    if (porSeccion[cod]) porSeccion[cod].hechas++;
    if (rows[i][col.estado_alerta] === 'rojo') alertasRojas++;
    const tipo = String(rows[i][col.tipo_novedad] || 'ok');
    if (tipo && tipo !== 'ok') {
      novedades.push({ seccion: cod, tipo, comentario: rows[i][col.comentario_novedad], hora: rows[i][col.timestamp_servidor] });
    }
  }

  const cubiertas = Object.keys(porSeccion).filter((c) => porSeccion[c].hechas >= porSeccion[c].requeridas).length;
  const total = Object.keys(porSeccion).length;
  const cobertura = total ? Math.round((cubiertas / total) * 100) : 0;
  const dur = inicio ? Math.round((new Date(fin) - new Date(inicio)) / 60000) : 0;

  return {
    id_jornada: idJornada, id_vigilante: vigilante.id_vigilante, nombre: vigilante.nombre,
    inicio, fin, duracion_min: dur, total_checkins: totalCheckins,
    secciones_cubiertas: cubiertas, secciones_totales: total, cobertura_pct: cobertura,
    detalle_secciones: porSeccion, novedades, alertas_rojas: alertasRojas,
  };
}

function guardarResumenJornada_(r) {
  const novTexto = r.novedades.map((n) => `${n.seccion}:${n.tipo}`).join(' | ');
  getSheet_(SH.RESUMEN).appendRow([
    r.id_jornada, r.id_vigilante, r.nombre, r.inicio, r.fin, r.duracion_min,
    r.total_checkins, r.secciones_cubiertas, r.secciones_totales, r.cobertura_pct,
    novTexto, r.alertas_rojas,
  ]);
}

function enviarEmailResumenJornada_(r) {
  const email = getConfig_('supervisor_email');
  if (!email) return;

  const filasSec = Object.keys(r.detalle_secciones).map((c) => {
    const s = r.detalle_secciones[c];
    const ok = s.hechas >= s.requeridas;
    return `<tr><td>${s.nombre}</td><td style="text-align:center">${s.hechas}/${s.requeridas}</td>` +
      `<td style="text-align:center">${ok ? '✅' : '⚠️'}</td></tr>`;
  }).join('');

  const filasNov = r.novedades.length
    ? r.novedades.map((n) => `<li><b>${n.seccion}</b> — ${n.tipo}${n.comentario ? ': ' + n.comentario : ''}</li>`).join('')
    : '<li>Sin novedades. Todo OK.</li>';

  const html =
    `<h2>Resumen de jornada — ${r.nombre}</h2>` +
    `<p>Jornada <b>${r.id_jornada}</b><br>` +
    `Inicio: ${r.inicio}<br>Fin: ${r.fin}<br>Duración: ${r.duracion_min} min</p>` +
    `<p><b>Cobertura:</b> ${r.secciones_cubiertas}/${r.secciones_totales} secciones (${r.cobertura_pct}%)<br>` +
    `<b>Check-ins:</b> ${r.total_checkins} &nbsp; <b>Alertas rojas:</b> ${r.alertas_rojas}</p>` +
    `<table border="1" cellpadding="6" cellspacing="0"><tr><th>Sección</th><th>Pasadas</th><th>OK</th></tr>${filasSec}</table>` +
    `<h3>Novedades</h3><ul>${filasNov}</ul>`;

  MailApp.sendEmail({ to: email, subject: `Ronda — Resumen jornada de ${r.nombre} (${r.cobertura_pct}% cobertura)`, htmlBody: html });
}

// ---- Informes periódicos (correr manual o por trigger de tiempo) --------

function generarInformeSemanal() { return generarInformePeriodo_('semanal', 7); }
function generarInformeMensual() { return generarInformePeriodo_('mensual', 30); }
function generarInformeGeneral() { return generarInformePeriodo_('general', 3650); }

function generarInformePeriodo_(nombre, dias) {
  const desde = new Date(Date.now() - dias * 86400000);
  const { rows, col } = leerHoja_(SH.RESUMEN);

  const porGuardia = {};
  for (let i = 0; i < rows.length; i++) {
    if (new Date(rows[i][col.fin]) < desde) continue;
    const g = String(rows[i][col.nombre]);
    porGuardia[g] = porGuardia[g] || { jornadas: 0, coberturaSum: 0, alertas: 0 };
    porGuardia[g].jornadas++;
    porGuardia[g].coberturaSum += Number(rows[i][col.cobertura_pct] || 0);
    porGuardia[g].alertas += Number(rows[i][col.alertas_rojas] || 0);
  }

  const patrones = detectarPatrones_(desde);

  const filasG = Object.keys(porGuardia).map((g) => {
    const d = porGuardia[g];
    return `<tr><td>${g}</td><td style="text-align:center">${d.jornadas}</td>` +
      `<td style="text-align:center">${Math.round(d.coberturaSum / d.jornadas)}%</td>` +
      `<td style="text-align:center">${d.alertas}</td></tr>`;
  }).join('') || '<tr><td colspan="4">Sin datos en el período.</td></tr>';

  const filasP = patrones.length
    ? patrones.map((p) => `<li><b>${p.diaSemana}</b> — ${p.seccion} — ${p.tipo}: ${p.ocurrencias} veces</li>`).join('')
    : '<li>No se detectaron patrones recurrentes.</li>';

  const html =
    `<h2>Informe ${nombre} de rondas</h2><p>Desde ${desde.toLocaleDateString()} hasta hoy.</p>` +
    `<h3>Por guardia</h3><table border="1" cellpadding="6" cellspacing="0">` +
    `<tr><th>Guardia</th><th>Jornadas</th><th>Cobertura prom.</th><th>Alertas rojas</th></tr>${filasG}</table>` +
    `<h3>Patrones recurrentes (novedades por día de semana + área)</h3><ul>${filasP}</ul>`;

  const email = getConfig_('supervisor_email');
  if (email) MailApp.sendEmail({ to: email, subject: `Ronda — Informe ${nombre}`, htmlBody: html });

  const hojaNombre = 'Informe_' + nombre;
  const sheet = getSS_().getSheetByName(hojaNombre) || getSS_().insertSheet(hojaNombre);
  sheet.clear();
  sheet.appendRow(['Generado', new Date()]);
  sheet.appendRow(['Guardia', 'Jornadas', 'Cobertura prom %', 'Alertas rojas']);
  Object.keys(porGuardia).forEach((g) => {
    const d = porGuardia[g];
    sheet.appendRow([g, d.jornadas, Math.round(d.coberturaSum / d.jornadas), d.alertas]);
  });
  sheet.appendRow([]);
  sheet.appendRow(['Patrón (día)', 'Sección', 'Tipo', 'Ocurrencias']);
  patrones.forEach((p) => sheet.appendRow([p.diaSemana, p.seccion, p.tipo, p.ocurrencias]));

  return { ok: true, patrones: patrones.length };
}

/** Agrupa novedades por (día de semana + sección + tipo) y devuelve las recurrentes. */
function detectarPatrones_(desde) {
  const { rows, col } = leerHoja_(SH.REGISTROS);
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const conteo = {};
  for (let i = 0; i < rows.length; i++) {
    const ts = new Date(rows[i][col.timestamp_servidor]);
    if (ts < desde) continue;
    // Cada registro puede tener varias novedades separadas por coma: contamos cada una.
    const tipos = String(rows[i][col.tipo_novedad] || '').split(',').map((t) => t.trim()).filter((t) => t && t !== 'ok');
    tipos.forEach((tipo) => {
      const clave = dias[ts.getDay()] + '||' + rows[i][col.codigo_seccion] + '||' + tipo;
      conteo[clave] = (conteo[clave] || 0) + 1;
    });
  }
  return Object.keys(conteo)
    .filter((k) => conteo[k] >= 2)
    .map((k) => { const p = k.split('||'); return { diaSemana: p[0], seccion: p[1], tipo: p[2], ocurrencias: conteo[k] }; })
    .sort((a, b) => b.ocurrencias - a.ocurrencias);
}

// ---- Datos para el dashboard (doGet) ------------------------------------

function seccionesResumen_() {
  const { rows, col } = leerHoja_(SH.SECCIONES);
  return rows.map((r) => ({
    codigo_seccion: String(r[col.codigo_seccion]),
    nombre: r[col.nombre],
    lat: Number(r[col.lat]),
    lng: Number(r[col.lng]),
    rondas_requeridas: Number(r[col.rondas_requeridas]) || 1,
  }));
}

function fechaSoloDia_(d) {
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/** Estado del mapa: por sección, pasadas hechas HOY vs requeridas + peor alerta. */
function dashboardMapa_() {
  const secciones = seccionesResumen_();
  const { rows, col } = leerHoja_(SH.REGISTROS);
  const hoy = fechaSoloDia_(new Date());

  const estado = {};
  secciones.forEach((s) => { estado[s.codigo_seccion] = { hechas: 0, peor: 'verde', ultima: null }; });

  const rank = { verde: 0, amarillo: 1, rojo: 2 };
  for (let i = 0; i < rows.length; i++) {
    if (fechaSoloDia_(new Date(rows[i][col.timestamp_servidor])) !== hoy) continue;
    const cod = String(rows[i][col.codigo_seccion]);
    if (!estado[cod]) continue;
    estado[cod].hechas++;
    const al = String(rows[i][col.estado_alerta] || 'verde');
    if (rank[al] > rank[estado[cod].peor]) estado[cod].peor = al;
    estado[cod].ultima = rows[i][col.timestamp_servidor];
  }

  const puntos = secciones.map((s) => {
    const e = estado[s.codigo_seccion];
    const req = s.rondas_requeridas;
    return {
      codigo_seccion: s.codigo_seccion, nombre: s.nombre, lat: s.lat, lng: s.lng,
      requeridas: req, hechas: e.hechas,
      progreso: Math.min(1, req ? e.hechas / req : 0),
      completa: e.hechas >= req,
      alerta: e.peor, ultima: e.ultima,
    };
  });
  return { ok: true, fecha: hoy, puntos };
}

function dashboardResumen_() {
  const { rows: jr, col: jc } = leerHoja_(SH.JORNADAS);
  const hoy = fechaSoloDia_(new Date());
  let abiertas = 0, hoyCount = 0;
  for (let i = 0; i < jr.length; i++) {
    if (jr[i][jc.estado] === 'abierta') abiertas++;
    if (jr[i][jc.inicio] && fechaSoloDia_(new Date(jr[i][jc.inicio])) === hoy) hoyCount++;
  }
  const mapa = dashboardMapa_();
  const completas = mapa.puntos.filter((p) => p.completa).length;
  return { ok: true, jornadas_abiertas: abiertas, jornadas_hoy: hoyCount, secciones_completas: completas, secciones_totales: mapa.puntos.length, puntos: mapa.puntos };
}

/** Analítica agregada de los últimos N días: rankings + heatmap horario + hallazgos. */
function dashboardAnalitica_(dias) {
  dias = dias || 30;
  const desde = new Date(Date.now() - dias * 86400000);

  const { rows: vr, col: vc } = leerHoja_(SH.VIGILANTES);
  const nombreGuardia = {};
  vr.forEach((r) => { nombreGuardia[String(r[vc.id_vigilante])] = r[vc.nombre]; });

  const { rows: sr, col: sc } = leerHoja_(SH.SECCIONES);
  const nombreSeccion = {};
  sr.forEach((r) => { nombreSeccion[String(r[sc.codigo_seccion])] = r[sc.nombre]; });

  const { rows, col } = leerHoja_(SH.REGISTROS);

  const porGuardia = {}, porSeccion = {}, porHora = {}, porCategoria = {};
  let totalCheckins = 0, totalNovedades = 0, totalRojas = 0, totalAmarillas = 0;
  const eventos = [];

  for (let i = 0; i < rows.length; i++) {
    const ts = new Date(rows[i][col.timestamp_servidor]);
    if (!rows[i][col.timestamp_servidor] || ts < desde) continue;
    totalCheckins++;

    const idVig = String(rows[i][col.id_vigilante]);
    const cod = String(rows[i][col.codigo_seccion]);
    const alerta = String(rows[i][col.estado_alerta] || 'verde');
    const tipos = String(rows[i][col.tipo_novedad] || '').split(',').map((t) => t.trim()).filter((t) => t && t !== 'ok');
    const hayNovedad = tipos.length > 0;

    if (alerta === 'rojo') totalRojas++;
    if (alerta === 'amarillo') totalAmarillas++;
    if (hayNovedad) totalNovedades++;

    porGuardia[idVig] = porGuardia[idVig] || { id_vigilante: idVig, nombre: nombreGuardia[idVig] || idVig, checkins: 0, novedades: 0, rojas: 0, amarillas: 0 };
    porGuardia[idVig].checkins++;
    if (hayNovedad) porGuardia[idVig].novedades++;
    if (alerta === 'rojo') porGuardia[idVig].rojas++;
    if (alerta === 'amarillo') porGuardia[idVig].amarillas++;

    porSeccion[cod] = porSeccion[cod] || { codigo_seccion: cod, nombre: nombreSeccionAmigable_(cod, nombreSeccion), checkins: 0, novedades: 0, rojas: 0, amarillas: 0 };
    porSeccion[cod].checkins++;
    if (hayNovedad) porSeccion[cod].novedades++;
    if (alerta === 'rojo') porSeccion[cod].rojas++;
    if (alerta === 'amarillo') porSeccion[cod].amarillas++;

    const hora = ts.getHours();
    porHora[hora] = porHora[hora] || { hora, checkins: 0, incidentes: 0 };
    porHora[hora].checkins++;
    if (hayNovedad || alerta !== 'verde') porHora[hora].incidentes++;

    tipos.forEach((t) => { porCategoria[t] = (porCategoria[t] || 0) + 1; });

    if (hayNovedad) {
      eventos.push({
        timestamp: rows[i][col.timestamp_servidor],
        guardia: nombreGuardia[idVig] || idVig,
        seccion: nombreSeccionAmigable_(cod, nombreSeccion),
        tipo: tipos.join(', '),
        comentario: rows[i][col.comentario_novedad] || '',
        alerta,
      });
    }
  }

  const score_ = (o) => o.rojas * 3 + o.amarillas * 1.5 + o.novedades;
  const rankingGuardias = Object.values(porGuardia).sort((a, b) => score_(b) - score_(a));
  const rankingAreas = Object.values(porSeccion).sort((a, b) => score_(b) - score_(a));

  const heatmapHorario = [];
  for (let h = 0; h < 24; h++) heatmapHorario.push(porHora[h] || { hora: h, checkins: 0, incidentes: 0 });
  const horaCritica = heatmapHorario.slice().sort((a, b) => b.incidentes - a.incidentes)[0];

  const topCategorias = Object.keys(porCategoria)
    .map((t) => ({ tipo: t, ocurrencias: porCategoria[t] }))
    .sort((a, b) => b.ocurrencias - a.ocurrencias);

  eventos.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return {
    ok: true,
    periodo_dias: dias,
    desde: fechaSoloDia_(desde),
    hasta: fechaSoloDia_(new Date()),
    resumen: {
      total_checkins: totalCheckins,
      total_novedades: totalNovedades,
      alertas_rojas: totalRojas,
      alertas_amarillas: totalAmarillas,
      guardia_critico: rankingGuardias[0] ? rankingGuardias[0].nombre : null,
      area_critica: rankingAreas[0] ? rankingAreas[0].nombre : null,
      horario_critico: horaCritica && horaCritica.incidentes > 0 ? (String(horaCritica.hora).padStart(2, '0') + ':00') : null,
    },
    ranking_guardias: rankingGuardias,
    ranking_areas: rankingAreas,
    heatmap_horario: heatmapHorario,
    top_categorias: topCategorias,
    eventos_recientes: eventos.slice(0, 25),
    patrones: detectarPatrones_(desde),
  };
}

// ---- Datos simulados para demo (30 días) --------------------------------
//
// Genera jornadas, check-ins y resúmenes de demostración directamente en la
// planilla, marcados con el prefijo "DEMO-" en id_jornada para poder
// identificarlos y borrarlos después. NO envía emails. Correr a mano desde
// el editor de Apps Script: seleccionar "generarDatosSimulados" > Ejecutar.
// Para quitarlos: correr "borrarDatosSimulados".

function generarDatosSimulados() {
  return generarDatosSimulados_(30);
}

function generarDatosSimulados_(dias) {
  dias = dias || 30;
  const guardias = asegurarGuardiasDemo_();
  const secciones = asegurarSeccionesDemo_();
  const tz = Session.getScriptTimeZone();

  const filasJornadas = [], filasRegistros = [], filasResumen = [];
  const ahora = new Date();

  for (let d = dias - 1; d >= 0; d--) {
    const fecha = new Date(ahora.getTime() - d * 86400000);
    const diaSemana = fecha.getDay();

    guardias.forEach((g, gi) => {
      if (Math.random() < 0.15) return; // día franco, simula turnos rotativos

      const turnoNoche = gi % 2 === 1;
      const horaInicio = turnoNoche ? (18 + Math.floor(Math.random() * 2)) : (6 + Math.floor(Math.random() * 2));
      const duracionHoras = 8 + Math.random() * 1.5;

      const inicio = new Date(fecha);
      inicio.setHours(horaInicio, Math.floor(Math.random() * 60), 0, 0);
      const fin = new Date(inicio.getTime() + duracionHoras * 3600000);

      const idJornada = 'DEMO-' + Utilities.formatDate(inicio, tz, 'yyyyMMdd-HHmmss') + '-' + g.id_vigilante;
      filasJornadas.push([idJornada, g.id_vigilante, g.nombre, inicio, fin, 'cerrada']);

      let totalCheckins = 0, novedadesCount = 0, alertasRojas = 0;
      const cobertura = {};

      secciones.forEach((s, si) => {
        cobertura[s.codigo_seccion] = { hechas: 0, requeridas: s.rondas_requeridas };

        for (let p = 1; p <= s.rondas_requeridas; p++) {
          const fraccion = (p - 0.5) / s.rondas_requeridas + (Math.random() - 0.5) * 0.05;
          const ts = new Date(inicio.getTime() + fraccion * (fin - inicio));
          const horaTS = ts.getHours();

          // Patrones deliberados para que el dashboard tenga algo que mostrar:
          // - la 2da sección de la lista tiene incidentes nocturnos los viernes/sábados
          // - el 3er guardia de la lista es más propenso a novedades en general
          const esPatronNocturnoSeccion = si === 1 && (horaTS >= 22 || horaTS < 2) && (diaSemana === 5 || diaSemana === 6);
          const esGuardiaProblematico = gi === 2;

          let probNovedad = 0.06;
          if (esPatronNocturnoSeccion) probNovedad = 0.75;
          if (esGuardiaProblematico) probNovedad += 0.18;

          let tipoNovedad = 'ok';
          if (Math.random() < probNovedad) {
            if (esPatronNocturnoSeccion) {
              tipoNovedad = Math.random() < 0.7 ? 'aire_encendido' : 'luces_encendidas';
            } else {
              const pool = ['puerta_abierta', 'luces_encendidas', 'aire_encendido', 'equipos_encendidos', 'otro'];
              tipoNovedad = pool[Math.floor(Math.random() * pool.length)];
              if (Math.random() < 0.03) tipoNovedad = 'persona_no_autorizada';
            }
          }

          const dentroDeRadio = Math.random() < 0.94;
          const dentroDeHorario = true;
          const hayNovedad = tipoNovedad !== 'ok';
          const estadoAlerta = calcularAlerta_(dentroDeRadio, dentroDeHorario, hayNovedad, tipoNovedad);

          const distancia = dentroDeRadio
            ? Math.round(Math.random() * s.radio_tolerancia_m * 0.8)
            : Math.round(s.radio_tolerancia_m + Math.random() * 40);

          filasRegistros.push([
            ts, idJornada, g.id_vigilante, s.codigo_seccion, p,
            s.lat + (Math.random() - 0.5) * 0.0006, s.lng + (Math.random() - 0.5) * 0.0006,
            distancia, dentroDeRadio, dentroDeHorario, estadoAlerta,
            tipoNovedad, hayNovedad ? 'Generado por simulación de demo' : '', '', '',
          ]);

          totalCheckins++;
          cobertura[s.codigo_seccion].hechas++;
          if (hayNovedad) novedadesCount++;
          if (estadoAlerta === 'rojo') alertasRojas++;
        }
      });

      const cubiertas = Object.keys(cobertura).filter((c) => cobertura[c].hechas >= cobertura[c].requeridas).length;
      const totalSec = Object.keys(cobertura).length;
      const coberturaPct = totalSec ? Math.round((cubiertas / totalSec) * 100) : 0;
      const duracionMin = Math.round((fin - inicio) / 60000);

      filasResumen.push([
        idJornada, g.id_vigilante, g.nombre, inicio, fin, duracionMin,
        totalCheckins, cubiertas, totalSec, coberturaPct, novedadesCount + ' novedades', alertasRojas,
      ]);
    });
  }

  if (filasJornadas.length) appendFilas_(SH.JORNADAS, filasJornadas);
  if (filasRegistros.length) appendFilas_(SH.REGISTROS, filasRegistros);
  if (filasResumen.length) appendFilas_(SH.RESUMEN, filasResumen);

  Logger.log(`Demo generada: ${filasJornadas.length} jornadas, ${filasRegistros.length} registros.`);
  return { ok: true, jornadas: filasJornadas.length, registros: filasRegistros.length };
}

function borrarDatosSimulados() {
  [SH.JORNADAS, SH.REGISTROS, SH.RESUMEN].forEach((nombre) => {
    const { sheet, rows, col } = leerHoja_(nombre);
    const conservar = rows.filter((r) => !String(r[col.id_jornada]).startsWith('DEMO-'));
    sheet.getRange(2, 1, Math.max(rows.length, 1), sheet.getLastColumn()).clearContent();
    if (conservar.length) sheet.getRange(2, 1, conservar.length, conservar[0].length).setValues(conservar);
  });
  Logger.log('Datos simulados (DEMO-) eliminados.');
  return { ok: true };
}

function appendFilas_(nombreHoja, filas) {
  const sheet = getSheet_(nombreHoja);
  const fila0 = sheet.getLastRow() + 1;
  sheet.getRange(fila0, 1, filas.length, filas[0].length).setValues(filas);
}

function asegurarGuardiasDemo_() {
  const { sheet, rows, col } = leerHoja_(SH.VIGILANTES);
  const idsExistentes = rows.map((r) => String(r[col.id_vigilante]));
  const demo = [
    { id: 'VD01', nombre: 'Ana Torres', pin: '9001' },
    { id: 'VD02', nombre: 'Carlos Ruiz', pin: '9002' },
    { id: 'VD03', nombre: 'Lucía Fernández', pin: '9003' },
  ];
  demo.forEach((d) => {
    if (idsExistentes.indexOf(d.id) === -1) {
      sheet.appendRow([d.id, d.nombre, d.pin, 'guardia', '', 'activo', '']);
    }
  });
  const { rows: rows2, col: col2 } = leerHoja_(SH.VIGILANTES);
  return rows2.filter((r) => r[col2.rol] === 'guardia').map((r) => ({ id_vigilante: String(r[col2.id_vigilante]), nombre: r[col2.nombre] }));
}

function asegurarSeccionesDemo_() {
  const { sheet, rows, col } = leerHoja_(SH.SECCIONES);
  const idsExistentes = rows.map((r) => String(r[col.codigo_seccion]));
  const refLat = rows.length ? Number(rows[0][col.lat]) || -34.603722 : -34.603722;
  const refLng = rows.length ? Number(rows[0][col.lng]) || -58.381592 : -58.381592;
  const demo = [
    { codigo: 'A4', nombre: 'Estacionamiento', lat: refLat + 0.0009, lng: refLng + 0.0006, radio: 40, rondas: 2 },
    { codigo: 'A5', nombre: 'Oficinas Administrativas', lat: refLat - 0.0007, lng: refLng - 0.0005, radio: 35, rondas: 3 },
  ];
  demo.forEach((s) => {
    if (idsExistentes.indexOf(s.codigo) === -1) {
      sheet.appendRow([s.codigo, s.nombre, s.lat, s.lng, s.radio, '', '', s.rondas]);
    }
  });
  return seccionesCompletas_();
}

function seccionesCompletas_() {
  const { rows, col } = leerHoja_(SH.SECCIONES);
  return rows.map((r) => ({
    codigo_seccion: String(r[col.codigo_seccion]),
    nombre: r[col.nombre],
    lat: Number(r[col.lat]),
    lng: Number(r[col.lng]),
    radio_tolerancia_m: Number(r[col.radio_tolerancia_m]) || 40,
    rondas_requeridas: Number(r[col.rondas_requeridas]) || 1,
  }));
}

// ---- Fotos y jornadas (galería + línea de tiempo del dashboard) ---------

/** Check-ins con foto de área, filtrables por guardia/sección/categoría/fecha/hora. */
function dashboardFotos_(params) {
  params = params || {};
  const dias = Number(params.dias) || 30;
  const desde = new Date(Date.now() - dias * 86400000);
  const filtroGuardia = params.guardia ? String(params.guardia) : '';
  const filtroSeccion = params.seccion ? String(params.seccion) : '';
  const filtroCategoria = params.categoria ? String(params.categoria) : '';
  const filtroFecha = params.fecha ? String(params.fecha) : '';
  const filtroHora = params.hora !== undefined && params.hora !== '' ? Number(params.hora) : null;
  const limite = Math.min(Number(params.limite) || 120, 300);

  const { rows: vr, col: vc } = leerHoja_(SH.VIGILANTES);
  const nombreGuardia = {};
  vr.forEach((r) => { nombreGuardia[String(r[vc.id_vigilante])] = r[vc.nombre]; });

  const { rows: sr, col: sc } = leerHoja_(SH.SECCIONES);
  const nombreSeccion = {};
  sr.forEach((r) => { nombreSeccion[String(r[sc.codigo_seccion])] = r[sc.nombre]; });

  const { rows, col } = leerHoja_(SH.REGISTROS);
  const resultado = [];

  for (let i = rows.length - 1; i >= 0; i--) {
    const ts = new Date(rows[i][col.timestamp_servidor]);
    if (!rows[i][col.timestamp_servidor] || ts < desde) continue;

    const fotoArea = String(rows[i][col.foto_area_url] || '');
    if (!fotoArea || fotoArea === 'ERROR_UPLOAD') continue;

    const idVig = String(rows[i][col.id_vigilante]);
    const cod = String(rows[i][col.codigo_seccion]);
    const nombreVig = nombreGuardia[idVig] || idVig;
    const tipos = String(rows[i][col.tipo_novedad] || '').split(',').map((t) => t.trim()).filter((t) => t && t !== 'ok');

    if (filtroGuardia && nombreVig !== filtroGuardia) continue;
    if (filtroSeccion && cod !== filtroSeccion) continue;
    if (filtroCategoria && tipos.indexOf(filtroCategoria) === -1) continue;
    if (filtroFecha && fechaSoloDia_(ts) !== filtroFecha) continue;
    if (filtroHora !== null && ts.getHours() !== filtroHora) continue;

    resultado.push({
      timestamp: rows[i][col.timestamp_servidor],
      id_jornada: rows[i][col.id_jornada],
      guardia: nombreVig,
      seccion: nombreSeccionAmigable_(cod, nombreSeccion),
      codigo_seccion: cod,
      pasada_nro: rows[i][col.pasada_nro],
      foto_area_url: fotoArea,
      estado_alerta: rows[i][col.estado_alerta],
      tipo_novedad: tipos.length ? tipos.join(', ') : 'ok',
      comentario_novedad: rows[i][col.comentario_novedad] || '',
    });
    if (resultado.length >= limite) break;
  }

  return { ok: true, total: resultado.length, fotos: resultado };
}

/** Listado de jornadas (para el selector de línea de tiempo). */
function dashboardJornadas_(dias) {
  dias = dias || 30;
  const desde = new Date(Date.now() - dias * 86400000);
  const { rows, col } = leerHoja_(SH.JORNADAS);
  const lista = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const inicio = rows[i][col.inicio];
    if (!inicio || new Date(inicio) < desde) continue;
    lista.push({
      id_jornada: rows[i][col.id_jornada],
      guardia: rows[i][col.nombre],
      inicio: rows[i][col.inicio],
      fin: rows[i][col.fin] || null,
      estado: rows[i][col.estado],
    });
    if (lista.length >= 300) break;
  }
  lista.sort((a, b) => new Date(b.inicio) - new Date(a.inicio));
  return { ok: true, jornadas: lista };
}

/** Todos los check-ins de una jornada, en orden, para la línea de tiempo. */
function dashboardJornadaDetalle_(idJornada) {
  idJornada = String(idJornada || '');
  if (!idJornada) return { ok: false, error: 'falta_id_jornada' };

  const { rows: jr, col: jc } = leerHoja_(SH.JORNADAS);
  let jornada = null;
  for (let i = 0; i < jr.length; i++) {
    if (String(jr[i][jc.id_jornada]) === idJornada) {
      jornada = {
        id_jornada: idJornada, guardia: jr[i][jc.nombre],
        inicio: jr[i][jc.inicio], fin: jr[i][jc.fin] || null, estado: jr[i][jc.estado],
      };
      break;
    }
  }
  if (!jornada) return { ok: false, error: 'jornada_inexistente' };

  const { rows: sr, col: sc } = leerHoja_(SH.SECCIONES);
  const nombreSeccion = {};
  sr.forEach((r) => { nombreSeccion[String(r[sc.codigo_seccion])] = r[sc.nombre]; });

  const { rows, col } = leerHoja_(SH.REGISTROS);
  const checkins = [];
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][col.id_jornada]) !== idJornada) continue;
    const cod = String(rows[i][col.codigo_seccion]);
    const tipos = String(rows[i][col.tipo_novedad] || '').split(',').map((t) => t.trim()).filter((t) => t && t !== 'ok');
    checkins.push({
      timestamp: rows[i][col.timestamp_servidor],
      seccion: nombreSeccionAmigable_(cod, nombreSeccion),
      codigo_seccion: cod,
      pasada_nro: rows[i][col.pasada_nro],
      foto_area_url: rows[i][col.foto_area_url] || '',
      estado_alerta: rows[i][col.estado_alerta],
      tipo_novedad: tipos.length ? tipos.join(', ') : 'ok',
      comentario_novedad: rows[i][col.comentario_novedad] || '',
    });
  }
  checkins.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  return { ok: true, jornada, checkins };
}

// ---- Asistente inteligente (preguntas sobre los datos, vía OpenAI) ------
//
// La API key NUNCA vive en este archivo. Se configura una sola vez en:
// Apps Script > ícono de engranaje "Configuración del proyecto" >
// "Propiedades del script" > agregar OPENAI_API_KEY = sk-.... Así no queda
// expuesta en el código ni en el HTML público del dashboard.

const IA_LIMITE_DIARIO_DEFAULT = 50;
const IA_MODELO = 'gpt-4o-mini';

function handlePreguntarIA_(body) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('OPENAI_API_KEY');
  if (!apiKey) return { ok: false, error: 'ia_no_configurada' };

  const pregunta = String(body.pregunta || '').trim().slice(0, 500);
  if (!pregunta) return { ok: false, error: 'falta_pregunta' };

  const limite = Number(getConfig_('ia_limite_diario')) || IA_LIMITE_DIARIO_DEFAULT;
  const usados = incrementarContadorIA_();
  if (usados > limite) return { ok: false, error: 'limite_diario_alcanzado', limite };

  const dias = Number(body.dias) || 30;
  const analitica = dashboardAnalitica_(dias);
  const contexto = construirContextoIA_(analitica);

  const payload = {
    model: IA_MODELO,
    temperature: 0.2,
    max_tokens: 350,
    messages: [
      {
        role: 'system',
        content: 'Sos el asistente de un sistema de monitoreo de rondas de vigilancia. ' +
          'Respondés preguntas del supervisor basándote ÚNICAMENTE en los datos agregados ' +
          'que te paso a continuación. Sé breve y concreto (máximo 5 líneas), en español. ' +
          'Si la pregunta no se puede responder con estos datos, decilo explícitamente en vez de inventar.',
      },
      { role: 'user', content: contexto + '\n\nPregunta del supervisor: ' + pregunta },
    ],
  };

  try {
    const resp = UrlFetchApp.fetch('https://api.openai.com/v1/chat/completions', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + apiKey },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const data = JSON.parse(resp.getContentText());
    if (data.error) return { ok: false, error: 'error_ia', detalle: data.error.message };
    const respuesta = data.choices && data.choices[0] ? data.choices[0].message.content.trim() : '';
    return { ok: true, respuesta, usados, limite };
  } catch (e) {
    return { ok: false, error: 'error_ia', detalle: String(e) };
  }
}

function construirContextoIA_(a) {
  const g = a.ranking_guardias.slice(0, 8).map((x) =>
    `${x.nombre}: ${x.checkins} check-ins, ${x.novedades} novedades, ${x.rojas} alertas rojas, ${x.amarillas} amarillas`
  ).join('\n') || '(sin datos)';

  const s = a.ranking_areas.slice(0, 8).map((x) =>
    `${x.nombre}: ${x.checkins} check-ins, ${x.novedades} novedades, ${x.rojas} alertas rojas, ${x.amarillas} amarillas`
  ).join('\n') || '(sin datos)';

  const h = a.heatmap_horario.filter((x) => x.incidentes > 0)
    .sort((x, y) => y.incidentes - x.incidentes).slice(0, 6)
    .map((x) => `${String(x.hora).padStart(2, '0')}:00 → ${x.incidentes} incidente(s)`).join('\n') || '(sin incidentes en el período)';

  const c = a.top_categorias.slice(0, 8).map((x) => `${x.tipo}: ${x.ocurrencias}`).join('\n') || '(sin novedades)';

  const p = a.patrones.slice(0, 6).map((x) => `${x.diaSemana} · ${x.seccion} · ${x.tipo}: ${x.ocurrencias} veces`).join('\n') || '(sin patrones recurrentes detectados)';

  return `Período: ${a.desde} a ${a.hasta} (${a.periodo_dias} días).
Resumen general: ${a.resumen.total_checkins} check-ins, ${a.resumen.total_novedades} novedades, ${a.resumen.alertas_rojas} alertas rojas, ${a.resumen.alertas_amarillas} alertas amarillas.
Guardia con más incidencias: ${a.resumen.guardia_critico || '—'}. Área con más eventos: ${a.resumen.area_critica || '—'}. Horario más crítico: ${a.resumen.horario_critico || '—'}.

Ranking por guardia:
${g}

Ranking por área:
${s}

Horarios con más incidentes:
${h}

Categorías de novedad más frecuentes:
${c}

Patrones recurrentes (día de semana + área + categoría, repetidos 2+ veces):
${p}`;
}

function incrementarContadorIA_() {
  const props = PropertiesService.getScriptProperties();
  const key = 'ia_contador_' + fechaSoloDia_(new Date());
  const actual = Number(props.getProperty(key) || 0) + 1;
  props.setProperty(key, String(actual));
  return actual;
}
