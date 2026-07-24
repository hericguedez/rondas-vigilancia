import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

const DEVICE_ID_KEY = 'device_id';
const JORNADA_KEY = 'jornada_activa';

/**
 * device_id: identifica al TELÉFONO (compartido), NO al guardia.
 * Solo se usa para limitar intentos de PIN fallidos en el backend.
 */
export async function getOrCreateDeviceId() {
  let deviceId = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    deviceId = Crypto.randomUUID();
    await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
  }
  return deviceId;
}

/** Jornada activa en este teléfono: { pin, deviceId, idJornada, vigilante }. */
export async function saveJornada(jornada) {
  await AsyncStorage.setItem(JORNADA_KEY, JSON.stringify(jornada));
}

export async function getJornada() {
  const raw = await AsyncStorage.getItem(JORNADA_KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function clearJornada() {
  await AsyncStorage.removeItem(JORNADA_KEY);
}
