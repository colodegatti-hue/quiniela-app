// Pruebas del ciclo con una base y fuentes de mentira (en memoria)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCiclo } from '../src/ciclo.js';
import { MATUTINA_53009 } from './datos-reales.js';

const CIUDAD = MATUTINA_53009.ciudad;

function baseEnMemoria() {
  const sorteos = new Map(); // "fecha|turno" -> { numero, fuente, extractos }
  const publicaciones = new Map();
  return {
    sorteos, publicaciones,
    async ultimoNumeroLotba() {
      const ns = [...sorteos.values()].map((s) => s.numero).filter((n) => n !== null);
      return ns.length ? Math.max(...ns) : null;
    },
    async sorteosDeFecha(fecha) {
      const r = {};
      for (const [k, s] of sorteos) if (k.startsWith(fecha)) r[k.split('|')[1]] = s.fuente;
      return r;
    },
    async guardarSorteo(s) {
      const k = `${s.fecha}|${s.turno}`;
      const previo = sorteos.get(k);
      if (previo && previo.fuente === 'lotba' && s.fuente !== 'lotba') return 'omitido';
      sorteos.set(k, { numero: s.numero ?? previo?.numero ?? null, fuente: s.fuente, extractos: s.extractos });
      return previo ? 'actualizado' : 'nuevo';
    },
    async registrarPublicacion(fecha, turno, fuente, minutos) {
      const k = `${fecha}|${turno}|${fuente}`;
      if (!publicaciones.has(k)) publicaciones.set(k, minutos);
    },
    async numerosFaltantes(desde, hasta) {
      const hay = new Set([...sorteos.values()].map((s) => s.numero));
      const r = [];
      for (let n = hasta; n >= desde; n--) if (!hay.has(n)) r.push(n);
      return r;
    },
    async publicacionesDeFecha(fecha) {
      return new Set([...publicaciones.keys()].filter((k) => k.startsWith(fecha)).map((k) => k.split('|').slice(1).join('|')));
    },
  };
}

// Calendario de mentira: n.º de sorteo -> { fecha, turno }
function fuentesFalsas(calendario, { lotbaPublicados = new Set(), lotbaRoto = false, quinieleando = {} } = {}) {
  const llamadas = { lotba: [], quinieleando: [], pagina: 0 };
  return {
    llamadas,
    fuentes: {
      async buscarSorteoLotba(n) {
        llamadas.lotba.push(n);
        if (lotbaRoto) throw new Error('Lotería respondió 403');
        if (!lotbaPublicados.has(n) || !calendario[n]) return null;
        return { numero: n, ...calendario[n], fuente: 'lotba', extractos: [{ quiniela: 'ciudad', numeros: CIUDAD, letras: 'DJQQ' }] };
      },
      async buscarSorteoQuinieleando(fecha, turno) {
        llamadas.quinieleando.push(`${fecha}|${turno}`);
        if (!quinieleando[`${fecha}|${turno}`]) return null;
        return { numero: null, fecha, turno, fuente: 'quinieleando', extractos: [{ quiniela: 'ciudad', numeros: CIUDAD, letras: null }] };
      },
      async buscarPaginaQuinieleando() {
        llamadas.pagina++;
        return Object.keys(quinieleando).map((k) => ({ fecha: k.split('|')[0], turno: k.split('|')[1], numeros: CIUDAD }));
      },
    },
  };
}

const CALENDARIO = {
  53007: { fecha: '2026-10-08', turno: 'previa' },
  53008: { fecha: '2026-10-08', turno: 'primera' },
  53009: { fecha: '2026-10-08', turno: 'matutina' },
  53010: { fecha: '2026-10-08', turno: 'vespertina' },
  53011: { fecha: '2026-10-08', turno: 'nocturna' },
};

test('Base vacía: arranca desde SORTEO_INICIAL y se pone al día', async () => {
  const base = baseEnMemoria();
  const { fuentes, llamadas } = fuentesFalsas(CALENDARIO, { lotbaPublicados: new Set([53007, 53008, 53009]) });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53007 });
  const r = await ciclo.tick(new Date('2026-10-08T18:10:00Z')); // 15:10
  assert.deepEqual(r.guardados.map((g) => g.numero), [53007, 53008, 53009]);
  assert.equal(r.ultimoNumero, 53009);
  assert.deepEqual(llamadas.lotba, [53007, 53008, 53009, 53010]);
  assert.equal(base.sorteos.get('2026-10-08|matutina').fuente, 'lotba');
});

test('Sin SORTEO_INICIAL y base vacía: avisa el error', async () => {
  const { fuentes } = fuentesFalsas(CALENDARIO);
  const ciclo = crearCiclo({ base: baseEnMemoria(), fuentes, sorteoInicial: 0 });
  const r = await ciclo.tick(new Date('2026-10-08T18:10:00Z'));
  assert.match(r.errores[0], /SORTEO_INICIAL/);
});

test('Mide la demora: la Lotería publica la Matutina 4 minutos después', async () => {
  const base = baseEnMemoria();
  const publicados = new Set([53007, 53008]);
  const { fuentes } = fuentesFalsas(CALENDARIO, { lotbaPublicados: publicados });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53007 });
  await ciclo.tick(new Date('2026-10-08T18:02:00Z')); // 15:02, todavía no salió
  assert.equal(base.sorteos.has('2026-10-08|matutina'), false);
  publicados.add(53009);
  const r = await ciclo.tick(new Date('2026-10-08T18:04:00Z')); // 15:04
  assert.deepEqual(r.publicaciones.find((p) => p.turno === 'matutina'), { turno: 'matutina', fuente: 'lotba', minutos: 4 });
});

test('Sorteos recuperados tarde no cuentan como demora', async () => {
  const base = baseEnMemoria();
  const { fuentes } = fuentesFalsas(CALENDARIO, { lotbaPublicados: new Set([53007]) });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53007 });
  const r = await ciclo.tick(new Date('2026-10-08T23:59:00Z')); // 20:59, la Previa salió hace +10 h
  assert.equal(r.guardados.length, 1);
  assert.equal(r.publicaciones.length, 0);
});

test('Respaldo: si la Lotería no publica en 15 minutos, usa quinieleando', async () => {
  const base = baseEnMemoria();
  const { fuentes, llamadas } = fuentesFalsas(CALENDARIO, {
    lotbaPublicados: new Set([53007, 53008]),
    quinieleando: { '2026-10-08|matutina': true },
  });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53007 });
  let r = await ciclo.tick(new Date('2026-10-08T18:10:00Z')); // 15:10: todavía espera
  assert.equal(llamadas.quinieleando.length, 0);
  assert.equal(r.publicaciones.find((p) => p.fuente === 'quinieleando')?.minutos, 10); // pero mide
  r = await ciclo.tick(new Date('2026-10-08T18:15:00Z')); // 15:15: usa el respaldo
  assert.deepEqual(llamadas.quinieleando, ['2026-10-08|matutina']);
  assert.equal(base.sorteos.get('2026-10-08|matutina').fuente, 'quinieleando');
  assert.equal(base.sorteos.get('2026-10-08|matutina').numero, null);
});

test('Respaldo inmediato si la Lotería falla (por ejemplo, bloqueo)', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-08|primera', { numero: 53008, fuente: 'lotba', extractos: [] });
  const { fuentes } = fuentesFalsas(CALENDARIO, { lotbaRoto: true, quinieleando: { '2026-10-08|matutina': true } });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53007 });
  const r = await ciclo.tick(new Date('2026-10-08T18:03:00Z')); // 15:03
  assert.match(r.errores[0], /403/);
  assert.equal(base.sorteos.get('2026-10-08|matutina').fuente, 'quinieleando');
});

test('Cuando la Lotería publica, reemplaza al respaldo y le pone el número', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-08|primera', { numero: 53008, fuente: 'lotba', extractos: [] });
  base.sorteos.set('2026-10-08|matutina', { numero: null, fuente: 'quinieleando', extractos: [] });
  const { fuentes } = fuentesFalsas(CALENDARIO, { lotbaPublicados: new Set([53009]) });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53007 });
  const r = await ciclo.tick(new Date('2026-10-08T18:30:00Z'));
  assert.equal(r.guardados[0].resultado, 'actualizado');
  assert.deepEqual(base.sorteos.get('2026-10-08|matutina').numero, 53009);
  assert.equal(base.sorteos.get('2026-10-08|matutina').fuente, 'lotba');
});

test('El respaldo nunca pisa un dato oficial', async () => {
  const base = baseEnMemoria();
  await base.guardarSorteo({ fecha: '2026-10-08', turno: 'matutina', numero: 53009, fuente: 'lotba', extractos: [] });
  const r = await base.guardarSorteo({ fecha: '2026-10-08', turno: 'matutina', numero: null, fuente: 'quinieleando', extractos: [] });
  assert.equal(r, 'omitido');
});

test('Si la Lotería saltea un número, lo detecta cuando un turno se atrasa', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-08|previa', { numero: 53007, fuente: 'lotba', extractos: [] });
  base.sorteos.set('2026-10-08|primera', { numero: 53008, fuente: 'lotba', extractos: [] });
  const cal = { 53010: { fecha: '2026-10-08', turno: 'matutina' } }; // el 53009 no existe
  const { fuentes } = fuentesFalsas(cal, { lotbaPublicados: new Set([53010]) });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53007 });
  let r = await ciclo.tick(new Date('2026-10-08T18:10:00Z')); // 15:10: todavía no prueba
  assert.equal(r.guardados.length, 0);
  r = await ciclo.tick(new Date('2026-10-08T18:31:00Z')); // 15:31: prueba el siguiente
  assert.deepEqual(r.guardados.map((g) => g.numero), [53010]);
});

test('Domingo: no busca turnos de hoy', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-17|nocturna', { numero: 53051, fuente: 'lotba', extractos: [] });
  const { fuentes, llamadas } = fuentesFalsas({});
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 1 });
  const r = await ciclo.tick(new Date('2026-10-18T19:00:00Z'));
  assert.deepEqual(llamadas.lotba, [53052]);
  assert.equal(llamadas.pagina, 0);
  assert.deepEqual(r.faltantes, []);
});

test('No usa la base en cada llamada: el estado queda en memoria', async () => {
  const base = baseEnMemoria();
  let lecturas = 0;
  const original = base.ultimoNumeroLotba;
  base.ultimoNumeroLotba = async () => { lecturas++; return original(); };
  const { fuentes } = fuentesFalsas(CALENDARIO, { lotbaPublicados: new Set([53007]) });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53007 });
  for (let m = 20; m < 30; m += 2) await ciclo.tick(new Date(`2026-10-08T13:${m}:00Z`));
  assert.equal(lecturas, 1);
});

test('Dos llamadas al mismo tiempo: la segunda espera su turno', async () => {
  const { fuentes } = fuentesFalsas(CALENDARIO);
  const ciclo = crearCiclo({ base: baseEnMemoria(), fuentes, sorteoInicial: 53007 });
  const [a, b] = await Promise.all([ciclo.tick(new Date('2026-10-08T13:00:00Z')), ciclo.tick(new Date('2026-10-08T13:00:00Z'))]);
  assert.ok(a.ocupado || b.ocupado);
});

test('Historial: completa de a poco los sorteos viejos que faltan (8 por llamada)', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-08|matutina', { numero: 53009, fuente: 'lotba', extractos: [] });
  const viejos = {};
  for (let n = 52990; n < 53009; n++) viejos[n] = { fecha: '2026-10-01', turno: 'previa' };
  // Cada número viejo devuelve una fecha/turno distinto para no pisarse en la base de mentira
  const turnos = ['previa', 'primera', 'matutina', 'vespertina', 'nocturna'];
  Object.keys(viejos).forEach((n, i) => { viejos[n] = { fecha: `2026-09-${String(10 + Math.floor(i / 5)).padStart(2, '0')}`, turno: turnos[i % 5] }; });
  const { fuentes, llamadas } = fuentesFalsas(viejos, { lotbaPublicados: new Set(Object.keys(viejos).map(Number)) });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53009, historialDesde: 52990 });
  let r = await ciclo.tick(new Date('2026-10-18T19:00:00Z')); // domingo, sin turnos
  assert.deepEqual(r.historial, { cargados: 8, quedan: 11 });
  assert.deepEqual(llamadas.lotba.slice(1), [53008, 53007, 53006, 53005, 53004, 53003, 53002, 53001]);
  r = await ciclo.tick(new Date('2026-10-18T19:05:00Z'));
  r = await ciclo.tick(new Date('2026-10-18T19:10:00Z'));
  assert.deepEqual(r.historial, { cargados: 3, quedan: 0 });
  assert.equal(base.sorteos.size, 20);
  r = await ciclo.tick(new Date('2026-10-18T19:15:00Z'));
  assert.equal(r.historial, undefined);
});

test('Historial: saltea un sorteo con modalidad desconocida y sigue con los demás', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-08|matutina', { numero: 53009, fuente: 'lotba', extractos: [] });
  const viejos = { 53008: { fecha: '2026-09-10', turno: 'previa' }, 53006: { fecha: '2026-09-10', turno: 'primera' } };
  const { fuentes } = fuentesFalsas(viejos, { lotbaPublicados: new Set([53008, 53006]) });
  const original = fuentes.buscarSorteoLotba;
  fuentes.buscarSorteoLotba = async (n) => {
    if (n === 53007) { const e = new Error('Modalidad desconocida: MONT'); e.permanente = true; throw e; }
    return original(n);
  };
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53009, historialDesde: 53006 });
  const r = await ciclo.tick(new Date('2026-10-18T19:00:00Z'));
  assert.deepEqual(r.historial, { cargados: 2, quedan: 0 });
  assert.deepEqual(r.salteados, ['53007: Modalidad desconocida: MONT']);
  assert.equal(r.errores.length, 0);
});

test('alGuardar recibe si el sorteo es nuevo o actualizado (para avisar solo los nuevos)', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-08|primera', { numero: 53008, fuente: 'lotba', extractos: [] });
  base.sorteos.set('2026-10-08|previa', { numero: 53007, fuente: 'lotba', extractos: [] });
  const recibidos = [];
  const { fuentes } = fuentesFalsas(CALENDARIO, { lotbaPublicados: new Set([53009]), quinieleando: { '2026-10-08|vespertina': true } });
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53007, alGuardar: (s, r) => recibidos.push(`${s.turno}:${s.fuente}:${r}`) });
  await ciclo.tick(new Date('2026-10-08T21:20:00Z')); // 18:20: matutina oficial + vespertina por respaldo
  assert.deepEqual(recibidos, ['matutina:lotba:nuevo', 'vespertina:quinieleando:nuevo']);
});

// ---- La Lotería publica las quinielas de a una (pasó el 19/10 con La Primera)
const ORDEN_PUBLICACION = ['ciudad', 'provincia', 'santafe', 'cordoba', 'entrerios', 'mendoza'];
function lotbaDeAPoco(numero, fecha, turno) {
  let cuantas = 0; // cuántas quinielas muestra la Lotería en este momento
  return {
    publicar: (n) => { cuantas = n; },
    llamadas: [],
    fuentes(llamadas = this.llamadas) {
      return {
        async buscarSorteoLotba(n) {
          llamadas.push(n);
          if (n !== numero || cuantas === 0) return null;
          return { numero, fecha, turno, fuente: 'lotba', extractos: ORDEN_PUBLICACION.slice(0, cuantas).map((q) => ({ quiniela: q, numeros: CIUDAD, letras: null })) };
        },
        async buscarSorteoQuinieleando() { return null; },
        async buscarPaginaQuinieleando() { return []; },
      };
    },
  };
}
const a12 = (min) => new Date(Date.UTC(2026, 9, 19, 15, min)); // 12:mm del lunes 19/10

test('Sorteo incompleto: lo vuelve a pedir hasta tener las 6 quinielas y avisa cada tanda nueva', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-19|previa', { numero: 53052, fuente: 'lotba', extractos: [] });
  const lot = lotbaDeAPoco(53053, '2026-10-19', 'primera');
  const listos = [];
  const ciclo = crearCiclo({ base, fuentes: lot.fuentes(), alListo: (s, x) => listos.push(`${s.turno}:${s.extractos.length}:${x.nuevas.join(',')}`) });

  lot.publicar(1);
  let r = await ciclo.tick(a12(2));
  assert.equal(r.guardados[0].incompleto, true);
  assert.deepEqual(r.incompletos, ['primera']);
  assert.deepEqual(listos, ['primera:1:ciudad']); // avisa ya con Ciudad

  lot.publicar(3);
  r = await ciclo.tick(a12(4));
  assert.equal(r.guardados[0].resultado, 'actualizado');
  assert.equal(r.guardados[0].quinielas, 3);
  assert.deepEqual(listos.slice(1), ['primera:3:provincia,santafe']);

  r = await ciclo.tick(a12(5)); // sin cambios: no vuelve a guardar ni avisar
  assert.deepEqual(r.guardados, []);
  assert.equal(listos.length, 2);

  lot.publicar(6);
  r = await ciclo.tick(a12(6));
  assert.equal(r.guardados[0].incompleto, undefined);
  assert.equal(r.incompletos, undefined);
  assert.deepEqual(listos.slice(2), ['primera:6:cordoba,entrerios,mendoza']);
  assert.equal(base.sorteos.get('2026-10-19|primera').extractos.length, 6);

  lot.llamadas.length = 0;
  await ciclo.tick(a12(8));
  assert.deepEqual(lot.llamadas, [53054]); // ya completo: no lo pide más
  assert.equal(listos.length, 3);
});

test('Al arrancar, retoma un sorteo de hoy incompleto y avisa solo las quinielas nuevas', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-19|previa', { numero: 53052, fuente: 'lotba', extractos: [] });
  base.sorteos.set('2026-10-19|primera', { numero: 53053, fuente: 'lotba', extractos: [{ quiniela: 'ciudad' }] });
  base.quinielasDeFecha = async () => [
    { turno: 'previa', numero: 53052, fuente: 'lotba', quinielas: ORDEN_PUBLICACION },
    { turno: 'primera', numero: 53053, fuente: 'lotba', quinielas: ['ciudad'] },
  ];
  const lot = lotbaDeAPoco(53053, '2026-10-19', 'primera');
  lot.publicar(6);
  const listos = [];
  const ciclo = crearCiclo({ base, fuentes: lot.fuentes(), alListo: (s, x) => listos.push(x.nuevas.length) });
  const r = await ciclo.tick(a12(14));
  assert.equal(r.guardados[0].quinielas, 6);
  assert.deepEqual(lot.llamadas, [53053, 53054]);
  assert.deepEqual(listos, [5]); // Ciudad ya se había avisado antes de reiniciar
});

test('Matutina y Nocturna de la Lotería esperan también a Montevideo', async () => {
  const { quinielasEsperadas } = await import('../src/ciclo.js');
  assert.equal(quinielasEsperadas('matutina', 'lotba').length, 7);
  assert.equal(quinielasEsperadas('primera', 'lotba').length, 6);
  assert.equal(quinielasEsperadas('nocturna', 'quinieleando').length, 6);
});

test('Provincia desde su lotería oficial: llega antes, avisa y después se suma lo de la Ciudad', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-19|previa', { numero: 53052, fuente: 'lotba', extractos: [] });
  base.sorteos.set('2026-10-19|primera', { numero: 53053, fuente: 'lotba', extractos: [] });
  base.quinielasDeFecha = async () => [
    { turno: 'previa', numero: 53052, fuente: 'lotba', quinielas: [...ORDEN_PUBLICACION] },
    { turno: 'primera', numero: 53053, fuente: 'lotba', quinielas: [...ORDEN_PUBLICACION] },
  ];
  const agregados = [];
  base.agregarExtracto = async (fecha, turno, e) => {
    agregados.push(`${turno}:${e.quiniela}`);
    const k = `${fecha}|${turno}`;
    if (!base.sorteos.has(k)) { base.sorteos.set(k, { numero: null, fuente: 'provincia', extractos: [e] }); return 'nuevo'; }
    return 'agregado';
  };
  const lot = lotbaDeAPoco(53054, '2026-10-19', 'matutina');
  const f = lot.fuentes();
  let paginaProvincia = [];
  f.buscarProvincia = async () => paginaProvincia;
  const listos = [];
  const ciclo = crearCiclo({ base, fuentes: f, alListo: (s, x) => listos.push(`${s.turno}:${s.extractos.map((e) => e.quiniela).join('+')}:${x.nuevas.join(',')}`) });
  const a15 = (min) => new Date(Date.UTC(2026, 9, 19, 18, min)); // 15:mm

  await ciclo.tick(a15(5));
  assert.deepEqual(listos, []);

  paginaProvincia = [{ fecha: '2026-10-19', turno: 'matutina', numeros: CIUDAD }, { fecha: '2026-10-18', turno: 'nocturna', numeros: CIUDAD }];
  let r = await ciclo.tick(a15(9));
  assert.deepEqual(agregados, ['matutina:provincia']); // solo el de hoy
  assert.deepEqual(listos, ['matutina:provincia:provincia']);
  assert.deepEqual(r.publicaciones, [{ turno: 'matutina', fuente: 'provincia', minutos: 9 }]);

  r = await ciclo.tick(a15(11)); // ya está: no la vuelve a agregar
  assert.equal(agregados.length, 1);

  lot.publicar(1); // la Lotería de la Ciudad publica Ciudad
  r = await ciclo.tick(a15(18));
  assert.equal(r.guardados[0].resultado, 'actualizado');
  assert.deepEqual(listos.slice(1), ['matutina:provincia+ciudad:ciudad']); // el aviso lleva las dos
});

test('Turno incompleto en la Lotería: completa las quinielas que faltan con el respaldo, sin pisar', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-19|previa', { numero: 53052, fuente: 'lotba', extractos: [] });
  const agregados = [];
  base.agregarExtracto = async (fecha, turno, e, fuente) => { agregados.push(`${turno}:${e.quiniela}:${fuente}`); return 'agregado'; };
  const lot = lotbaDeAPoco(53053, '2026-10-19', 'primera');
  const f = lot.fuentes();
  let conRespaldo = new Set();
  f.buscarPaginaQuinieleando = async (slug) => (conRespaldo.has(slug) ? [{ fecha: '2026-10-19', turno: 'primera', numeros: CIUDAD }] : []);
  const listos = [];
  const ciclo = crearCiclo({ base, fuentes: f, alListo: (s, x) => listos.push(`${s.extractos.map((e) => e.quiniela).join('+')}:${x.nuevas.join(',')}`) });

  lot.publicar(1); // la Lotería solo tiene Ciudad
  await ciclo.tick(a12(3));
  assert.deepEqual(agregados, []);
  assert.deepEqual(listos, ['ciudad:ciudad']);

  conRespaldo = new Set(['buenosaires', 'cordoba']); // quinieleando ya tiene Provincia y Córdoba
  const r = await ciclo.tick(a12(5));
  assert.deepEqual(agregados, ['primera:provincia:quinieleando', 'primera:cordoba:quinieleando']);
  assert.deepEqual(listos.slice(1), ['ciudad+provincia+cordoba:provincia,cordoba']); // un solo aviso con las dos
  assert.equal(r.guardados.length, 2);

  await ciclo.tick(a12(7)); // ya las tiene: no las vuelve a agregar
  assert.equal(agregados.length, 2);

  lot.publicar(6); // llega todo lo oficial: reemplaza y avisa solo lo nuevo
  await ciclo.tick(a12(9));
  assert.deepEqual(listos.slice(2), ['ciudad+provincia+cordoba+santafe+entrerios+mendoza:santafe,entrerios,mendoza']);
});

test('Si la Lotería de la Ciudad no publicó nada, igual toma las otras quinielas apenas aparecen', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-19|previa', { numero: 53052, fuente: 'lotba', extractos: [] });
  const agregados = [];
  base.agregarExtracto = async (fecha, turno, e) => { agregados.push(`${turno}:${e.quiniela}`); return agregados.length === 1 ? 'nuevo' : 'agregado'; };
  const lot = lotbaDeAPoco(53053, '2026-10-19', 'primera');
  const f = lot.fuentes();
  f.buscarPaginaQuinieleando = async (slug) => (['buenosaires', 'santafe'].includes(slug) ? [{ fecha: '2026-10-19', turno: 'primera', numeros: CIUDAD }] : []);
  const listos = [];
  const ciclo = crearCiclo({ base, fuentes: f, alListo: (s, x) => listos.push(x.nuevas.join(',')) });
  const r = await ciclo.tick(a12(8)); // 12:08, la Ciudad todavía nada
  assert.deepEqual(agregados, ['primera:provincia', 'primera:santafe']);
  assert.deepEqual(listos, ['provincia,santafe']);
  assert.equal(r.turnosHoy.primera, 'quinieleando');
  lot.publicar(1); // llega Ciudad oficial
  await ciclo.tick(a12(10));
  assert.deepEqual(listos.slice(1), ['ciudad']);
});

test('vivitusuerte primero (si tiene el dato), después quinieleando', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-19|previa', { numero: 53052, fuente: 'lotba', extractos: [] });
  const agregados = [];
  base.agregarExtracto = async (fecha, turno, e) => { agregados.push(e.quiniela); return 'agregado'; };
  const lot = lotbaDeAPoco(53053, '2026-10-19', 'primera');
  const f = lot.fuentes();
  const pedidosQuinieleando = [];
  f.buscarVivi = async (q, fecha) => (['provincia', 'santafe'].includes(q) ? [{ fecha, turno: 'primera', numeros: CIUDAD }] : []);
  f.buscarPaginaQuinieleando = async (slug) => { pedidosQuinieleando.push(slug); return slug === 'cordoba' ? [{ fecha: '2026-10-19', turno: 'primera', numeros: CIUDAD }] : []; };
  const ciclo = crearCiclo({ base, fuentes: f });
  const r = await ciclo.tick(a12(6));
  assert.deepEqual(agregados, ['provincia', 'santafe', 'cordoba']);
  assert.deepEqual(r.respaldo, { provincia: 'vivitusuerte', santafe: 'vivitusuerte', cordoba: 'quinieleando' });
});

test('Cabeza anticipada: se avisa sola y después llega el extracto completo', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-19|previa', { numero: 53052, fuente: 'lotba', extractos: [] });
  const cabezasGuardadas = [];
  base.guardarCabeza = async (fecha, turno, q, c) => { cabezasGuardadas.push(`${turno}:${q}:${c}`); return true; };
  base.agregarExtracto = async () => 'agregado';
  const lot = lotbaDeAPoco(53053, '2026-10-19', 'primera');
  const f = lot.fuentes();
  let viviTiene = [];
  f.buscarVivi = async (q, fecha) => (viviTiene.includes(q) ? [{ fecha, turno: 'primera', numeros: CIUDAD }] : []);
  f.buscarCabezasVivi = async () => [{ turno: 'primera', quiniela: 'entrerios', cabeza: '4321' }, { turno: 'primera', quiniela: 'montevideo', cabeza: '1111' }];
  const listos = [];
  const ciclo = crearCiclo({ base, fuentes: f, alListo: (s, x) => listos.push({ nuevas: x.nuevas.join(','), soloCabeza: Boolean(x.soloCabeza), ex: s.extractos.find((e) => e.quiniela === 'entrerios') }) });

  const r = await ciclo.tick(a12(3));
  assert.deepEqual(cabezasGuardadas, ['primera:entrerios:4321']);
  assert.deepEqual(r.cabezas, { primera: ['entrerios'] });
  assert.equal(listos.length, 1);
  assert.equal(listos[0].soloCabeza, true);
  assert.equal(listos[0].ex.numeros[0], '4321');
  assert.equal(listos[0].ex.parcial, true);

  await ciclo.tick(a12(4)); // no la vuelve a avisar
  assert.equal(listos.length, 1);

  viviTiene = ['entrerios']; // llegan los 20 números
  await ciclo.tick(a12(5));
  assert.equal(listos.length, 2);
  assert.equal(listos[1].nuevas, 'entrerios');
  assert.equal(listos[1].soloCabeza, false);
  assert.deepEqual(listos[1].ex.numeros, CIUDAD);
});

test('Provincias: cabeza antes que la Ciudad y después los 20 números', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-19|previa', { numero: 53052, fuente: 'lotba', extractos: [] });
  const cabezas = [];
  const agregados = [];
  base.guardarCabeza = async (f, t, q, c) => { cabezas.push(`${t}:${q}:${c}`); return true; };
  base.agregarExtracto = async (f, t, e) => { agregados.push(`${t}:${e.quiniela}`); return 'nuevo'; };
  const lot = lotbaDeAPoco(53053, '2026-10-19', 'primera');
  const f = lot.fuentes();
  const pedidas = [];
  f.buscarCabezasVivi = async () => [{ turno: 'matutina', quiniela: 'tucuman', cabeza: '2169' }];
  f.buscarVivi = async (q, fecha) => { pedidas.push(q); return q === 'tucuman' ? [{ fecha, turno: 'matutina', numeros: CIUDAD }] : []; };
  const listos = [];
  const ciclo = crearCiclo({ base, fuentes: f, alListo: (s, x) => listos.push(`${s.turno}:${x.nuevas.join(',')}:${Boolean(x.soloCabeza)}`) });
  // 14:10 del lunes: la Matutina de la Ciudad es a las 15:00, pero Tucumán ya sorteó
  const r = await ciclo.tick(new Date(Date.UTC(2026, 9, 19, 17, 10)));
  assert.deepEqual(cabezas, ['matutina:tucuman:2169']);
  assert.ok(listos.includes('matutina:tucuman:true'));
  assert.deepEqual(agregados.filter((x) => x.startsWith('matutina')), ['matutina:tucuman']);
  assert.deepEqual(r.provincias, { matutina: ['tucuman'] });
  assert.ok(listos.includes('matutina:tucuman:false'));
  await ciclo.tick(new Date(Date.UTC(2026, 9, 19, 17, 11)));
  assert.equal(pedidas.filter((q) => q === 'tucuman').length, 1); // no la vuelve a pedir
});

test('Poceada y Quiniela Plus: se buscan después de la Nocturna, cada 3 minutos hasta tenerlos', async () => {
  const base = baseEnMemoria();
  base.sorteos.set('2026-10-19|previa', { numero: 53052, fuente: 'lotba', extractos: [] });
  const guardados = [];
  base.guardarPozo = async (j) => { guardados.push(j); return 'nuevo'; };
  base.pozosDeFecha = async () => ({});
  const f = lotbaDeAPoco(53053, '2026-10-19', 'primera').fuentes();
  let llamadas = 0;
  f.buscarPozos = async (fecha) => { llamadas++; return llamadas === 1 ? {} : { poceada: { fecha, numeros: [] }, quinielaplus: { fecha, numeros: [] }, superplus: { fecha, numeros: [] } }; };
  const ciclo = crearCiclo({ base, fuentes: f });
  const a21 = (min) => new Date(Date.UTC(2026, 9, 20, 0, min)); // 21:mm del lunes 19/10 en Argentina
  await ciclo.tick(a21(1)); // antes de los 3 minutos: no busca
  assert.equal(llamadas, 0);
  await ciclo.tick(a21(4));
  assert.equal(llamadas, 1);
  await ciclo.tick(a21(5)); // espera 3 minutos
  assert.equal(llamadas, 1);
  const r = await ciclo.tick(a21(8));
  assert.deepEqual(r.pozos, ['poceada', 'quinielaplus', 'superplus']);
  await ciclo.tick(a21(12)); // ya están: recién en una hora
  assert.equal(llamadas, 2);
});

test('La Turista de Córdoba: se busca después de las 22:15, se guarda una vez y avisa', async () => {
  const base = baseEnMemoria();
  const agregados = [];
  base.agregarExtracto = async (fecha, turno, extracto) => {
    const k = `${fecha}|${turno}|${extracto.quiniela}`;
    if (agregados.includes(k)) return 'omitido';
    agregados.push(k);
    return 'nuevo';
  };
  const { fuentes } = fuentesFalsas({});
  let pedidos = 0;
  const NUMEROS = ['2878', '2025', '4322', '9564', '5957', '1937', '8170', '0341', '6499', '8885', '5245', '2117', '2132', '5564', '9387', '7300', '0440', '3647', '3166', '7981'];
  fuentes.buscarTurista = async () => { pedidos++; return [{ fecha: '2026-12-11', turno: 'turista', numeros: NUMEROS }]; };
  const avisados = [];
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53000, alListo: (s, extra) => avisados.push({ turno: s.turno, ...extra }) });

  // Antes de las 22:15 no se busca
  await ciclo.tick(new Date('2026-12-11T22:10:00-03:00'));
  assert.equal(pedidos, 0);
  // A las 22:18 aparece: se guarda y avisa como completa
  const r = await ciclo.tick(new Date('2026-12-11T22:18:00-03:00'));
  assert.equal(pedidos, 1);
  assert.deepEqual(agregados, ['2026-12-11|turista|cordoba']);
  assert.deepEqual(avisados, [{ turno: 'turista', nuevas: ['cordoba'], completo: true }]);
  assert.ok(r.guardados.some((g) => g.turno === 'turista'));
  // Ya está: no se vuelve a pedir
  await ciclo.tick(new Date('2026-12-11T22:30:00-03:00'));
  assert.equal(pedidos, 1);
});

test('La Turista: si todavía no salió, reintenta cada 2 minutos y no los domingos', async () => {
  const base = baseEnMemoria();
  base.agregarExtracto = async () => 'nuevo';
  const { fuentes } = fuentesFalsas({});
  let pedidos = 0;
  fuentes.buscarTurista = async () => { pedidos++; return [{ fecha: '2026-12-10', turno: 'turista', numeros: Array(20).fill('1234') }]; }; // la de ayer
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53000 });
  await ciclo.tick(new Date('2026-12-11T22:17:00-03:00'));
  await ciclo.tick(new Date('2026-12-11T22:18:00-03:00')); // muy pronto: no pide
  await ciclo.tick(new Date('2026-12-11T22:20:00-03:00'));
  assert.equal(pedidos, 2);
  const domingo = crearCiclo({ base, fuentes, sorteoInicial: 53000 });
  await domingo.tick(new Date('2026-12-13T22:20:00-03:00'));
  assert.equal(pedidos, 2);
});

test('La Turista: si La Nación la sube después de medianoche, la guarda con la fecha del sorteo', async () => {
  const base = baseEnMemoria();
  const agregados = [];
  base.agregarExtracto = async (fecha, turno, extracto) => { agregados.push(`${fecha}|${turno}|${extracto.quiniela}`); return 'nuevo'; };
  const { fuentes } = fuentesFalsas({});
  let publicada = false;
  fuentes.buscarTurista = async () => (publicada ? [{ fecha: '2026-12-12', turno: 'turista', numeros: Array(20).fill('4321') }] : [{ fecha: '2026-12-11', turno: 'turista', numeros: Array(20).fill('1234') }]);
  const avisados = [];
  const ciclo = crearCiclo({ base, fuentes, sorteoInicial: 53000, alListo: (s, extra) => avisados.push({ fecha: s.fecha, turno: s.turno, ...extra }) });
  const r1 = await ciclo.tick(new Date('2026-12-12T23:50:00-03:00')); // sábado: todavía no está
  assert.match(r1.turista, /todavía no tiene la del 2026-12-12/);
  publicada = true;
  await ciclo.tick(new Date('2026-12-13T00:20:00-03:00')); // domingo después de medianoche
  assert.deepEqual(agregados, ['2026-12-12|turista|cordoba']);
  assert.deepEqual(avisados, [{ fecha: '2026-12-12', turno: 'turista', nuevas: ['cordoba'], completo: true }]);
  await ciclo.tick(new Date('2026-12-13T00:30:00-03:00'));
  assert.equal(agregados.length, 1);
  // Pasadas las 02:00 ya no busca
  const tarde = crearCiclo({ base, fuentes, sorteoInicial: 53000 });
  const antes = agregados.length;
  await tarde.tick(new Date('2026-12-13T02:30:00-03:00'));
  assert.equal(agregados.length, antes);
});
