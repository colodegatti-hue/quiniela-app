import { useEffect, useState } from 'react';
import { PRINCIPALES, PROVINCIALES } from '../util/datos.js';
import { usePro } from '../util/pro.js';
import {
  soporteAvisos, suscripcionActual, activarAvisos, desactivarAvisos, cambiarPreferencias, avisoDePrueba, cargarPreferencias,
} from '../util/avisos.js';

const TEXTOS_SIN_SOPORTE = {
  'iphone-sin-instalar': 'En iPhone, primero instalá la app: en Safari tocá Compartir y después "Agregar a inicio". Abrila desde ese ícono y activá los avisos.',
  'sin-soporte': 'Este navegador no permite avisos. Probá con Chrome en Android o instalando la app en iPhone.',
  bloqueado: 'Los avisos están bloqueados para esta app. Activalos en los ajustes del teléfono (Notificaciones) y volvé a intentar.',
};

// "Avisame cuando salga el 47": números a seguir en cualquier quiniela
function AlertasNumeros({ prefs, cambiar }) {
  const [nuevo, setNuevo] = useState('');
  const soloEn = prefs.alertasQuinielas ?? [];
  const [eligiendo, setEligiendo] = useState(soloEn.length > 0);
  const [masProv, setMasProv] = useState(soloEn.some((x) => PROVINCIALES.some((p) => p.id === x)));
  const alternar = (id) => cambiar({ ...prefs, alertasQuinielas: soloEn.includes(id) ? soloEn.filter((x) => x !== id) : [...soloEn, id] });
  const { pro } = usePro();
  const alertas = prefs.alertas ?? [];
  const lleno = alertas.length >= 10;

  function agregar(e) {
    e.preventDefault();
    const n = nuevo.padStart(2, '0');
    if (!/^\d{1,2}$/.test(nuevo) || alertas.includes(n) || lleno) return;
    cambiar({ ...prefs, alertas: [...alertas, n] });
    setNuevo('');
  }

  if (!pro) {
    return (
      <div className="alertas">
        <p className="alertas-titulo">Avisarme cuando salga un número <span className="etiqueta-pro">Pro</span></p>
        <p className="tenue">Con Pro te avisamos al instante cuando sale el número que seguís, en cualquier quiniela.</p>
        <a className="enlace" href="#/pro">Ver Quiniela Pro</a>
      </div>
    );
  }

  return (
    <div className="alertas">
      <p className="alertas-titulo">Avisarme cuando salga un número</p>
      <p className="tenue">{eligiendo && soloEn.length ? 'En las quinielas que elijas, en cualquier turno.' : 'En cualquier quiniela y turno.'} Hasta 10 números de 2 cifras.</p>
      {alertas.length > 0 && (
        <ul className="fichas">
          {alertas.map((n) => (
            <li key={n}>
              <span>{n}</span>
              <button type="button" aria-label={`Quitar el ${n}`} onClick={() => cambiar({ ...prefs, alertas: alertas.filter((x) => x !== n) })}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <form className="alertas-agregar" onSubmit={agregar}>
        <input inputMode="numeric" maxLength={2} placeholder="Ej.: 47" value={nuevo} disabled={lleno} onChange={(e) => setNuevo(e.target.value.replace(/\D/g, ''))} aria-label="Número a seguir" />
        <button type="submit" className="boton secundario" disabled={!nuevo || lleno}>Agregar</button>
      </form>
      {alertas.length > 0 && (
        <div className="segmentado" role="group" aria-label="Dónde tiene que salir">
          <button type="button" aria-pressed={prefs.alertasDonde !== 'a_los_20'} onClick={() => cambiar({ ...prefs, alertasDonde: 'cabeza' })}>A la cabeza</button>
          <button type="button" aria-pressed={prefs.alertasDonde === 'a_los_20'} onClick={() => cambiar({ ...prefs, alertasDonde: 'a_los_20' })}>En los 20</button>
        </div>
      )}
      {alertas.length > 0 && (
        <>
          <div className="segmentado" role="group" aria-label="En qué quinielas">
            <button type="button" aria-pressed={!eligiendo} onClick={() => { setEligiendo(false); cambiar({ ...prefs, alertasQuinielas: [] }); }}>En todas</button>
            <button type="button" aria-pressed={eligiendo} onClick={() => { setEligiendo(true); if (!soloEn.length) cambiar({ ...prefs, alertasQuinielas: [...(prefs.quinielas ?? [])] }); }}>Solo en las que elijo</button>
          </div>
          {eligiendo && (
            <div className="opciones">
              {[...PRINCIPALES, ...(masProv ? PROVINCIALES : [])].map((q) => (
                <button key={q.id} type="button" className={`opcion${soloEn.includes(q.id) ? ' activa' : ''}`} aria-pressed={soloEn.includes(q.id)} onClick={() => alternar(q.id)}>{q.nombre}</button>
              ))}
              {!masProv && <button type="button" className="enlace" onClick={() => setMasProv(true)}>+ Más provincias</button>}
            </div>
          )}
          {eligiendo && !soloEn.length && <p className="nota">Elegí al menos una quiniela; si no, te avisamos en todas.</p>}
        </>
      )}
    </div>
  );
}

export default function PanelAvisos() {
  const [activos, setActivos] = useState(null); // null = revisando
  const [prefs, setPrefs] = useState(cargarPreferencias);
  const [ocupado, setOcupado] = useState(false);
  const [masProvincias, setMasProvincias] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [abierto, setAbierto] = useState(false); // con los avisos ya activados, las opciones arrancan cerradas
  const soporte = soporteAvisos();

  useEffect(() => {
    suscripcionActual().then((s) => setActivos(Boolean(s))).catch(() => setActivos(false));
  }, []);

  async function hacer(accion, exito) {
    setOcupado(true);
    setMensaje(null);
    try {
      await accion();
      if (exito) setMensaje(exito);
    } catch (e) {
      setMensaje(e?.message === 'permiso'
        ? 'Para recibir avisos, aceptá el permiso de notificaciones cuando el teléfono lo pida.'
        : 'No pudimos completar el cambio. Revisá tu conexión y probá de nuevo.');
    } finally {
      setOcupado(false);
    }
  }

  function cambiar(nuevas) {
    setPrefs(nuevas);
    if (activos) hacer(() => cambiarPreferencias(nuevas));
  }

  if (!soporte.ok) {
    return (
      <section className="bloque avisos">
        <h3>Avisos al instante</h3>
        <p>{TEXTOS_SIN_SOPORTE[soporte.motivo]}</p>
      </section>
    );
  }

  return (
    <section className="bloque avisos">
      <h3>Avisos al instante</h3>
      {activos === false && (
        <>
          <p>Te avisamos la cabeza de cada sorteo apenas sale, si sale una de tus jugadas (con el premio estimado) y cuando salga el número que sigas.</p>
          <button type="button" className="boton" disabled={ocupado} onClick={() => hacer(async () => { await activarAvisos(prefs); setActivos(true); }, 'Listo: los avisos quedaron activados.')}>
            {ocupado ? 'Activando…' : 'Activar avisos'}
          </button>
        </>
      )}

      {activos && !abierto && (
        <>
          <p>🔔 Activados: {resumenAvisos(prefs)}.</p>
          <button type="button" className="boton secundario" onClick={() => setAbierto(true)}>Cambiar avisos</button>
        </>
      )}

      {activos && abierto && (
        <div className="avisos-opciones">
          <label className="interruptor">
            <input type="checkbox" checked={prefs.cabezas} onChange={(e) => cambiar({ ...prefs, cabezas: e.target.checked })} />
            <span>Cabeza de cada sorteo</span>
          </label>
          {prefs.cabezas && (
            <div className="opciones">
              {[...PRINCIPALES, ...(masProvincias || prefs.quinielas.some((x) => PROVINCIALES.some((p) => p.id === x)) ? PROVINCIALES : [])].map((q) => {
                const elegida = prefs.quinielas.includes(q.id);
                return (
                  <button
                    key={q.id}
                    type="button"
                    className={`opcion${elegida ? ' activa' : ''}`}
                    aria-pressed={elegida}
                    onClick={() => cambiar({ ...prefs, quinielas: elegida ? prefs.quinielas.filter((x) => x !== q.id) : [...prefs.quinielas, q.id] })}
                  >
                    {q.nombre}
                  </button>
                );
              })}
              {!masProvincias && !prefs.quinielas.some((x) => PROVINCIALES.some((p) => p.id === x)) && <button type="button" className="enlace" onClick={() => setMasProvincias(true)}>+ Más provincias</button>}
            </div>
          )}
          <label className="interruptor">
            <input type="checkbox" checked readOnly disabled />
            <span>Si sale una de mis jugadas (siempre activo)</span>
          </label>
          <AlertasNumeros prefs={prefs} cambiar={cambiar} />
          <label className="interruptor">
            <input type="checkbox" checked={prefs.recordatorio} onChange={(e) => cambiar({ ...prefs, recordatorio: e.target.checked })} />
            <span>Recordarme 15 minutos antes de cada turno</span>
          </label>
          <label className="interruptor">
            <input type="checkbox" checked={prefs.resumenNoche ?? prefs.cabezas !== false} onChange={(e) => cambiar({ ...prefs, resumenNoche: e.target.checked })} />
            <span>Resumen del día a las 22:30 (cabezas y tus jugadas)</span>
          </label>
          <div className="acciones">
            <button type="button" className="boton secundario" disabled={ocupado} onClick={() => hacer(avisoDePrueba, 'Te mandamos un aviso de prueba.')}>Probar aviso</button>
            <button type="button" className="enlace" disabled={ocupado} onClick={() => hacer(async () => { await desactivarAvisos(); setActivos(false); }, 'Desactivaste los avisos.')}>Desactivar</button>
            <button type="button" className="enlace" onClick={() => setAbierto(false)}>Listo</button>
          </div>
        </div>
      )}

      {mensaje && <p className="nota" role="status">{mensaje}</p>}
    </section>
  );
}

// "cabezas de Ciudad y Córdoba, tus jugadas y el resumen de las 22:30"
export function resumenAvisos(prefs) {
  const partes = [];
  if (prefs.cabezas !== false) {
    const n = prefs.quinielas?.length || 0;
    partes.push(n === 1 ? `cabezas de ${nombreQuiniela(prefs.quinielas[0])}` : `cabezas de ${n || 5} quinielas`);
  }
  partes.push('tus jugadas');
  if (prefs.alertas?.length) partes.push(prefs.alertas.length === 1 ? `el ${prefs.alertas[0]}` : `${prefs.alertas.length} números`);
  if (prefs.recordatorio) partes.push('recordatorio antes de cada turno');
  if (prefs.resumenNoche ?? prefs.cabezas !== false) partes.push('el resumen de las 22:30');
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}
const nombreQuiniela = (id) => [...PRINCIPALES, ...PROVINCIALES].find((q) => q.id === id)?.nombre ?? id;
