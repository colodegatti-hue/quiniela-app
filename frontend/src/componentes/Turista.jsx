// Recuadro de "La Turista" de Córdoba (22:15), debajo de la tabla del día.
// Va aparte para no sumar una sexta columna a la tabla.
import { extractoDe, TURISTA } from '../util/datos.js';
import { suenoDe } from '../util/suenos.js';
import { diaSemana, yaEsLaHora, ahoraArgentina } from '../util/fechas.js';

// La Turista se busca hasta las 2 de la mañana del día siguiente: después, si no está, no hubo sorteo
function yaNoLlega(fecha, instante = new Date()) {
  const a = ahoraArgentina(instante);
  const siguiente = new Date(Date.parse(`${fecha}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
  return a.fecha > siguiente || (a.fecha === siguiente && a.minutos >= 150);
}

export default function Turista({ fecha, datos, alElegir }) {
  if (diaSemana(fecha) === 0) return null; // los domingos no hay sorteos
  const numeros = extractoDe(datos, 'turista', 'cordoba');
  const n = numeros?.[0] && /^\d{4}$/.test(numeros[0]) ? numeros[0] : null;
  const s = n ? suenoDe(n) : null;

  const contenido = (
    <>
      <div className="tu-texto">
        <p className="tu-titulo">🌙 {TURISTA.nombre} de Córdoba</p>
        <p className="tenue">
          {n ? 'Tocá para ver los 20 números' : yaNoLlega(fecha) ? 'Ese día no hubo sorteo' : yaEsLaHora(fecha, TURISTA.hora) ? 'Ya se sorteó: aparece en unos minutos' : `Se sortea a las ${TURISTA.hora}`}
        </p>
      </div>
      <div className="tu-resultado">
        <span className={`tu-num${n ? '' : ' td-vacia'}`}>{n ?? '----'}</span>
        {s && <span className="tu-sueno">{s.dibujo} {s.nombre}</span>}
      </div>
    </>
  );

  return n ? (
    <button type="button" className="bloque turista" onClick={alElegir} aria-label={`La Turista de Córdoba: ${n}, ${s?.nombre ?? ''}. Ver los 20 números`}>{contenido}</button>
  ) : (
    <div className="bloque turista">{contenido}</div>
  );
}
