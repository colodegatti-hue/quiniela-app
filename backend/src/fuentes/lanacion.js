// =====================================================================
// lanacion.js — La Turista de Córdoba (22:15) desde lanacion.com.ar
// La página de la Quiniela de Córdoba trae, dentro del HTML, un JSON
// (Fusion.globalContent) con los 20 números de cada sorteo del último día,
// incluida la Turista, que no publican las otras fuentes.
// =====================================================================
const URL_CORDOBA = 'https://www.lanacion.com.ar/loterias/quiniela-cordoba/';
const NAVEGADOR = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';

// "Viernes 11/12/2026" -> "2026-12-11"
export function fechaLaNacion(texto) {
  const m = String(texto ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

// Devuelve [{ fecha, turno: 'turista', numeros }] (vacío si todavía no salió)
export function interpretarTurista(html) {
  const m = String(html).match(/Fusion\.globalContent=(\{[\s\S]*?\});Fusion\.globalContentConfig/);
  if (!m) return [];
  let datos;
  try { datos = JSON.parse(m[1]); } catch { return []; }
  const lista = datos?.dataService?.lotteryDetail;
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((x) => /turista/i.test(x?.name ?? ''))
    .map((x) => ({ fecha: fechaLaNacion(x.date), turno: 'turista', numeros: (x.results ?? []).map(String) }))
    .filter((x) => x.fecha && x.numeros.length === 20 && x.numeros.every((n) => /^\d{4}$/.test(n)));
}

export async function buscarTurista({ timeoutMs = 12000 } = {}) {
  let r;
  try {
    r = await fetch(`${URL_CORDOBA}?_=${Date.now()}`, { headers: { 'User-Agent': NAVEGADOR, Accept: 'text/html' }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new Error(`No se pudo conectar con La Nación (${e.name === 'TimeoutError' ? 'tardó demasiado' : e.cause?.code || e.message})`);
  }
  if (!r.ok) throw new Error(`La Nación respondió ${r.status}`);
  return interpretarTurista(await r.text());
}
