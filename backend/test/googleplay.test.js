// Pruebas del cobro con Google Play, con una base y un Google de mentira
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearGooglePlay, rutaCompra } from '../src/googleplay.js';

const TEL1 = '11111111-1111-4111-8111-111111111111';
const TEL2 = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'token-de-compra-1234567890';

function baseFalsa() {
  const licencias = new Map();
  const compras = new Map();
  return {
    licencias, compras,
    async codigoUsado(c) { return licencias.has(c); },
    async buscarLicencia(c) { const l = licencias.get(c); return l ? { ...l, dispositivos: [...l.dispositivos] } : null; },
    async extenderLicencia(codigo, plan, dias) {
      const l = licencias.get(codigo);
      const desde = l && l.vence > new Date() ? l.vence : new Date();
      licencias.set(codigo, { codigo, plan, vence: new Date(desde.getTime() + dias * 864e5), dispositivos: l?.dispositivos ?? [] });
      return licencias.get(codigo);
    },
    async liberarLicencia(c) { licencias.get(c).dispositivos = []; return true; },
    async vincularDispositivo(c, d) { const l = licencias.get(c); if (!l.dispositivos.includes(d)) l.dispositivos.push(d); return true; },
    async buscarCompraPlay(t) { return compras.get(t) ?? null; },
    async guardarCompraPlay(c) { compras.set(c.token, { ...c, anulada: null }); },
    async anularCompraPlay(t) {
      const c = compras.get(t);
      if (!c || c.anulada) return null;
      c.anulada = new Date();
      const l = licencias.get(c.codigo);
      l.vence = new Date(l.vence.getTime() - c.dias * 864e5);
      return c;
    },
  };
}

// Google de mentira: estado de la compra y registro de llamadas
function googleFalso(compra) {
  const llamadas = [];
  const fetch = async (url, op) => {
    llamadas.push(`${op.method} ${url}`);
    if (url.includes('voidedpurchases')) return new Response(JSON.stringify({ voidedPurchases: compra.anuladas ?? [] }));
    if (url.endsWith(':acknowledge')) { compra.acknowledgementState = 1; return new Response(''); }
    if (url.endsWith(':consume')) { compra.consumptionState = 1; return new Response(''); }
    if (compra.noExiste) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(compra));
  };
  return { fetch, llamadas };
}

const crear = (base, g, codigos = ['123456', '654321']) => {
  let i = 0;
  return crearGooglePlay({ base, fetch: g.fetch, token: async () => 'tok', nuevoCodigo: () => codigos[i++ % codigos.length] });
};

test('Ruta de la compra: solo se codifica el token', () => {
  assert.equal(rutaCompra('pro_anual', 'a:b', 'acknowledge'),
    'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.coloapps.quinielaaltoque/purchases/products/pro_anual/tokens/a%3Ab:acknowledge');
});

test('Compra nueva: código nuevo en este teléfono y se confirma con Google', async () => {
  const base = baseFalsa();
  const g = googleFalso({ purchaseState: 0, acknowledgementState: 0, consumptionState: 0, orderId: 'GPA.1' });
  const r = await crear(base, g).verificar({ purchaseToken: TOKEN, producto: 'pro_anual', dispositivo: TEL1 });
  assert.equal(r.estado, 'activado');
  assert.equal(r.licencia.codigo, '123456');
  assert.deepEqual(base.licencias.get('123456').dispositivos, [TEL1]);
  assert.ok(base.licencias.get('123456').vence - Date.now() > 365 * 864e5);
  assert.ok(g.llamadas.some((l) => l.startsWith('POST') && l.endsWith(':acknowledge')));
  // Otra vez la misma compra: no suma días
  const otra = await crear(base, g).verificar({ purchaseToken: TOKEN, producto: 'pro_anual', dispositivo: TEL1 });
  assert.equal(otra.estado, 'vigente');
  assert.equal(base.licencias.size, 1);
});

test('Si el teléfono ya tiene su código, la compra le suma los días', async () => {
  const base = baseFalsa();
  await base.extenderLicencia('777777', 'mensual', 10);
  await base.vincularDispositivo('777777', TEL1);
  const g = googleFalso({ purchaseState: 0, acknowledgementState: 1 });
  const r = await crear(base, g).verificar({ purchaseToken: TOKEN, producto: 'pro_mensual', dispositivo: TEL1, codigo: '777777' });
  assert.equal(r.licencia.codigo, '777777');
  assert.ok(base.licencias.get('777777').vence - Date.now() > 40 * 864e5);
  // Un código de otro teléfono no se usa: se crea uno nuevo
  const r2 = await crear(base, googleFalso({ purchaseState: 0 }), ['222222']).verificar({ purchaseToken: 'otro-token-1234567', producto: 'pro_mensual', dispositivo: TEL2, codigo: '777777' });
  assert.equal(r2.licencia.codigo, '222222');
});

test('Misma cuenta de Google en otro celular: el Pro pasa al nuevo', async () => {
  const base = baseFalsa();
  const g = googleFalso({ purchaseState: 0, acknowledgementState: 1 });
  await crear(base, g).verificar({ purchaseToken: TOKEN, producto: 'pro_anual', dispositivo: TEL1 });
  const r = await crear(base, g).verificar({ purchaseToken: TOKEN, producto: 'pro_anual', dispositivo: TEL2 });
  assert.equal(r.estado, 'restaurado');
  assert.deepEqual(base.licencias.get('123456').dispositivos, [TEL2]);
});

test('Vencida: se consume para poder comprarla de nuevo', async () => {
  const base = baseFalsa();
  const g = googleFalso({ purchaseState: 0, acknowledgementState: 1, consumptionState: 0 });
  await crear(base, g).verificar({ purchaseToken: TOKEN, producto: 'pro_mensual', dispositivo: TEL1 });
  base.licencias.get('123456').vence = new Date(Date.now() - 1000);
  const r = await crear(base, g).verificar({ purchaseToken: TOKEN, producto: 'pro_mensual', dispositivo: TEL1 });
  assert.equal(r.estado, 'vencido');
  assert.ok(g.llamadas.some((l) => l.endsWith(':consume')));
});

test('Pendiente, inexistente o con datos malos: no da Pro', async () => {
  const base = baseFalsa();
  assert.equal((await crear(base, googleFalso({ purchaseState: 2 })).verificar({ purchaseToken: TOKEN, producto: 'pro_anual', dispositivo: TEL1 })).estado, 'pendiente');
  assert.ok((await crear(base, googleFalso({ noExiste: true })).verificar({ purchaseToken: TOKEN, producto: 'pro_anual', dispositivo: TEL1 })).error);
  assert.ok((await crear(base, googleFalso({ purchaseState: 1 })).verificar({ purchaseToken: TOKEN, producto: 'pro_anual', dispositivo: TEL1 })).error);
  assert.ok((await crear(base, googleFalso({ purchaseState: 0 })).verificar({ purchaseToken: TOKEN, producto: 'pro_vida', dispositivo: TEL1 })).error);
  assert.ok((await crear(base, googleFalso({ purchaseState: 0 })).verificar({ purchaseToken: TOKEN, producto: 'pro_anual', dispositivo: 'x' })).error);
  assert.equal(base.licencias.size, 0);
});

test('Reembolso de Google: se descuentan los días una sola vez', async () => {
  const base = baseFalsa();
  const estado = { purchaseState: 0, acknowledgementState: 1, anuladas: [{ purchaseToken: TOKEN }] };
  const play = crear(base, googleFalso(estado));
  await play.verificar({ purchaseToken: TOKEN, producto: 'pro_anual', dispositivo: TEL1 });
  assert.equal((await play.revisarAnuladas()).anuladas, 1);
  assert.ok(base.licencias.get('123456').vence <= new Date());
  assert.equal((await play.revisarAnuladas()).anuladas, 0);
});
