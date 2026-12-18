// "Tu mes": cuánto jugaste, cuánto ganaste y el balance, con un límite mensual opcional.
import { useEffect, useState } from 'react';
import { hoy, formatoPesos } from '../util/fechas.js';
import { resultadosParaControl } from '../util/datos.js';
import { fechasDelMes, resumenGasto, mesDe, mesAnterior, leerLimite, guardarLimite, estadoLimite } from '../util/gasto.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (mes) => MESES[Number(mes.slice(5, 7)) - 1];

export default function ControlGasto({ jugadas }) {
  const actual = mesDe(hoy());
  const [mes, setMes] = useState(actual);
  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [limite, setLimite] = useState(leerLimite);
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState('');
  const hayConMonto = jugadas.some((j) => Number(j.monto) > 0);
  const clave = jugadas.map((j) => j.id + (j.monto ?? '')).join('|');

  useEffect(() => {
    if (!hayConMonto) return undefined;
    let vigente = true;
    (async () => {
      setCargando(true);
      const tope = mes === actual ? hoy() : `${mes}-31`;
      const resultados = {};
      const fechas = fechasDelMes(jugadas, mes, tope);
      // de a 3 por vez, para no saturar la conexión
      for (let i = 0; i < fechas.length; i += 3) {
        await Promise.all(fechas.slice(i, i + 3).map(async (f) => {
          try { resultados[f] = await resultadosParaControl(f); } catch { /* sin datos: queda pendiente */ }
        }));
      }
      if (vigente) { setResumen(resumenGasto(jugadas, resultados, mes, tope)); setCargando(false); }
    })();
    return () => { vigente = false; };
  }, [mes, clave]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!hayConMonto) return null;

  const est = resumen ? estadoLimite(resumen.jugado, mes === actual ? limite : null) : null;

  function guardar(e) {
    e.preventDefault();
    const n = Number(valor.replace(/\D/g, ''));
    guardarLimite(n);
    setLimite(n > 0 ? n : null);
    setEditando(false);
  }

  return (
    <section className="bloque control-gasto" aria-label="Control de gasto del mes">
      <div className="cg-cabecera">
        <p className="cg-titulo">📊 Tu {mes === actual ? 'mes' : nombreMes(mes)}</p>
        <div className="segmentado cg-meses">
          <button type="button" aria-pressed={mes === mesAnterior(actual)} onClick={() => setMes(mesAnterior(actual))}>{nombreMes(mesAnterior(actual))}</button>
          <button type="button" aria-pressed={mes === actual} onClick={() => setMes(actual)}>{nombreMes(actual)}</button>
        </div>
      </div>

      {!resumen || cargando ? (
        <p className="tenue">Calculando…</p>
      ) : (
        <>
          <div className="cg-cifras">
            <div><span>Jugaste</span><b>{formatoPesos(resumen.jugado)}</b></div>
            <div><span>Ganaste</span><b>{formatoPesos(resumen.ganado)}</b></div>
            <div className={resumen.balance >= 0 ? 'cg-positivo' : 'cg-negativo'}><span>Balance</span><b>{resumen.balance >= 0 ? '+' : '−'}{formatoPesos(Math.abs(resumen.balance))}</b></div>
          </div>
          <p className="tenue cg-detalle">
            {resumen.sorteos} {resumen.sorteos === 1 ? 'sorteo jugado' : 'sorteos jugados'} · {resumen.aciertos} con premio
            {resumen.mejor ? ` · mejor premio: ${formatoPesos(resumen.mejor.premio)} con el ${resumen.mejor.numero}` : ''}
            {resumen.pendientes ? ` · ${resumen.pendientes} por salir` : ''}
          </p>

          {mes === actual && est && (
            <div className={`cg-limite cg-${est.estado}`}>
              <div className="cg-barra"><span style={{ width: `${Math.round(est.parte * 100)}%` }} /></div>
              <p>
                {est.estado === 'pasado' ? `⚠️ Pasaste tu límite de ${formatoPesos(limite)} este mes.` : est.estado === 'cerca' ? `Ojo: ya usaste el ${Math.round((resumen.jugado / limite) * 100)}% de tu límite de ${formatoPesos(limite)}.` : `Llevás ${formatoPesos(resumen.jugado)} de tu límite de ${formatoPesos(limite)}.`}
              </p>
            </div>
          )}
        </>
      )}

      {mes === actual && (editando ? (
        <form className="cg-form" onSubmit={guardar}>
          <label htmlFor="cg-limite">Límite por mes</label>
          <input id="cg-limite" inputMode="numeric" placeholder="Ej: 20000" value={valor} onChange={(e) => setValor(e.target.value.replace(/\D/g, ''))} />
          <button type="submit" className="boton">Guardar</button>
          {limite && <button type="button" className="enlace" onClick={() => { guardarLimite(0); setLimite(null); setEditando(false); }}>Quitar límite</button>}
        </form>
      ) : (
        <button type="button" className="enlace cg-poner" onClick={() => { setValor(limite ? String(limite) : ''); setEditando(true); }}>
          {limite ? 'Cambiar mi límite mensual' : '🛡️ Ponerme un límite mensual'}
        </button>
      ))}
      {resumen?.sinMonto > 0 && <p className="tenue cg-nota">Las jugadas sin importe no se cuentan.</p>}
    </section>
  );
}
