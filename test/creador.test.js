import test from 'node:test';
import assert from 'node:assert/strict';
import { buscar, catalogo, consultar } from '../src/cerebro/catalogo.js';
import { MAGICOS, OPCIONES, RASGOS } from '../src/cerebro/mecanicas.js';
import { aplicar, calcular, editarHoja, hojaNueva, moverObjeto, pendientes, recibirEquipo } from '../src/cerebro/hoja.js';
import { cambiarVida, descansar, lanzarHechizo, usarRecurso } from '../src/cerebro/ficha.js';
import { fichaVacia } from '../src/cerebro/estado.js';
import { Cerebro } from '../src/cerebro/index.js';

const cat = catalogo();
const nuevo = (d) => { const c = { prohibidos: [], reglas: [], personaje: fichaVacia(), hoja: hojaNueva() }; if (d) { assert.deepEqual(editarHoja(c, cat, d), []); aplicar(c, cat); } return c; };
const BASE = { fue: 15, des: 14, con: 13, int: 12, sab: 10, car: 8 };
/** Decide lo pendiente con lo primero que haya, como máximo en 8 vueltas. */
const completar = (c) => {
  for (let i = 0; i < 8; i++) {
    const f = aplicar(c, cat), l = f.faltan.filter((x) => x.clave).map((x) => f.decisiones.find((d) => d.clave === x.clave));
    if (!l.length) return f;
    editarHoja(c, cat, { elecciones: l.map((d) => { const o = d.opciones.filter((x) => !x.ya).map((x) => x.nombre); return { clave: d.clave, valores: d.como === 'mejora' ? ['con', 'con'] : d.repetible ? Array(d.n).fill(o[0]) : o.slice(0, d.n) }; }) });
  }
  return aplicar(c, cat);
};
const elegir = (c, elecciones) => { const e = editarHoja(c, cat, { elecciones: Object.entries(elecciones).map(([clave, valores]) => ({ clave, valores })) }); const f = aplicar(c, cat); assert.deepEqual(e, []); return f; };
const hab = (f, id) => f.habilidades.find((h) => h.id === id).bono;

test('las reglas escritas a mano existen en el documento oficial', () => {
  const conRasgos = [...cat.razas, ...cat.clases].flatMap((x) => [x, ...x.subs]);
  const rasgos = conRasgos.flatMap((x) => x.rasgos), ids = new Set(rasgos.map((r) => r.id)), opciones = new Set(rasgos.flatMap((r) => (r.opciones ?? []).map((o) => o.id)));
  assert.deepEqual(Object.keys(RASGOS).filter((k) => !ids.has(k)), []);
  assert.deepEqual(Object.keys(OPCIONES).filter((k) => !opciones.has(k)), []);
  assert.deepEqual(Object.keys(MAGICOS).filter((k) => !cat.de.objetos.has(k)), []);
  const conjuros = conRasgos.flatMap((x) => [x, ...x.rasgos]).flatMap((x) => [...Object.values(x.da?.conjuros ?? {}), ...Object.values(x.da?.amplia ?? {})].flat());
  assert.deepEqual(conjuros.filter((id) => !cat.de.conjuros.has(id)), []);
  assert.deepEqual([cat.razas.length, cat.clases.length, cat.conjuros.length], [9, 12, 319]);
  for (const x of cat.clases) for (const op of x.opcionesEquipo.flat()) for (const i of op.split(' + ')) assert.ok(i[0] === '*' || cat.de.objetos.has(i.split(' x')[0]), `${x.id}: ${i}`);
});

test('todas las clases se pueden completar en los 20 niveles', () => {
  let i = 0;
  for (const k of cat.clases) for (let nivel = 1; nivel <= 20; nivel++) {
    const c = nuevo({ raza: cat.razas[i++ % 9].nombre, clases: [{ clase: k.nombre, nivel }], trasfondo: i % 2 ? 'Acólito' : 'Personalizado', caracteristicas: { metodo: 'estandar', ...BASE } });
    const f = completar(c);
    assert.deepEqual(f.faltan, [], `${k.nombre} ${nivel}`);
    recibirEquipo(c, cat); aplicar(c, cat);
    assert.ok(c.personaje.vida.max > nivel && c.personaje.ataques.length && c.personaje.rasgos.length);
  }
});

test('clérigo enano de nivel 1: los números del manual', () => {
  const c = nuevo({ raza: 'enano de las colinas', clases: [{ clase: 'Clérigo', nivel: 1 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'estandar', sab: 15, con: 14, fue: 13, car: 12, des: 10, int: 8 } });
  completar(c);
  elegir(c, { 'clerigo:equipo:1': ['Martillo de guerra'], 'clerigo:equipo:2': ['Cota de escamas'] });
  assert.match(editarHoja(c, cat, { elecciones: [{ clave: 'clerigo:preparados', valores: ['Bendición'] }] }).join(), /ya lo tiene/, 'viene con el dominio');
  recibirEquipo(c, cat); const f = aplicar(c, cat);
  const p = c.personaje;
  assert.equal(p.vida.max, 8 + 3 + 1, 'd8 + Con 16 + dureza enana');
  assert.equal(p.ca, 16, 'cota de escamas 14 + Des 0 + escudo 2');
  assert.deepEqual(f.magia[0], { clase: 'Clérigo', car: 'sab', cd: 13, ataque: 5 });
  assert.deepEqual(p.espacios, { 1: { max: 2, usados: 0 } });
  assert.equal(f.ataques.find((a) => a.nombre === 'Martillo de guerra').danio, '1d8+1 (1d10+1 a dos manos) contundente');
  assert.equal(p.velocidad, 25); assert.equal(p.monedas.po, 15);
  assert.ok(p.hechizos.some((h) => h.nombre === 'Curar heridas'));
});

test('mago, monje, bárbaro y multiclase', () => {
  let c = nuevo({ raza: 'alto elfo', clases: [{ clase: 'Mago', nivel: 5 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'puntos', int: 15, des: 15, con: 13, sab: 10, fue: 8, car: 8 } });
  elegir(c, { 'mago:mejora:4': ['int', 'int'], 'mago:subclase': ['Escuela de Evocación'], 'mago:libro': ['Escudo', 'Bola de fuego', 'Armadura de mago', 'Detectar magia', 'Proyectil mágico'] });
  assert.match(editarHoja(c, cat, { elecciones: [{ clave: 'mago:libro', valores: ['Escudo', 'Bola de fuego', 'Armadura de mago', 'Detectar magia', 'Misil mágico'] }] }).join(), /Parecidos:.*Proyectil mágico/);
  let f = elegir(c, { 'mago:preparados': ['Bola de fuego', 'Escudo'] });
  assert.equal(c.personaje.caracteristicas.int, 18); assert.equal(f.magia.find((m) => m.clase === 'Mago').cd, 15);
  assert.equal(f.decisiones.find((d) => d.clave === 'mago:preparados').n, 9); assert.equal(c.personaje.vida.max, 6 + 1 + 4 * 5);
  assert.deepEqual(Object.fromEntries(Object.entries(c.personaje.espacios).map(([k, v]) => [k, v.max])), { 1: 4, 2: 3, 3: 2 });
  assert.match(lanzarHechizo(c, 'Detectar magia', undefined, true), /ritual/, 'lanza rituales del libro sin preparar');
  assert.throws(() => lanzarHechizo(c, 'Detectar magia'), /ritual/);
  assert.match(editarHoja(c, cat, { elecciones: [{ clave: 'mago:libro', valores: ['Deseo', 'Curar heridas'] }] }).join(), /Deseo.*Curar heridas/s, 'ni de nivel alto ni de otra clase');

  c = nuevo({ raza: 'Humano', clases: [{ clase: 'Monje', nivel: 6 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'libre', fue: 9, des: 15, con: 11, int: 9, sab: 15, car: 9 } });
  assert.equal(c.personaje.ca, 16); assert.equal(c.personaje.velocidad, 45); assert.equal(c.personaje.ataques.at(-1).danio, '1d6+3 contundente');

  c = nuevo({ raza: 'Semiorco', clases: [{ clase: 'Bárbaro', nivel: 5 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'estandar', ...BASE } });
  assert.equal(c.personaje.ca, 14); assert.equal(c.personaje.velocidad, 40);
  moverObjeto(c, cat, { nombre: 'Cota de malla', cantidad: 1, equipado: true }); f = aplicar(c, cat);
  assert.equal(f.ca, 16); assert.equal(f.velocidad, 30, 'sin movimiento rápido con armadura pesada'); assert.match(f.avisos.join(), /No es competente/);

  c = nuevo({ raza: 'Humano', clases: [{ clase: 'Paladín', nivel: 6 }, { clase: 'Brujo', nivel: 3 }, { clase: 'Hechicero', nivel: 4 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'estandar', fue: 14, con: 13, car: 15, des: 12, sab: 10, int: 8 } });
  f = aplicar(c, cat);
  assert.deepEqual(Object.fromEntries(Object.entries(f.espacios).map(([k, v]) => [k, v.max])), { 1: 4, 2: 5, 3: 3, 4: 1 }, 'lanzador de nivel 7 más dos espacios de pacto de nivel 2');
  assert.equal(f.comp, 5); assert.equal(f.salvaciones.find((s) => s.id === 'fue').bono, 2 + 3, 'suma el aura de protección'); assert.deepEqual(f.avisos, []);
  assert.deepEqual(f.dados, { d10: 6, d8: 3, d6: 4 });
});

test('pericia, media competencia, estilo de combate y objetos mágicos', () => {
  let c = nuevo({ raza: 'piesligeros', clases: [{ clase: 'Pícaro', nivel: 1 }], trasfondo: 'Personalizado', caracteristicas: { metodo: 'estandar', des: 15, con: 14, sab: 13, int: 12, car: 10, fue: 8 } });
  let f = elegir(c, { 'picaro:habilidades': ['Sigilo', 'Percepción', 'Acrobacias', 'Engaño'], 'picaro/pericia': ['Sigilo', 'Herramientas de ladrón'] });
  assert.equal(hab(f, 'sigilo'), 7); assert.equal(hab(f, 'percepcion'), 3); assert.equal(f.pasiva, 13);
  assert.equal(f.decisiones.find((d) => d.clave === 'personalizado:habilidades').opciones.find((o) => o.id === 'sigilo').ya, true, 'no ofrece dos veces lo mismo');

  c = nuevo({ raza: 'Humano', clases: [{ clase: 'Guerrero', nivel: 1 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'estandar', ...BASE }, objetos: [{ nombre: 'Espada larga +1', cantidad: 1 }, { nombre: 'Cota de malla', cantidad: 1, equipado: true }, { nombre: 'Escudo +1', cantidad: 1, equipado: true }, { nombre: 'Anillo de protección', cantidad: 1, equipado: true }, { nombre: 'Guanteletes de fuerza de ogro', cantidad: 1, equipado: true }] });
  f = elegir(c, { 'guerrero/estilo-de-combate': ['Defensa'] });
  assert.equal(f.ca, 16 + 1 + 3 + 1); assert.equal(f.car.fue, 19);
  assert.equal(f.ataques[0].bono, 4 + 2 + 1); assert.match(f.ataques[0].danio, /^1d8\+5/);
});

test('jugar: pacto, rasgos, dados de golpe, temporales y concentración', () => {
  const c = nuevo({ raza: 'Tiefling', clases: [{ clase: 'Brujo', nivel: 3 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'estandar', car: 15, con: 14, des: 13, sab: 12, int: 10, fue: 8 } });
  completar(c); elegir(c, { 'brujo:conjuros': ['Oscuridad', 'Reprensión infernal', 'Hechizar persona', 'Invisibilidad'] });
  const p = c.personaje;
  assert.match(lanzarHechizo(c, 'Reprensión infernal'), /sin gastar espacio/, 'primero usa la de la raza');
  assert.match(lanzarHechizo(c, 'Hechizar persona'), /nivel 2\. Quedan 1 de 2/, 'el brujo usa sus espacios altos');
  lanzarHechizo(c, 'Invisibilidad'); assert.equal(p.concentracion, 'Invisibilidad');
  assert.match(cambiarVida(c, 0, 5), /Temporales: 5/);
  assert.match(cambiarVida(c, -9), /absorbieron 5.*CD 10/); assert.equal(p.vida.actual, p.vida.max - 4);
  assert.throws(() => lanzarHechizo(c, 'Oscuridad'), /No te quedan/);
  descansar(c, 'corto', 1, () => 3); assert.equal(p.vida.actual, p.vida.max); assert.equal(p.espacios[2].usados, 0); assert.equal(p.dados[0].usados, 1);
  assert.equal(p.recursos.find((r) => r.nombre === 'Reprensión infernal').usados, 1);
  aplicar(c, cat); assert.equal(p.recursos.find((r) => r.nombre === 'Reprensión infernal').usados, 1, 'recalcular no devuelve lo gastado');
  descansar(c, 'largo'); assert.equal(p.recursos.find((r) => r.nombre === 'Reprensión infernal').usados, 0); assert.equal(p.dados[0].usados, 0);
  const m = nuevo({ raza: 'Humano', clases: [{ clase: 'Monje', nivel: 4 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'estandar', ...BASE } });
  assert.match(usarRecurso(m, 'ki', 3), /quedan 1 de 4/); assert.throws(() => usarRecurso(m, 'ki', 2), /quedan 1/);
});

test('consultar: detalle, listas y lo que falta', () => {
  assert.match(consultar(cat, { texto: 'bola de fuego' }), /^Conjuro: Bola de fuego\nNivel 3, evocación.*8d6/si);
  assert.match(consultar(cat, { clase: 'mago', nivel: 9 }), /Deseo \(9\)/); assert.doesNotMatch(consultar(cat, { clase: 'mago', nivel: 9 }), /Curar/);
  assert.match(consultar(cat, { texto: 'apresado' }), /apresado/i); assert.match(consultar(cat, { texto: 'xyzzy' }), /No encontré/);
  assert.equal(buscar(cat, 'furia')[0].x.nombre, 'Furia');
});

const discoFalso = () => { const m = new Map(); return { getAllKeys: async () => [...m.keys()], getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); }, removeItem: async (k) => { m.delete(k); } }; };
/** Una IA de mentira que llama a las herramientas del guion, una por vuelta, y lee lo que le contestan. */
const conGuion = async (guion) => {
  const vistos = [];
  const ia = { modelos: { jugador: ['x'], mesa: ['x'] }, generar: async ({ contents, herramientas, forzar }) => {
    const partes = (typeof contents === 'function' ? contents('x') : contents).at(-1).parts;
    const r = partes[0].functionResponse?.response; vistos.push(r?.result ?? r?.error ?? partes.at(-1).text);
    const paso = guion.shift();
    const args = typeof paso === 'function' ? paso(vistos.at(-1)) : paso;
    if (typeof args === 'string') return { modelo: 'x', contenido: {}, texto: args, llamadas: [] };
    assert.ok(forzar && herramientas.some((h) => h.name === 'armar_personaje'));
    return { modelo: 'x', contenido: { role: 'model', parts: [] }, texto: '', llamadas: [{ name: 'armar_personaje', args }] };
  } };
  const disco = discoFalso(), c = await new Cerebro({ disco, ia, emitir() {} }).cargar();
  await c.pedir('crear', { nombre: 'X' });
  return { c, vistos, disco, get est() { return c.mesa.c; } };
};
/** Contesta todo lo pendiente leyendo el texto, como haría la IA. */
const contestar = (t) => ({ elecciones: [...t.matchAll(/^- (\S+) \| .*?, elegí (\d+).*Opciones: (.*)$/gm)].map(([, clave, n, ops]) => ({ clave, valores: ops.split(', ').slice(0, Number(n)).map((x) => x.replace(/ \d$/, '')) })) });

test('la IA arma el personaje en el creador y después lo sube de nivel', async () => {
  const m = await conGuion([
    { nombre: 'Bruma', personalidad: 'Desconfiada.', historia: 'Creciste en un faro.', genero: 'femenino', voz: 'es-419-podcaster-9', habla: 'ronca', raza: 'Alto elfo', clases: [{ clase: 'Mago', nivel: 3 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'estandar', int: 15, des: 14, con: 13, sab: 12, car: 10, fue: 9 } },
    { caracteristicas: { metodo: 'estandar', int: 15, des: 14, con: 13, sab: 12, car: 10, fue: 8 } }, contestar, contestar, contestar,
  ]);
  await m.c.pedir('ajustes', { prohibidos: ['Descarga de fuego'] });
  assert.equal(await m.c.pedir('pedirFicha', { pedido: 'Creá una maga' }), 'Personaje listo: Bruma, Mago, nivel 3.');
  assert.equal(m.est.personaje.historia, 'Creciste en un faro.'); assert.equal(m.est.personaje.voz, 'es-419-podcaster-9');
  assert.match(m.vistos[1], /Hay que repartir 15, 14/, 'el error vuelve a la IA'); assert.doesNotMatch(m.vistos.join(), /Descarga de fuego.*Opciones/);
  assert.ok(m.est.personaje.equipo.length > 3 && m.est.personaje.hechizos.length > 6 && !m.est.personaje.hechizos.some((h) => h.nombre === 'Descarga de fuego'));

  const guion = [{ clases: [{ clase: 'Mago', nivel: 4 }] }, contestar, contestar];
  m.c.jugador.ia.generar = (await conGuion(guion)).c.jugador.ia.generar;
  assert.match(await m.c.pedir('pedirFicha', { pedido: 'subí a nivel 4' }), /nivel 4/);
  assert.equal(m.est.personaje.nivel, 4);
  const foto = JSON.stringify(m.est.hoja);
  m.c.jugador.ia.generar = async () => { throw new Error('sin cupo'); };
  await assert.rejects(m.c.pedir('pedirFicha', { pedido: 'subí a nivel 5' }), /sin cupo/); assert.equal(JSON.stringify(m.est.hoja), foto, 'si falla no deja nada a medias');
  await assert.rejects(m.c.pedir('ficha', { cambios: { ca: 30 } }), /creador/);
});

test('en la partida: consulta sin llenar la charla, y lo importado empieza limpio', async () => {
  const m = await conGuion([]);
  await m.c.pedir('ajustes', { prohibidos: ['Espada corta'] });
  await m.c.pedir('hoja', { nueva: true, cambios: { nombre: 'Tor', raza: 'Mediano', clases: [{ clase: 'Guerrero', nivel: 1 }], objetos: [{ nombre: 'Espadón', cantidad: 1 }, { nombre: 'Flechas (20)', cantidad: 1 }] } });
  assert.match(m.est.personaje.ataques.map((a) => a.nombre).join(), /Espadón/);
  assert.match(calcular(m.est, cat).ataques[0].nota, /desventaja/, 'un mediano con un arma pesada');
  let n = 0, nombres;
  const pasos = [['consultar', { texto: 'agarrado' }], ['cambiar_objeto', { nombre: 'Flechas', cantidad: -3 }], ['cambiar_objeto', { nombre: 'po', cantidad: 12 }]];
  m.c.jugador.ia.generar = async ({ herramientas }) => { nombres = herramientas.map((h) => h.name); const p = pasos[n++]; return { modelo: 'x', contenido: {}, texto: p ? '' : 'Listo.', llamadas: p ? [{ name: p[0], args: p[1] }] : [] }; };
  await m.c.mesa.hablar(true);
  assert.ok(nombres.includes('armar_personaje') && !nombres.includes('editar_ficha'));
  assert.deepEqual(m.est.registro.map((r) => r.texto), ['Flechas: -3. Quedan 17. CA 11.', 'Condiciones: ninguna. Monedas: 12 po.', 'Listo.']);

  m.c.jugador.ia.generar = async () => ({ modelo: 'x', contenido: {}, texto: '', llamadas: [{ name: 'editar_ficha', args: { nombre: 'Raist', clase: 'Mago' } }] });
  await m.c.pedir('nivel20', { pdf: 'JVBERg==' });
  assert.equal(m.est.hoja, null); assert.deepEqual([m.est.personaje.nombre, m.est.personaje.especie, m.est.personaje.equipo.length], ['Raist', '', 0]);
});

test('la persona edita lo mismo que la IA', async () => {
  const m = await conGuion([]);
  await m.c.pedir('hoja', { nueva: true, cambios: { nombre: 'Tor', raza: 'Enano', clases: [{ clase: 'Guerrero', nivel: 1 }] } });
  await m.c.pedir('hoja', { tirar: true });
  assert.equal(m.est.hoja.tirada.length, 6);
  await assert.rejects(m.c.pedir('hoja', { cambios: { caracteristicas: { metodo: 'puntos', fue: 18 } } }), /27 puntos/);
  await m.c.pedir('hoja', { cambios: { clases: [{ clase: 'Guerrero', nivel: 2 }] } });
  await m.c.pedir('jugar', { recurso: 'Acción Súbita', cantidad: 1 }); await m.c.pedir('jugar', { vida: -4 });
  assert.equal(m.est.personaje.recursos.find((r) => r.nombre === 'Acción Súbita').usados, 1);
  assert.match(await m.c.pedir('tirar', { expresion: '1d20+5', motivo: 'Atletismo' }), /^Atletismo: .* = \d+/);
  await assert.rejects(m.c.pedir('hoja', { equipoInicial: true }), /Falta elegir/);
  await m.c.pedir('hoja', { cambios: { monedas: { po: 20, pp: 5 }, objetos: [{ nombre: 'Espada larga', cantidad: 1, comprar: true }] } });
  assert.deepEqual([m.est.personaje.monedas.po, m.est.personaje.monedas.pp], [5, 5]);
  await m.c.pedir('hoja', { cambios: { objetos: [{ nombre: 'Antorcha', cantidad: 10, comprar: true }] } }); // 10 pc: cambia plata
  assert.deepEqual([m.est.personaje.monedas.po, m.est.personaje.monedas.pp, m.est.personaje.monedas.pc], [5, 4, 0]);
  await assert.rejects(m.c.pedir('hoja', { cambios: { objetos: [{ nombre: 'Armadura de placas', cantidad: 1, comprar: true }] } }), /No alcanza/);
  assert.equal(m.est.personaje.equipo.length, 2);
  assert.match(pendientes(calcular(m.est, cat), m.est), /guerrero:equipo:1/);
});
