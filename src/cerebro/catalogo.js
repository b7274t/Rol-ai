// Todo lo que se puede elegir al crear un personaje: las reglas libres (SRD 5.1) más los libros que cargue la persona.
import razas from '../datos/razas.js';
import clases from '../datos/clases.js';
import trasfondos from '../datos/trasfondos.js';
import dotes from '../datos/dotes.js';
import conjuros from '../datos/conjuros.js';
import objetos from '../datos/objetos.js';
import magicos from '../datos/magicos.js';
import reglas from '../datos/reglas.js';
import { RAZAS, CLASES, RASGOS, OPCIONES, MAGICOS } from './mecanicas.js';
import { normalizar } from './comandos.js';

export const ide = (t) => normalizar(t).replace(/ñ/g, 'n').replace(/ /g, '-');

export const CAR = { fue: 'Fuerza', des: 'Destreza', con: 'Constitución', int: 'Inteligencia', sab: 'Sabiduría', car: 'Carisma' };
const HAB = {
  des: ['Acrobacias', 'Juego de Manos', 'Sigilo'], fue: ['Atletismo'], int: ['Conocimiento Arcano', 'Historia', 'Investigación', 'Naturaleza', 'Religión'],
  sab: ['Medicina', 'Percepción', 'Perspicacia', 'Supervivencia', 'Trato con Animales'], car: ['Engaño', 'Interpretación', 'Intimidación', 'Persuasión'],
};
export const HABILIDADES = Object.entries(HAB).flatMap(([car, ns]) => ns.map((nombre) => ({ id: ide(nombre), nombre, car }))).sort((a, b) => (a.id < b.id ? -1 : 1));
export const IDIOMAS = ['Común', 'Elfo', 'Enano', 'Gigante', 'Gnomo', 'Goblin', 'Mediano', 'Orco', 'Abisal', 'Celestial', 'Dracónico', 'Habla de las profundidades', 'Infernal', 'Infracomún', 'Primordial', 'Silvano']; // el druídico y la jerga de ladrones solo los dan sus clases
export const ALINEAMIENTOS = ['Legal bueno', 'Neutral bueno', 'Caótico bueno', 'Legal neutral', 'Neutral', 'Caótico neutral', 'Legal malvado', 'Neutral malvado', 'Caótico malvado'];

/** Las filas "|3|bendición, curar heridas|" de un texto, como {3: [ids]}. */
const porNivel = (texto) => Object.fromEntries([...texto.matchAll(/^\|(\d+)\|(.+)\|$/gm)].map(([, n, l]) => [n, l.split(', ').map(ide)]));

const conRasgos = (dueno, rasgos) => rasgos.map((r) => {
  const extra = RASGOS[`${dueno}/${ide(r.nombre)}`];
  return { ...r, id: `${dueno}/${ide(r.nombre)}`, ...extra, ...(r.opciones && { opciones: r.opciones.map((o) => ({ ...o, ...OPCIONES[o.id] })) }) };
});

const base = {
  razas: razas.map((r) => ({ ...r, ...RAZAS[r.id], rasgos: conRasgos(r.id, r.rasgos), subs: r.sub.map((s) => ({ ...s, ...RAZAS[s.id], rasgos: conRasgos(s.id, s.rasgos) })) })),
  clases: clases.map(({ sub, ...c }) => {
    const rs = conRasgos(sub.id, sub.rasgos);
    // Dominios y juramentos dan sus conjuros siempre preparados; el patrón solo los suma a la lista. El druida depende del terreno.
    for (const r of rs) if (/^Conjuros de (dominio|juramento)/.test(r.nombre) || r.amplia) r.da = { ...r.da, [r.amplia ? 'amplia' : 'conjuros']: porNivel(r.texto) };
    const s = { ...sub, rasgos: rs };
    const suelta = porNivel(sub.texto);
    if (Object.keys(suelta).length) s.da = { conjuros: suelta };
    return { ...c, ...CLASES[c.id], opcionesEquipo: CLASES[c.id].equipo, textoEquipo: c.equipo, rasgos: conRasgos(c.id, c.rasgos), subs: [s] };
  }),
  trasfondos: trasfondos.map((t) => ({ ...t, da: { habilidades: ['perspicacia', 'religion'] }, elige: [{ clave: 'idiomas', titulo: 'Idiomas', n: 2, de: 'idiomas', como: 'idioma' }],
    equipo: ['*simbolo', 'Devocionario', 'Varas de incienso x5', 'Vestiduras', 'ropas-comunes', 'bolsa'], po: 15 })),
  dotes, conjuros,
  objetos: [...objetos, ...magicos.map((m) => ({ ...m, ...MAGICOS[m.id] }))],
  reglas,
};
base.trasfondos.push({ id: 'personalizado', nombre: 'Personalizado', propio: true, rasgos: [], equipo: ['ropas-comunes', 'bolsa'], po: 15,
  texto: 'Inventá el tuyo: elegís dos habilidades y dos idiomas o herramientas, y escribís su nombre y su historia.',
  elige: [{ clave: 'habilidades', titulo: 'Habilidades', n: 2, de: 'habilidades', como: 'habilidad' }, { clave: 'idiomas', titulo: 'Idiomas o herramientas', n: 2, de: 'idiomas o herramientas', como: 'idioma' }] });

const tierra = base.clases.find((c) => c.id === 'druida').subs[0].rasgos.find((r) => r.elige?.[0].de === 'terrenos');
const TERRENOS = tierra.texto.split(/^\*\*(?=[^*]+\.\*\*$)/m).slice(1).map((t) => { const nombre = t.slice(0, t.indexOf('.')); return { id: ide(nombre), nombre, texto: t.slice(t.indexOf('\n') + 1), da: { conjuros: porNivel(t) } }; });
const filasDe = (r, d) => [...r.texto.matchAll(/^\|([^|]+)\|([^|]+)\|(?:([^|]+)\|)?$/gm)].slice(1).map(([, nombre, danio, aliento]) => ({ id: ide(nombre), nombre, texto: [danio, aliento].filter(Boolean).join('. '), ...(d && { da: { resistencias: [danio.toLowerCase()] } }) }));
const DRAGONES = filasDe(base.razas.find((r) => r.id === 'draconido').rasgos.find((r) => r.nombre === 'Linaje Dracónico'), true);
const COLORES = filasDe(base.clases.find((c) => c.id === 'hechicero').subs[0].rasgos.find((r) => r.nombre === 'Ancestro Dragón'));
export const LISTAS = { terrenos: TERRENOS, dragones: DRAGONES, colores: COLORES };

const indexar = (cat) => {
  const de = Object.fromEntries(['razas', 'clases', 'trasfondos', 'dotes', 'conjuros', 'objetos'].map((k) => [k, new Map(cat[k].map((x) => [x.id, x]))]));
  const porNombre = new Map(cat.objetos.flatMap((o) => [[ide(o.nombre), o], [ide(o.nombre.replace(/\s*\(.*/, '')), o], [o.id, o]]).reverse());
  return { ...cat, de, porNombre };
};
const BASE = indexar(base);

/** El catálogo con los libros sumados. Lo de un libro con el mismo id reemplaza a lo anterior. */
export function catalogo(libros = []) {
  if (!libros.length) return BASE;
  const cat = { ...base };
  const sumar = (k, l) => { const ids = new Set(l.map((x) => x.id)); cat[k] = [...cat[k].filter((x) => !ids.has(x.id)), ...l]; };
  for (const l of libros) {
    for (const k of ['razas', 'clases', 'trasfondos', 'dotes', 'conjuros', 'objetos']) if (l[k]?.length) sumar(k, l[k].map((x) => ({ ...x, libro: l.nombre })));
    for (const k of l.clases ?? []) if (k.listaConjuros) { const ids = new Set(k.listaConjuros); cat.conjuros = cat.conjuros.map((x) => (ids.has(x.id) && !x.clases.includes(k.id) ? { ...x, clases: [...x.clases, k.id] } : x)); }
    for (const [k, padre] of [['subrazas', 'razas'], ['subclases', 'clases']]) {
      for (const s of l[k] ?? []) cat[padre] = cat[padre].map((x) => (x.id === s.de ? { ...x, subs: [...(x.subs ?? []).filter((y) => y.id !== s.id), { ...s, libro: l.nombre }] } : x));
    }
  }
  return indexar(cat);
}

const TIPOS = { razas: 'Raza', clases: 'Clase', trasfondos: 'Trasfondo', dotes: 'Dote', conjuros: 'Conjuro', objetos: 'Objeto', reglas: 'Regla' };
/** Busca en todo el catálogo. Primero lo que coincide en el nombre, después lo que lo menciona. */
export function buscar(cat, texto, tipos = Object.keys(TIPOS), max = 60) {
  const q = normalizar(texto), nombre = [], cuerpo = [];
  const ver = (tipo, x, origen) => {
    const n = normalizar(x.nombre);
    if (!q || n.includes(q)) nombre.push([n === q ? 0 : n.startsWith(q) ? 1 : 2, { tipo, origen, x }]);
    else if (q.length > 3 && normalizar(x.texto).includes(q)) cuerpo.push({ tipo, origen, x });
  };
  for (const t of tipos) {
    for (const x of cat[t]) {
      ver(TIPOS[t], x);
      if (!q) continue;
      for (const r of x.rasgos ?? []) { ver('Rasgo', r, x.nombre); for (const o of r.opciones ?? []) ver('Opción', o, r.nombre); }
      for (const s of x.subs ?? []) { ver(t === 'razas' ? 'Subraza' : 'Subclase', s, x.nombre); for (const r of s.rasgos) { ver('Rasgo', r, s.nombre); for (const o of r.opciones ?? []) ver('Opción', o, r.nombre); } }
    }
  }
  return [...nombre.sort((a, b) => a[0] - b[0]).map((x) => x[1]), ...cuerpo].slice(0, max);
}

/** Los datos cortos de un elemento, para mostrar arriba de su texto. */
export function datosDe(tipo, x) {
  if (tipo === 'Conjuro') {
    return [x.nivel ? `Nivel ${x.nivel}, ${x.escuela}${x.ritual ? ', ritual' : ''}` : `Truco, ${x.escuela}`, `Lanzamiento: ${x.tiempo}`, `Alcance: ${x.alcance}`, `Componentes: ${x.componentes}`, `Duración: ${x.duracion}`, `Clases: ${x.clases.map((c) => BASE.de.clases.get(c)?.nombre ?? c).join(', ')}`];
  }
  if (tipo === 'Objeto') {
    const ca = x.ca && `CA ${x.ca}${x.tipo === 'escudo' || x.des === undefined ? '' : ` + Des${x.des === 2 ? ' (máx. 2)' : ''}`}`;
    return [x.detalle ?? x.grupo, x.danio && `Daño ${x.danio}`, x.props, ca, x.fue && `Pide Fuerza ${x.fue}`, x.sigilo && 'Desventaja en Sigilo', [x.precio, x.peso].filter((v) => v && v !== '—').join(', ')].filter(Boolean);
  }
  if (tipo === 'Clase') return [`Dado de golpe d${x.dg}`];
  return x.nivel ? [`Nivel ${x.nivel}`] : [];
}
/** Texto completo de un elemento, con sus rasgos adentro. */
export const cuerpoDe = (x) => [x.texto, x.competencias, ...(x.rasgos ?? []).map((r) => `**${r.nombre}${r.nivel ? ` (nivel ${r.nivel})` : ''}.** ${r.texto}`), ...(x.opciones ?? []).map((o) => `**${o.nombre}.** ${o.texto}`)].filter(Boolean).join('\n');

const POR_TIPO = { conjuro: ['conjuros'], objeto: ['objetos'], raza: ['razas'], clase: ['clases'], trasfondo: ['trasfondos'], dote: ['dotes'], regla: ['reglas'] };
/** La consulta de la IA: una lista filtrada, o el texto de lo que mejor coincide y los nombres de lo demás. */
export function consultar(cat, { texto = '', tipo, clase, nivel }, largo = 3500) {
  if (clase || nivel !== undefined) {
    const k = clase && ide(clase);
    const l = cat.conjuros.filter((x) => (!k || x.clases.includes(k)) && (nivel === undefined || x.nivel === Number(nivel)) && (!texto || normalizar(x.nombre).includes(normalizar(texto))));
    return l.map((x) => `${x.nombre} (${x.nivel || 'truco'}${x.ritual ? ', ritual' : ''}): ${x.texto.split(/(?<=\.) /)[0].slice(0, 140)}`).join('\n').slice(0, 9000) || 'No hay conjuros así.';
  }
  const r = buscar(cat, texto, POR_TIPO[tipo], 30);
  if (!r.length) return `No encontré "${texto}" en los libros cargados.`;
  if (!texto) return r.map(({ x }) => x.nombre).join(', ');
  const [{ tipo: t, origen, x }, ...otros] = r;
  return `${t}: ${x.nombre}${origen ? ` (${origen})` : ''}\n${datosDe(t, x).join('. ')}\n${cuerpoDe(x)}`.slice(0, largo) + (otros.length ? `\n\nTambién aparece en: ${otros.map((o) => o.x.nombre).join(', ')}` : '');
}
