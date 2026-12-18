// =====================================================================
// gasto.js — Control de gasto del mes (Mis jugadas)
// Cuenta, sorteo por sorteo, lo jugado y lo ganado con las jugadas que tienen
// importe. Las fijas suman cada día que les tocó. Solo cuentan los sorteos que
// ya salieron (lo pendiente no se suma todavía).
// =====================================================================
import { jugadaAplica } from '../../../shared/premios.js';
import { controlarJugada } from './jugadas.js';

const CLAVE_LIMITE = 'quiniela.gasto.limite';

const sumarDias = (fecha, n) => new Date(Date.parse(`${fecha}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const mesDe = (fecha) => fecha.slice(0, 7);
export function mesAnterior(mes) {
  const [a, m] = mes.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
}

// Días del mes (AAAA-MM) con sorteos (lunes a sábado), hasta "hoy" incluido
export function diasConSorteo(mes, hoy) {
  const dias = [];
  for (let f = `${mes}-01`; mesDe(f) === mes && f <= hoy; f = sumarDias(f, 1)) {
    if (new Date(`${f}T12:00:00Z`).getUTCDay() !== 0) dias.push(f);
  }
  return dias;
}

// Fechas en las que hay que controlar alguna jugada con importe
export function fechasDelMes(jugadas, mes, hoy) {
  const conMonto = jugadas.filter((j) => Number(j.monto) > 0);
  return diasConSorteo(mes, hoy).filter((f) => conMonto.some((j) => jugadaAplica(j, f)));
}

// resultados: { 'AAAA-MM-DD': datos del día }
export function resumenGasto(jugadas, resultados, mes, hoy, instante = new Date()) {
  let jugado = 0, ganado = 0, sorteos = 0, aciertos = 0, pendientes = 0;
  let mejor = null;
  for (const fecha of fechasDelMes(jugadas, mes, hoy)) {
    const r = resultados[fecha];
    for (const j of jugadas) {
      if (!(Number(j.monto) > 0) || !jugadaAplica(j, fecha)) continue;
      if (!r) { pendientes++; continue; }
      for (const fila of controlarJugada(j, r, instante, fecha)) {
        if (fila.estado !== 'gano' && fila.estado !== 'no') { pendientes++; continue; }
        jugado += Number(j.monto);
        sorteos++;
        if (fila.estado === 'gano') {
          aciertos++;
          ganado += fila.premio ?? 0;
          if (!mejor || (fila.premio ?? 0) > mejor.premio) mejor = { premio: fila.premio ?? 0, fecha, numero: j.numero, quiniela: fila.quiniela, turno: fila.turno };
        }
      }
    }
  }
  const sinMonto = jugadas.filter((j) => !(Number(j.monto) > 0)).length;
  return { mes, jugado, ganado, balance: ganado - jugado, sorteos, aciertos, pendientes, mejor, sinMonto };
}

export function leerLimite(almacen = globalThis.localStorage) {
  try { const n = Number(almacen.getItem(CLAVE_LIMITE)); return n > 0 ? n : null; } catch { return null; }
}
export function guardarLimite(valor, almacen = globalThis.localStorage) {
  try { valor > 0 ? almacen.setItem(CLAVE_LIMITE, String(Math.round(valor))) : almacen.removeItem(CLAVE_LIMITE); } catch { /* sin memoria */ }
}

// Estado del límite: 'ok' (menos del 80%), 'cerca' (80% o más) o 'pasado'
export function estadoLimite(jugado, limite) {
  if (!limite) return null;
  const parte = jugado / limite;
  return { parte: Math.min(parte, 1), estado: parte >= 1 ? 'pasado' : parte >= 0.8 ? 'cerca' : 'ok' };
}
