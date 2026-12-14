import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detalleCabezas } from '../src/db.js';

test('Detalle de cabezas: últimas, por turno y cada cuántos días sale', () => {
  const lista = [
    { fecha: '2026-12-11', turno: 'nocturna', quiniela: 'ciudad', numero: '4747' },
    { fecha: '2026-12-11', turno: 'previa', quiniela: 'cordoba', numero: '1047' },
    { fecha: '2026-12-01', turno: 'nocturna', quiniela: 'santafe', numero: '0047' },
    { fecha: '2026-11-21', turno: 'matutina', quiniela: 'ciudad', numero: '9947' },
  ];
  const d = detalleCabezas(lista);
  assert.equal(d.ultimas.length, 4);
  assert.deepEqual(d.ultimas[0], { fecha: '2026-12-11', turno: 'nocturna', quiniela: 'ciudad', numero: '4747' });
  assert.deepEqual(d.porTurno, { nocturna: 2, previa: 1, matutina: 1 });
  assert.equal(d.cadaDias, 10); // 21/11 -> 1/12 -> 11/12
  assert.equal(d.mayorAusencia, 10);
});

test('Detalle de cabezas: sin datos o con un solo día', () => {
  assert.deepEqual(detalleCabezas([]), { ultimas: [], porTurno: {}, cadaDias: null, mayorAusencia: null });
  const uno = detalleCabezas([{ fecha: '2026-12-11', turno: 'previa', quiniela: 'ciudad', numero: '1234' }]);
  assert.equal(uno.cadaDias, null);
});
