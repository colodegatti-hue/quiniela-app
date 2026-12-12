import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import Extracto from '../componentes/Extracto.jsx';
import TablaDelDia from '../componentes/TablaDelDia.jsx';
import { PRINCIPALES, TURNOS, TODOS_LOS_TURNOS, obtenerResultados, resultadosGuardados, extractoDe, sortea } from '../util/datos.js';
import ElegirQuinielas, { useQuinielasVisibles } from '../componentes/ElegirQuinielas.jsx';
import PromoQuini6 from '../componentes/PromoQuini6.jsx';
import CompartirApp from '../componentes/CompartirApp.jsx';
import NumeroSuerte from '../componentes/NumeroSuerte.jsx';
import Turista from '../componentes/Turista.jsx';
import Pozos from '../componentes/Pozos.jsx';
import { hoy, sumarDias, diaSemana, fechaLarga, yaEsLaHora, ahoraArgentina, minutosDelDia } from '../util/fechas.js';
import { cargarJugadas, jugadaAplica } from '../util/jugadas.js';
import { UBICACIONES } from '../../../shared/premios.js';
import { compartir, textoExtracto, textoCabezas, ENLACE_INVITACION } from '../util/herramientas.js';
import { imagenExtracto, imagenCabezas, compartirImagen } from '../util/imagen.js';
import useMensaje from '../componentes/useMensaje.js';

// Ubicaciones a resaltar en un extracto según las jugadas guardadas
function ubicacionesJugadas(jugadas, fecha, turno, quiniela, numeros) {
  const set = new Set();
  for (const j of jugadas) {
    if (!jugadaAplica(j, fecha) || !j.turnos.includes(turno) || !j.quinielas.includes(quiniela)) continue;
    const { desde, hasta } = UBICACIONES[j.ubicacion];
    for (let p = desde; p <= hasta; p++) if (numeros[p - 1].endsWith(j.numero)) set.add(p);
  }
  return set;
}

const CLAVE_VISTA = 'quiniela.vista.v1';
function leerVista() {
  try { return localStorage.getItem(CLAVE_VISTA) || 'dia'; } catch { return 'dia'; }
}

// Turnos de hoy "en vivo": ya se sortearon hace menos de 90 minutos y les falta alguna quiniela
export function turnosEnVivo(fecha, datos, instante = new Date()) {
  const a = ahoraArgentina(instante);
  const r = new Set();
  if (fecha !== a.fecha) return r;
  for (const t of TURNOS) {
    const pasaron = a.minutos - minutosDelDia(t.hora);
    if (pasaron < 0 || pasaron > 90) continue;
    // Solo las principales: algunas provincias no sortean todos los turnos
    const faltan = PRINCIPALES.filter((q) => sortea(q.id, t.id, fecha)).some((q) => !extractoDe(datos, t.id, q.id));
    if (faltan) r.add(t.id);
  }
  return r;
}

export default function Resultados() {
  const visibles = useQuinielasVisibles();
  const [fecha, setFecha] = useState(() => (diaSemana(hoy()) === 0 ? sumarDias(hoy(), -1) : hoy()));
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [turnoElegido, setTurnoElegido] = useState(null);
  const jugadas = useMemo(() => cargarJugadas(), []);
  const calendario = useRef(null);
  const [mensaje, setMensaje] = useMensaje();
  const [vista, setVista] = useState(leerVista);
  function cambiarVista(v) {
    setVista(v);
    // La Poceada no queda como vista de arranque: al abrir la app se ven los resultados
    if (v !== 'pozos') { try { localStorage.setItem(CLAVE_VISTA, v); } catch { /* modo privado */ } }
  }

  // Comparte como imagen (con la marca y el enlace); si algo falla, como texto
  async function compartirComoImagen(armar, archivo, leyenda, textoRespaldo) {
    try {
      const r = await compartirImagen(await armar(), archivo, `${leyenda}\nMás resultados al instante: ${ENLACE_INVITACION}`);
      if (r === 'descargado') setMensaje('Bajamos la imagen: compartila desde tu galería.');
    } catch {
      compartirTexto(textoRespaldo);
    }
  }

  async function compartirTexto(texto) {
    try {
      const r = await compartir(texto);
      if (r === 'copiado') setMensaje('Copiado: pegalo donde quieras');
    } catch {
      setMensaje('Tu teléfono no dejó compartir');
    }
  }

  function abrirCalendario() {
    const c = calendario.current;
    if (!c) return;
    if (c.showPicker) {
      try { c.showPicker(); return; } catch { /* algunos navegadores no lo permiten */ }
    }
    c.focus();
    c.click();
  }

  const cargar = useCallback(async (f) => {
    setCargando(true);
    setError(null);
    // Mientras busca, muestra lo que ya tenía guardado el teléfono
    const guardado = resultadosGuardados(f);
    setDatos((d) => (d && d.fecha === f && !d.sinConexion ? d : guardado));
    try {
      setDatos(await obtenerResultados(f));
    } catch {
      setDatos(null);
      setError('No pudimos traer los resultados. Revisá tu conexión y tocá "Actualizar".');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    setTurnoElegido(null);
    cargar(fecha);
  }, [fecha, cargar]);

  // Cuando vuelve la señal, trae lo nuevo solo
  useEffect(() => {
    const alVolver = () => cargar(fecha);
    window.addEventListener('online', alVolver);
    return () => window.removeEventListener('online', alVolver);
  }, [fecha, cargar]);

  // Hoy: mientras haya un turno en vivo (falta alguna quiniela), se actualiza solo cada 30 segundos
  useEffect(() => {
    if (fecha !== hoy()) return undefined;
    const id = setInterval(() => {
      const falta = TURNOS.some((t) => yaEsLaHora(fecha, t.hora) && !datos?.turnos?.some((x) => x.turno === t.id));
      if (falta || turnosEnVivo(fecha, datos).size) cargar(fecha);
    }, 30000);
    return () => clearInterval(id);
  }, [fecha, datos, cargar]);

  const salieron = new Set((datos?.turnos ?? []).map((t) => t.turno));
  const ultimoQueSalio = [...TODOS_LOS_TURNOS].reverse().find((t) => salieron.has(t.id))?.id;
  const turno = turnoElegido ?? ultimoQueSalio ?? TURNOS[0].id;
  const infoTurno = TODOS_LOS_TURNOS.find((t) => t.id === turno);
  const esDomingo = diaSemana(fecha) === 0;
  const esHoy = fecha === hoy();
  const enVivo = turnosEnVivo(fecha, datos);
  const jugadasCabeza = (t, q, n) => ubicacionesJugadas(jugadas, fecha, t, q, [n, ...Array(19).fill('')]).has(1);
  // Al tocar un número de la tabla: abre ese turno y lleva a esa quiniela
  const [foco, setFoco] = useState(null);
  const [desdeTabla, setDesdeTabla] = useState(false);
  function elegirTurno(t, q = null) {
    setTurnoElegido(t);
    setFoco(q);
    setDesdeTabla(true);
    setVista('turno'); // sin guardarla: la próxima vez la app vuelve a abrir en "Todo el día"
  }
  // Botón flotante para volver sin tener que subir la pantalla
  const [bajo, setBajo] = useState(false);
  useEffect(() => {
    const alMover = () => setBajo(window.scrollY > 350);
    alMover();
    window.addEventListener('scroll', alMover, { passive: true });
    return () => window.removeEventListener('scroll', alMover);
  }, []);
  function volver() {
    if (desdeTabla) { setVista('dia'); setDesdeTabla(false); setFoco(null); }
    window.scrollTo({ top: 0, behavior: desdeTabla ? 'auto' : 'smooth' });
  }
  useEffect(() => {
    if (!foco || vista !== 'turno') return undefined;
    const id = setTimeout(() => {
      const el = document.getElementById(`extracto-${foco}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    const fin = setTimeout(() => setFoco(null), 2500);
    return () => { clearTimeout(id); clearTimeout(fin); };
  }, [foco, vista, turno]);

  const horaGuardado = datos?.guardado ? ` a las ${new Date(datos.guardado).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires' })}` : '';
  const notaSinConexion = datos?.sinConexion && !cargando
    ? <p className="nota">Sin conexión: te mostramos lo que guardó tu teléfono{horaGuardado}. Se actualiza solo cuando vuelva la señal.</p>
    : null;

  return (
    <section className="pantalla">
      <div className="selector-fecha">
        <button type="button" className="flecha" onClick={() => setFecha(sumarDias(fecha, -1))} aria-label="Día anterior">‹</button>
        <h2>
          <button type="button" className="fecha-boton" onClick={abrirCalendario} aria-label="Elegir otra fecha">
            {esHoy ? 'Hoy, ' : ''}
            {fechaLarga(fecha)}
          </button>
        </h2>
        <input
          ref={calendario}
          type="date"
          className="calendario"
          max={hoy()}
          value={fecha}
          onChange={(e) => e.target.value && setFecha(e.target.value)}
          tabIndex={-1}
          aria-hidden="true"
        />
        <button type="button" className="flecha" onClick={() => setFecha(sumarDias(fecha, 1))} disabled={esHoy} aria-label="Día siguiente">›</button>
      </div>

      {esDomingo ? (
        <div className="aviso">
          <p>Los domingos no hay sorteos de quiniela.</p>
          <button type="button" className="boton" onClick={() => setFecha(sumarDias(fecha, -1))}>Ver los del sábado</button>
        </div>
      ) : (
        <>
          <div className="filtros-fila vista-resultados">
            <div className="segmentado" role="group" aria-label="Cómo ver los resultados">
              <button type="button" aria-pressed={vista === 'dia'} onClick={() => { cambiarVista('dia'); setDesdeTabla(false); }}>Todo el día</button>
              <button type="button" aria-pressed={vista === 'turno'} onClick={() => { cambiarVista('turno'); setDesdeTabla(false); }}>Por turno</button>
              <button type="button" aria-pressed={vista === 'pozos'} onClick={() => cambiarVista('pozos')}>Poceada y Plus</button>
            </div>
            {enVivo.size > 0 && <span className="vivo">EN VIVO</span>}
          </div>

          {vista === 'pozos' && <Pozos fecha={fecha} />}

          {vista === 'dia' && datos && !error && (
            <>
              {notaSinConexion}
              <TablaDelDia fecha={fecha} datos={datos} enVivo={enVivo} jugadasCabeza={jugadasCabeza} alElegir={elegirTurno} quinielas={visibles} />
              <Turista fecha={fecha} datos={datos} alElegir={() => elegirTurno('turista', 'cordoba')} />
              <ElegirQuinielas />
              <p className="nota">Tocá un número para ver los 20 de ese turno. Las quinielas van apareciendo a medida que cada lotería las publica.</p>
            </>
          )}

          {vista === 'turno' && (<>
          <nav className="turnos" aria-label="Turnos del día">
            {TODOS_LOS_TURNOS.map((t) => {
              const salio = salieron.has(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`turno${t.id === turno ? ' activo' : ''}${salio ? ' salio' : ''}`}
                  aria-pressed={t.id === turno}
                  onClick={() => { setTurnoElegido(t.id); setFoco(null); }}
                >
                  <span className="turno-nombre">{t.nombre}{enVivo.has(t.id) && <span className="vivo-punto" aria-label="en vivo" />}</span>
                  <span className="turno-hora">{t.hora}</span>
                </button>
              );
            })}
          </nav>

          {datos && salieron.has(turno) && (
            <div className="acciones-turno">
              <button
                type="button"
                className="enlace"
                onClick={() => {
                  const t = datos.turnos.find((x) => x.turno === turno);
                  const filas = visibles.filter((q) => /^\d{4}$/.test(String(t?.quinielas?.[q.id]?.numeros?.[0] ?? ''))).map((q) => ({ nombre: q.nombre, numero: t.quinielas[q.id].numeros[0] }));
                  compartirComoImagen(
                    () => imagenCabezas({ turno: infoTurno.nombre, hora: infoTurno.hora, fecha, filas }),
                    `cabezas-${infoTurno.id}-${fecha}.png`,
                    `Cabezas de ${infoTurno.nombre}`,
                    textoCabezas({ turno, fecha, resultados: datos }),
                  );
                }}
              >
                📷 Compartir las cabezas de {infoTurno.nombre}
              </button>
            </div>
          )}

          {notaSinConexion}

          {error && (
            <div className="aviso">
              <p>{error}</p>
              <button type="button" className="boton" onClick={() => cargar(fecha)}>Actualizar</button>
            </div>
          )}

          {!error && cargando && !datos && <p className="nota">Buscando los resultados…</p>}

          {!error && datos && !salieron.has(turno) && (
            <div className="aviso">
              {yaEsLaHora(fecha, infoTurno.hora) ? (
                <>
                  <p>{infoTurno.nombre} se sorteó a las {infoTurno.hora}. Los resultados suelen aparecer en pocos minutos.</p>
                  <button type="button" className="boton" onClick={() => cargar(fecha)} disabled={cargando}>
                    {cargando ? 'Buscando…' : 'Actualizar'}
                  </button>
                </>
              ) : (
                <p>{infoTurno.nombre} se sortea a las {infoTurno.hora}. Cuando salga, lo vas a ver acá.</p>
              )}
            </div>
          )}

          {datos && salieron.has(turno) && (
            <div className="extractos">
              {/* La Turista es solo de Córdoba: se muestra aunque Córdoba esté oculta */}
              {(turno === 'turista' ? PRINCIPALES.filter((q) => q.id === 'cordoba') : visibles).map((q) => {
                const numeros = extractoDe(datos, turno, q.id);
                if (!numeros) return null;
                return (
                  <Extracto
                    key={q.id}
                    id={`extracto-${q.id}`}
                    destacado={foco === q.id}
                    nombre={q.completo}
                    numeros={numeros}
                    resaltadas={ubicacionesJugadas(jugadas, fecha, turno, q.id, numeros)}
                    alCompartir={() => compartirComoImagen(
                      () => imagenExtracto({ quiniela: q.completo, turno: infoTurno.nombre, hora: infoTurno.hora, fecha, numeros }),
                      `quiniela-${q.id}-${infoTurno.id}-${fecha}.png`,
                      `Quiniela ${q.completo}, ${infoTurno.nombre}`,
                      textoExtracto({ quiniela: q.id, turno, fecha, numeros }),
                    )}
                  />
                );
              })}
              {enVivo.has(turno) && <p className="nota">Faltan quinielas de este turno: aparecen solas apenas se publican.</p>}
              <ElegirQuinielas />
              <p className="nota">
                Resultados informativos: antes de cobrar, verificá con el extracto oficial de cada lotería.
              </p>
            </div>
          )}
          </>)}

          {vista === 'dia' && error && (
            <div className="aviso">
              <p>{error}</p>
              <button type="button" className="boton" onClick={() => cargar(fecha)}>Actualizar</button>
            </div>
          )}
          {vista === 'dia' && !error && cargando && !datos && <p className="nota">Buscando los resultados…</p>}
        </>
      )}
      {vista === 'turno' && (desdeTabla || bajo) && (
        <button type="button" className="boton volver-flotante" onClick={volver}>
          {desdeTabla ? '← Volver a todos los resultados' : '↑ Volver arriba'}
        </button>
      )}
      {mensaje && <p className="mensaje" role="status">{mensaje}</p>}
      <NumeroSuerte />
      <CompartirApp />
      <PromoQuini6 />
    </section>
  );
}
