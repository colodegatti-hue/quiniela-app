// Modo cartel: pantalla completa para el televisor de una agencia.
// Se abre con https://quinielaaltoque.app/#/cartel/CODIGO (o #/cartel sin agencia).
// Muestra las cabezas del día, el extracto del último sorteo (rota entre quinielas),
// la hora, y un QR para bajar la app. Se actualiza solo cada minuto.
import { useEffect, useMemo, useState } from 'react';
import { API, QUINIELAS, TURNOS, nombreQuiniela, obtenerResultados } from '../util/datos.js';
import { ahoraArgentina, fechaLarga } from '../util/fechas.js';
import { suenoDe } from '../util/suenos.js';

const POR_DEFECTO = ['ciudad', 'provincia', 'santafe', 'cordoba', 'entrerios', 'mendoza'];

export function leerCartel(hash = window.location.hash) {
  const [ruta, consulta = ''] = hash.replace(/^#\/?/, '').split('?');
  const partes = ruta.split('/');
  if (partes[0] !== 'cartel') return null;
  const codigo = /^[a-z0-9-]{2,30}$/.test(partes[1] ?? '') ? partes[1] : null;
  const pedidas = new URLSearchParams(consulta).get('q');
  const ids = QUINIELAS.map((q) => q.id);
  const quinielas = pedidas ? pedidas.split(',').filter((q) => ids.includes(q)).slice(0, 8) : [];
  return { codigo, quinielas: quinielas.length ? quinielas : POR_DEFECTO };
}

// Último turno que tiene al menos una de las quinielas del cartel
export function ultimoTurno(dia, quinielas) {
  const turnos = (dia?.turnos ?? []).filter((t) => TURNOS.some((x) => x.id === t.turno) && quinielas.some((q) => t.quinielas[q]));
  return turnos.length ? turnos[turnos.length - 1] : null;
}

function Reloj() {
  const [ahora, setAhora] = useState(() => ahoraArgentina());
  useEffect(() => {
    const id = setInterval(() => setAhora(ahoraArgentina()), 10000);
    return () => clearInterval(id);
  }, []);
  const hh = String(Math.floor(ahora.minutos / 60)).padStart(2, '0');
  const mm = String(ahora.minutos % 60).padStart(2, '0');
  return <span className="cartel-hora">{hh}:{mm}</span>;
}

export default function Cartel({ codigo, quinielas }) {
  const [dia, setDia] = useState(null);
  const [datos, setDatos] = useState(null);
  const [vuelta, setVuelta] = useState(0);
  const fecha = ahoraArgentina().fecha;

  // Resultados: cada minuto
  useEffect(() => {
    let vivo = true;
    const traer = () => obtenerResultados(ahoraArgentina().fecha).then((d) => { if (vivo) setDia(d); }).catch(() => {});
    traer();
    const id = setInterval(traer, 60000);
    return () => { vivo = false; clearInterval(id); };
  }, []);

  // Agencia y QR
  useEffect(() => {
    fetch(`${API}/api/cartel${codigo ? `/${codigo}` : ''}`).then((r) => (r.ok ? r.json() : fetch(`${API}/api/cartel`).then((x) => x.json())))
      .then(setDatos).catch(() => {});
  }, [codigo]);

  // Rota la quiniela del extracto cada 12 segundos
  useEffect(() => {
    const id = setInterval(() => setVuelta((v) => v + 1), 12000);
    return () => clearInterval(id);
  }, []);

  // Que el televisor no se apague (si el navegador lo permite)
  useEffect(() => {
    let lock = null;
    const pedir = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* no lo permite */ } };
    pedir();
    const alVolver = () => { if (document.visibilityState === 'visible') pedir(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { document.removeEventListener('visibilitychange', alVolver); lock?.release?.().catch(() => {}); };
  }, []);

  const ultimo = useMemo(() => ultimoTurno(dia, quinielas), [dia, quinielas]);
  const conExtracto = ultimo ? quinielas.filter((q) => ultimo.quinielas[q]) : [];
  const qActual = conExtracto.length ? conExtracto[vuelta % conExtracto.length] : null;
  const extracto = qActual ? ultimo.quinielas[qActual].numeros : null;
  const turnoUltimo = ultimo ? TURNOS.find((t) => t.id === ultimo.turno) : null;

  const pantallaCompleta = () => { document.documentElement.requestFullscreen?.().catch(() => {}); };

  return (
    <div className="cartel" onClick={pantallaCompleta}>
      <header className="cartel-arriba">
        <div>
          <p className="cartel-agencia">{datos?.agencia?.nombre ?? 'Quiniela al Toque'}</p>
          <p className="cartel-fecha">{fechaLarga(fecha)}{datos?.agencia?.localidad ? ` · ${datos.agencia.localidad}` : ''}</p>
        </div>
        <Reloj />
      </header>

      <div className="cartel-cuerpo">
        <table className="cartel-tabla">
          <thead>
            <tr><th />{TURNOS.map((t) => <th key={t.id}>{t.nombre.replace('La ', '')}<small>{t.hora}</small></th>)}</tr>
          </thead>
          <tbody>
            {quinielas.map((q) => (
              <tr key={q}>
                <th>{nombreQuiniela(q)}</th>
                {TURNOS.map((t) => {
                  const n = dia?.turnos?.find((x) => x.turno === t.id)?.quinielas?.[q]?.numeros?.[0];
                  const nuevo = ultimo?.turno === t.id && n;
                  return <td key={t.id} className={nuevo ? 'nuevo' : undefined}>{n ?? '----'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <section className="cartel-extracto">
          {extracto ? (
            <>
              <h2>{nombreQuiniela(qActual)} · {turnoUltimo?.nombre}</h2>
              <p className="cartel-cabeza">{extracto[0]} <span>{suenoDe(extracto[0])?.nombre}</span></p>
              <ol>
                {extracto.slice(1).map((n, i) => <li key={i}><small>{i + 2}</small>{n}</li>)}
              </ol>
            </>
          ) : (
            <p className="cartel-espera">{dia ? 'Esperando el primer sorteo del día…' : 'Cargando resultados…'}</p>
          )}
        </section>
      </div>

      <footer className="cartel-abajo">
        {datos?.qr && <div className="cartel-qr" dangerouslySetInnerHTML={{ __html: datos.qr }} />}
        <div className="cartel-invita">
          <p><strong>Bajá gratis Quiniela al Toque</strong> y te avisamos si sale tu número</p>
          <p className="tenue">Resultados informativos: verificalos con el extracto oficial. Jugá con responsabilidad. Solo mayores de 18 años.</p>
        </div>
      </footer>
    </div>
  );
}
