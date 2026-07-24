import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { finalizarJornada } from '../api';
import { Card, GhostButton, Pill } from '../components/ui';
import { colors, radius, estadoTone } from '../theme';

export default function HomeScreen({ jornada, ultimoCheckin, onEscanear, onReportarIncidente, onVerConsignas, onJornadaFinalizada }) {
  const [finalizando, setFinalizando] = useState(false);

  function confirmarFinalizar() {
    Alert.alert(
      'Finalizar jornada',
      'Se va a cerrar la jornada y generar el informe para el supervisor. ¿Continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Finalizar', style: 'destructive', onPress: finalizar },
      ]
    );
  }

  async function finalizar() {
    setFinalizando(true);
    try {
      const r = await finalizarJornada(jornada.pin, jornada.deviceId, jornada.idJornada);
      if (!r.ok) { Alert.alert('Error', 'No se pudo finalizar la jornada. Reintentá.'); return; }
      onJornadaFinalizada(r.resumen);
    } catch (e) {
      Alert.alert('Error', 'No se pudo conectar con el servidor.');
    } finally {
      setFinalizando(false);
    }
  }

  const tone = ultimoCheckin ? estadoTone(ultimoCheckin.estado_alerta) : null;
  const iniciales = jornada.vigilante.nombre.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{iniciales}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.saludo}>{jornada.vigilante.nombre}</Text>
          <View style={styles.estadoServicio}>
            <View style={styles.dot} />
            <Text style={styles.id}>EN SERVICIO</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.consignasBtn} onPress={onVerConsignas}>
          <Ionicons name="clipboard-outline" size={16} color={colors.textMuted} />
          <Text style={styles.consignasBtnText}>Consignas</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity activeOpacity={0.9} style={styles.scanCard} onPress={onEscanear}>
        <View style={styles.scanIcon}>
          <MaterialCommunityIcons name="qrcode-scan" size={34} color="#fff" />
        </View>
        <Text style={styles.scanTitle}>Escanear QR</Text>
        <Text style={styles.scanSub}>Registrá tu paso por una sección</Text>
      </TouchableOpacity>

      <TouchableOpacity activeOpacity={0.85} style={styles.incidenteBtn} onPress={onReportarIncidente}>
        <Ionicons name="alert-circle-outline" size={19} color={colors.warning} />
        <View style={{ flex: 1 }}>
          <Text style={styles.incidenteBtnTitle}>Reportar incidente</Text>
          <Text style={styles.incidenteBtnSub}>Algo que ves fuera de una sección (ej. vidrio roto)</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
      </TouchableOpacity>

      <Card style={styles.ultimo}>
        <View style={styles.cardHeader}>
          <Ionicons name="time-outline" size={14} color={colors.textFaint} />
          <Text style={styles.cardLabel}>ÚLTIMO CHECK-IN</Text>
        </View>
        {ultimoCheckin ? (
          <>
            <View style={styles.ultimoRow}>
              <Text style={styles.ultimoSeccion}>{ultimoCheckin.seccion}</Text>
              <Pill text={tone.label} bg={tone.bg} fg={tone.fg} icon={tone.icon} />
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.meta}>Pasada {ultimoCheckin.progreso_texto}</Text>
              <Text style={styles.meta}>{ultimoCheckin.hora}</Text>
            </View>
          </>
        ) : (
          <Text style={styles.vacio}>Todavía no registraste ningún check-in en esta jornada.</Text>
        )}
      </Card>

      <View style={{ flex: 1 }} />
      <View style={styles.finalizarWrap}>
        <GhostButton
          title={finalizando ? 'Finalizando…' : 'Finalizar jornada'}
          tone="danger"
          icon="stop-circle-outline"
          onPress={confirmarFinalizar}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, paddingTop: 44, paddingBottom: 36 },
  finalizarWrap: {
    backgroundColor: colors.dangerSoft, borderRadius: radius.btn,
    borderWidth: 1, borderColor: 'rgba(240,72,59,0.35)', marginTop: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 22 },
  avatar: { width: 46, height: 46, borderRadius: 14, backgroundColor: colors.cardAlt, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  avatarText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  saludo: { fontSize: 17, fontWeight: '800', color: colors.text },
  estadoServicio: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  id: { fontSize: 11, color: colors.success, fontWeight: '700', letterSpacing: 0.5 },
  consignasBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: colors.border },
  consignasBtnText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  scanCard: {
    backgroundColor: colors.primary, borderRadius: radius.card, padding: 26, alignItems: 'center', marginBottom: 16,
    shadowColor: colors.primary, shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6,
  },
  scanIcon: { width: 64, height: 64, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  scanTitle: { color: '#fff', fontSize: 21, fontWeight: '800' },
  scanSub: { color: 'rgba(255,255,255,0.82)', fontSize: 13, marginTop: 4 },
  incidenteBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.warningSoft,
    borderRadius: radius.card, borderWidth: 1, borderColor: 'rgba(245,165,36,0.3)', padding: 14, marginBottom: 16,
  },
  incidenteBtnTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  incidenteBtnSub: { color: colors.textMuted, fontSize: 11.5, marginTop: 2 },
  ultimo: {},
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  cardLabel: { color: colors.textFaint, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  ultimoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ultimoSeccion: { color: colors.text, fontSize: 18, fontWeight: '700' },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  meta: { color: colors.textMuted, fontSize: 13 },
  vacio: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
});
