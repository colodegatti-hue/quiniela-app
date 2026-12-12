import { test } from 'node:test';
import assert from 'node:assert/strict';
import { temaGuardado, temaActual, temaOpuesto, aplicarTema } from '../src/util/tema.js';

const memoria = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const raiz = () => { const c = new Set(); return { classList: { add: (x) => c.add(x), remove: (...xs) => xs.forEach((x) => c.delete(x)) }, clases: c }; };

test('Sin elegir, sigue al teléfono', () => {
  assert.equal(temaActual(null, true), 'oscuro');
  assert.equal(temaActual(null, false), 'claro');
});

test('Elegido, se guarda, se aplica y gana sobre el teléfono', () => {
  const m = memoria(); const r = raiz();
  assert.equal(temaGuardado(m), null);
  aplicarTema('claro', r, m);
  assert.equal(temaGuardado(m), 'claro');
  assert.equal(temaActual(temaGuardado(m), true), 'claro');
  aplicarTema(temaOpuesto('claro'), r, m);
  assert.deepEqual([...r.clases], ['oscuro']);
});
