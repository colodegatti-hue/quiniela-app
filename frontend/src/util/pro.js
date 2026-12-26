// =====================================================================
// pro.js — Versión Pro en el teléfono: código de 6 dígitos, compra y vencimiento
// =====================================================================
import { useEffect, useState } from 'react';
import { API } from './datos.js';
import { idDispositivo } from './jugadas.js';
import { origenGuardado } from './medicion.js';

const CLAVE = 'quiniela.pro.v1';
const CLAVE_PENDIENTE = 'quiniela.pro.pendiente';
const EVENTO = 'quiniela-pro';

// Qué es gratis y qué es Pro
export const GRATIS = {
  quinielas: ['ciudad', 'provincia'], // estadísticas
  dias: [30],
};

function leer(clave) {
  try { return JSON.parse(localStorage.getItem(clave)); } catch { return null; }
}
function escribir(clave, valor) {
  try {
    if (valor === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, JSON.stringify(valor));
  } catch { /* modo privado */ }
}

// { codigo, plan, vence, revisado } o null
export function leerPro() {
  const p = leer(CLAVE);
  return p && /^\d{6}$/.test(p.codigo) ? p : null;
}

export function esPro(p = leerPro(), ahora = new Date()) {
  return Boolean(p && new Date(p.vence) > ahora);
}

function guardarPro(p) {
  escribir(CLAVE, p);
  window.dispatchEvent(new Event(EVENTO));
}

// Para las pantallas: se actualiza solo cuando cambia
export function usePro() {
  const [p, setP] = useState(leerPro);
  useEffect(() => {
    const cambio = () => setP(leerPro());
    window.addEventListener(EVENTO, cambio);
    window.addEventListener('storage', cambio);
    return () => { window.removeEventListener(EVENTO, cambio); window.removeEventListener('storage', cambio); };
  }, []);
  return { pro: esPro(p), datos: p };
}

async function pedir(ruta, cuerpo) {
  const r = await fetch(`${API}${ruta}`, cuerpo === undefined ? { signal: AbortSignal.timeout(60000) } : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(60000),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok && !datos.error) throw new Error(`El servidor respondió ${r.status}`);
  return datos;
}

export const obtenerPlanes = () => pedir('/api/pro/planes');

// Activa un código en este teléfono. Devuelve { ok, error }
export async function activarCodigo(codigo) {
  const r = await pedir('/api/pro/verificar', { codigo, dispositivo: idDispositivo() });
  if (r.error) return { ok: false, error: r.error };
  guardarPro({ codigo: r.codigo, plan: r.plan, vence: r.vence, revisado: new Date().toISOString() });
  avisarCodigoAlServidor(r.codigo);
  if (!r.activo) return { ok: false, error: 'Ese código está vencido. Podés renovarlo abajo.' };
  escribir(CLAVE_PENDIENTE, null); // ya es Pro: no queda nada que confirmar
  return { ok: true };
}

// Cambió de celular: recupera el Pro con el número de operación de Mercado Pago. Devuelve { ok, error }
export async function recuperarPro(pago) {
  const r = await pedir('/api/pro/recuperar', { pago, dispositivo: idDispositivo() });
  if (r.error) return { ok: false, error: r.error };
  guardarPro({ codigo: r.codigo, plan: r.plan, vence: r.vence, revisado: new Date().toISOString() });
  avisarCodigoAlServidor(r.codigo);
  if (!r.activo) return { ok: false, error: 'Recuperamos tu código, pero está vencido.' };
  return { ok: true };
}

// Revisa el código guardado una vez por día (por si se renovó o venció)
export async function revisarPro() {
  const p = leerPro();
  if (!p) return;
  if (p.revisado && Date.now() - new Date(p.revisado) < 864e5) return;
  try {
    const r = await pedir('/api/pro/verificar', { codigo: p.codigo, dispositivo: idDispositivo() });
    if (!r.error) guardarPro({ codigo: r.codigo, plan: r.plan, vence: r.vence, revisado: new Date().toISOString() });
    else if (/otro teléfono/.test(r.error)) guardarPro(null); // se pasó a otro celular
  } catch { /* sin conexión: se revisa la próxima vez */ }
}

export function olvidarCodigo() {
  guardarPro(null);
}

// Va a Mercado Pago. Si ya tiene código, lo renueva (suma los días).
export async function comprar(plan) {
  const r = await pedir('/api/pro/comprar', { plan, codigo: leerPro()?.codigo, dispositivo: idDispositivo(), origen: origenGuardado() });
  if (r.error || !r.url) throw new Error(r.error || 'No se pudo iniciar el pago');
  escribir(CLAVE_PENDIENTE, r.referencia);
  window.location.href = r.url;
}

// Al volver de Mercado Pago la dirección trae ?pro=REFERENCIA
export function tomarRetorno() {
  const params = new URLSearchParams(window.location.search);
  const ref = params.get('pro');
  if (!ref) return false;
  escribir(CLAVE_PENDIENTE, ref);
  window.history.replaceState(null, '', `${window.location.pathname}#/pro`);
  return true;
}

export const compraPendiente = () => leer(CLAVE_PENDIENTE);

// Pregunta por la compra pendiente. Devuelve 'aprobada' | 'pendiente' | 'rechazada' | 'desconocida'
export async function confirmarCompra() {
  const ref = compraPendiente();
  if (!ref) return 'desconocida';
  const r = await pedir(`/api/pro/confirmar?ref=${encodeURIComponent(ref)}`);
  if (r.estado === 'aprobada' && r.licencia) {
    escribir(CLAVE_PENDIENTE, null);
    await activarCodigo(r.licencia.codigo);
  }
  if (r.estado === 'rechazada' || r.estado === 'desconocida') escribir(CLAVE_PENDIENTE, null);
  return r.estado ?? 'pendiente';
}

// Le cuenta al servidor de avisos que este teléfono es Pro (para las alertas de número)
async function avisarCodigoAlServidor(codigo) {
  try {
    const { suscripcionActual } = await import('./avisos.js');
    const sub = await suscripcionActual();
    if (sub) await pedir('/api/push/actualizar', { endpoint: sub.endpoint, codigo });
  } catch { /* sin avisos o sin conexión */ }
}

// "2026-11-20T..." -> "20/11/2026"
export function fechaVence(iso) {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

// ---- Google Play (solo dentro de la app de Play Store) ------------------
// La app de Play trae la "Digital Goods API": si está, el Pro se cobra con
// Google (lo exigen las reglas de Play). El servidor verifica cada compra con
// Google antes de dar el código. En la web sigue Mercado Pago.
const PLAY_BILLING = 'https://play.google.com/billing';
export const PRODUCTOS_PLAY = { anual: 'pro_anual', mensual: 'pro_mensual' };

let promesaServicio;
// null = no estamos en la app de Play (o es una versión vieja sin cobro de Google)
export function servicioPlay() {
  promesaServicio ??= (async () => {
    if (typeof window === 'undefined' || !('getDigitalGoodsService' in window)) return null;
    try { return (await window.getDigitalGoodsService(PLAY_BILLING)) ?? null; } catch { return null; }
  })();
  return promesaServicio;
}

// { anual: { valor, texto }, mensual: { valor, texto } } con los precios de Google, o null
export async function preciosPlay() {
  const s = await servicioPlay();
  if (!s) return null;
  const detalles = await s.getDetails(Object.values(PRODUCTOS_PLAY));
  const salida = {};
  for (const [plan, producto] of Object.entries(PRODUCTOS_PLAY)) {
    const d = detalles.find((x) => x.itemId === producto);
    if (!d) continue;
    const valor = Number(d.price.value);
    let texto;
    try { texto = new Intl.NumberFormat('es-AR', { style: 'currency', currency: d.price.currency, maximumFractionDigits: 0 }).format(valor); } catch { texto = `$${valor}`; }
    salida[plan] = { valor, texto };
  }
  return salida;
}

async function verificarPlay(purchaseToken, producto) {
  const r = await pedir('/api/pro/play', { purchaseToken, producto, dispositivo: idDispositivo(), codigo: leerPro()?.codigo });
  if (r.error) throw new Error(r.error);
  if (r.codigo) {
    guardarPro({ codigo: r.codigo, plan: r.plan, vence: r.vence, revisado: new Date().toISOString() });
    avisarCodigoAlServidor(r.codigo);
  }
  return r.estado;
}

// Abre la pantalla de pago de Google. Devuelve 'activado' | 'pendiente' | ... (AbortError si la cierra)
export async function comprarEnPlay(plan) {
  const producto = PRODUCTOS_PLAY[plan];
  const pedido = new PaymentRequest([{ supportedMethods: PLAY_BILLING, data: { sku: producto } }], {
    total: { label: 'Total', amount: { currency: 'ARS', value: '0' } },
  });
  const respuesta = await pedido.show();
  try {
    const estado = await verificarPlay(respuesta.details.purchaseToken, producto);
    await respuesta.complete('success');
    return estado;
  } catch (e) {
    await respuesta.complete('fail').catch(() => {});
    throw e;
  }
}

// Al abrir la app: compras ya hechas con esta cuenta de Google (reinstaló o cambió de
// celular → el Pro vuelve solo; venció → se libera para poder comprar de nuevo)
let sincronizado = false;
export async function sincronizarPlay() {
  if (sincronizado) return;
  sincronizado = true;
  const s = await servicioPlay();
  if (!s) return;
  try {
    const compras = await s.listPurchases();
    for (const c of compras) {
      if (Object.values(PRODUCTOS_PLAY).includes(c.itemId)) await verificarPlay(c.purchaseToken, c.itemId).catch(() => {});
    }
  } catch { /* se reintenta la próxima vez que abra la app */ }
}
