import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { checkin } from '../api';
import { comprimirBase64, CATEGORIAS_NOVEDAD } from '../imaging';
import { PrimaryButton, GhostButton } from '../components/ui';
import { colors, radius } from '../theme';

export default function RondaScreen({ jornada, modoLibre, onResultado, onCancelar }) {
  const [permission, requestPermission] = useCameraPermissions();
  // En modo libre (incidente fuera de sección) se salta el escaneo de QR y la
  // selfie: la cámara queda encendida y el guardia dispara la foto a mano
  // cuando encuadra lo que quiere reportar.
  const [paso, setPaso] = useState(modoLibre ? 'foto_manual' : 'scan'); // scan | foto_manual | disparo_area | disparo_selfie | novedad | enviando
  const [codigo, setCodigo] = useState(modoLibre ? 'LIBRE' : '');
  const [areaUri, setAreaUri] = useState(null);
  const [selfieUri, setSelfieUri] = useState(null);
  const [novedades, setNovedades] = useState([]); // varias categorías; [] = Todo OK
  const [comentario, setComentario] = useState('');
  const [camaraLista, setCamaraLista] = useState(false);
  const [error, setError] = useState('');
  const [avisoFoto, setAvisoFoto] = useState('');
  const camaraRef = useRef(null);
  const scanBloqueado = useRef(false);
  const capturando = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission]);

  function handleBarcode({ data }) {
    if (scanBloqueado.current) return;
    scanBloqueado.current = true;
    setCodigo(data);
    setPaso('disparo_area'); // cámara sigue en trasera y lista -> captura automática
  }

  // La cámara puede tardar en asentar exposición/foco justo después de detectar
  // el QR o de cambiar de lente; un solo intento inmediato falla seguido en
  // algunos equipos Android. Reintenta con una pequeña espera antes de tirar la toma.
  async function capturarConReintento(intentos = 2) {
    for (let i = 0; i < intentos; i++) {
      await new Promise((r) => setTimeout(r, i === 0 ? 250 : 400));
      try {
        const foto = await camaraRef.current.takePictureAsync({ quality: 0.6, skipProcessing: true });
        if (foto && foto.uri) return foto.uri;
      } catch (e) { /* reintenta */ }
    }
    return null;
  }

  // Modo libre: el guardia dispara la foto del área a mano (sin selfie).
  async function capturarManual() {
    if (capturando.current || !camaraRef.current) return;
    capturando.current = true;
    setAvisoFoto('');
    const uri = await capturarConReintento();
    capturando.current = false;
    if (uri) {
      setAreaUri(uri);
      setPaso('novedad');
    } else {
      setAvisoFoto('No se pudo capturar la foto. Probá de nuevo.');
    }
  }

  // Captura automática de foto del área (trasera) y luego selfie (frontal).
  useEffect(() => {
    async function run() {
      if (!camaraLista || capturando.current || !camaraRef.current) return;

      if (paso === 'disparo_area') {
        capturando.current = true;
        const uri = await capturarConReintento();
        setAreaUri(uri);
        if (!uri) setAvisoFoto('No se pudo capturar la foto del área. Podés continuar, pero avisale al supervisor.');
        capturando.current = false;
        setCamaraLista(false);
        setPaso('disparo_selfie');
      } else if (paso === 'disparo_selfie') {
        capturando.current = true;
        const uri = await capturarConReintento();
        setSelfieUri(uri);
        if (!uri) setAvisoFoto((prev) => prev || 'No se pudo capturar la selfie. Podés continuar, pero avisale al supervisor.');
        capturando.current = false;
        setPaso('novedad');
      }
    }
    run();
  }, [paso, camaraLista]);

  const esOk = novedades.length === 0;

  function toggleCategoria(valor) {
    setNovedades((prev) => (prev.includes(valor) ? prev.filter((v) => v !== valor) : [...prev, valor]));
  }

  async function enviar() {
    setError('');
    setPaso('enviando');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Se necesita permiso de ubicación para registrar el check-in.');
        setPaso('novedad');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({});
      const [fotoArea, fotoSelfie] = await Promise.all([
        areaUri ? comprimirBase64(areaUri) : Promise.resolve(''),
        selfieUri ? comprimirBase64(selfieUri) : Promise.resolve(''),
      ]);

      const r = await checkin({
        pin: jornada.pin,
        deviceId: jornada.deviceId,
        idJornada: jornada.idJornada,
        codigoSeccion: codigo,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        fotoArea,
        fotoSelfie,
        tipoNovedad: esOk ? 'ok' : novedades.join(','),
        comentario,
      });
      onResultado(r);
    } catch (e) {
      setError('No se pudo registrar el check-in. Verificá la conexión e intentá de nuevo.');
      setPaso('novedad');
    }
  }

  if (!permission) {
    return <View style={styles.centro}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (!permission.granted) {
    return (
      <View style={styles.centro}>
        <Ionicons name="camera-outline" size={44} color={colors.textFaint} />
        <Text style={styles.centroTitulo}>Acceso a la cámara</Text>
        <Text style={styles.centroTexto}>Se necesita la cámara para escanear el QR y registrar la evidencia.</Text>
        <PrimaryButton title="Dar permiso" onPress={requestPermission} style={{ alignSelf: 'stretch' }} />
        <GhostButton title="Volver" onPress={onCancelar} />
      </View>
    );
  }

  // Pasos con cámara activa: escaneo, captura automática (ronda) o manual (incidente).
  if (paso === 'scan' || paso === 'disparo_area' || paso === 'disparo_selfie' || paso === 'foto_manual') {
    const esSelfie = paso === 'disparo_selfie';
    const instruccion = paso === 'scan' ? 'Apuntá al código QR de la sección'
      : paso === 'foto_manual' ? 'Encuadrá lo que querés reportar y tocá el botón'
      : 'Registrando evidencia, no muevas el teléfono…';
    return (
      <View style={styles.camContainer}>
        <CameraView
          ref={camaraRef}
          style={StyleSheet.absoluteFillObject}
          facing={esSelfie ? 'front' : 'back'}
          onCameraReady={() => setCamaraLista(true)}
          barcodeScannerSettings={paso === 'scan' ? { barcodeTypes: ['qr'] } : undefined}
          onBarcodeScanned={paso === 'scan' ? handleBarcode : undefined}
        />
        {paso === 'scan' && <View style={styles.marco} />}
        <View style={styles.overlay}>
          <View style={styles.instruccionWrap}>
            <Ionicons name={paso === 'scan' ? 'qr-code-outline' : 'camera'} size={18} color="#fff" />
            <Text style={styles.instruccion}>{instruccion}</Text>
            {(paso === 'disparo_area' || paso === 'disparo_selfie') && <ActivityIndicator color="#fff" style={{ marginTop: 4 }} />}
            {avisoFoto && paso === 'foto_manual' ? <Text style={styles.avisoFotoCamara}>{avisoFoto}</Text> : null}
          </View>

          {paso === 'foto_manual' ? (
            <View style={{ alignItems: 'center', gap: 20 }}>
              <TouchableOpacity onPress={capturarManual} disabled={!camaraLista} style={styles.shutterBtn} activeOpacity={0.75}>
                <View style={styles.shutterInner} />
              </TouchableOpacity>
              <TouchableOpacity onPress={onCancelar}>
                <Text style={styles.cancelarCamText}>Cancelar incidente</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity onPress={onCancelar} style={styles.cancelarCam}>
              <Text style={styles.cancelarCamText}>{modoLibre ? 'Cancelar incidente' : 'Cancelar ronda'}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  if (paso === 'enviando') {
    return (
      <View style={styles.centro}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={styles.centroTexto}>Registrando check-in…</Text>
      </View>
    );
  }

  // Paso novedad (multi-selección)
  return (
    <ScrollView style={styles.form} contentContainerStyle={styles.formContent}>
      <Text style={styles.titulo}>{modoLibre ? 'Reportar incidente' : `Sección ${codigo}`}</Text>
      {modoLibre && <Text style={styles.subtituloLibre}>Fuera de una sección — ej. algo que viste caminando entre puntos</Text>}
      <Text style={styles.subtitulo}>EVIDENCIA CAPTURADA</Text>
      <View style={styles.miniaturas}>
        {areaUri && (
          <View style={styles.miniWrap}>
            <Image source={{ uri: areaUri }} style={styles.mini} />
            <Text style={styles.miniLabel}>Área</Text>
          </View>
        )}
        {selfieUri && (
          <View style={styles.miniWrap}>
            <Image source={{ uri: selfieUri }} style={styles.mini} />
            <Text style={styles.miniLabel}>Selfie</Text>
          </View>
        )}
      </View>
      {avisoFoto ? (
        <View style={styles.avisoFotoRow}>
          <Ionicons name="alert-circle" size={15} color={colors.warning} />
          <Text style={styles.avisoFotoTexto}>{avisoFoto}</Text>
        </View>
      ) : null}

      <Text style={styles.label}>¿Cómo está el área?</Text>
      <TouchableOpacity
        activeOpacity={0.85}
        style={[styles.opcionOk, esOk && styles.opcionOkActiva]}
        onPress={() => setNovedades([])}
      >
        <Ionicons name={esOk ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={esOk ? colors.success : colors.textMuted} />
        <Text style={[styles.opcionOkTexto, esOk && { color: colors.success }]}>Todo OK</Text>
      </TouchableOpacity>

      <Text style={styles.label}>O marcá una o varias novedades:</Text>
      <View style={styles.chips}>
        {CATEGORIAS_NOVEDAD.map((c) => {
          const activo = novedades.includes(c.valor);
          return (
            <TouchableOpacity
              key={c.valor}
              activeOpacity={0.8}
              style={[styles.chip, activo && styles.chipActivo]}
              onPress={() => toggleCategoria(c.valor)}
            >
              {activo && <Ionicons name="checkmark" size={14} color="#fff" style={{ marginRight: 4 }} />}
              <Text style={[styles.chipTexto, activo && styles.chipTextoActivo]}>{c.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {!esOk && (
        <TextInput
          style={styles.comentario}
          value={comentario}
          onChangeText={setComentario}
          placeholder="Comentario (opcional)…"
          placeholderTextColor={colors.textFaint}
          multiline
        />
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PrimaryButton
        title={modoLibre ? 'Enviar incidente' : 'Registrar check-in'}
        icon="checkmark-done"
        onPress={enviar}
        style={{ marginTop: 18 }}
      />
      <GhostButton title={modoLibre ? 'Cancelar incidente' : 'Cancelar ronda'} tone="danger" onPress={onCancelar} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  camContainer: { flex: 1, backgroundColor: '#000' },
  marco: {
    position: 'absolute', top: '30%', left: '15%', width: '70%', height: '32%',
    borderWidth: 2.5, borderColor: colors.primary, borderRadius: 20,
  },
  overlay: { flex: 1, justifyContent: 'space-between', alignItems: 'center', padding: 24, paddingTop: 60, paddingBottom: 40 },
  instruccionWrap: { backgroundColor: 'rgba(10,14,22,0.88)', paddingVertical: 12, paddingHorizontal: 18, borderRadius: 14, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border },
  instruccion: { color: '#fff', fontSize: 15, textAlign: 'center', fontWeight: '500' },
  avisoFotoCamara: { color: colors.warning, fontSize: 12.5, textAlign: 'center', marginTop: 6, fontWeight: '600' },
  cancelarCam: { backgroundColor: 'rgba(255,255,255,0.12)', paddingVertical: 12, paddingHorizontal: 28, borderRadius: radius.pill },
  cancelarCamText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  shutterBtn: {
    width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: '#fff',
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.15)',
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#fff' },

  centro: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg, padding: 24, gap: 14 },
  centroTitulo: { color: colors.text, fontSize: 20, fontWeight: '800' },
  centroTexto: { color: colors.textMuted, fontSize: 15, textAlign: 'center' },

  form: { flex: 1, backgroundColor: colors.bg },
  formContent: { padding: 20, paddingTop: 48, paddingBottom: 32 },
  titulo: { fontSize: 23, fontWeight: '800', color: colors.text },
  subtituloLibre: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  subtitulo: { color: colors.textFaint, fontSize: 11, fontWeight: '700', letterSpacing: 0.8, marginTop: 14, marginBottom: 10 },
  miniaturas: { flexDirection: 'row', gap: 14, marginBottom: 8 },
  miniWrap: { alignItems: 'center', gap: 6 },
  mini: { width: 92, height: 92, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  miniLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  avisoFotoRow: {
    flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12, padding: 10,
    backgroundColor: colors.warningSoft, borderRadius: radius.sm, borderWidth: 1, borderColor: 'rgba(245,165,36,0.3)',
  },
  avisoFotoTexto: { color: colors.warning, fontSize: 12.5, fontWeight: '500', flex: 1 },
  label: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 20, marginBottom: 10 },
  opcionOk: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.card, borderRadius: radius.sm, padding: 15, borderWidth: 1.5, borderColor: colors.border,
  },
  opcionOkActiva: { borderColor: colors.success, backgroundColor: colors.successSoft },
  opcionOkTexto: { color: colors.text, fontSize: 16, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.pill, paddingVertical: 9, paddingHorizontal: 15, borderWidth: 1, borderColor: colors.border },
  chipActivo: { backgroundColor: colors.warning, borderColor: colors.warning },
  chipTexto: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  chipTextoActivo: { color: '#1A1205', fontWeight: '700' },
  comentario: {
    backgroundColor: colors.card, color: colors.text, borderRadius: radius.sm, padding: 14, marginTop: 14,
    minHeight: 80, textAlignVertical: 'top', borderWidth: 1, borderColor: colors.border,
  },
  error: { color: colors.danger, textAlign: 'center', marginTop: 12, fontWeight: '500' },
});
