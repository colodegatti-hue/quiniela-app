// =====================================================================
// suerte.js — Número de la suerte del día
// Cada teléfono tiene su propio número por día (sale de una semilla guardada
// en el teléfono + la fecha). Es al azar: no cambia las chances de ganar.
// =====================================================================
const CLAVE_SEMILLA = 'quiniela.suerte.semilla';
export const CLAVE_JUGAR = 'quiniela.jugar.numero'; // número que se quiere cargar como jugada

// Hash FNV-1a de 32 bits (mismo resultado en cualquier teléfono)
function hash(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

// Número de 00 a 99 para esa semilla y esa fecha (AAAA-MM-DD)
export function numeroDelDia(fecha, semilla) {
  return String(hash(`${semilla}|${fecha}`) % 100).padStart(2, '0');
}

export function semillaDelTelefono(almacen = globalThis.localStorage) {
  try {
    let s = almacen.getItem(CLAVE_SEMILLA);
    if (!s) {
      s = Math.random().toString(36).slice(2, 12);
      almacen.setItem(CLAVE_SEMILLA, s);
    }
    return s;
  } catch {
    return 'sin-memoria';
  }
}

// Deja anotado el número para que Jugadas abra el formulario con ese número
export function pedirJugar(numero, sesion = globalThis.sessionStorage) {
  try { sesion.setItem(CLAVE_JUGAR, numero); } catch { /* sin memoria */ }
}

export function tomarNumeroParaJugar(sesion = globalThis.sessionStorage) {
  try {
    const n = sesion.getItem(CLAVE_JUGAR);
    sesion.removeItem(CLAVE_JUGAR);
    return /^\d{2}$/.test(n ?? '') ? n : null;
  } catch {
    return null;
  }
}
