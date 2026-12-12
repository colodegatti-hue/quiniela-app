// =====================================================================
// tema.js — Modo claro / oscuro
// Por defecto sigue al teléfono. Si la persona elige uno, queda guardado
// y se pone la clase "claro" u "oscuro" en <html> (los estilos la usan).
// =====================================================================
const CLAVE = 'quiniela.tema';

export function temaGuardado(almacen = globalThis.localStorage) {
  try {
    const t = almacen.getItem(CLAVE);
    return t === 'claro' || t === 'oscuro' ? t : null;
  } catch {
    return null;
  }
}

// El que se está viendo ahora: el elegido o, si no eligió, el del teléfono
export function temaActual(guardado = temaGuardado(), telefonoOscuro = globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches) {
  return guardado ?? (telefonoOscuro ? 'oscuro' : 'claro');
}

export const temaOpuesto = (t) => (t === 'oscuro' ? 'claro' : 'oscuro');

export function aplicarTema(t, raiz = globalThis.document?.documentElement, almacen = globalThis.localStorage) {
  try { almacen.setItem(CLAVE, t); } catch { /* sin memoria */ }
  if (!raiz) return;
  raiz.classList.remove('claro', 'oscuro');
  raiz.classList.add(t);
}
