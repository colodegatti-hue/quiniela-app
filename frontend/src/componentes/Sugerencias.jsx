// Carteles que aparecen arriba de la pantalla:
// 1) Activar los avisos (apenas abre la app, hasta que los active o diga "Ahora no").
// 2) Calificar en Google Play (solo Android): cada 5 veces que abre la app, hasta que toque "Calificar".
//    También se pide en Mis jugadas cuando sale una jugada (CalificarAcierto).
import { useEffect, useState } from 'react';
import { soporteAvisos, suscripcionActual, activarAvisos } from '../util/avisos.js';
import { esAndroid, aperturas, ENLACE_PLAY, PLAY_PUBLICADA, esPlay, tocaCalificar } from '../util/plataforma.js';

const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const escribir = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const DIA = 864e5;

// "Ahora no" lo vuelve a ofrecer en unos días; "no" definitivo después de 3 veces
export function posponer(clave, dias) {
  const veces = (Number(leer(`${clave}.veces`)) || 0) + 1;
  escribir(`${clave}.veces`, String(veces));
  escribir(clave, veces >= 3 ? 'nunca' : String(Date.now() + dias * DIA));
}
export function toca(clave) {
  const v = leer(clave);
  if (v === 'nunca' || v === 'hecho') return false;
  return !v || Date.now() > Number(v);
}

// Calificar: aparece en la apertura 5, 10, 15… (cuenta desde la última vez que se mostró).
// Si tocó "Calificar" no aparece nunca más; "Más tarde" lo deja para dentro de 5 aperturas.
export const CLAVE_CALIFICAR = 'quiniela.cartel.calificar';
const CLAVE_CALIFICAR_ULTIMA = 'quiniela.cartel.calificar.ultima';

// Cada vez que guarda una jugada: si no tiene avisos, se los ofrece en la 1.ª y cada 5 jugadas
const CLAVE_GUARDADAS = 'quiniela.jugadas.guardadas';
export const tocaPedirPorJugada = (n) => n === 1 || (n > 0 && n % 5 === 0);

export default function Sugerencias() {
  const [cartel, setCartel] = useState(null); // 'avisos' | 'jugada' | 'iphone' | 'calificar'
  const [estado, setEstado] = useState({ ocupado: false, error: null });

  useEffect(() => {
    const alGuardar = async () => {
      const n = (Number(leer(CLAVE_GUARDADAS)) || 0) + 1;
      escribir(CLAVE_GUARDADAS, String(n));
      if (!tocaPedirPorJugada(n) || !soporteAvisos().ok) return;
      const sub = await suscripcionActual().catch(() => null);
      if (!sub) { setEstado({ ocupado: false, error: null }); setCartel('jugada'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    };
    window.addEventListener('quiniela-jugada-guardada', alGuardar);
    return () => window.removeEventListener('quiniela-jugada-guardada', alGuardar);
  }, []);

  useEffect(() => {
    let vigente = true;
    (async () => {
      const s = soporteAvisos();
      if (s.ok && Notification.permission !== 'denied' && toca('quiniela.cartel.avisos')) {
        const sub = await suscripcionActual().catch(() => null);
        if (!sub) { if (vigente) setCartel('avisos'); return; }
      }
      if (s.motivo === 'iphone-sin-instalar' && toca('quiniela.cartel.iphone')) { if (vigente) setCartel('iphone'); return; }
      if (esAndroid() && (PLAY_PUBLICADA || esPlay()) && tocaCalificar(aperturas(), leer(CLAVE_CALIFICAR), leer(CLAVE_CALIFICAR_ULTIMA))) {
        escribir(CLAVE_CALIFICAR_ULTIMA, String(aperturas()));
        if (vigente) setCartel('calificar');
      }
    })();
    return () => { vigente = false; };
  }, []);

  if (!cartel) return null;

  async function activar() {
    setEstado({ ocupado: true, error: null });
    try {
      await activarAvisos();
      escribir('quiniela.cartel.avisos', 'hecho');
      setCartel(null);
    } catch (e) {
      setEstado({ ocupado: false, error: e.message === 'permiso' ? 'No diste permiso. Lo podés activar después desde Jugadas.' : 'No se pudo activar. Probá de nuevo en un rato.' });
    }
  }

  if (cartel === 'avisos' || cartel === 'jugada') {
    const porJugada = cartel === 'jugada';
    return (
      <section className="cartel" role="dialog" aria-label="Activar avisos">
        <p className="cartel-titulo">{porJugada ? '🔔 ¿Te avisamos si sale tu jugada?' : '🔔 Enterate al toque, sin abrir la app'}</p>
        {/* Así se ve el aviso en el celular */}
        <div className="aviso-ejemplo" aria-label="Ejemplo de aviso">
          <img src="/iconos/icono-192.png" alt="" width="36" height="36" />
          <div>
            <p className="ae-cab"><span>Quiniela al Toque</span><span>ahora</span></p>
            <p className="ae-titulo">¡Salió tu 32 en la Nocturna! 🎉</p>
            <p className="ae-texto">Ciudad: el 32 a la cabeza ($70.000 estimado)</p>
          </div>
        </div>
        <ul className="cartel-lista">
          <li>Si sale tu jugada, te avisamos con el premio estimado.</li>
          {!porJugada && <li>Las cabezas de cada sorteo apenas salen.</li>}
          <li>Gratis. Lo apagás cuando quieras desde Jugadas.</li>
        </ul>
        <div className="cartel-botones">
          <button type="button" className="boton" disabled={estado.ocupado} onClick={activar}>{estado.ocupado ? 'Activando…' : 'Sí, avisame'}</button>
          <button type="button" className="enlace" onClick={() => { if (!porJugada) posponer('quiniela.cartel.avisos', 3); setCartel(null); }}>Ahora no</button>
        </div>
        {estado.error && <p className="error" role="alert">{estado.error}</p>}
      </section>
    );
  }

  if (cartel === 'iphone') {
    return (
      <section className="cartel" role="dialog" aria-label="Instalar la app">
        <p className="cartel-titulo">🔔 Para recibir avisos en iPhone</p>
        <p>Tocá el botón Compartir <span aria-hidden="true">⬆️</span> de Safari y elegí <strong>“Agregar a inicio”</strong>. Después abrí la app desde ese ícono y activá los avisos.</p>
        <div className="cartel-botones">
          <button type="button" className="enlace" onClick={() => { posponer('quiniela.cartel.iphone', 7); setCartel(null); }}>Entendido</button>
        </div>
      </section>
    );
  }

  return (
    <section className="cartel" role="dialog" aria-label="Calificar la app">
      <p className="cartel-titulo">⭐ ¿Te sirve Quiniela al Toque?</p>
      <p>Calificala en Google Play: nos ayuda un montón a que más gente la encuentre.</p>
      <div className="cartel-botones">
        <a className="boton" href={ENLACE_PLAY} target="_blank" rel="noopener" onClick={() => { escribir('quiniela.cartel.calificar', 'hecho'); setCartel(null); }}>Calificar</a>
        <button type="button" className="enlace" onClick={() => setCartel(null)}>Más tarde</button>
      </div>
    </section>
  );
}
