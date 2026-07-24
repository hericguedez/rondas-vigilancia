import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { marcarConsigna } from '../api';
import { PrimaryButton } from '../components/ui';
import { colors, radius } from '../theme';

const TIPO_META = {
  tarea_normal: { icon: 'clipboard-outline', label: 'Tarea de jornada', color: colors.primary },
  tarea_extra: { icon: 'add-circle-outline', label: 'Tarea extra', color: colors.warning },
  info: { icon: 'information-circle-outline', label: 'Información', color: colors.success },
};

export default function ConsignasScreen({ jornada, consignas, onContinuar }) {
  const [lista, setLista] = useState(consignas);

  async function handleMarcar(id) {
    setLista((prev) => prev.map((c) => (c.id_consigna === id ? { ...c, estado: 'hecha' } : c)));
    try {
      await marcarConsigna(jornada.pin, jornada.deviceId, id);
    } catch (e) { /* piloto: se revierte al recargar si falla */ }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.titulo}>Consignas del turno</Text>
      <Text style={styles.subtitulo}>Revisá antes de empezar la ronda</Text>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 12 }}>
        {lista.length === 0 ? (
          <View style={styles.vacioWrap}>
            <Ionicons name="file-tray-outline" size={40} color={colors.textFaint} />
            <Text style={styles.vacio}>No hay consignas cargadas para hoy.</Text>
          </View>
        ) : (
          lista.map((c) => {
            const meta = TIPO_META[c.tipo] || TIPO_META.info;
            const hecha = c.estado === 'hecha';
            return (
              <View key={c.id_consigna} style={[styles.tarjeta, { borderLeftColor: meta.color }]}>
                <View style={styles.tarjetaHeader}>
                  <View style={styles.tipoRow}>
                    <Ionicons name={meta.icon} size={15} color={meta.color} />
                    <Text style={[styles.tipo, { color: meta.color }]}>{meta.label}</Text>
                  </View>
                  {c.tipo !== 'info' && (
                    <TouchableOpacity onPress={() => handleMarcar(c.id_consigna)} disabled={hecha} style={styles.marcarBtn}>
                      <Ionicons name={hecha ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={hecha ? colors.success : colors.textMuted} />
                      <Text style={hecha ? styles.hecha : styles.marcar}>{hecha ? 'Hecha' : 'Marcar'}</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <Text style={styles.tarjetaTitulo}>{c.titulo}</Text>
                {c.descripcion ? <Text style={styles.tarjetaDesc}>{c.descripcion}</Text> : null}
              </View>
            );
          })
        )}
      </ScrollView>

      <PrimaryButton title="Continuar a la ronda" icon="arrow-forward" onPress={onContinuar} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 20, paddingTop: 44 },
  titulo: { fontSize: 23, fontWeight: '800', color: colors.text },
  subtitulo: { fontSize: 14, color: colors.textMuted, marginBottom: 18, marginTop: 3 },
  scroll: { flex: 1 },
  vacioWrap: { alignItems: 'center', marginTop: 60, gap: 10 },
  vacio: { color: colors.textMuted, textAlign: 'center' },
  tarjeta: {
    backgroundColor: colors.card, borderRadius: radius.card, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: colors.border, borderLeftWidth: 3,
  },
  tarjetaHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  tipoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tipo: { fontSize: 12, fontWeight: '700' },
  marcarBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  marcar: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  hecha: { color: colors.success, fontSize: 13, fontWeight: '700' },
  tarjetaTitulo: { color: colors.text, fontSize: 16, fontWeight: '700' },
  tarjetaDesc: { color: colors.textMuted, fontSize: 14, marginTop: 4, lineHeight: 20 },
});
