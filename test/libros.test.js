import test from 'node:test';
import assert from 'node:assert/strict';
import { Cerebro } from '../src/cerebro/index.js';
import { Gemini } from '../src/cerebro/gemini.js';
import { calcular } from '../src/cerebro/hoja.js';

const INDICE = { razas: ['Zorral', 'Elfo'], subrazas: [{ nombre: 'Elfo de prueba', de: 'Elfo' }], clases: ['Inventor'], subclases: [{ nombre: 'Filo Arcano', de: 'Guerrero' }, { nombre: 'Perdida', de: 'Clase que no existe' }], trasfondos: ['Farero'], dotes: ['Ojo de Águila'], conjuros: ['Chispa de prueba', 'Bola de fuego'], objetos: ['Sable de prueba', 'Sable del faro'] };
const LIBRO = {
  Zorral: { nombre: 'Zorral', texto: 'Zorros astutos.', velocidad_en_pies: 35, efectos: { caracteristicas: { des: 1, fue: 'mucho' }, idiomas: ['Común'], habilidades: ['Sigilo', 'Inexistente'] }, elegir: [{ titulo: 'Dote inicial', cuantos: 1, de: 'dotes' }, { titulo: '+1', cuantos: 1, de: 'caracteristicas', entre: ['int', 'sab'] }, 'basura'], rasgos: [{ nombre: 'Salto', texto: 'Salta lejos.', usos: { segun: 'competencia', recupera: 'largo' } }] },
  'Elfo de prueba': { nombre: 'Elfo de prueba', de: 'Elfo', texto: 'Otro elfo.', efectos: { caracteristicas: { sab: 1 } }, rasgos: [] },
  Inventor: { nombre: 'Inventor', texto: 'Inventa.', dado_de_golpe: 8, salvaciones: ['con', 'int'], habilidades: { cuantas: 2, entre: ['Investigación', 'Historia', 'Percepción'] }, armaduras: ['ligeras', 'medias', 'escudos'], armas: ['sencillas'], niveles_de_mejora: [4, 8], nivel_de_subclase: 3, rasgos: [{ nombre: 'Infusiones', nivel: 2, texto: 'Infunde.', elegir: [{ titulo: 'Infusión', cuantos: 2, de: 'opciones', por_nivel: [{ nivel: 2, total: 2 }, { nivel: 6, total: 3 }], opciones: [{ nombre: 'Uno', texto: 'a' }, { nombre: 'Dos', texto: 'b' }, { nombre: 'Tres', texto: 'c' }] }] }], requisitos_multiclase: ['int'], magia: { caracteristica: 'int', modo: 'preparados', rituales: true, progresion: 'media', trucos: [{ nivel: 1, total: 2 }], espacios: [{ nivel: 1, espacios: [2] }], lista_de_conjuros: ['Curar heridas', 'Luz', 'Reparar', 'Grasa', 'Identificar'] } },
  'Filo Arcano': { nombre: 'Filo Arcano', de: 'Guerrero', texto: 'Espada y magia.', rasgos: [{ nombre: 'Vínculo', nivel: 3, texto: 'Invoca su arma.' }], magia: { caracteristica: 'int', lista_de: 'mago', trucos: [{ nivel: 3, total: 2 }], conocidos: [{ nivel: 3, total: 3 }, { nivel: 4, total: 4 }] } },
  Perdida: { nombre: 'Perdida', de: 'Nada', texto: '', rasgos: [] },
  Farero: { nombre: 'Farero', texto: 'Cuida un faro.', habilidades: ['Percepción', 'Naturaleza'], idiomas_a_elegir: 1, equipo: ['Ropas comunes', 'Catalejo'], monedas_de_oro: 10, rasgos: [{ nombre: 'Luz amiga', texto: 'Lo conocen en los puertos.' }] },
  'Ojo de Águila': { nombre: 'Ojo de Águila', requisitos: 'Destreza 13 o superior', texto: 'Ve lejos.', efectos: { caracteristicas: { des: 1 }, vida_por_nivel: 1 } },
  'Chispa de prueba': { nombre: 'Chispa de prueba', nivel: 1, escuela: 'Evocación', tiempo: '1 acción', alcance: '9 m', componentes: 'V', duracion: 'Instantáneo', texto: 'Chispea.', clases: ['Mago', 'Inventor'] },
  'Sable de prueba': { nombre: 'Sable de prueba', tipo: 'arma', categoria: 'cuerpo a cuerpo marciales', danio: '1d8 cortante', propiedades: 'Sutil', texto: '' },
  'Sable del faro': { nombre: 'Sable del faro', tipo: 'magico', texto: 'Brilla.', objeto_base: 'Sable de prueba', bono: 2, sintonizacion: true },
};
const disco = () => { const m = new Map(); return { m, getAllKeys: async () => [...m.keys()], getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); }, removeItem: async (k) => { m.delete(k); } }; };

test('libro: índice, contenido por tandas, corte y uso en el creador', async () => {
  const d = disco();
  let caida = '', largas = 0;
  const pedidos = [], pasos = [];
  const ia = { modelos: { jugador: ['x'] }, generar: async ({ contents }) => {
    const p = contents[0].parts[1].text;
    if (p.startsWith('Hacé el índice')) return { texto: JSON.stringify(INDICE) };
    const nombres = p.match(/con ese mismo nombre: (.*)\.\n/)[1].split('; ').map((x) => x.replace(/ \(de .*\)$/, ''));
    pedidos.push(nombres);
    if (nombres.includes(caida)) throw new Error('No hay conexión a internet.');
    if (nombres.length > 1 && !largas++) return { texto: '{"elementos": [{"nom' }; // cortada por larga
    return { texto: JSON.stringify({ elementos: nombres.map((x) => LIBRO[x]) }) };
  } };
  const abrir = async () => { const c = new Cerebro({ disco: d, ia, emitir() {}, tiempos: { libro: { pausa: 10 } } }); return c.cargar(); };
  let c = await abrir();
  const id = await c.pedir('libro', { accion: 'leer', nombre: 'Costa', texto: 'Texto del libro' });
  const pend = c.almacen.libros.get(id).pendientes;
  assert.deepEqual([pend.razas, pend.conjuros], [['Zorral'], ['Chispa de prueba']], 'lo que ya está en las reglas base no se vuelve a traer');

  caida = 'Farero';
  await assert.rejects(c.pedir('libro', { accion: 'traer', id, paso: (x) => pasos.push(x) }), /conexión/);
  c = await abrir(); // la app se cerró: sigue desde donde quedó
  assert.ok(c.jugador.cat.de.clases.has('inventor')); caida = ''; pedidos.length = 0;
  assert.match(await c.pedir('libro', { accion: 'traer', id }), /Libro listo\. No pude traer: Perdida/);
  assert.equal(pedidos[0][0], 'Farero', 'no repite lo hecho'); assert.ok(pasos.length > 3);

  await c.pedir('crear', { nombre: 'X' });
  const est = () => c.mesa.c, f = () => calcular(est(), c.jugador.cat);
  await c.pedir('hoja', { nueva: true, cambios: { raza: 'Zorral', trasfondo: 'Farero', clases: [{ clase: 'Guerrero', nivel: 7 }], caracteristicas: { metodo: 'estandar', des: 15, int: 14, con: 13, fue: 12, sab: 10, car: 8 },
    elecciones: [{ clave: 'zorral:dote-inicial', valores: ['Ojo de Águila'] }, { clave: 'zorral:1', valores: ['Inteligencia'] }, { clave: 'guerrero:subclase', valores: ['Filo Arcano'] }, { clave: 'guerrero:conjuros', valores: ['Chispa de prueba'] }], objetos: [{ nombre: 'Sable del faro', cantidad: 1, equipado: true }] } });
  assert.deepEqual(f().car, { fue: 12, des: 17, con: 13, int: 15, sab: 10, car: 8 });
  assert.equal(f().velocidad, 35); assert.equal(f().vida, 10 + 6 * 6 + 7 + 7, 'la dote suma 1 por nivel');
  assert.deepEqual(Object.fromEntries(Object.entries(f().espacios).map(([k, v]) => [k, v.max])), { 1: 4, 2: 2 }, 'un tercio de lanzador');
  assert.equal(f().magia[0].cd, 8 + 3 + 2); assert.equal(f().recursos.find((r) => r.nombre === 'Salto').max, 3);
  assert.deepEqual(f().ataques[0], { nombre: 'Sable del faro', bono: 3 + 3 + 2, danio: '1d8+5 cortante', nota: 'Sutil' });
  assert.ok(f().habilidades.find((h) => h.id === 'naturaleza').competente);

  await c.pedir('hoja', { cambios: { clases: [{ clase: 'Inventor', nivel: 6 }], raza: 'Elfo de prueba' } });
  assert.equal(f().nombreRaza, 'Elfo de prueba'); assert.equal(f().decisiones.find((x) => x.clave === 'inventor/infusiones:infusion').n, 3);
  assert.ok(f().decisiones.find((x) => x.clave === 'inventor:preparados').opciones.some((o) => o.nombre === 'Curar heridas'), 'su lista suma conjuros de las reglas base');
  assert.deepEqual(Object.fromEntries(Object.entries(f().espacios).map(([k, v]) => [k, v.max])), { 1: 4, 2: 2 });

  await c.pedir('libro', { accion: 'borrar', id });
  assert.equal(d.m.has(`rol-ia:libro:${id}`), false); assert.match(f().faltan.map((x) => x.texto).join(), /Raza|Subraza/, 'sin el libro, avisa y no se rompe');
});

test('subir un PDF grande a Gemini', async () => {
  const vistos = [];
  const g = new Gemini('clave', { traer: async (url, op) => {
    vistos.push([url, op.headers['x-goog-upload-command']]);
    if (url.includes('/upload/')) return { ok: true, status: 200, headers: new Headers({ 'x-goog-upload-url': 'https://sube.aca' }) };
    return { ok: true, status: 200, json: async () => ({ name: 'files/1', uri: 'https://archivo/1', state: 'ACTIVE' }) };
  } });
  const r = await g.subir({ tamano: 30e6, subir: async (url, h) => { vistos.push([url, h['x-goog-upload-command']]); return { status: 200, body: JSON.stringify({ file: { name: 'files/1', uri: 'https://archivo/1', state: 'ACTIVE' } }) }; } });
  assert.deepEqual(r.parte, { fileData: { mimeType: 'application/pdf', fileUri: 'https://archivo/1' } });
  assert.deepEqual(vistos, [['https://generativelanguage.googleapis.com/upload/v1beta/files', 'start'], ['https://sube.aca', 'upload, finalize']]);
  await assert.rejects(g.subir({ tamano: 60e6 }), /50 MB/);
});
