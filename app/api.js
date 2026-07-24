import { BACKEND_URL } from './config';

async function post(payload) {
  const response = await fetch(BACKEND_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' }, // simple request: evita preflight CORS
    body: JSON.stringify(payload),
  });
  return response.json();
}

async function get(params) {
  const qs = new URLSearchParams(params).toString();
  const response = await fetch(`${BACKEND_URL}?${qs}`);
  return response.json();
}

export function iniciarJornada(pin, deviceId) {
  return post({ accion: 'iniciar_jornada', pin, device_id: deviceId });
}

export function finalizarJornada(pin, deviceId, idJornada) {
  return post({ accion: 'finalizar_jornada', pin, device_id: deviceId, id_jornada: idJornada });
}

export function checkin({ pin, deviceId, idJornada, codigoSeccion, lat, lng, fotoSelfie, fotoArea, tipoNovedad, comentario }) {
  return post({
    accion: 'checkin',
    pin,
    device_id: deviceId,
    id_jornada: idJornada,
    codigo_seccion: codigoSeccion,
    lat,
    lng,
    foto_selfie: fotoSelfie,
    foto_area: fotoArea,
    tipo_novedad: tipoNovedad,
    comentario_novedad: comentario,
  });
}

export function marcarConsigna(pin, deviceId, idConsigna) {
  return post({ accion: 'marcar_consigna', pin, device_id: deviceId, id_consigna: idConsigna });
}

export function login(pin, deviceId) {
  return post({ accion: 'login', pin, device_id: deviceId });
}

export function getResumenSupervisor() {
  return get({ data: 'resumen' });
}
