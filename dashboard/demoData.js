// Generador de datos de DEMOSTRACIÓN para el dashboard — 100% client-side.
//
// Sirve para mostrarle al cliente cómo luce el "dashboard inteligente" con
// ~30 días de historial sin depender de que el backend ya tenga datos reales
// ni de haber redesplegado Apps Script. Usa el mismo shape de respuesta que
// los endpoints reales (?data=resumen, ?data=analitica, ?data=fotos,
// ?data=jornadas, ?data=jornada_detalle) para que el resto del dashboard no
// necesite lógica distinta según la fuente.
//
// Semilla fija -> los números no cambian entre recargas, así el cliente
// puede seguir la misma historia ("Carlos Ruiz" / "Depósito Norte") cada vez.
// Las fotos son placeholders de picsum.photos (no hay Drive real en demo).

(function () {
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const GUARDIAS = ['Juan Pérez', 'María Gómez', 'Ana Torres', 'Carlos Ruiz', 'Lucía Fernández'];
  const SECCIONES = [
    { codigo: 'A1', nombre: 'Portón Principal', lat: -34.603722, lng: -58.381592 },
    { codigo: 'A2', nombre: 'Depósito Norte', lat: -34.602500, lng: -58.380000 },
    { codigo: 'A3', nombre: 'Perímetro Sur', lat: -34.605000, lng: -58.383000 },
    { codigo: 'A4', nombre: 'Estacionamiento', lat: -34.604600, lng: -58.382200 },
    { codigo: 'A5', nombre: 'Oficinas Administrativas', lat: -34.603000, lng: -58.380900 },
  ];
  const CATEGORIAS_ALEATORIAS = ['puerta_abierta', 'luces_encendidas', 'aire_encendido', 'equipos_encendidos', 'otro'];
  const CRITICAS = ['intento_robo', 'persona_no_autorizada', 'dano_infraestructura'];

  const GUARDIA_PROBLEMATICO = 'Carlos Ruiz';
  const SECCION_PROBLEMATICA = 'Depósito Norte';

  function calcularAlerta(dentroDeRadio, hayNovedad, tipo) {
    if (hayNovedad && CRITICAS.indexOf(tipo) !== -1) return 'rojo';
    const negativos = (dentroDeRadio ? 0 : 1) + (hayNovedad ? 1 : 0);
    if (negativos === 0) return 'verde';
    if (negativos === 1) return 'amarillo';
    return 'rojo';
  }

  function idJornadaDemo(guardia, fecha) {
    return 'DEMO-' + fecha.toISOString().slice(0, 10) + '-' + guardia.replace(/\s+/g, '');
  }

  function fotoPlaceholder(seedTxt) {
    return `https://picsum.photos/seed/${encodeURIComponent(seedTxt)}/480/320`;
  }

  let cache = null; // { dias, eventos, jornadas }

  function generarDataset(dias) {
    if (cache && cache.dias === dias) return cache;

    const rand = mulberry32(20260723);
    const eventos = [];
    const jornadas = [];
    const ahora = new Date();

    for (let d = dias - 1; d >= 0; d--) {
      const fecha = new Date(ahora.getTime() - d * 86400000);
      const diaSemana = fecha.getDay();

      GUARDIAS.forEach((guardia, gi) => {
        if (rand() < 0.15) return; // día franco

        const turnoNoche = gi % 2 === 1;
        const horaInicio = turnoNoche ? 18 + Math.floor(rand() * 2) : 6 + Math.floor(rand() * 2);
        const duracionHoras = 8 + rand() * 1.5;
        const inicio = new Date(fecha);
        inicio.setHours(horaInicio, Math.floor(rand() * 60), 0, 0);
        const fin = new Date(inicio.getTime() + duracionHoras * 3600000);
        const idJornada = idJornadaDemo(guardia, fecha);

        jornadas.push({ id_jornada: idJornada, guardia, inicio: inicio.toISOString(), fin: fin.toISOString(), estado: 'cerrada' });

        SECCIONES.forEach((seccion) => {
          const rondas = 2 + Math.floor(rand() * 2);
          for (let p = 1; p <= rondas; p++) {
            const fraccion = (p - 0.5) / rondas + (rand() - 0.5) * 0.05;
            const ts = new Date(inicio.getTime() + fraccion * (fin.getTime() - inicio.getTime()));
            const horaTS = ts.getHours();

            const esPatronNocturno = seccion.nombre === SECCION_PROBLEMATICA &&
              (horaTS >= 22 || horaTS < 2) && (diaSemana === 5 || diaSemana === 6);
            const esGuardiaProblematico = guardia === GUARDIA_PROBLEMATICO;

            let probNovedad = 0.06;
            if (esPatronNocturno) probNovedad = 0.75;
            if (esGuardiaProblematico) probNovedad += 0.18;

            let tipo = null;
            if (rand() < probNovedad) {
              if (esPatronNocturno) {
                tipo = rand() < 0.7 ? 'aire_encendido' : 'luces_encendidas';
              } else {
                tipo = CATEGORIAS_ALEATORIAS[Math.floor(rand() * CATEGORIAS_ALEATORIAS.length)];
                if (rand() < 0.03) tipo = 'persona_no_autorizada';
              }
            }

            const dentroDeRadio = rand() < 0.94;
            const hayNovedad = !!tipo;
            const alerta = calcularAlerta(dentroDeRadio, hayNovedad, tipo);

            eventos.push({
              timestamp: ts, id_jornada: idJornada, guardia,
              seccion: seccion.nombre, codigo_seccion: seccion.codigo, pasada_nro: p,
              tipo: tipo || 'ok', alerta, hayNovedad,
              comentario_novedad: hayNovedad ? 'Generado por simulación de demo' : '',
              foto_area_url: fotoPlaceholder(idJornada + '-' + seccion.codigo + '-' + p),
            });
          }
        });
      });
    }

    cache = { dias, eventos, jornadas };
    return cache;
  }

  function agregarAnalitica(dias) {
    dias = dias || 30;
    const { eventos } = generarDataset(dias);

    const porGuardia = {}, porSeccion = {}, porHora = {}, porCategoria = {};
    let totalCheckins = 0, totalNovedades = 0, totalRojas = 0, totalAmarillas = 0;
    const eventosNovedad = [];

    eventos.forEach((e) => {
      totalCheckins++;
      if (e.alerta === 'rojo') totalRojas++;
      if (e.alerta === 'amarillo') totalAmarillas++;
      if (e.hayNovedad) totalNovedades++;

      porGuardia[e.guardia] = porGuardia[e.guardia] || { nombre: e.guardia, checkins: 0, novedades: 0, rojas: 0, amarillas: 0 };
      const pg = porGuardia[e.guardia];
      pg.checkins++;
      if (e.hayNovedad) pg.novedades++;
      if (e.alerta === 'rojo') pg.rojas++;
      if (e.alerta === 'amarillo') pg.amarillas++;

      porSeccion[e.seccion] = porSeccion[e.seccion] || { nombre: e.seccion, checkins: 0, novedades: 0, rojas: 0, amarillas: 0 };
      const ps = porSeccion[e.seccion];
      ps.checkins++;
      if (e.hayNovedad) ps.novedades++;
      if (e.alerta === 'rojo') ps.rojas++;
      if (e.alerta === 'amarillo') ps.amarillas++;

      const hora = e.timestamp.getHours();
      porHora[hora] = porHora[hora] || { hora, checkins: 0, incidentes: 0 };
      porHora[hora].checkins++;
      if (e.hayNovedad || e.alerta !== 'verde') porHora[hora].incidentes++;

      if (e.hayNovedad) {
        porCategoria[e.tipo] = (porCategoria[e.tipo] || 0) + 1;
        eventosNovedad.push({
          timestamp: e.timestamp.toISOString(), guardia: e.guardia, seccion: e.seccion,
          tipo: e.tipo, comentario: e.comentario_novedad, alerta: e.alerta,
        });
      }
    });

    const score = (o) => o.rojas * 3 + o.amarillas * 1.5 + o.novedades;
    const rankingGuardias = Object.values(porGuardia).sort((a, b) => score(b) - score(a));
    const rankingAreas = Object.values(porSeccion).sort((a, b) => score(b) - score(a));

    const heatmapHorario = [];
    for (let h = 0; h < 24; h++) heatmapHorario.push(porHora[h] || { hora: h, checkins: 0, incidentes: 0 });
    const horaCritica = heatmapHorario.slice().sort((a, b) => b.incidentes - a.incidentes)[0];

    const topCategorias = Object.keys(porCategoria)
      .map((t) => ({ tipo: t, ocurrencias: porCategoria[t] }))
      .sort((a, b) => b.ocurrencias - a.ocurrencias);

    eventosNovedad.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const ahora = new Date();
    const desde = new Date(ahora.getTime() - dias * 86400000);

    return {
      ok: true, demo: true, periodo_dias: dias,
      desde: desde.toISOString().slice(0, 10), hasta: ahora.toISOString().slice(0, 10),
      resumen: {
        total_checkins: totalCheckins, total_novedades: totalNovedades,
        alertas_rojas: totalRojas, alertas_amarillas: totalAmarillas,
        guardia_critico: rankingGuardias[0] ? rankingGuardias[0].nombre : null,
        area_critica: rankingAreas[0] ? rankingAreas[0].nombre : null,
        horario_critico: horaCritica && horaCritica.incidentes > 0 ? String(horaCritica.hora).padStart(2, '0') + ':00' : null,
      },
      ranking_guardias: rankingGuardias,
      ranking_areas: rankingAreas,
      heatmap_horario: heatmapHorario,
      top_categorias: topCategorias,
      eventos_recientes: eventosNovedad.slice(0, 25),
    };
  }

  function mapaDemo() {
    const seedHoy = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ''));
    const r = mulberry32(seedHoy);
    const puntos = SECCIONES.map((s) => {
      const requeridas = 2 + Math.floor(r() * 2);
      const hechas = Math.floor(r() * (requeridas + 1));
      const alerta = r() < 0.12 ? 'rojo' : r() < 0.3 ? 'amarillo' : 'verde';
      return {
        codigo_seccion: s.codigo, nombre: s.nombre, lat: s.lat, lng: s.lng,
        requeridas, hechas, progreso: Math.min(1, requeridas ? hechas / requeridas : 0),
        completa: hechas >= requeridas, alerta, ultima: new Date().toISOString(),
      };
    });
    const completas = puntos.filter((p) => p.completa).length;
    return {
      ok: true, demo: true, fecha: new Date().toISOString().slice(0, 10),
      jornadas_abiertas: 2, jornadas_hoy: Math.max(1, GUARDIAS.length - 1),
      secciones_completas: completas, secciones_totales: puntos.length, puntos,
    };
  }

  function listarJornadas(dias) {
    const { jornadas } = generarDataset(dias || 30);
    return { ok: true, jornadas: jornadas.slice().sort((a, b) => new Date(b.inicio) - new Date(a.inicio)) };
  }

  function jornadaDetalle(idJornada) {
    const { jornadas, eventos } = generarDataset(30);
    const jornada = jornadas.find((j) => j.id_jornada === idJornada);
    if (!jornada) return { ok: false, error: 'jornada_inexistente' };
    const checkins = eventos
      .filter((e) => e.id_jornada === idJornada)
      .map((e) => ({
        timestamp: e.timestamp.toISOString(), seccion: e.seccion, codigo_seccion: e.codigo_seccion,
        pasada_nro: e.pasada_nro, foto_area_url: e.foto_area_url, estado_alerta: e.alerta,
        tipo_novedad: e.tipo, comentario_novedad: e.comentario_novedad,
      }))
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    return { ok: true, jornada, checkins };
  }

  function filtrarFotos(filtros) {
    filtros = filtros || {};
    const { eventos } = generarDataset(Number(filtros.dias) || 30);
    const resultado = eventos
      .filter((e) => !filtros.guardia || e.guardia === filtros.guardia)
      .filter((e) => !filtros.seccion || e.codigo_seccion === filtros.seccion)
      .filter((e) => !filtros.categoria || e.tipo === filtros.categoria)
      .filter((e) => !filtros.fecha || e.timestamp.toISOString().slice(0, 10) === filtros.fecha)
      .filter((e) => filtros.hora === undefined || filtros.hora === '' || e.timestamp.getHours() === Number(filtros.hora))
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 120)
      .map((e) => ({
        timestamp: e.timestamp.toISOString(), id_jornada: e.id_jornada, guardia: e.guardia,
        seccion: e.seccion, codigo_seccion: e.codigo_seccion, pasada_nro: e.pasada_nro,
        foto_area_url: e.foto_area_url, estado_alerta: e.alerta, tipo_novedad: e.tipo,
        comentario_novedad: e.comentario_novedad,
      }));
    return { ok: true, total: resultado.length, fotos: resultado };
  }

  window.DemoData = { agregarAnalitica, mapaDemo, listarJornadas, jornadaDetalle, filtrarFotos };
})();
