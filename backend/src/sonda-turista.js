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
  const fecha = '2026-12-11';
  for (const q of ['cordoba', 'santiago', 'misiones']) {
    try {
      const { status, texto } = await traer(`https://vivitusuerte.com/api/juegos/pizarras?fecha=${fecha}&url=${q}&_=${Date.now()}`, { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', Referer: `https://vivitusuerte.com/pizarra/${q}` });
      let resumen = corto(texto, 300);
      try {
        const j = JSON.parse(texto);
        const d = j?.datos ?? {};
        resumen = JSON.stringify(Object.fromEntries(Object.entries(d).map(([k, f]) => [k, { d1: f?.momento_dato_1, extra: Object.keys(f ?? {}).filter((x) => !/^momento_dato_\d+$/.test(x)).slice(0, 12) }])));
        log('vivi', q, 'claves raíz', Object.keys(j));
      } catch { /* no es json */ }
      log('vivi', q, status, resumen);
    } catch (e) { log('vivi', q, 'error', e.message); }
  }
  try {
    const { status, texto } = await traer(`https://vivitusuerte.com/api/juegos/cabezasDiarias?fecha=${fecha}&_=${Date.now()}`, { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', Referer: 'https://vivitusuerte.com/cabezas' });
    const j = JSON.parse(texto); const d = j?.datos ?? j;
    for (const id of ['7', '10', '18']) log('vivi cabezas', status, id, JSON.stringify(d?.[id] ?? (Array.isArray(d) ? d.find((f) => String(f?.id) === id) : null)).slice(0, 500));
  } catch (e) { log('vivi cabezas error', e.message); }
  for (const [nombre, url] of [
    ['quinieleando cordoba', 'https://quinieleando.com.ar/quinielas/cordoba/resultados-de-hoy'],
    ['quinieleando turista', 'https://quinieleando.com.ar/quinielas/turista/resultados-de-hoy'],
    ['loteria cordoba', 'https://loteriadecordoba.com.ar/juegos/quiniela'],
    ['loteria cordoba www', 'https://www.loteriadecordoba.com.ar/juegos/quiniela'],
  ]) {
    try {
      const { status, texto } = await traer(url, { Accept: 'text/html' });
      const i = texto.search(/turista/i);
      const apis = [...new Set([...texto.matchAll(/["'](\/?(?:api|ajax|includes|json)[^"'\s]{0,120})["']/gi)].map((m) => m[1]))].slice(0, 15);
      log(nombre, status, 'largo', texto.length, 'turista en', i, 'apis', JSON.stringify(apis));
      if (i >= 0) log(nombre, 'alrededor:', corto(texto.slice(Math.max(0, i - 300), i + 1500), 1800));
    } catch (e) { log(nombre, 'error', e.message); }
  }
}
