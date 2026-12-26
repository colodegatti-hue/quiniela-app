// =====================================================================
// googleplay.js — Pro cobrado con la facturación de Google Play
// (solo dentro de la app de Play Store; en la web sigue Mercado Pago).
//
// 1. La app paga con la pantalla de Google y nos manda el purchaseToken.
// 2. No le creemos a la app: le preguntamos a Google (cuenta de servicio)
//    si la compra existe y está pagada.
// 3. Compra nueva: crea (o extiende) un código Pro de 6 números, lo deja
//    en este teléfono y confirma la compra (si no se confirma en 3 días,
//    Google la reembolsa sola).
// 4. La compra no se consume mientras el Pro está vigente: queda en la
//    cuenta de Google y, si cambia de celular o reinstala, la app la
//    encuentra y el Pro vuelve solo.
// 5. Cuando vence, al volver a mandarla se consume: así puede comprar de nuevo.
//
// Copiado de lo que ya funciona en Quini 6 (googlePlay.js), adaptado a
// los códigos de 6 números de esta app.
//
// Variables de entorno: GOOGLE_PLAY_SA_JSON (JSON de la cuenta de servicio).
// =====================================================================
import { createSign, randomInt } from 'node:crypto';
import * as baseReal from './db.js';

export const PAQUETE = 'com.coloapps.quinielaaltoque';
export const PRODUCTOS = {
  pro_mensual: { plan: 'mensual', dias: 31 },
  pro_anual: { plan: 'anual', dias: 366 },
};
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';

export const playConfigurado = () => Boolean(process.env.GOOGLE_PLAY_SA_JSON);

let tokenCache = { valor: null, vence: 0 };
async function tokenDeAcceso(fetcher = fetch) {
  if (tokenCache.valor && Date.now() < tokenCache.vence - 60000) return tokenCache.valor;
  if (!playConfigurado()) throw new Error('Falta GOOGLE_PLAY_SA_JSON');
  const sa = JSON.parse(process.env.GOOGLE_PLAY_SA_JSON);
  const ahora = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const sinFirma = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600,
  })}`;
  const firma = createSign('RSA-SHA256').update(sinFirma).sign(sa.private_key).toString('base64url');
  const r = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${sinFirma}.${firma}` }),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error(`Google no dio token: ${j.error_description || j.error || r.status}`);
  tokenCache = { valor: j.access_token, vence: Date.now() + j.expires_in * 1000 };
  return tokenCache.valor;
}

// Solo se codifica el token; la acción va después de ":" (si se codifica todo, Google responde 404)
export const rutaCompra = (producto, token, accion) =>
  `${API}/${PAQUETE}/purchases/products/${producto}/tokens/${encodeURIComponent(token)}${accion ? `:${accion}` : ''}`;

export function crearGooglePlay(opciones = {}) {
  const base = opciones.base ?? baseReal;
  const fetcher = opciones.fetch ?? fetch;
  const token = opciones.token ?? (() => tokenDeAcceso(fetcher));
  const nuevoCodigo = opciones.nuevoCodigo ?? (() => String(randomInt(0, 1000000)).padStart(6, '0'));

  async function google(url, metodo = 'GET') {
    const r = await fetcher(url, {
      method: metodo,
      headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
      body: metodo === 'POST' ? '{}' : undefined,
    });
    const texto = await r.text();
    if (!r.ok) {
      const e = new Error(`Google Play respondió ${r.status}`);
      e.status = r.status;
      e.detalle = texto.slice(0, 300);
      throw e;
    }
    return texto ? JSON.parse(texto) : {};
  }

  async function codigoLibre() {
    for (let i = 0; i < 20; i++) {
      const c = nuevoCodigo();
      if (!(await base.codigoUsado(c))) return c;
    }
    throw new Error('No se pudo generar un código libre');
  }

  // Si falla no corta: el Pro ya quedó guardado y se reintenta la próxima vez que abra la app
  async function confirmarSiHaceFalta(producto, purchaseToken, compra) {
    if (compra.acknowledgementState !== 0) return;
    try { await google(rutaCompra(producto, purchaseToken, 'acknowledge'), 'POST'); } catch (e) {
      console.error('[play] no se pudo confirmar la compra:', e.message, e.detalle ?? '');
    }
  }

  // Devuelve { estado: 'activado' | 'restaurado' | 'vigente' | 'vencido' | 'pendiente', licencia? }
  async function verificar({ purchaseToken, producto, dispositivo, codigo }) {
    const p = PRODUCTOS[producto];
    if (!p) return { error: 'Producto desconocido' };
    if (typeof purchaseToken !== 'string' || purchaseToken.length < 10 || purchaseToken.length > 1000) return { error: 'Compra inválida' };
    if (!/^[0-9a-f-]{36}$/.test(String(dispositivo ?? ''))) return { error: 'No pudimos identificar este teléfono' };

    let compra;
    try { compra = await google(rutaCompra(producto, purchaseToken)); } catch (e) {
      if ([400, 404, 410].includes(e.status)) return { error: 'Esa compra no existe en Google Play' };
      throw e;
    }
    // purchaseState: 0 comprada, 1 cancelada, 2 pendiente (por ejemplo, pago en efectivo)
    if (compra.purchaseState === 2) return { estado: 'pendiente' };
    if (compra.purchaseState !== 0) return { error: 'La compra figura cancelada o reembolsada' };

    const previa = await base.buscarCompraPlay(purchaseToken);
    if (!previa) {
      // Si este teléfono ya tiene un código propio, se le suman los días; si no, código nuevo
      let cod = null;
      if (/^\d{6}$/.test(String(codigo ?? ''))) {
        const l = await base.buscarLicencia(codigo);
        if (l?.dispositivos?.includes(dispositivo)) cod = codigo;
      }
      cod ??= await codigoLibre();
      const licencia = await base.extenderLicencia(cod, p.plan, p.dias, 'google play');
      await base.guardarCompraPlay({ token: purchaseToken, orderId: compra.orderId, producto, codigo: cod, dispositivo, dias: p.dias });
      await base.liberarLicencia(cod);
      await base.vincularDispositivo(cod, dispositivo, 1);
      await confirmarSiHaceFalta(producto, purchaseToken, compra);
      console.log(`[play] compra nueva ${producto} (orden ${compra.orderId ?? '?'})`);
      return { estado: 'activado', licencia };
    }

    if (previa.anulada) return { error: 'La compra figura cancelada o reembolsada' };
    const licencia = await base.buscarLicencia(previa.codigo);
    if (licencia && new Date(licencia.vence) > new Date()) {
      // Compra guardada pero sin confirmar (falló la red): se confirma antes de que Google la reembolse
      await confirmarSiHaceFalta(producto, purchaseToken, compra);
      if (!licencia.dispositivos.includes(dispositivo)) {
        // Misma cuenta de Google en otro teléfono: el Pro pasa a este
        await base.liberarLicencia(previa.codigo);
        await base.vincularDispositivo(previa.codigo, dispositivo, 1);
        return { estado: 'restaurado', licencia: await base.buscarLicencia(previa.codigo) };
      }
      return { estado: 'vigente', licencia };
    }

    // Venció: se consume para que la pueda volver a comprar
    if (compra.consumptionState === 0) await google(rutaCompra(producto, purchaseToken, 'consume'), 'POST');
    return { estado: 'vencido' };
  }

  // Compras que Google reembolsó o anuló en los últimos 29 días (con 30 justos Google responde 400)
  async function revisarAnuladas(ahora = Date.now()) {
    const anuladas = [];
    let pagina = null;
    do {
      const url = new URL(`${API}/${PAQUETE}/purchases/voidedpurchases`);
      url.searchParams.set('startTime', String(ahora - 29 * 864e5));
      url.searchParams.set('maxResults', '1000');
      if (pagina) url.searchParams.set('token', pagina);
      const j = await google(url.toString());
      anuladas.push(...(j.voidedPurchases ?? []));
      pagina = j.tokenPagination?.nextPageToken ?? null;
    } while (pagina);
    let procesadas = 0;
    for (const a of anuladas) {
      if (await base.anularCompraPlay(a.purchaseToken)) procesadas++;
    }
    if (procesadas) console.log(`[play] compras anuladas: ${procesadas}`);
    return { revisadas: anuladas.length, anuladas: procesadas };
  }

  return { verificar, revisarAnuladas };
}
