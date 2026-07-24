import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { Card, PrimaryButton } from '../components/ui';
import { colors, estadoTone } from '../theme';

export default function ConfirmationScreen({ resultado, onVolver }) {
  if (!resultado.ok) {
    return (
      <View style={styles.container}>
        <View style={[styles.iconWrap, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}>
          <Ionicons name="close" size={44} color={colors.danger} />
        </View>
        <Text style={styles.titulo}>No se pudo registrar</Text>
        <Text style={styles.detalle}>{mensajeError(resultado.error)}</Text>
        <PrimaryButton title="Volver" onPress={onVolver} style={styles.boton} />
      </View>
    );
  }

  const tone = estadoTone(resultado.estado_alerta);

  return (
    <View style={styles.container}>
      <View style={[styles.iconWrap, { backgroundColor: tone.bg, borderColor: tone.fg }]}>
        <Ionicons name={tone.icon} size={46} color={tone.fg} />
      </View>
      <Text style={[styles.titulo, { color: tone.fg }]}>{tone.label}</Text>
      <Text style={styles.progreso}>
        {resultado.es_incidente_libre ? resultado.seccion : `${resultado.seccion} · pasada ${resultado.progreso_texto}`}
      </Text>

      {resultado.es_incidente_libre ? (
        <Card style={styles.card}>
          <Text style={styles.textoLibre}>Se guardó la evidencia y la ubicación. El supervisor lo va a ver en el dashboard.</Text>
        </Card>
      ) : (
        <Card style={styles.card}>
          <Fila label="Distancia al punto" valor={`${resultado.distancia_m} m`} />
          <Divisor />
          <Fila label="Dentro del radio" valor={resultado.dentro_de_radio ? 'Sí' : 'No'} ok={resultado.dentro_de_radio} />
          <Divisor />
          <Fila label="Dentro de horario" valor={resultado.dentro_de_horario ? 'Sí' : 'No'} ok={resultado.dentro_de_horario} />
        </Card>
      )}

      <PrimaryButton title="Volver al inicio" icon="home-outline" onPress={onVolver} style={styles.boton} />
    </View>
  );
}

function Fila({ label, valor, ok }) {
  const color = ok === undefined ? colors.text : ok ? colors.success : colors.danger;
  return (
    <View style={styles.fila}>
      <Text style={styles.filaLabel}>{label}</Text>
      <Text style={[styles.filaValor, { color }]}>{valor}</Text>
    </View>
  );
}

function Divisor() {
  return <View style={styles.divisor} />;
}

function mensajeError(codigo) {
  switch (codigo) {
    case 'seccion_invalida': return 'El código QR no corresponde a ninguna sección registrada.';
    case 'pin_invalido': return 'Clave incorrecta.';
    case 'dispositivo_bloqueado': return 'Demasiados intentos fallidos. Esperá unos minutos.';
    case 'faltan_datos': return 'Faltaron datos del check-in. Reintentá.';
    case 'jornada_cerrada': return 'Esa jornada ya estaba cerrada. Iniciá una nueva desde el inicio.';
    case 'jornada_inexistente': return 'No se encontró esa jornada. Iniciá sesión de nuevo.';
    default: return 'Ocurrió un error al registrar el check-in.';
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center', padding: 24 },
  iconWrap: { width: 96, height: 96, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 18, borderWidth: 1.5 },
  titulo: { fontSize: 22, fontWeight: '800', color: colors.text },
  progreso: { color: colors.textMuted, fontSize: 15, marginTop: 4, marginBottom: 22 },
  detalle: { color: colors.textMuted, textAlign: 'center', marginTop: 8, marginBottom: 8 },
  card: { width: '100%' },
  textoLibre: { color: colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  filaLabel: { color: colors.textMuted, fontSize: 15 },
  filaValor: { fontSize: 15, fontWeight: '700' },
  divisor: { height: 1, backgroundColor: colors.border },
  boton: { width: '100%', marginTop: 24 },
});
