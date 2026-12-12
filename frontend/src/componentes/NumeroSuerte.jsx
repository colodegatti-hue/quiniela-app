// Tarjeta "Tu número de la suerte de hoy": uno distinto por teléfono y por día,
// con su significado, para cargarlo como jugada o compartirlo.
import { useState } from 'react';
import { suenoDe } from '../../../shared/suenos.js';
import { numeroDelDia, semillaDelTelefono, pedirJugar } from '../util/suerte.js';
import { hoy } from '../util/fechas.js';
import { compartir, ENLACE_INVITACION } from '../util/herramientas.js';

export default function NumeroSuerte() {
  const [numero] = useState(() => numeroDelDia(hoy(), semillaDelTelefono()));
  const [mensaje, setMensaje] = useState(null);
  const s = suenoDe(numero);

  async function compartirlo() {
    try {
      const r = await compartir(`🍀 Mi número de la suerte de hoy es el ${numero}${s ? ` (${s.nombre})` : ''}. ¿Cuál es el tuyo?\n${ENLACE_INVITACION}`);
      if (r === 'copiado') setMensaje('Copiado: pegalo donde quieras.');
    } catch {
      setMensaje('Tu teléfono no dejó compartir.');
    }
    setTimeout(() => setMensaje(null), 4000);
  }

  return (
    <section className="bloque numero-suerte" aria-label="Tu número de la suerte de hoy">
      <p className="ns-titulo">🍀 Tu número de la suerte de hoy</p>
      <div className="ns-cuerpo">
        <span className="ns-numero">{numero}</span>
        {s && <span className="ns-sueno"><span aria-hidden="true">{s.dibujo}</span> {s.nombre}</span>}
      </div>
      <div className="ns-botones">
        <a className="boton" href="#/jugadas" onClick={() => pedirJugar(numero)}>Cargarlo como jugada</a>
        <button type="button" className="boton secundario" onClick={compartirlo}>Compartir</button>
      </div>
      <p className="tenue">Mañana te toca otro. Es al azar y no cambia las chances de ganar: jugá con moderación.</p>
      {mensaje && <p className="mensaje" role="status">{mensaje}</p>}
    </section>
  );
}
