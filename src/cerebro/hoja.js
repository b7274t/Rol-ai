// El creador de personajes: guarda lo que se eligió, dice qué falta decidir y calcula la ficha con las reglas de D&D 5e.
// c.hoja son las decisiones; c.personaje es el resultado que usa la partida, más lo que cambia al jugar (vida, espacios, objetos).
import { ide, CAR, HABILIDADES, IDIOMAS, ALINEAMIENTOS, LISTAS } from './catalogo.js';
import { estaProhibido, LIMPIAR } from './ficha.js';

export const CARS = Object.keys(CAR);
export const ESTANDAR = [15, 14, 13, 12, 10, 8];
const COSTO = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const puntosUsados = (b) => CARS.reduce((s, k) => s + (COSTO[b[k]] ?? 0), 0);
export const METODOS = { estandar: 'Valores fijos', puntos: 'Por puntos', tirada: 'Tirar dados', libre: 'A mano' };

export const hojaNueva = () => ({ raza: '', clases: [], trasfondo: '', propio: { nombre: '', texto: '' }, metodo: 'estandar', base: {}, tirada: null, elige: {}, pg: {}, extras: [], equipoInicial: false });

export const mod = (v) => Math.floor((v - 10) / 2);
export const conSigno = (n) => (n >= 0 ? `+${n}` : `${n}`);
export const metros = (pies) => `${String(pies * 0.3).replace(/(\.\d).*/, '$1').replace('.', ',')} m`;
const kilos = (p) => { const m = String(p ?? '').match(/([\d.,]+) ?(kg|g)/); return m ? Number(m[1].replace(',', '.')) / (m[2] === 'g' ? 1000 : 1) : 0; };

const columna = (clase, nombre, nivel) => { const i = clase.tabla?.[0].indexOf(nombre) ?? -1; const v = i < 0 ? '' : clase.tabla[nivel]?.[i] ?? ''; return v === '—' ? '' : v; };
const segunNivel = (v, nivel) => (v && typeof v === 'object' ? Object.entries(v).filter(([k]) => Number(k) <= nivel).at(-1)?.[1] : v);
const cuantos = (n, f) => (typeof n === 'string' ? Number(columna(f.clase ?? {}, n, f.nivel)) || 0 : Number(segunNivel(n, f.nivel)) || 0);
/** La clase como lanzadora de conjuros. Algunas subclases le dan magia a una clase que no tiene. */
const lanzadora = (hoja, clase) => { const s = !clase?.magia && clase?.subs?.find((x) => x.id === hoja.elige[`${clase.id}:subclase`]?.[0]); return s?.magia ? { ...clase, magia: s.magia, tabla: s.tabla } : clase; };
/** Espacios propios de la clase a ese nivel: {1: 4, 2: 2…}. */
const espaciosDe = (clase, nivel) => (clase.magia?.pacto
  ? { [columna(clase, 'Nivel de los espacios', nivel)]: Number(columna(clase, 'Espacios de conjuro', nivel)) }
  : Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, Number(columna(clase, `${n}`, nivel))]).filter(([, v]) => v)));
const maximo = (clase, nivel) => Math.max(0, ...Object.keys(espaciosDe(clase, nivel)).map(Number));

/** El objeto del catálogo que corresponde a un nombre del inventario. "Espada larga +1" es una espada larga con bono 1. */
export function objetoDe(cat, nombre) {
  const m = String(nombre).match(/^(.*?) *\+([123])$/);
  const o = cat.porNombre.get(ide(nombre)) ?? (m && cat.porNombre.get(ide(m[1])));
  if (!o) return null;
  const base = o.como && cat.de.objetos.get(o.como);
  return { ...o, ...base, id: o.id, nombre: o.nombre, texto: o.texto, bono: m && !cat.porNombre.get(ide(nombre)) ? Number(m[2]) : o.bono ?? 0 };
}
/** "Flechas (20)" ×1 son 20 flechas; "Mochila" es una mochila. */
export function desarmar(o, cantidad = 1) {
  const n = Number(o.nombre.match(/\((?:bolsa de )?(\d+)\)$/)?.[1] ?? 1);
  return { nombre: n > 1 ? o.nombre.replace(/ \([^)]*\)$/, '') : o.nombre, cantidad: cantidad * n };
}

// ---------------------------------------------------------------- qué tiene y qué falta decidir

/** Recorre raza, clases, trasfondo, dotes y opciones elegidas. Devuelve todo lo que aporta algo y las decisiones abiertas. */
function recorrer(hoja, cat, equipo) {
  const fuentes = [], decisiones = [];
  const total = hoja.clases.reduce((s, x) => s + x.nivel, 0) || 1;
  const decidir = (clave, d, f) => {
    const n = d.nivel > f.nivel ? 0 : cuantos(d.n, f);
    if (n <= 0) return [];
    const x = { ...d, clave, n, origen: f.nombre, fuente: f, elegidos: (hoja.elige[clave] ?? []).slice(0, d.libre ? 99 : n) };
    decisiones.push(x);
    return x.elegidos;
  };
  const visitar = (f) => {
    fuentes.push(f);
    for (const d of f.elige ?? []) {
      const clave = [f.id, d.clave].filter(Boolean).join(':');
      const elegidos = decidir(clave, d, f);
      if (d.como) continue;
      const ops = opcionesFijas(d, f, cat);
      for (const e of elegidos) {
        const o = ops.find((y) => y.id === e);
        if (o) visitar({ ...o, id: `${clave}:${o.id}`, nombre: o.nombre, origen: f.nombre, nivel: f.nivel, clase: f.clase, opcion: true });
      }
    }
  };

  const raza = cat.de.razas.get(hoja.raza);
  if (raza) {
    const deRaza = (r) => { visitar({ ...r, nivel: total, texto: '' }); for (const x of r.rasgos ?? []) visitar({ ...x, origen: r.nombre, nivel: total, rasgo: !/^(Mejora de Característica|Alineamiento|Edad|Tamaño|Velocidad|Idiomas?|Idioma Adicional)$/.test(x.nombre) }); };
    deRaza(raza);
    if (raza.subs?.length) {
      const [s] = decidir('subraza', { titulo: 'Subraza', n: 1, de: raza.subs }, { nombre: raza.nombre, nivel: total });
      const sub = raza.subs.find((x) => x.id === s);
      if (sub) deRaza(sub);
    }
  }

  hoja.clases.forEach(({ id, nivel }, i) => {
    const clase = cat.de.clases.get(id);
    if (!clase) return;
    const f = { nombre: clase.nombre, nivel, clase };
    const propio = i === 0 ? clase : { habilidades: clase.multi?.habilidades ? [clase.multi.habilidades, clase.habilidades[1]] : null, ...clase.multi };
    visitar({ ...f, id, da: { armas: propio.armas, armaduras: propio.armaduras, salvaciones: i === 0 ? clase.salv : [], ...propio.da }, elige: [
      ...(propio.habilidades ? [{ clave: 'habilidades', titulo: `Habilidades de ${clase.nombre.toLowerCase()}`, n: propio.habilidades[0], de: propio.habilidades[1] ?? 'habilidades', como: 'habilidad' }] : []),
      ...(propio.elige ?? []),
    ] });
    if (i === 0 && !hoja.equipoInicial) (clase.opcionesEquipo ?? []).forEach((ops, k) => {
      const opciones = ops.map((t, j) => ({ id: 'abc'[j], nombre: nombreEquipo(t, cat), items: t }));
      const [o] = ops.length > 1 ? decidir(`${id}:equipo:${k + 1}`, { titulo: `Equipo inicial ${k + 1}`, n: 1, de: opciones }, f) : ['a'];
      const items = opciones.find((x) => x.id === o)?.items ?? '';
      items.split(' + ').forEach((t, j) => { if (t[0] === '*') decidir(`${id}:equipo:${k + 1}${j ? `:${j}` : ''}:cual`, { titulo: CATEGORIAS[t.split(/ x(?=\d+$)/)[0]][0], n: Number(t.split(' x')[1] ?? 1), de: t.split(' x')[0], repetible: true, como: 'equipo' }, f); });
    });
    const subs = clase.subs ?? [];
    const nivelSub = clase.nivelSub ?? Math.min(...subs.flatMap((s) => s.rasgos.map((r) => r.nivel)), 21);
    let sub;
    if (nivel >= nivelSub) sub = subs.find((s) => s.id === decidir(`${id}:subclase`, { titulo: `Subclase de ${clase.nombre.toLowerCase()}`, n: 1, de: subs }, f)[0]);
    if (sub) visitar({ ...sub, texto: '', clase, nivel, elige: sub.elige });
    for (const r of [...clase.rasgos, ...(sub?.rasgos ?? [])]) {
      if (r.nivel > nivel || r.nombre === 'Mejora de Característica' || /^Lanzamiento de Conjuros$/.test(r.nombre)) continue;
      if (i > 0 && r.da?.caSin && fuentes.some((x) => x.rasgo && x.da?.caSin)) continue; // Defensa sin Armadura no se obtiene dos veces
      visitar({ ...r, desde: r.nivel, origen: r.id.startsWith(`${id}/`) ? clase.nombre : sub.nombre, clase, nivel, rasgo: true });
    }
    for (let n = 1; n <= nivel; n++) {
      if (!/Mejora de Característica/.test(columna(clase, 'Rasgos', n)) && !clase.mejoras?.includes(n)) continue;
      const e = decidir(`${id}:mejora:${n}`, { titulo: `Mejora de nivel ${n}`, n: 2, de: 'mejora', como: 'mejora', repetible: true }, f);
      const dote = cat.de.dotes.get(e[0]);
      if (dote) visitar({ ...dote, id: `dote:${dote.id}`, origen: 'Dote', nivel: total, rasgo: true });
    }
    const maga = lanzadora(hoja, clase), m = maga.magia, tope = m ? maximo(maga, nivel) : 0, g = { ...f, clase: maga };
    if (m) {
      const lista = m.lista ?? id;
      const trucos = Number(columna(maga, 'Trucos conocidos', nivel));
      if (trucos) decidir(`${id}:trucos`, { titulo: `Trucos de ${clase.nombre.toLowerCase()}`, n: trucos, de: `trucos:${lista}`, como: 'conjuro' }, g);
      if (tope && m.libro) decidir(`${id}:libro`, { titulo: 'Libro de conjuros', n: 4 + 2 * nivel, libre: true, de: `conjuros:${lista}`, como: 'libro' }, f);
      if (tope && !m.prepara) {
        const secretos = clase.rasgos.flatMap((r) => (r.elige ?? []).filter((d) => d.cuenta)).reduce((s, d) => s + cuantos(d.n, f), 0);
        decidir(`${id}:conjuros`, { titulo: `Conjuros de ${clase.nombre.toLowerCase()}`, n: Number(columna(maga, 'Conjuros conocidos', nivel)) - secretos, de: `conjuros:${lista}`, como: 'conjuro' }, g);
      }
      if (tope && m.prepara) decisiones.push({ clave: `${id}:preparados`, titulo: `Conjuros preparados de ${clase.nombre.toLowerCase()}`, prepara: m, de: m.libro ? `libro:${lista}` : `conjuros:${lista}`, como: 'conjuro', origen: clase.nombre, fuente: f, elegidos: hoja.elige[`${id}:preparados`] ?? [] });
    }
  });

  const tras = cat.de.trasfondos.get(hoja.trasfondo);
  if (tras) {
    visitar({ ...tras, texto: '', nivel: total });
    for (const r of tras.rasgos ?? []) visitar({ ...r, id: `${tras.id}/${ide(r.nombre)}`, origen: tras.nombre, nivel: total, rasgo: true });
    if (tras.propio && hoja.propio.texto) fuentes.push({ id: 'propio', nombre: hoja.propio.nombre || 'Trasfondo propio', texto: hoja.propio.texto, origen: 'Trasfondo', nivel: total, rasgo: true });
  }
  for (const x of hoja.extras) fuentes.push({ ...x, id: `extra:${ide(x.nombre)}`, origen: 'Dado por el DM', nivel: total, rasgo: true });
  for (const x of equipo) { const o = x.equipado && objetoDe(cat, x.nombre); if (o?.da) fuentes.push({ ...o, origen: 'Objeto', nivel: total }); }
  return { fuentes, decisiones, total, raza };
}

const CATEGORIAS = {
  '*sencilla': ['Arma sencilla', (o) => o.tipo === 'arma' && /sencillas/.test(o.grupo)], '*sencilla-cc': ['Arma sencilla cuerpo a cuerpo', (o) => o.grupo === 'cuerpo a cuerpo sencillas'],
  '*marcial': ['Arma marcial', (o) => o.tipo === 'arma' && /marciales/.test(o.grupo)], '*marcial-cc': ['Arma marcial cuerpo a cuerpo', (o) => o.grupo === 'cuerpo a cuerpo marciales'],
  '*instrumento': ['Instrumento musical', (o) => o.grupo === 'Instrumentos musicales'], '*simbolo': ['Símbolo sagrado', (o) => o.grupo === 'Símbolos sagrados'],
  '*canalizador-arcano': ['Canalizador arcano', (o) => o.grupo === 'Canalizadores arcanos'], '*canalizador-druidico': ['Canalizador druídico', (o) => o.grupo === 'Canalizadores druídicos'],
};
const nombreEquipo = (t, cat) => t.split(' + ').map((i) => { const [n, x] = i.split(/ x(?=\d+$)/); const nombre = CATEGORIAS[n] ? `${CATEGORIAS[n][0]} a elección` : cat.de.objetos.get(n)?.nombre ?? n; return x ? `${nombre} ×${x}` : nombre; }).join(' + ');

const suelto = (x) => (typeof x === 'string' ? { id: ide(x), nombre: x } : x);
function opcionesFijas(d, f, cat) {
  if (Array.isArray(d.de)) return d.de.map(suelto);
  if (d.de === 'opciones') return f.opciones ?? [];
  if (d.de.startsWith('opciones:')) { const [c] = d.de.slice(9).split('/'); return cat.de.clases.get(c)?.rasgos.find((r) => r.id === d.de.slice(9))?.opciones ?? []; }
  return d.de === 'dotes' ? cat.dotes : LISTAS[d.de] ?? [];
}

const GRUPOS = { instrumentos: /^Instrumentos/, artesano: /^Herramientas de artesano/, 'artesano o instrumentos': /^Instrumentos|^Herramientas de artesano/, herramientas: /./ };
const REQ = Object.fromEntries(Object.entries(CAR).map(([k, n]) => [ide(n), k]));

/** Las opciones válidas de una decisión, con el estado ya resuelto en `ctx`. */
function opcionesDe(d, ctx) {
  const { cat, car } = ctx, f = d.fuente;
  const tope = f.clase?.magia ? maximo(f.clase, f.nivel) : 9;
  if (d.como === 'car') return d.de.map((k) => ({ id: k, nombre: CAR[k] }));
  if (d.como === 'habilidad') return HABILIDADES.filter((h) => d.de === 'habilidades' || d.de.includes(h.id));
  if (d.como === 'mejora') return [...CARS.map((k) => ({ id: k, nombre: `${CAR[k]} +1` })), ...cat.dotes.filter((x) => cumple(x, ctx))];
  if (d.como === 'pericia') return [...HABILIDADES.filter((h) => ctx.habilidades.has(h.id)), ...(f.clase?.id === 'picaro' ? [{ id: 'herramientas-de-ladron', nombre: 'Herramientas de ladrón' }] : [])];
  if (d.como === 'idioma') return [...IDIOMAS.map(suelto), ...(d.de.includes('herramientas') ? cat.objetos.filter((o) => o.tipo === 'herramienta') : [])];
  if (d.como === 'herramienta') return Array.isArray(d.de) ? d.de.map((i) => cat.de.objetos.get(i)).filter(Boolean) : cat.objetos.filter((o) => o.tipo === 'herramienta' && GRUPOS[d.de].test(o.grupo));
  if (d.como === 'equipo') return cat.objetos.filter(CATEGORIAS[d.de][1]);
  if (d.como === 'conjuro' || d.como === 'libro') {
    const [que, lista, n] = d.de.split(':');
    if (que === 'libro') return ctx.libro.filter((x) => (n ? x.nivel === Number(n) : x.nivel <= tope));
    if (que === 'rituales') return cat.conjuros.filter((x) => x.ritual && x.nivel === 1);
    const suma = f.clase && ctx.amplia[f.clase.id];
    return cat.conjuros.filter((x) => (que === 'trucos' ? x.nivel === 0 : n ? x.nivel === Number(n) : x.nivel <= tope && (x.nivel > 0 || lista === '*'))
      && (lista === '*' || x.clases.includes(lista) || suma?.has(x.id)));
  }
  return opcionesFijas(d, f, cat).filter((o) => cumple(o, { ...ctx, clase: f }) && (!d.de.startsWith?.('opciones:') || !ctx.fuentes.some((x) => x.opcion && x.id.endsWith(`:${o.id}`) && !x.id.startsWith(`${d.clave}:`))));
}

/** Requisitos escritos en el texto: "Fuerza 13", "nivel 5", "Pacto del Filo", "truco descarga sobrenatural". */
function cumple(o, { car, clase, fuentes, conjuros }) {
  const r = o.texto?.match(/^Requisitos?: (.*)/)?.[1];
  if (!r) return true;
  const t = ide(r);
  for (const [n, k] of Object.entries(REQ)) { const m = t.match(new RegExp(`${n}-(\\d+)`)); if (m && car[k] < Number(m[1])) return false; }
  const nivel = t.match(/nivel-(\d+)/);
  if (nivel && clase && clase.nivel < Number(nivel[1])) return false;
  const pacto = t.match(/pacto-de(?:l|-la)-(cadena|filo|grimorio)/);
  if (pacto && !fuentes.some((x) => x.id.endsWith(`:${pacto[0]}`))) return false;
  const truco = t.match(/truco-(.*)$/);
  return !truco || conjuros.has(truco[1]);
}

// ---------------------------------------------------------------- cálculo

export function calcular(c, cat) {
  const hoja = c.hoja, equipo = c.personaje.equipo;
  const { fuentes, decisiones, total, raza } = recorrer(hoja, cat, equipo);
  const das = fuentes.map((f) => [f.da, f]).filter(([d]) => d);
  const comp = 2 + Math.floor((total - 1) / 4);

  // Características
  const tope = Object.fromEntries(CARS.map((k) => [k, 20]));
  const car = Object.fromEntries(CARS.map((k) => [k, hoja.base[k] ?? 10]));
  for (const d of decisiones) if (d.como === 'car') for (const k of d.elegidos) if (d.de.includes(k)) car[k] += 1;
  for (const [d, f] of das) if (!d.tope && f.origen !== 'Objeto') for (const [k, n] of Object.entries(d.car ?? {})) car[k] += n;
  for (const d of decisiones) if (d.como === 'mejora') for (const k of d.elegidos) if (car[k] < 20) car[k] += 1;
  for (const [d, f] of das) if (d.tope || f.origen === 'Objeto') for (const [k, n] of Object.entries(d.car ?? {})) { tope[k] = d.tope ?? 20; car[k] = Math.max(car[k], Math.min(tope[k], car[k] + n)); }
  for (const [d] of das) for (const [k, n] of Object.entries(d.fija ?? {})) car[k] = Math.max(car[k], n);
  const m = Object.fromEntries(CARS.map((k) => [k, mod(car[k])]));

  // Primero lo que viene dado y después lo elegido, para no gastar una elección en algo que ya se tiene.
  const juntar = (campo) => new Set(das.flatMap(([d]) => d[campo] ?? []));
  const ctx = { cat, car, fuentes, habilidades: juntar('habilidades'), libro: [], conjuros: new Set(), amplia: {} };
  const idiomas = juntar('idiomas'), herramientas = juntar('herramientas'), pericia = juntar('pericia');
  for (const [d, f] of das) if (d.amplia) ctx.amplia[f.clase.id] = new Set(Object.values(d.amplia).flat());
  const conjuros = new Map(); // id → { ...conjuro, origen, uso, siempre }
  for (const [d, f] of das) for (const [n, l] of Object.entries(d.conjuros ?? {})) if (Number(n) <= f.nivel) for (const id of l) {
    const x = cat.de.conjuros.get(id);
    if (x) { conjuros.set(id, { ...x, origen: f.nombre, siempre: true, uso: d.conUso && x.nivel > 0, solo: d.conUso && x.nivel > 0, comoRitual: x.ritual && f.clase?.magia?.ritual }); ctx.conjuros.add(id); }
  }
  const tiene = (d, o) => (d.como === 'habilidad' ? ctx.habilidades.has(o.id) : d.como === 'pericia' ? pericia.has(o.id) : d.como === 'herramienta' ? herramientas.has(o.id)
    : d.como === 'idioma' ? idiomas.has(o.nombre) || herramientas.has(o.id) : d.como === 'conjuro' && !d.de.startsWith('libro:') ? conjuros.has(o.id) && !conjuros.get(o.id).uso : false);
  const orden = { car: 0, habilidad: 0, libro: 1, conjuro: 2, pericia: 3 };
  // Las invocaciones miran los trucos conocidos: las decisiones con requisitos van al final.
  const enOrden = [...decisiones].sort((a, b) => (orden[a.como] ?? (a.como ? 1 : 4)) - (orden[b.como] ?? (b.como ? 1 : 4)));
  for (const d of enOrden) {
    if (d.prepara) d.n = Math.max(1, m[d.prepara.car] + (d.prepara.medio ? Math.floor(d.fuente.nivel / 2) : d.fuente.nivel));
    d.opciones = opcionesDe(d, ctx).map((o) => (tiene(d, o) ? { ...o, ya: true } : o));
    const vistos = new Set();
    d.elegidos = d.elegidos.map((id) => d.opciones.find((o) => o.id === id)).filter((o) => o && !o.ya && (d.repetible || (!vistos.has(o.id) && vistos.add(o.id)))).slice(0, d.libre ? 99 : d.n);
    for (const o of d.elegidos) {
      if (d.como === 'habilidad') ctx.habilidades.add(o.id);
      if (d.como === 'pericia') pericia.add(o.id);
      if (d.como === 'herramienta' || (d.como === 'idioma' && o.tipo)) herramientas.add(o.id);
      else if (d.como === 'idioma') idiomas.add(o.nombre);
      if (d.como === 'libro') ctx.libro.push(o);
      if (d.como === 'conjuro') { conjuros.set(o.id, { ...o, origen: d.origen, uso: d.conUso || conjuros.get(o.id)?.uso, solo: d.conUso, soloRitual: d.soloRitual, comoRitual: o.ritual && (d.soloRitual || d.fuente.clase?.magia?.ritual) }); ctx.conjuros.add(o.id); }
    }
    const dote = d.como === 'mejora' && d.elegidos.some((o) => !CAR[o.id]);
    if (dote) d.elegidos = [d.elegidos.find((o) => !CAR[o.id])];
    d.faltan = dote ? 0 : Math.max(0, Math.min(d.n, d.repetible ? d.n : d.opciones.filter((o) => !o.ya).length) - d.elegidos.length);
  }

  // El mago lanza como ritual lo que tiene en el libro aunque no lo haya preparado.
  for (const x of ctx.libro) if (x.ritual && !conjuros.has(x.id)) conjuros.set(x.id, { ...x, origen: 'Libro de conjuros', soloRitual: true, comoRitual: true });

  // Pruebas y salvaciones
  const media = juntar2(das, 'media');
  const extraHab = (k) => (media.has('todas') ? Math.floor(comp / 2) : media.has('fisicas') && ['fue', 'des', 'con'].includes(k) ? Math.ceil(comp / 2) : 0);
  const habilidades = HABILIDADES.map((h) => ({ ...h, competente: ctx.habilidades.has(h.id), pericia: pericia.has(h.id), bono: m[h.car] + (pericia.has(h.id) ? 2 * comp : ctx.habilidades.has(h.id) ? comp : extraHab(h.car)) }));
  const salvs = juntar('salvaciones');
  const sumaSalv = das.reduce((s, [d]) => s + (d.salv ?? 0) + (d.salvTodas ? Math.max(1, m[d.salvTodas]) : 0), 0);
  const salvaciones = CARS.map((k) => ({ id: k, nombre: CAR[k], competente: salvs.has(k), bono: m[k] + (salvs.has(k) ? comp : 0) + sumaSalv }));

  // Armadura y velocidad
  const puesto = equipo.filter((x) => x.equipado).map((x) => objetoDe(cat, x.nombre)).filter(Boolean);
  const armadura = puesto.find((o) => o.tipo === 'armadura'), escudo = puesto.find((o) => o.tipo === 'escudo');
  const suma = (campo) => das.reduce((s, [d]) => s + (Number(d[campo]) || 0), 0);
  const conEscudo = escudo ? 2 + escudo.bono : 0;
  const formulas = armadura ? [armadura.ca + armadura.bono + Math.min(m.des, armadura.des ?? 0) + suma('caArmado') + conEscudo]
    : [10 + m.des + conEscudo + (escudo ? 0 : suma('caSinNada')), ...das.filter(([d]) => d.caSin && (!escudo || d.caSin.escudo)).map(([{ caSin: s }]) => (s.base ?? 10) + s.mods.reduce((t, k) => t + m[k], 0) + conEscudo)];
  const ca = Math.max(...formulas) + suma('ca');
  const pesada = armadura?.grupo === 'Armaduras pesadas';
  let velocidad = raza?.velocidad ?? 30;
  for (const [d] of das) if (d.velocidad && !(d.sinPesada && pesada)) velocidad += d.velocidad;
  if (!armadura && !escudo) for (const f of fuentes) if (f.velocidadSin) velocidad += Math.round(kiloMetro(columna(f.clase, f.velocidadSin, f.nivel)) / 0.3);
  if (armadura?.fue > car.fue && !raza?.firme) velocidad -= 10;

  // Vida: el máximo del dado en el primer nivel; después el promedio o lo que se haya tirado.
  let vida = 0; const dados = {};
  hoja.clases.forEach(({ id, nivel }, i) => {
    const dg = cat.de.clases.get(id)?.dg;
    if (!dg) return;
    dados[`d${dg}`] = (dados[`d${dg}`] ?? 0) + nivel;
    for (let n = 1; n <= nivel; n++) vida += Math.max(1, (i === 0 && n === 1 ? dg : hoja.pg[`${id}:${n}`] ?? dg / 2 + 1) + m.con);
  });
  vida += das.reduce((s, [d, f]) => s + (d.vida ?? 0) + (d.vidaNivel ?? 0) * f.nivel, 0);

  // Conjuros
  const magos = hoja.clases.map(({ id, nivel }) => ({ clase: lanzadora(hoja, cat.de.clases.get(id)), nivel })).filter(({ clase, nivel }) => clase?.magia && (maximo(clase, nivel) || columna(clase, 'Trucos conocidos', nivel)));
  const magia = magos.map(({ clase }) => ({ clase: clase.nombre, car: clase.magia.car, cd: 8 + comp + m[clase.magia.car], ataque: comp + m[clase.magia.car] }));
  for (const f of fuentes) if (f.conCar) magia.push({ clase: f.nombre, car: f.conCar, cd: 8 + comp + m[f.conCar], ataque: comp + m[f.conCar] });
  const comunes = magos.filter((x) => !x.clase.magia.pacto);
  const espacios = {};
  const poner = (e, pacto) => { for (const [n, max] of Object.entries(e)) { espacios[n] = { max: (espacios[n]?.max ?? 0) + max }; if (pacto) espacios[n].pacto = max; } };
  if (comunes.length === 1) poner(espaciosDe(comunes[0].clase, comunes[0].nivel));
  else if (comunes.length) poner(espaciosDe(cat.de.clases.get('mago'), Math.max(1, comunes.reduce((s, { clase, nivel }) => s + Math.floor(nivel / (clase.magia.tercio ? 3 : clase.magia.medio ? 2 : 1)), 0))));
  for (const x of magos) if (x.clase.magia.pacto) poner(espaciosDe(x.clase, x.nivel), true);

  // Usos por descanso
  const recursos = fuentes.filter((f) => f.usos).map((f) => {
    const n = f.usos.n, v = CARS.includes(n) ? Math.max(1, m[n]) : n === 'comp' ? comp : n === 'car+1' ? Math.max(1, m.car + 1) : n === 'nivel*5' ? f.nivel * 5
      : typeof n === 'string' ? (columna(f.clase, n, f.nivel) === 'Ilimitadas' ? 99 : cuantos(n, f)) : cuantos(n, f);
    return { nombre: f.usos.nombre ?? f.nombre, max: v, por: segunNivel(f.usos.por, f.nivel) };
  }).filter((r) => r.max > 0);
  for (const x of conjuros.values()) if (x.uso) recursos.push({ nombre: x.nombre, max: 1, por: 'largo' });

  // Ataques con las armas que lleva encima
  const armas = juntar('armas'), armaduras = juntar('armaduras');
  const marcial = fuentes.filter((f) => f.marcial).map((f) => columna(f.clase, f.marcial, f.nivel))[0];
  const libre = marcial && !armadura && !escudo;
  const ataques = [];
  for (const nombre of new Set(equipo.map((x) => x.nombre))) {
    const o = objetoDe(cat, nombre);
    if (o?.tipo !== 'arma' || !o.danio) continue;
    const distancia = /distancia/.test(o.grupo), p = o.props ?? '';
    const deMonje = libre && (o.id === 'espada-corta' || (o.grupo === 'cuerpo a cuerpo sencillas' && !/dos manos|pesad/i.test(p)));
    const k = distancia ? 'des' : (/sutil/i.test(p) || deMonje) && m.des > m.fue ? 'des' : 'fue';
    const sabe = armas.has(o.id) || (/sencillas/.test(o.grupo) ? armas.has('sencillas') : armas.has('marciales'));
    const bono = m[k] + (sabe ? comp : 0) + o.bono + (distancia ? suma('ataqueDistancia') : 0);
    const [dado, ...tipo] = o.danio.split(' ');
    const dos = m[k] + o.bono, mas = dos + (!distancia && !/dos manos/i.test(p) ? suma('danioUnaMano') : 0);
    const d = deMonje && Number(dado.split('d')[1]) < Number(marcial.split('d')[1]) ? marcial : dado;
    const con = (x, n) => `${x}${n ? conSigno(n) : ''}`;
    const v = p.match(/versátil \((.+?)\)/i)?.[1];
    ataques.push({ nombre, bono, danio: `${con(d, mas)}${v ? ` (${con(v, dos)} a dos manos)` : ''} ${tipo.join(' ')}`, nota: [p, !sabe && 'sin competencia', raza?.chico && /pesad/i.test(p) && 'demasiado pesada: ataca con desventaja'].filter(Boolean).join('. ') });
  }
  const puno = libre ? Math.max(m.fue, m.des) : m.fue;
  ataques.push({ nombre: 'Golpe desarmado', bono: puno + comp, danio: `${libre ? `${marcial}${puno ? conSigno(puno) : ''}` : Math.max(1, 1 + puno)} contundente` });

  for (const x of hoja.extras) if (x.danio) ataques.push({ nombre: x.nombre, bono: x.bono ?? 0, danio: x.danio });

  const nota = (f) => [typeof f.nota === 'string' ? columna(f.clase, f.nota, f.nivel) : segunNivel(f.nota, f.nivel), f.cd && `CD ${8 + comp + m[f.cd]}`].filter(Boolean).join(', ');
  const rasgos = fuentes.filter((f) => f.rasgo || f.opcion).map((f) => ({ id: f.id, nombre: f.opcion ? `${f.origen}: ${f.nombre}` : f.nombre, origen: f.origen, nota: nota(f), texto: f.texto ?? '' }));
  const nombreHerr = (id) => cat.de.objetos.get(id)?.nombre ?? id;
  const peso = equipo.reduce((s, x) => { const o = objetoDe(cat, x.nombre); return s + (o ? (kilos(o.peso) / desarmar(o).cantidad) * x.cantidad : 0); }, 0);

  // Avisos: lo que no cumple reglas aunque se pueda calcular
  const avisos = [];
  if (armadura && !raza) avisos.push('Falta elegir la raza.');
  if (armadura && !armaduras.has({ 'Armaduras ligeras': 'ligeras', 'Armaduras medias': 'medias', 'Armaduras pesadas': 'pesadas' }[armadura.grupo]) && armadura.id !== 'malla-elfica') avisos.push(`No es competente con ${armadura.nombre.toLowerCase()}: desventaja en Fuerza y Destreza, y no puede lanzar conjuros.`);
  if (armadura?.sigilo) avisos.push('La armadura da desventaja en Sigilo.');
  if (puesto.filter((o) => o.sintoniza).length > 3) avisos.push('Solo se puede estar sintonizado con tres objetos mágicos a la vez.');
  if (escudo && !armaduras.has('escudos')) avisos.push('No es competente con escudos.');
  if (hoja.clases.length > 1) for (const { id } of hoja.clases) { const x = cat.de.clases.get(id); if (x?.multi && !x.multi.req.every((g) => g.some((k) => car[k] >= 13))) avisos.push(`Multiclase: ${x.nombre} pide ${x.multi.req.map((g) => g.map((k) => `${CAR[k]} 13`).join(' o ')).join(' y ')}.`); }

  return {
    nivel: total, comp, car, mod: m, habilidades, salvaciones, iniciativa: m.des + extraHab('des') + suma('iniciativa'), pasiva: 10 + habilidades.find((h) => h.id === 'percepcion').bono,
    ca, velocidad: Math.max(0, velocidad), vida, dados, magia, espacios, recursos, conjuros: [...conjuros.values()].sort((a, b) => a.nivel - b.nivel || (a.id < b.id ? -1 : 1)), libro: ctx.libro,
    ataques, rasgos, idiomas: [...idiomas], herramientas: [...herramientas].map(nombreHerr), resistencias: [...juntar('resistencias')], sentidos: [...juntar('sentidos')],
    armas: [...armas].map((x) => (x === 'sencillas' || x === 'marciales' ? x : nombreHerr(x))), armaduras: [...armaduras], peso, carga: car.fue * 7.5, avisos, decisiones, faltan: queFalta(hoja, decisiones, cat),
    nombreClase: hoja.clases.map(({ id, nivel }) => `${cat.de.clases.get(id)?.nombre ?? id}${hoja.clases.length > 1 ? ` ${nivel}` : ''}`).join(' / '),
    nombreSub: decisiones.filter((d) => /:subclase$/.test(d.clave)).flatMap((d) => d.elegidos.map((o) => o.nombre)).join(' / '),
    nombreRaza: decisiones.find((d) => d.clave === 'subraza')?.elegidos[0]?.nombre ?? raza?.nombre ?? '',
    nombreTrasfondo: hoja.trasfondo === 'personalizado' ? hoja.propio.nombre || 'Personalizado' : cat.de.trasfondos.get(hoja.trasfondo)?.nombre ?? '',
  };
}
const juntar2 = (das, campo) => new Set(das.map(([d]) => d[campo]).filter(Boolean));
const kiloMetro = (t) => Number(String(t).match(/[\d,]+/)?.[0].replace(',', '.') ?? 0);

function queFalta(hoja, decisiones, cat) {
  const f = [];
  if (!cat.de.razas.has(hoja.raza)) f.push({ paso: 'raza', texto: 'Raza' });
  if (!hoja.clases.length) f.push({ paso: 'clase', texto: 'Clase' });
  if (CARS.some((k) => !hoja.base[k])) f.push({ paso: 'caracteristicas', texto: 'Características' });
  if (!cat.de.trasfondos.has(hoja.trasfondo)) f.push({ paso: 'trasfondo', texto: 'Trasfondo' });
  for (const d of decisiones) if (d.faltan) f.push({ paso: pasoDe(d, hoja), clave: d.clave, texto: `${d.titulo} (${d.faltan})` });
  return f;
}
/** En qué parte del creador se decide cada cosa. */
export function pasoDe(d, hoja) {
  if (/:equipo:/.test(d.clave)) return 'equipo';
  if (d.como === 'conjuro' || d.como === 'libro') return 'conjuros';
  if (d.clave === 'subraza') return 'raza';
  if (hoja.clases.some((x) => d.fuente.clase?.id === x.id)) return 'clase';
  return d.clave.startsWith(`${hoja.trasfondo}:`) ? 'trasfondo' : 'raza';
}

/** Pasa el cálculo a c.personaje sin perder lo gastado durante la partida. */
export function aplicar(c, cat) {
  const p = c.personaje, f = calcular(c, cat);
  const antes = p.vida.max;
  p.vida = { max: f.vida, actual: antes ? Math.min(f.vida, Math.max(0, p.vida.actual + Math.max(0, f.vida - antes))) : f.vida };
  const conservar = (nuevos, viejos, clave) => nuevos.map((x) => ({ ...x, usados: Math.min(x.max, viejos?.find((y) => y[clave] === x[clave])?.usados ?? 0) }));
  p.espacios = Object.fromEntries(Object.entries(f.espacios).map(([n, e]) => [n, { ...e, usados: Math.min(e.max, p.espacios[n]?.usados ?? 0) }]));
  p.recursos = conservar(f.recursos, p.recursos, 'nombre');
  p.dados = conservar(Object.entries(f.dados).map(([dado, max]) => ({ dado, max })), p.dados, 'dado');
  const lista = (t, l) => (l.length ? `${t}: ${l.join(', ')}` : '');
  Object.assign(p, {
    especie: f.nombreRaza, clase: f.nombreClase, subclase: f.nombreSub, nivel: f.nivel, trasfondo: f.nombreTrasfondo,
    caracteristicas: f.car, ca: f.ca, velocidad: f.velocidad,
    competencias: [
      lista('Habilidades', f.habilidades.map((h) => `${h.nombre} ${conSigno(h.bono)}`)), lista('Salvaciones', f.salvaciones.map((s) => `${s.nombre} ${conSigno(s.bono)}`)),
      `Iniciativa ${conSigno(f.iniciativa)}, Percepción pasiva ${f.pasiva}`,
      lista('Armas', f.armas), lista('Armaduras', f.armaduras), lista('Herramientas', f.herramientas), lista('Idiomas', f.idiomas), lista('Resistencias', f.resistencias), lista('Sentidos', f.sentidos),
      ...f.magia.map((x) => `Conjuros de ${x.clase.toLowerCase()}: CD ${x.cd}, ataque ${conSigno(x.ataque)}`),
    ].filter(Boolean),
    ataques: f.ataques.map(({ nombre, bono, danio }) => ({ nombre, bono, danio })),
    rasgos: f.rasgos.map((r) => `${r.nombre}${r.nota ? ` (${r.nota})` : ''}`),
    hechizos: f.conjuros.map((x) => ({ nombre: x.nombre, nivel: x.nivel, ...Object.fromEntries(Object.entries({ uso: x.uso, solo: x.solo, ritual: x.comoRitual, soloRitual: x.soloRitual, conc: /^Concentración/.test(x.duracion) }).filter(([, v]) => v).map(([k]) => [k, true])) })),
  });
  return f;
}

// ---------------------------------------------------------------- cambios

const elegirDe = (lista, texto, que) => {
  const q = ide(texto);
  const x = lista.find((o) => o.id === q || ide(o.nombre) === q) ?? lista.find((o) => ide(o.nombre).startsWith(q) && q.length > 3);
  if (!x) {
    const palabras = q.split('-').filter((w) => w.length > 3), cerca = lista.filter((o) => palabras.some((w) => ide(o.nombre).includes(w)));
    const hay = lista.length <= 40 ? lista : cerca.slice(0, 15);
    throw new Error(`No existe ${que} "${texto}".${hay.length ? ` ${hay === lista ? 'Hay' : 'Parecidos'}: ${hay.map((o) => o.nombre).join(', ')}.` : ''}`);
  }
  return x;
};
const entero = (v, min, max) => { const n = Math.round(Number(v)); if (!Number.isFinite(n)) throw new Error(`"${v}" no es un número.`); return Math.min(max, Math.max(min, n)); };

/**
 * Aplica cambios pedidos por la persona o por la IA. Lo válido se guarda y lo demás vuelve explicado en `errores`.
 * Los nombres se pueden escribir como en el libro o con su id.
 */
export function editarHoja(c, cat, d) {
  c.hoja ??= hojaNueva();
  const { hoja, personaje: p } = c, errores = [];
  const probar = (f) => { try { f(); } catch (e) { errores.push(e.message); } };
  const permitido = (nombre) => { const x = estaProhibido(c, nombre); if (x) throw new Error(`"${nombre}" no se puede usar: "${x}" está prohibido en esta campaña.`); };
  const texto = (v, n) => String(v ?? '').trim().slice(0, n);

  if (d.nombre !== undefined) p.nombre = texto(d.nombre, 60);
  if (Array.isArray(d.apodos)) p.apodos = d.apodos.slice(0, 20).map((x) => texto(x, 40)).filter(Boolean);
  for (const k of ['personalidad', 'historia', 'genero', 'voz', 'habla']) if (d[k] !== undefined) p[k] = LIMPIAR[k](String(d[k] ?? '').trim());
  if (d.alineamiento !== undefined) p.alineamiento = ALINEAMIENTOS.find((x) => ide(x) === ide(d.alineamiento)) ?? texto(d.alineamiento, 40);
  if (d.raza) probar(() => {
    // Puede venir la subraza sola: "alto elfo"
    const sub = cat.razas.find((r) => r.subs?.some((s) => ide(s.nombre) === ide(d.raza)));
    const r = sub ?? elegirDe(cat.razas, d.raza, 'la raza');
    permitido(r.nombre);
    hoja.raza = r.id;
    if (sub) { permitido(d.raza); hoja.elige.subraza = [ide(d.raza)]; }
  });
  if (d.clases) probar(() => {
    const l = d.clases.filter((x) => x.nivel !== 0).map((x) => { const k = elegirDe(cat.clases, x.clase ?? x.id, 'la clase'); permitido(k.nombre); return { id: k.id, nivel: entero(x.nivel ?? 1, 1, 20) }; });
    if (new Set(l.map((x) => x.id)).size !== l.length) throw new Error('Cada clase va una sola vez, con su nivel.');
    if (l.reduce((s, x) => s + x.nivel, 0) > 20) throw new Error('El nivel total no puede pasar de 20.');
    hoja.clases = l;
  });
  if (d.trasfondo) probar(() => { const t = elegirDe(cat.trasfondos, d.trasfondo, 'el trasfondo'); permitido(t.nombre); hoja.trasfondo = t.id; });
  if (d.trasfondo_propio) { hoja.propio = { nombre: texto(d.trasfondo_propio.nombre, 80), texto: texto(d.trasfondo_propio.texto, 2000) }; permitido(hoja.propio.nombre); }
  if (d.caracteristicas) probar(() => {
    const { metodo = hoja.metodo, ...v } = d.caracteristicas;
    if (!METODOS[metodo]) throw new Error(`Métodos: ${Object.keys(METODOS).join(', ')}.`);
    if (metodo === 'tirada' && !hoja.tirada) throw new Error('Primero hay que tirar los dados de las características.');
    const b = metodo === hoja.metodo ? { ...hoja.base } : {};
    for (const k of CARS) if (v[k] !== undefined) { if (v[k] === null) delete b[k]; else b[k] = entero(v[k], 1, metodo === 'libre' ? 30 : 18); }
    const puestos = Object.values(b);
    if (metodo === 'puntos' && (puestos.some((x) => x < 8 || x > 15) || puntosUsados(b) > 27)) throw new Error(`Por puntos: de 8 a 15 y hasta 27 puntos (van ${puntosUsados(b)}).`);
    if (metodo === 'estandar' || metodo === 'tirada') {
      const quedan = [...(metodo === 'tirada' ? hoja.tirada : ESTANDAR)];
      for (const x of puestos) { const i = quedan.indexOf(x); if (i < 0) throw new Error(`Hay que repartir ${(metodo === 'tirada' ? hoja.tirada : ESTANDAR).join(', ')}, cada valor una vez.`); quedan.splice(i, 1); }
    }
    hoja.metodo = metodo; hoja.base = b;
  });
  for (const [k, v] of Object.entries(d.pg ?? {})) probar(() => {
    const [id, nivel] = k.split(':'), x = hoja.clases.find((y) => y.id === id);
    if (!x || !(Number(nivel) >= 1 && Number(nivel) <= x.nivel)) throw new Error(`No tiene el nivel "${k}".`);
    if (v === null) delete hoja.pg[k]; else hoja.pg[k] = entero(v, 1, cat.de.clases.get(id).dg);
  });
  for (const x of d.extras ?? []) probar(() => {
    const nombre = texto(x.nombre, 80);
    if (!nombre) throw new Error('El extra necesita un nombre.');
    permitido(nombre);
    hoja.extras = hoja.extras.filter((y) => ide(y.nombre) !== ide(nombre));
    if (x.quitar) return;
    const da = Object.fromEntries(['ca', 'vida', 'velocidad', 'iniciativa', 'salv'].filter((k) => Number(x[k])).map((k) => [k, entero(x[k], -200, 200)]));
    const car = Object.fromEntries(CARS.filter((k) => Number(x[k])).map((k) => [k, entero(x[k], -20, 20)]));
    if (Object.keys(car).length) da.car = car;
    hoja.extras.push({ nombre, texto: texto(x.texto, 1000), da, ...(x.danio && { bono: entero(x.bono ?? 0, -20, 40), danio: texto(x.danio, 60) }) });
  });

  // Una elección puede abrir otra (la subclase, su estilo) o permitirla (una habilidad, su pericia): se repite mientras algo avance.
  const elegir = (dec, x) => {
    const ids = [], mal = [];
    for (const v of [x.valores ?? []].flat()) {
      try {
        const o = elegirDe(dec.opciones, v, `en ${dec.titulo}`);
        permitido(o.nombre);
        if (o.ya) throw new Error(`${dec.titulo}: "${o.nombre}" ya lo tiene por otro lado. Elegí otra cosa.`);
        if (!dec.repetible && ids.includes(o.id)) continue;
        if (ids.length >= dec.n && !dec.libre) throw new Error(`${dec.titulo}: son ${dec.n}, sobra "${o.nombre}".`);
        ids.push(o.id);
      } catch (e) { mal.push(e.message); }
    }
    return { ids, mal };
  };
  let quedan = (d.elecciones ?? []).filter((x) => x?.clave);
  for (let ultima = false; quedan.length;) {
    const { decisiones } = calcular(c, cat), siguen = [];
    for (const x of quedan) {
      const dec = decisiones.find((y) => y.clave === x.clave), { ids, mal } = dec ? elegir(dec, x) : { mal: [`No hay nada que decidir en "${x.clave}".`] };
      if (mal.length && !ultima) { siguen.push(x); continue; }
      errores.push(...mal);
      if (dec && (ids.length || !mal.length)) hoja.elige[x.clave] = ids;
    }
    if (ultima) break;
    ultima = siguen.length === quedan.length;
    quedan = siguen;
  }

  if (d.monedas) { p.monedas ??= {}; for (const k of MONEDAS) if (d.monedas[k] !== undefined) p.monedas[k] = entero(d.monedas[k], 0, 1e7); }
  for (const x of d.objetos ?? []) probar(() => moverObjeto(c, cat, x));
  return errores;
}
export const MONEDAS = ['ppt', 'po', 'pe', 'pp', 'pc'];

const VALE = { ppt: 1000, po: 100, pe: 50, pp: 10, pc: 1 };
/** Descuenta "15 po" × n. Usa esa moneda si alcanza; si no, cambia todo lo que lleva. */
function pagar(p, precio, n) {
  const m = String(precio ?? '').match(/(\d[\d. ]*) (ppt|po|pe|pp|pc)/);
  if (!m) throw new Error('Ese objeto no tiene precio: arreglalo con el DM.');
  const costo = Number(m[1].replace(/[. ]/g, '')) * n, bolsa = { ...p.monedas };
  if ((bolsa[m[2]] ?? 0) >= costo) bolsa[m[2]] -= costo;
  else {
    let queda = MONEDAS.reduce((s, k) => s + (bolsa[k] ?? 0) * VALE[k], 0) - costo * VALE[m[2]];
    if (queda < 0) throw new Error(`No alcanza: cuesta ${costo} ${m[2]}.`);
    Object.assign(bolsa, { ppt: 0, pe: 0 });
    for (const k of ['po', 'pp', 'pc']) { bolsa[k] = Math.floor(queda / VALE[k]); queda %= VALE[k]; }
  }
  p.monedas = bolsa;
}

/** Suma o resta un objeto, y lo equipa o lo guarda. Solo se lleva una armadura y un escudo a la vez. */
export function moverObjeto(c, cat, { nombre, cantidad = 0, equipado, comprar }) {
  const eq = c.personaje.equipo, o = objetoDe(cat, nombre), n = entero(cantidad, -9999, 9999);
  if (n > 0) { const x = estaProhibido(c, nombre); if (x) throw new Error(`"${nombre}" está prohibido en esta campaña.`); }
  if (comprar && n > 0) pagar(c.personaje, o?.precio, n);
  const suelto1 = o && cat.porNombre.get(ide(nombre)) ? desarmar(o, n) : { nombre: String(nombre).trim().slice(0, 200), cantidad: n };
  let i = eq.findIndex((x) => ide(x.nombre) === ide(suelto1.nombre) || ide(x.nombre) === ide(nombre));
  if (n > 0) { if (i < 0) { eq.push({ nombre: suelto1.nombre, cantidad: 0 }); i = eq.length - 1; } eq[i].cantidad += suelto1.cantidad; }
  if (i < 0) throw new Error(`No tiene "${nombre}".`);
  if (n < 0) { eq[i].cantidad += n; if (eq[i].cantidad <= 0) { eq.splice(i, 1); return; } }
  if (equipado === undefined) return;
  if (equipado && (o?.tipo === 'armadura' || o?.tipo === 'escudo')) for (const x of eq) if (x !== eq[i] && objetoDe(cat, x.nombre)?.tipo === o.tipo) delete x.equipado;
  if (equipado) eq[i].equipado = true; else delete eq[i].equipado;
}

/** Entrega el equipo inicial elegido y el del trasfondo, y se pone la armadura. */
export function recibirEquipo(c, cat) {
  const { hoja } = c;
  if (hoja.equipoInicial) throw new Error('Ya recibió el equipo inicial.');
  const f = calcular(c, cat), clase = cat.de.clases.get(hoja.clases[0]?.id), tras = cat.de.trasfondos.get(hoja.trasfondo);
  const falta = f.faltan.find((x) => x.paso === 'equipo');
  if (!clase || falta) throw new Error(falta ? `Falta elegir ${falta.texto}.` : 'Primero elegí la clase.');
  const dar = (t, clave) => t.split(' + ').forEach((i, j) => {
    const [n, x] = i.split(/ x(?=\d+$)/);
    const ids = n[0] === '*' ? f.decisiones.find((d) => d.clave === `${clave}${j ? `:${j}` : ''}:cual`)?.elegidos.map((o) => o.nombre) ?? ['Símbolo sagrado'] : Array(1).fill(cat.de.objetos.get(n)?.nombre ?? n);
    for (const nombre of ids) if (!estaProhibido(c, nombre)) moverObjeto(c, cat, { nombre, cantidad: n[0] === '*' ? 1 : Number(x ?? 1) });
  });
  (clase.opcionesEquipo ?? []).forEach((ops, k) => {
    const clave = `${clase.id}:equipo:${k + 1}`;
    dar(ops.length > 1 ? f.decisiones.find((d) => d.clave === clave).elegidos[0].items : ops[0], clave);
  });
  for (const t of tras?.equipo ?? []) dar(t, 'trasfondo');
  c.personaje.monedas = { ...c.personaje.monedas, po: (c.personaje.monedas?.po ?? 0) + (tras?.po ?? 0) };
  hoja.equipoInicial = true;
  const mejor = c.personaje.equipo.map((x) => objetoDe(cat, x.nombre)).filter((o) => o?.tipo === 'armadura').sort((a, b) => b.ca - a.ca)[0];
  if (mejor) moverObjeto(c, cat, { nombre: mejor.nombre, equipado: true });
  if (c.personaje.equipo.some((x) => x.nombre === 'Escudo')) moverObjeto(c, cat, { nombre: 'Escudo', equipado: true });
}

/** 4d6 sin el menor, seis veces. */
export function tirarCaracteristicas(c, azar = () => 1 + Math.floor(Math.random() * 6)) {
  c.hoja ??= hojaNueva();
  c.hoja.tirada = Array.from({ length: 6 }, () => { const d = [azar(), azar(), azar(), azar()]; return d.reduce((a, b) => a + b) - Math.min(...d); }).sort((a, b) => b - a);
  c.hoja.metodo = 'tirada'; c.hoja.base = {};
  return c.hoja.tirada;
}

/** Lo que la IA necesita ver para seguir armando: qué falta, con sus opciones. */
export function pendientes(f, c) {
  return f.faltan.map((x) => {
    const d = x.clave && f.decisiones.find((y) => y.clave === x.clave);
    if (!d) return `- ${x.texto}`;
    const libres = d.opciones.filter((o) => !o.ya && !estaProhibido(c, o.nombre));
    const nivel = (o) => (o.nivel ? ` ${o.nivel}` : '');
    return `- ${d.clave} | ${d.titulo}, elegí ${d.n}${d.repetible ? ' (se puede repetir)' : ''}${d.elegidos.length ? `. Ya: ${d.elegidos.map((o) => o.nombre).join(', ')}` : ''}. Opciones: ${libres.map((o) => o.nombre + (d.como === 'conjuro' || d.como === 'libro' ? nivel(o) : '')).join(', ')}`;
  }).join('\n');
}
