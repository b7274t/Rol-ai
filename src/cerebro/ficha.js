import { normalizar } from './comandos.js';
import { fichaVacia } from './estado.js';
import { tirar } from './dados.js';
import { GENEROS, VOCES } from './voces.js';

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

export const LIMPIAR = {
  nombre: (v) => texto(v, 60), especie: (v) => texto(v, 60), clase: (v) => texto(v, 80), subclase: (v) => texto(v, 80),
  trasfondo: (v) => texto(v, 80), alineamiento: (v) => texto(v, 40), personalidad: (v) => texto(v, 3000), historia: (v) => texto(v, 4000),
  genero: (v) => (GENEROS.includes(v) ? v : ''), voz: (v) => VOCES.find((x) => x.id === v)?.id ?? '', habla: (v) => texto(v, 400),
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
  if (campana.hoja) throw new Error('Este personaje se cambia desde el creador.');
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

/** La armadura que vale ahora: la de la ficha más lo que dure de un conjuro. shortcut: solo estos cuatro; lo demás se suma a mano en la ficha. */
export function caActual({ personaje: p }) {
  const en = normalizar(p.concentracion);
  const base = Math.max(p.ca, p.armaduraDeMago ? 13 + Math.floor((p.caracteristicas.des - 10) / 2) : 0, en === 'piel robliza' ? 16 : 0);
  return base + (en === 'escudo de fe' ? 2 : 0) + (Date.now() - (p.escudoDesde ?? 0) < 60000 ? 5 : 0); // Escudo dura hasta su próximo turno, más o menos un minuto de mesa
}

export function lanzarHechizo(campana, nombre, nivelEspacio, ritual) {
  const pj = campana.personaje;
  const h = pj.hechizos.find((x) => normalizar(x.nombre) === normalizar(nombre));
  if (!h) throw new Error(`No tenés el hechizo "${nombre}". Los tuyos: ${pj.hechizos.map((x) => x.nombre).join(', ') || 'ninguno'}.`);
  const p = estaProhibido(campana, h.nombre);
  if (p) throw new Error(`"${h.nombre}" está prohibido en esta campaña.`);
  const listo = (como) => {
    const antes = pj.concentracion;
    const ca = caActual(campana);
    if (h.conc) pj.concentracion = h.nombre;
    if (normalizar(h.nombre) === 'armadura de mago') pj.armaduraDeMago = true;
    if (normalizar(h.nombre) === 'escudo') pj.escudoDesde = Date.now();
    const queda = caActual(campana);
    return `Lanzás ${h.nombre} ${como}${h.conc ? ` Te concentrás en ${h.nombre}${antes && antes !== h.nombre ? ` y se corta ${antes}` : ''}.` : ''}${queda !== ca ? ` CA ${queda}.` : ''}`;
  };
  if (h.nivel === 0) return listo('(truco, no gasta espacio).');
  if (ritual) {
    if (!h.ritual) throw new Error(`No podés lanzar ${h.nombre} como ritual.`);
    return listo('como ritual: tarda 10 minutos más y no gasta espacio.');
  }
  if (h.soloRitual) throw new Error(`${h.nombre} no está preparado: solo podés lanzarlo como ritual.`);
  const gratis = h.uso && pj.recursos.find((r) => r.nombre === h.nombre && r.usados < r.max);
  if (gratis && !nivelEspacio) { gratis.usados += 1; return listo('sin gastar espacio (una vez por descanso largo).'); }
  if (h.uso && h.solo) throw new Error(`Ya usaste ${h.nombre}: vuelve con un descanso largo.`);
  // Sin nivel pedido usa el espacio más bajo que quede: el brujo solo tiene espacios altos.
  const n = Number(nivelEspacio) || [1, 2, 3, 4, 5, 6, 7, 8, 9].find((x) => x >= h.nivel && pj.espacios[x]?.usados < pj.espacios[x]?.max) || h.nivel;
  if (n < h.nivel) throw new Error(`${h.nombre} necesita un espacio de nivel ${h.nivel} o más.`);
  const e = pj.espacios[n];
  if (!e || e.usados >= e.max) throw new Error(`No te quedan espacios de nivel ${n}${nivelEspacio ? '' : ' o más'}.`);
  e.usados += 1;
  return listo(`con un espacio de nivel ${n}. Quedan ${e.max - e.usados} de ${e.max}.`);
}

export function cambiarVida(campana, delta, temporales) {
  const pj = campana.personaje, v = pj.vida, antes = v.actual;
  let d = entero(delta, -999, 999, 0), extra = '';
  if (temporales !== undefined) { pj.temporales = Math.max(pj.temporales ?? 0, entero(temporales, 0, 999, 0)); extra = ` Temporales: ${pj.temporales}.`; }
  const golpe = -d;
  if (d < 0 && pj.temporales) { const t = Math.min(pj.temporales, -d); pj.temporales -= t; d += t; extra = ` Los temporales absorbieron ${t}, quedan ${pj.temporales}.`; }
  v.actual = Math.min(v.max, Math.max(0, v.actual + d));
  if (v.actual > 0) pj.muerte = { exitos: 0, fallos: 0 };
  if (golpe > 0 && pj.concentracion) {
    if (v.actual) extra += ` Salvación de Constitución CD ${Math.max(10, Math.floor(golpe / 2))} para no perder la concentración en ${pj.concentracion}.`;
    else { extra += ` Se corta ${pj.concentracion}.`; pj.concentracion = ''; }
  }
  if (!v.actual && antes) extra += ' Está inconsciente: en cada turno, salvación contra la muerte.';
  return `Vida: ${antes} → ${v.actual} de ${v.max}.${extra}`;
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

/** Gasta (positivo) o recupera (negativo) usos de un rasgo: Furia, Puntos de ki, Canalizar Divinidad… */
export function usarRecurso(campana, nombre, cantidad = 1) {
  const l = campana.personaje.recursos ?? [], q = normalizar(nombre);
  const r = l.find((x) => normalizar(x.nombre) === q) ?? l.find((x) => normalizar(x.nombre).includes(q));
  if (!r) throw new Error(`No tenés "${nombre}". Tus recursos: ${l.map((x) => x.nombre).join(', ') || 'ninguno'}.`);
  const n = entero(cantidad, -999, 999, 1);
  if (r.usados + n > r.max) throw new Error(`De ${r.nombre} quedan ${r.max - r.usados}.`);
  if (r.max < 99) r.usados = Math.max(0, r.usados + n); // 99: sin límite
  return `${r.nombre}: quedan ${r.max >= 99 ? 'ilimitados' : `${r.max - r.usados} de ${r.max}`}.`;
}

/** Condiciones, inspiración, concentración, monedas y salvaciones de muerte. */
export function cambiarEstado(campana, d) {
  const pj = campana.personaje;
  if (d.condiciones) pj.condiciones = [...new Set(lista(d.condiciones, (x) => texto(x, 40).trim()))];
  if (d.inspiracion !== undefined) pj.inspiracion = !!d.inspiracion;
  if (d.concentracion !== undefined) pj.concentracion = texto(d.concentracion, 80);
  if (d.muerte) pj.muerte = { exitos: entero(d.muerte.exitos, 0, 3, 0), fallos: entero(d.muerte.fallos, 0, 3, 0) };
  for (const [k, n] of Object.entries(d.monedas ?? {})) {
    if (!['ppt', 'po', 'pe', 'pp', 'pc'].includes(k)) continue;
    const queda = (pj.monedas?.[k] ?? 0) + entero(n, -1e7, 1e7, 0);
    if (queda < 0) throw new Error(`No alcanza: tenés ${pj.monedas?.[k] ?? 0} ${k}.`);
    pj.monedas = { ...pj.monedas, [k]: queda };
  }
  const m = Object.entries(pj.monedas ?? {}).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ');
  return [`Condiciones: ${pj.condiciones?.join(', ') || 'ninguna'}`, pj.inspiracion && 'Con inspiración', pj.concentracion && `Concentrado en ${pj.concentracion}`, m && `Monedas: ${m}`,
    (pj.muerte?.exitos || pj.muerte?.fallos) ? `Muerte: ${pj.muerte.exitos} éxitos y ${pj.muerte.fallos} fallos` : ''].filter(Boolean).join('. ') + '.';
}

export function descansar(campana, tipo, dadosDeGolpe = 0, azar) {
  const pj = campana.personaje, largo = tipo === 'largo', vale = (r) => largo || r.por === 'corto';
  if (largo) {
    pj.vida.actual = pj.vida.max;
    Object.assign(pj, { temporales: 0, concentracion: '', armaduraDeMago: false, muerte: { exitos: 0, fallos: 0 } });
  }
  for (const r of pj.recursos ?? []) if (vale(r)) r.usados = 0;
  // El brujo recupera sus espacios también en el descanso corto.
  const brujo = !campana.hoja && normalizar(pj.clase).startsWith('brujo');
  for (const e of Object.values(pj.espacios)) e.usados = largo || brujo ? 0 : Math.max(0, e.usados - (e.pacto ?? 0));
  const dados = pj.dados ?? [];
  if (largo) {
    let vuelven = Math.max(1, Math.floor(dados.reduce((s, d) => s + d.max, 0) / 2));
    for (const d of dados) { const n = Math.min(d.usados, vuelven); d.usados -= n; vuelven -= n; }
    return 'Descanso largo: vida, espacios de conjuro y rasgos al máximo. Volvió la mitad de los dados de golpe.';
  }
  const antes = pj.vida.actual, tiradas = [], con = Math.floor((pj.caracteristicas.con - 10) / 2);
  for (let i = entero(dadosDeGolpe, 0, 20, 0); i > 0 && pj.vida.actual < pj.vida.max; i--) {
    const d = dados.find((x) => x.usados < x.max);
    if (!d) break;
    d.usados += 1;
    const t = tirar(`1${d.dado}${con < 0 ? con : `+${con}`}`, 'normal', azar);
    tiradas.push(t.detalle);
    pj.vida.actual = Math.min(pj.vida.max, pj.vida.actual + Math.max(0, t.total));
  }
  return `Descanso corto hecho.${tiradas.length ? ` Dados de golpe: ${tiradas.join('; ')}. Vida: ${antes} → ${pj.vida.actual} de ${pj.vida.max}.` : ''}`;
}
