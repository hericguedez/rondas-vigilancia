import * as ImageManipulator from 'expo-image-manipulator';

/**
 * Redimensiona a 720px de ancho y comprime a JPEG para que el base64 viaje
 * liviano en el POST a Apps Script. Usa la API manipulateAsync (marcada como
 * deprecada en SDK 57 pero funcional; la nueva API basada en hook no encaja
 * bien con un URI capturado en runtime).
 */
export async function comprimirBase64(uri) {
  const resultado = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 720 } }],
    { compress: 0.5, format: ImageManipulator.SaveFormat.JPEG, base64: true }
  );
  return resultado.base64;
}

export const CATEGORIAS_NOVEDAD = [
  { valor: 'intento_robo', label: 'Intento de robo' },
  { valor: 'puerta_abierta', label: 'Puerta abierta' },
  { valor: 'luces_encendidas', label: 'Luces encendidas' },
  { valor: 'aire_encendido', label: 'Aire encendido' },
  { valor: 'equipos_encendidos', label: 'Equipos/PC encendidos' },
  { valor: 'persona_no_autorizada', label: 'Persona no autorizada' },
  { valor: 'dano_infraestructura', label: 'Daño en infraestructura' },
  { valor: 'otro', label: 'Otro' },
];
