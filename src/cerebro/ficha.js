import { normalizar } from './comandos.js';
import { fichaVacia } from './estado.js';

const raiz = (t) => normalizar(t).split(' ').map((p) => p.replace(/e?s$/, '').replace(/e$/, '')).join(' ');

/** Devuelve el elemento prohibido que aparece en el texto, o null. */
export function estaProhibido(campana, texto) {
  const t = ` ${raiz(texto)} `;
  return campana.prohibidos.find((p) => raiz(p) && t.includes(` ${raiz(p)} `)) ?? null;
}

const entero = (v, min, max, def) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v)))) : def;
const texto = (v, max = 200) => String(v ?? '').slice(0, max);
const lista = (v, f) => (Array.isArray(v) ? v.slice(0, 200).map(f).filter(Boolean) : []);
const objeto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

const LIMPIAR = {
  nombre: (v) => texto(v, 60), especie: (v) => texto(v, 60), clase: (v) => texto(v, 80), subclase: (v) => texto(v, 80),
  trasfondo: (v) => texto(v, 80), alineamiento: (v) => texto(v, 40), personalidad: (v) => texto(v, 3000),
  nivel: (v, a) => entero(v, 1, 20, a.nivel), ca: (v, a) => entero(v, 1, 40, a.ca), velocidad: (v, a) => entero(v, 0, 200, a.velocidad),
  caracteristicas: (v, a) => Object.fromEntries(Object.entries(a.caracteristicas).map(([k, x]) => [k, entero(objeto(v)[k], 1, 30, x)])),
  vida: (v, a) => {
    const max = entero(objeto(v).max, 0, 999, a.vida.max);
    return { max, actual: entero(objeto(v).actual, 0, max, max) };
  },
  apodos: (v) => lista(v, (x) => texto(x, 40)), competencias: (v) => lista(v, (x) => texto(x)), rasgos: (v) => lista(v, (x) => texto(x, 400)),
  ataques: (v) => lista(v, (x) => x?.nombre && { nombre: texto(x.nombre), bono: entero(x.bono, -10, 30, 0), danio: texto(x.danio, 60) }),
  hechizos: (v) => lista(v, (x) => x?.nombre && { nombre: texto(x.nombre), nivel: entero(x.nivel, 0, 9, 0) }),
  equipo: (v) => lista(v, (x) => x?.nombre && { nombre: texto(x.nombre), cantidad: entero(x.cantidad, 1, 9999, 1) }),
  espacios: (v) => {
    const r = {};
    const pares = Array.isArray(v) ? v.map((x) => [String(x?.nivel), x]) : Object.entries(objeto(v));
    for (const [n, e] of pares) {
      if (!/^[1-9]$/.test(n)) continue;
      const max = entero(e?.max, 0, 20, 0);
      if (max) r[n] = { max, usados: entero(e?.usados, 0, max, 0) };
    }
    return r;
  },
};

/** Aplica cambios validados. Si algo está prohibido en la campaña no cambia nada y lanza un error. */
export function actualizarFicha(campana, cambios) {
  const nueva = { ...fichaVacia(), ...campana.personaje };
  const tocados = [];
  for (const [campo, limpiar] of Object.entries(LIMPIAR)) {
    if (cambios?.[campo] === undefined) continue;
    nueva[campo] = limpiar(cambios[campo], nueva);
    tocados.push(campo);
  }
  const revisar = [
    ...['especie', 'clase', 'subclase', 'trasfondo'].filter((c) => tocados.includes(c)).map((c) => nueva[c]),
    ...['hechizos', 'equipo', 'ataques'].filter((c) => tocados.includes(c)).flatMap((c) => nueva[c].map((x) => x.nombre)),
    ...(tocados.includes('rasgos') ? nueva.rasgos : []),
  ];
  for (const r of revisar) {
    const p = estaProhibido(campana, r);
    if (p) throw new Error(`"${r}" no se puede usar: "${p}" está prohibido en esta campaña. Elegí otra cosa.`);
  }
  campana.personaje = nueva;
  return tocados;
}

export function lanzarHechizo(campana, nombre, nivelEspacio) {
  const pj = campana.personaje;
  const h = pj.hechizos.find((x) => normalizar(x.nombre) === normalizar(nombre));
  if (!h) throw new Error(`No tenés el hechizo "${nombre}". Los tuyos: ${pj.hechizos.map((x) => x.nombre).join(', ') || 'ninguno'}.`);
  const p = estaProhibido(campana, h.nombre);
  if (p) throw new Error(`"${h.nombre}" está prohibido en esta campaña.`);
  if (h.nivel === 0) return `Lanzás ${h.nombre} (truco, no gasta espacio).`;
  const n = Number(nivelEspacio) || h.nivel;
  if (n < h.nivel) throw new Error(`${h.nombre} necesita un espacio de nivel ${h.nivel} o más.`);
  const e = pj.espacios[n];
  if (!e || e.usados >= e.max) throw new Error(`No te quedan espacios de nivel ${n}.`);
  e.usados += 1;
  return `Lanzás ${h.nombre} con un espacio de nivel ${n}. Quedan ${e.max - e.usados} de ${e.max}.`;
}

export function cambiarVida(campana, delta) {
  const v = campana.personaje.vida;
  const antes = v.actual;
  v.actual = Math.min(v.max, Math.max(0, v.actual + entero(delta, -999, 999, 0)));
  return `Vida: ${antes} → ${v.actual} de ${v.max}.`;
}

export function cambiarObjeto(campana, nombre, delta) {
  const eq = campana.personaje.equipo;
  const n = texto(nombre);
  const d = entero(delta, -9999, 9999, 0);
  const i = eq.findIndex((x) => normalizar(x.nombre) === normalizar(n));
  if (d > 0) {
    const p = estaProhibido(campana, n);
    if (p) throw new Error(`"${n}" está prohibido en esta campaña.`);
    if (i >= 0) eq[i].cantidad += d; else eq.push({ nombre: n, cantidad: d });
  } else {
    if (i < 0 || eq[i].cantidad < -d) throw new Error(`No tenés suficiente "${n}".`);
    eq[i].cantidad += d;
    if (!eq[i].cantidad) eq.splice(i, 1);
  }
  return `${n}: ${d > 0 ? '+' : ''}${d}. Quedan ${eq.find((x) => normalizar(x.nombre) === normalizar(n))?.cantidad ?? 0}.`;
}

export function descansar(campana, tipo) {
  const pj = campana.personaje;
  const largo = tipo === 'largo';
  if (largo) pj.vida.actual = pj.vida.max;
  // El brujo recupera sus espacios también en el descanso corto.
  if (largo || normalizar(pj.clase).startsWith('brujo')) for (const e of Object.values(pj.espacios)) e.usados = 0;
  return largo ? 'Descanso largo: vida y espacios de conjuro al máximo.' : 'Descanso corto hecho.';
}
