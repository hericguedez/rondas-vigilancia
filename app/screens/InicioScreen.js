import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { iniciarJornada, login } from '../api';
import { getOrCreateDeviceId, saveJornada } from '../storage';
import { PrimaryButton } from '../components/ui';
import { colors, radius } from '../theme';

export default function InicioScreen({ onJornadaIniciada, onSupervisor }) {
  const [pin, setPin] = useState('');
  const [deviceId, setDeviceId] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getOrCreateDeviceId().then(setDeviceId);
  }, []);

  async function handleIniciar() {
    if (!deviceId) return;
    setError('');
    setCargando(true);
    try {
      const r = await iniciarJornada(pin, deviceId);
      if (!r.ok) { setError(mensajeError(r.error)); return; }
      const jornada = { pin, deviceId, idJornada: r.id_jornada, vigilante: r.vigilante };
      await saveJornada(jornada);
      onJornadaIniciada(jornada, r.consignas || []);
    } catch (e) {
      setError('No se pudo conectar con el servidor. Verificá la conexión.');
    } finally {
      setCargando(false);
    }
  }

  async function handleSupervisor() {
    if (!deviceId || !pin) { setError('Ingresá el PIN de supervisor.'); return; }
    setError('');
    setCargando(true);
    try {
      const r = await login(pin, deviceId);
      if (!r.ok) { setError(mensajeError(r.error)); return; }
      if (r.vigilante.rol !== 'supervisor') { setError('Ese PIN no es de supervisor.'); return; }
      onSupervisor({ pin, deviceId, vigilante: r.vigilante });
    } catch (e) {
      setError('No se pudo conectar con el servidor.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <View style={styles.logoWrap}>
        <View style={styles.logo}>
          <MaterialCommunityIcons name="shield-check" size={38} color={colors.primary} />
        </View>
        <Text style={styles.marca}>CONTROL DE RONDAS</Text>
        <Text style={styles.subtitulo}>Sistema de monitoreo de vigilancia</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.inputLabel}>CLAVE DE ACCESO</Text>
        <View style={styles.inputRow}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.textFaint} />
          <TextInput
            style={styles.input}
            value={pin}
            onChangeText={setPin}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            placeholder="• • • •"
            placeholderTextColor={colors.textFaint}
          />
        </View>
        {error ? (
          <View style={styles.errorRow}>
            <Ionicons name="alert-circle" size={16} color={colors.danger} />
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}
        <PrimaryButton title="Iniciar jornada" icon="play" onPress={handleIniciar} loading={cargando} disabled={!pin} style={{ marginTop: 4 }} />
        <TouchableOpacity onPress={handleSupervisor} disabled={cargando} style={styles.supBtn}>
          <Ionicons name="shield-half-outline" size={15} color={colors.textMuted} />
          <Text style={styles.linkSupervisor}>Ingresar como supervisor</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.footer}>Acceso restringido · personal autorizado</Text>
    </KeyboardAvoidingView>
  );
}

function mensajeError(codigo) {
  switch (codigo) {
    case 'pin_invalido': return 'Clave incorrecta.';
    case 'vigilante_inactivo': return 'Tu usuario está inactivo. Contactá al supervisor.';
    case 'dispositivo_bloqueado': return 'Demasiados intentos fallidos. Esperá unos minutos.';
    case 'no_autorizado': return 'No tenés permisos de supervisor.';
    default: return 'Ocurrió un error. Reintentá.';
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg },
  logoWrap: { alignItems: 'center', marginBottom: 30 },
  logo: {
    width: 78, height: 78, borderRadius: 22, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
    borderWidth: 1, borderColor: colors.borderStrong,
  },
  marca: { fontSize: 22, fontWeight: '800', color: colors.text, letterSpacing: 1.5 },
  subtitulo: { fontSize: 13, color: colors.textMuted, marginTop: 6, letterSpacing: 0.3 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 22, borderWidth: 1, borderColor: colors.border },
  inputLabel: { color: colors.textFaint, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginBottom: 10 },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.input,
    borderRadius: radius.sm, paddingHorizontal: 14, marginBottom: 18, borderWidth: 1, borderColor: colors.border,
  },
  input: { flex: 1, color: colors.text, fontSize: 26, textAlign: 'center', letterSpacing: 8, paddingVertical: 14 },
  supBtn: { marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  linkSupervisor: { color: colors.textMuted, textAlign: 'center', fontSize: 14, fontWeight: '600' },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14, justifyContent: 'center' },
  error: { color: colors.danger, textAlign: 'center', fontWeight: '500', fontSize: 13 },
  footer: { color: colors.textFaint, fontSize: 11, textAlign: 'center', marginTop: 26, letterSpacing: 0.3 },
});
