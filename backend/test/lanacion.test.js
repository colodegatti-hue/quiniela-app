import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarTurista, fechaLaNacion } from '../src/fuentes/lanacion.js';

// Recorte real de la página (11/12/2026)
const TURISTA = ['2878', '2025', '4322', '9564', '5957', '1937', '8170', '0341', '6499', '8885', '5245', '2117', '2132', '5564', '9387', '7300', '0440', '3647', '3166', '7981'];
const NOCTURNA = ['4130', '5523', '0349', '4292', '6016', '3344', '8338', '6530', '5621', '1754', '8186', '9976', '6257', '0705', '5817', '3617', '0264', '1376', '1443', '9508'];
const pagina = (detalle) => `<html><body><div>Turista - Viernes 11/12/2026</div><script id="fusion-metadata">window.Fusion=window.Fusion||{};Fusion.arcSite="la-nacion-ar";Fusion.globalContent=${JSON.stringify({ _id: '/loterias/quiniela-cordoba', dataService: { lotteryDetail: detalle }, metaData: { lotteryNumber: '13107' } })};Fusion.globalContentConfig={"source":"servicesSource"};</script></body></html>`;

test('Fecha de La Nación a AAAA-MM-DD', () => {
  assert.equal(fechaLaNacion('Viernes 11/12/2026'), '2026-12-11');
  assert.equal(fechaLaNacion('Lunes 2/3/2026'), '2026-03-02');
  assert.equal(fechaLaNacion('sin fecha'), null);
});

test('Saca la Turista con sus 20 números e ignora los otros turnos', () => {
  const r = interpretarTurista(pagina([
    { date: 'Viernes 11/12/2026', id: 'Quiniela_de_Cordoba', meaning: 'Ramera', name: 'Turista', results: TURISTA },
    { date: 'Viernes 11/12/2026', id: 'Quiniela_de_Cordoba', meaning: 'Santa Rosa', name: 'Nocturna', results: NOCTURNA },
  ]));
  assert.deepEqual(r, [{ fecha: '2026-12-11', turno: 'turista', numeros: TURISTA }]);
});

test('Sin Turista, incompleta o con la página cambiada: no devuelve nada', () => {
  assert.deepEqual(interpretarTurista(pagina([{ date: 'Viernes 11/12/2026', name: 'Nocturna', results: NOCTURNA }])), []);
  assert.deepEqual(interpretarTurista(pagina([{ date: 'Viernes 11/12/2026', name: 'Turista', results: TURISTA.slice(0, 5) }])), []);
  assert.deepEqual(interpretarTurista('<html>otra cosa</html>'), []);
});
