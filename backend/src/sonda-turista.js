// TEMPORAL: al arrancar, revisa qué fuentes publican la Turista (Córdoba 22:15)
// y lo deja en los registros con la marca [sonda-turista]. Se borra después.
const NAV = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36';
const log = (...a) => console.log('[sonda-turista]', ...a);
const corto = (s, n = 700) => String(s).replace(/\s+/g, ' ').slice(0, n);

async function traer(url, extra = {}) {
  const r = await fetch(url, { headers: { 'User-Agent': NAV, ...extra }, signal: AbortSignal.timeout(15000) });
  return { status: r.status, texto: await r.text() };
}

export async function sondaTurista() {
  for (const [nombre, url] of [
    ['tujugada inicio', 'https://www.tujugada.com.ar/inicio_new.asp'],
    ['tujugada org', 'https://tujugada.org/'],
    ['ennotitimba cordoba', 'https://ennotitimba.com/quiniela/cordoba'],
    ['ennotitimba turista', 'https://ennotitimba.com/quiniela/turista'],
    ['loteria cordoba sorteo', 'https://loteriadecordoba.com.ar/juegos/quiniela?sorteo=13108-TURISTA'],
    ['loteria cordoba raiz', 'https://loteriadecordoba.com.ar/'],
    ['cadena3 busqueda', 'https://www.cadena3.com/buscar?q=quiniela%20turista'],
    ['lanacion cordoba', 'https://www.lanacion.com.ar/loterias/quiniela-cordoba/'],
  ]) {
    try {
      const { status, texto } = await traer(url, { Accept: 'text/html' });
      const marcas = [...texto.matchAll(/turista/gi)].length;
      const i = texto.search(/turista/i);
      const apis = [...new Set([...texto.matchAll(/["'](\/?(?:api|ajax|includes|json|resultados)[^"'\s]{0,120})["']/gi)].map((m) => m[1]))].slice(0, 15);
      log(nombre, status, 'largo', texto.length, 'veces turista', marcas, 'apis', JSON.stringify(apis));
      if (i >= 0) log(nombre, 'alrededor:', corto(texto.slice(Math.max(0, i - 400), i + 1600), 2000));
    } catch (e) { log(nombre, 'error', e.message); }
  }
}
