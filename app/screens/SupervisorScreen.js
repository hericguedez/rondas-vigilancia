import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getResumenSupervisor } from '../api';
import { GhostButton, PrimaryButton } from '../components/ui';
import { colors, radius } from '../theme';

export default function SupervisorScreen({ onSalir }) {
  const [data, setData] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  async function cargar() {
    setError('');
    try {
      const r = await getResumenSupervisor();
      if (!r.ok) { setError('No se pudieron cargar los datos.'); return; }
      setData(r);
    } catch (e) {
      setError('No se pudo conectar con el servidor.');
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { cargar(); }, []);

  if (cargando) {
    return <View style={styles.centro}><ActivityIndicator color={colors.primary} size="large" /></View>;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={cargar} tintColor={colors.primary} />}
    >
      <Text style={styles.titulo}>Panel del supervisor</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {data && (
        <>
          <View style={styles.kpis}>
            <Kpi valor={data.jornadas_abiertas} label="Jornadas activas" icon="people-outline" color={colors.primary} />
            <Kpi valor={data.jornadas_hoy} label="Jornadas hoy" icon="calendar-outline" color={colors.success} />
            <Kpi valor={`${data.secciones_completas}/${data.secciones_totales}`} label="Completas" icon="checkmark-done-outline" color={colors.warning} />
          </View>

          <Text style={styles.subtitulo}>PROGRESO DE RONDAS · HOY</Text>
          {data.puntos.map((p) => (
            <View key={p.codigo_seccion} style={styles.seccion}>
              <View style={styles.seccionHeader}>
                <Text style={styles.seccionNombre}>{p.nombre}</Text>
                <Text style={[styles.seccionProg, { color: colorProgreso(p) }]}>
                  {p.hechas}/{p.requeridas}
                </Text>
              </View>
              <View style={styles.barraBg}>
                <View style={[styles.barra, { width: `${Math.round(p.progreso * 100)}%`, backgroundColor: colorProgreso(p) }]} />
              </View>
            </View>
          ))}

          <View style={styles.notaRow}>
            <Ionicons name="map-outline" size={14} color={colors.textFaint} />
            <Text style={styles.nota}>El mapa interactivo con los anillos está en el dashboard web.</Text>
          </View>
        </>
      )}

      <PrimaryButton title="Actualizar" icon="refresh" onPress={cargar} style={{ marginTop: 20 }} />
      <GhostButton title="Salir" tone="danger" icon="log-out-outline" onPress={onSalir} />
    </ScrollView>
  );
}

function Kpi({ valor, label, icon, color }) {
  return (
    <View style={styles.kpi}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[styles.kpiValor, { color }]}>{valor}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

function colorProgreso(p) {
  if (p.alerta === 'rojo') return colors.danger;
  if (p.completa) return colors.success;
  if (p.progreso > 0) return colors.primary;
  return colors.textFaint;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingTop: 44 },
  centro: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
  titulo: { fontSize: 23, fontWeight: '800', color: colors.text, marginBottom: 18 },
  subtitulo: { color: colors.textFaint, fontSize: 11, fontWeight: '700', letterSpacing: 0.8, marginTop: 22, marginBottom: 12 },
  kpis: { flexDirection: 'row', gap: 10 },
  kpi: { flex: 1, backgroundColor: colors.card, borderRadius: radius.card, padding: 14, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.border },
  kpiValor: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  kpiLabel: { color: colors.textMuted, fontSize: 10, textAlign: 'center' },
  seccion: { backgroundColor: colors.card, borderRadius: radius.sm, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  seccionHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  seccionNombre: { color: colors.text, fontSize: 15, fontWeight: '600' },
  seccionProg: { fontSize: 15, fontWeight: '700' },
  barraBg: { height: 8, backgroundColor: colors.input, borderRadius: 4, overflow: 'hidden' },
  barra: { height: 8, borderRadius: 4 },
  notaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 },
  nota: { color: colors.textFaint, fontSize: 12, flex: 1 },
  error: { color: colors.danger, marginBottom: 12 },
});
