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
    ['ln cordoba', 'https://www.lanacion.com.ar/loterias/quiniela-cordoba/'],
    ['ln santiago', 'https://www.lanacion.com.ar/loterias/quiniela-santiago-del-estero/'],
    ['ln misiones', 'https://www.lanacion.com.ar/loterias/quiniela-misiones/'],
    ['ln loterias', 'https://www.lanacion.com.ar/loterias/'],
  ]) {
    try {
      const { status, texto } = await traer(url, { Accept: 'text/html' });
      const pos = [...texto.matchAll(/turista/gi)].map((m) => m.index);
      log(nombre, status, 'largo', texto.length, 'posiciones turista', JSON.stringify(pos.slice(0, 12)));
      // lo que no es meta: mostrar 3 apariciones después de la cabecera
      for (const p of pos.filter((x) => x > 20000).slice(0, 3)) log(nombre, '@' + p, corto(texto.slice(p - 600, p + 1400), 2000));
      const links = [...new Set([...texto.matchAll(/href="(\/loterias\/[^"]{3,90})"/g)].map((m) => m[1]))].slice(0, 40);
      log(nombre, 'enlaces', JSON.stringify(links));
    } catch (e) { log(nombre, 'error', e.message); }
  }
}
