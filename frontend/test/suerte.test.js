import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numeroDelDia, semillaDelTelefono, pedirJugar, tomarNumeroParaJugar } from '../src/util/suerte.js';

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('El número del día es de 2 cifras, fijo para el mismo día y cambia entre días', () => {
  const a = numeroDelDia('2026-12-12', 'abc');
  assert.match(a, /^\d{2}$/);
  assert.equal(numeroDelDia('2026-12-12', 'abc'), a);
  const semana = ['13', '14', '15', '16', '17', '18', '19'].map((d) => numeroDelDia(`2026-12-${d}`, 'abc'));
  assert.ok(new Set([a, ...semana]).size > 3, 'tiene que variar de un día a otro');
});

test('Cada teléfono tiene su propio número (semillas distintas dan números distintos)', () => {
  const numeros = new Set(Array.from({ length: 30 }, (_, i) => numeroDelDia('2026-12-12', `tel${i}`)));
  assert.ok(numeros.size > 15);
});

test('La semilla se crea una vez y queda guardada', () => {
  const m = memoria();
  const s = semillaDelTelefono(m);
  assert.ok(s.length > 4);
  assert.equal(semillaDelTelefono(m), s);
});

test('El número para jugar se toma una sola vez', () => {
  const m = memoria();
  pedirJugar('47', m);
  assert.equal(tomarNumeroParaJugar(m), '47');
  assert.equal(tomarNumeroParaJugar(m), null);
  pedirJugar('basura', m);
  assert.equal(tomarNumeroParaJugar(m), null);
});
