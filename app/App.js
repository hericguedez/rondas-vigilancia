import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Alert, SafeAreaView, StyleSheet } from 'react-native';
import { colors } from './theme';
import InicioScreen from './screens/InicioScreen';
import ConsignasScreen from './screens/ConsignasScreen';
import HomeScreen from './screens/HomeScreen';
import RondaScreen from './screens/RondaScreen';
import ConfirmationScreen from './screens/ConfirmationScreen';
import SupervisorScreen from './screens/SupervisorScreen';
import { getJornada, clearJornada } from './storage';

export default function App() {
  const [pantalla, setPantalla] = useState('cargando');
  const [jornada, setJornada] = useState(null);
  const [consignas, setConsignas] = useState([]);
  const [ultimoCheckin, setUltimoCheckin] = useState(null);
  const [resultadoActual, setResultadoActual] = useState(null);
  const [supervisor, setSupervisor] = useState(null);
  const [modoRondaLibre, setModoRondaLibre] = useState(false);

  useEffect(() => {
    getJornada().then((j) => {
      setJornada(j);
      setPantalla(j ? 'home' : 'inicio');
    });
  }, []);

  function handleJornadaIniciada(nuevaJornada, consignasTurno) {
    setJornada(nuevaJornada);
    setConsignas(consignasTurno);
    setPantalla('consignas');
  }

  function handleResultadoCheckin(resultado) {
    setResultadoActual(resultado);
    if (resultado.ok) {
      setUltimoCheckin({
        seccion: resultado.seccion,
        estado_alerta: resultado.estado_alerta,
        progreso_texto: resultado.progreso_texto,
        hora: new Date().toLocaleTimeString(),
      });
    }
    setPantalla('confirmacion');
  }

  // Si el backend rechaza el check-in porque la jornada ya no está abierta
  // (cerrada o inexistente), la sesión guardada en el teléfono quedó vieja:
  // hay que limpiarla y mandar al guardia a iniciar sesión de nuevo, en vez
  // de devolverlo a un Home que va a seguir fallando con la misma jornada.
  async function handleVolverDeConfirmacion() {
    const sesionInvalida = !resultadoActual.ok &&
      (resultadoActual.error === 'jornada_cerrada' || resultadoActual.error === 'jornada_inexistente');
    if (sesionInvalida) {
      await clearJornada();
      setJornada(null);
      setUltimoCheckin(null);
      setConsignas([]);
      setPantalla('inicio');
    } else {
      setPantalla('home');
    }
  }

  async function handleJornadaFinalizada(resumen) {
    await clearJornada();
    setJornada(null);
    setUltimoCheckin(null);
    setConsignas([]);
    setPantalla('inicio');
    const cob = resumen ? `${resumen.cobertura_pct}% de cobertura` : '';
    Alert.alert('Jornada finalizada', `Se envió el informe al supervisor. ${cob}`);
  }

  return (
    <SafeAreaView style={styles.contenedor}>
      <StatusBar style="light" />
      {pantalla === 'inicio' && (
        <InicioScreen
          onJornadaIniciada={handleJornadaIniciada}
          onSupervisor={(s) => { setSupervisor(s); setPantalla('supervisor'); }}
        />
      )}
      {pantalla === 'consignas' && jornada && (
        <ConsignasScreen jornada={jornada} consignas={consignas} onContinuar={() => setPantalla('home')} />
      )}
      {pantalla === 'home' && jornada && (
        <HomeScreen
          jornada={jornada}
          ultimoCheckin={ultimoCheckin}
          onEscanear={() => { setModoRondaLibre(false); setPantalla('ronda'); }}
          onReportarIncidente={() => { setModoRondaLibre(true); setPantalla('ronda'); }}
          onVerConsignas={() => setPantalla('consignas')}
          onJornadaFinalizada={handleJornadaFinalizada}
        />
      )}
      {pantalla === 'ronda' && jornada && (
        <RondaScreen
          jornada={jornada}
          modoLibre={modoRondaLibre}
          onResultado={handleResultadoCheckin}
          onCancelar={() => setPantalla('home')}
        />
      )}
      {pantalla === 'confirmacion' && resultadoActual && (
        <ConfirmationScreen resultado={resultadoActual} onVolver={handleVolverDeConfirmacion} />
      )}
      {pantalla === 'supervisor' && (
        <SupervisorScreen supervisor={supervisor} onSalir={() => setPantalla('inicio')} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: colors.bg },
});
