// Pide la calificación en Google Play justo cuando sale una jugada (el mejor momento).
// Usa el mismo registro que el cartel de calificar: si ya calificó o dijo que no, no aparece.
import { useState } from 'react';
import { esAndroid, ENLACE_PLAY, PLAY_PUBLICADA, esPlay } from '../util/plataforma.js';
import { escribir, CLAVE_CALIFICAR as CLAVE } from './Sugerencias.jsx';

const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
// Una vez por sesión como mucho, y nunca más si ya calificó
const CLAVE_SESION = 'quiniela.calificar.acierto';

export default function CalificarAcierto() {
  const [visible, setVisible] = useState(() => {
    let ya = false;
    try { ya = sessionStorage.getItem(CLAVE_SESION) === '1'; } catch { /* sin sesión */ }
    return esAndroid() && (PLAY_PUBLICADA || esPlay()) && leer(CLAVE) !== 'hecho' && !ya;
  });
  if (!visible) return null;

  return (
    <section className="cartel cartel-acierto" aria-label="Calificar la app">
      <p className="cartel-titulo">🎉 ¡Salió tu jugada!</p>
      <p>Si te gustó enterarte al toque, dejanos tus estrellas en Google Play: nos ayuda un montón a que más gente nos encuentre.</p>
      <div className="cartel-botones">
        <a className="boton" href={ENLACE_PLAY} target="_blank" rel="noopener" onClick={() => { escribir(CLAVE, 'hecho'); setVisible(false); }}>⭐ Calificar</a>
        <button type="button" className="enlace" onClick={() => { try { sessionStorage.setItem(CLAVE_SESION, '1'); } catch { /* */ } setVisible(false); }}>Más tarde</button>
      </div>
    </section>
  );
}
