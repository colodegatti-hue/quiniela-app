import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diasConSorteo, fechasDelMes, resumenGasto, estadoLimite, mesAnterior, leerLimite, guardarLimite } from '../src/util/gasto.js';
import { nuevaJugada } from '../src/util/jugadas.js';

const extracto = (cabeza) => [cabeza, ...Array.from({ length: 19 }, (_, i) => String(1000 + i * 37).padStart(4, '0'))];
const dia = (fecha, cabeza) => ({ fecha, turnos: [{ turno: 'nocturna', numero: 1, quinielas: { ciudad: { numeros: extracto(cabeza) } } }] });
const DESPUES = new Date('2026-12-20T12:00:00-03:00');

test('Días con sorteo del mes: sin domingos y hasta hoy', () => {
  assert.deepEqual(diasConSorteo('2026-12', '2026-12-07'), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07']);
  assert.equal(mesAnterior('2026-01'), '2025-12');
  assert.equal(mesAnterior('2026-12'), '2026-11');
});

test('Jugada fija: suma cada día que le tocó; la común solo su día; sin importe no cuenta', () => {
  const fija = nuevaJugada({ tipo: 'directa', numero: '47', ubicacion: 'cabeza', quinielas: ['ciudad'], turnos: ['nocturna'], fecha: '2026-12-14', monto: 1000, fija: true });
  const comun = nuevaJugada({ tipo: 'directa', numero: '05', ubicacion: 'cabeza', quinielas: ['ciudad'], turnos: ['nocturna'], fecha: '2026-12-15', monto: 500 });
  const sinMonto = nuevaJugada({ tipo: 'directa', numero: '10', ubicacion: 'cabeza', quinielas: ['ciudad'], turnos: ['nocturna'], fecha: '2026-12-15' });
  const jugadas = [fija, comun, sinMonto];
  assert.deepEqual(fechasDelMes(jugadas, '2026-12', '2026-12-16'), ['2026-12-14', '2026-12-15', '2026-12-16']);
  const resultados = { '2026-12-14': dia('2026-12-14', '3347'), '2026-12-15': dia('2026-12-15', '9999') }; // el 16 todavía no salió
  const r = resumenGasto(jugadas, resultados, '2026-12', '2026-12-16', DESPUES);
  assert.equal(r.jugado, 1000 + 1000 + 500); // fija el 14 y el 15, común el 15
  assert.equal(r.sorteos, 3);
  assert.equal(r.aciertos, 1);
  assert.equal(r.ganado, 70000); // 47 a la cabeza paga 70 veces
  assert.equal(r.balance, 70000 - 2500);
  assert.equal(r.mejor.fecha, '2026-12-14');
  assert.equal(r.pendientes, 1); // la fija del 16
  assert.equal(r.sinMonto, 1);
});

test('Límite mensual: avisa cerca del 80% y cuando se pasa', () => {
  assert.equal(estadoLimite(1000, null), null);
  assert.equal(estadoLimite(5000, 10000).estado, 'ok');
  assert.equal(estadoLimite(8000, 10000).estado, 'cerca');
  assert.deepEqual(estadoLimite(12000, 10000), { parte: 1, estado: 'pasado' });
  const m = new Map(); const a = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  guardarLimite(20000, a); assert.equal(leerLimite(a), 20000);
  guardarLimite(0, a); assert.equal(leerLimite(a), null);
});
