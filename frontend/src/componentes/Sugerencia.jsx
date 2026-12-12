// "¿Qué mejorarías?": los usuarios mandan ideas o problemas desde la app.
// Llegan al panel de administración (sección Sugerencias).
import { useState } from 'react';
import { API } from '../util/datos.js';
import { idDispositivo } from '../util/jugadas.js';
import { esPlay, esAndroid, PLAY_PUBLICADA, ENLACE_PLAY } from '../util/plataforma.js';

// Calificar en Google Play (solo Android, cuando la app está en Play)
function Calificar() {
  if (!esAndroid() || !(PLAY_PUBLICADA || esPlay())) return null;
  return (
    <p className="sugerencia-calificar">
      <a className="boton secundario" href={ENLACE_PLAY} target="_blank" rel="noopener" onClick={() => { try { localStorage.setItem('quiniela.cartel.calificar', 'hecho'); } catch { /* */ } }}>⭐ Calificanos en Google Play</a>
    </p>
  );
}

export default function Sugerencia({ pantalla }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState({ enviando: false, ok: false, error: null });

  async function enviar(e) {
    e.preventDefault();
    if (texto.trim().length < 3) return;
    setEstado({ enviando: true, ok: false, error: null });
    try {
      const r = await fetch(`${API}/api/sugerencia`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto, dispositivo: idDispositivo(), pantalla, version: esPlay() ? 'play' : 'web' }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'No se pudo enviar.');
      setTexto('');
      setEstado({ enviando: false, ok: true, error: null });
    } catch (err) {
      setEstado({ enviando: false, ok: false, error: err.message });
    }
  }

  if (estado.ok) {
    return <aside className="bloque sugerencia"><p><b>¡Gracias! 🙌</b> Recibimos tu sugerencia y la vamos a tener en cuenta.</p><Calificar /></aside>;
  }

  return (
    <aside className="bloque sugerencia">
      <h3>💬 ¿Qué mejorarías?</h3>
      {!abierto ? (
        <>
          <p className="tenue">Contanos si algo no funciona o qué te gustaría que tenga la app.</p>
          <button type="button" className="boton secundario" onClick={() => setAbierto(true)}>Enviar sugerencia</button>
        </>
      ) : (
        <form onSubmit={enviar}>
          <textarea rows={4} maxLength={1000} placeholder="Escribí tu idea o el problema que encontraste" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Tu sugerencia" />
          {estado.error && <p className="error">{estado.error}</p>}
          <button type="submit" className="boton" disabled={estado.enviando || texto.trim().length < 3}>{estado.enviando ? 'Enviando…' : 'Enviar'}</button>
        </form>
      )}
      <Calificar />
    </aside>
  );
}
