// Botones redondos de la barra de arriba: cambiar claro/oscuro y compartir la app.
import { useState } from 'react';
import { temaActual, temaOpuesto, aplicarTema } from '../util/tema.js';
import { compartir, textoInvitacion } from '../util/herramientas.js';

const Sol = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4.2" />
    <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
  </svg>
);
const Luna = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
);
const Compartir = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <circle cx="17.5" cy="5.5" r="2.6" /><circle cx="6.5" cy="12" r="2.6" /><circle cx="17.5" cy="18.5" r="2.6" />
    <path d="M8.8 10.7l6.4-3.9M8.8 13.3l6.4 3.9" />
  </svg>
);

const COLOR_BARRA = { claro: '#0E5A3C', oscuro: '#0B3D29' };

export default function BotonesBarra() {
  const [tema, setTema] = useState(() => temaActual());
  const [mensaje, setMensaje] = useState(null);

  function cambiarTema() {
    const nuevo = temaOpuesto(tema);
    aplicarTema(nuevo);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[nuevo]);
    setTema(nuevo);
  }

  async function compartirApp() {
    try {
      const r = await compartir(textoInvitacion());
      if (r === 'copiado') setMensaje('Copiamos el enlace: pegalo en WhatsApp o donde quieras.');
      else if (r === 'compartido') setMensaje('¡Gracias por recomendarnos!');
    } catch {
      setMensaje('Tu teléfono no dejó compartir.');
    }
    setTimeout(() => setMensaje(null), 4000);
  }

  return (
    <>
      <button type="button" className="boton-redondo" onClick={cambiarTema} aria-label={tema === 'oscuro' ? 'Pasar a modo claro' : 'Pasar a modo oscuro'} title={tema === 'oscuro' ? 'Modo claro' : 'Modo oscuro'}>
        {tema === 'oscuro' ? <Sol /> : <Luna />}
      </button>
      <button type="button" className="boton-redondo" onClick={compartirApp} aria-label="Compartir la app" title="Compartir la app">
        <Compartir />
      </button>
      {mensaje && <p className="mensaje" role="status">{mensaje}</p>}
    </>
  );
}
