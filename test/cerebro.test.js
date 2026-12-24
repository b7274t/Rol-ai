import test from 'node:test';
import assert from 'node:assert/strict';
import { detectarComando } from '../src/cerebro/comandos.js';
import { tirar } from '../src/cerebro/dados.js';
import { Almacen } from '../src/cerebro/estado.js';
import { actualizarFicha, lanzarHechizo, cambiarVida, cambiarObjeto, estaProhibido } from '../src/cerebro/ficha.js';
import { urlPdf } from '../src/cerebro/nivel20.js';
import { Gemini } from '../src/cerebro/gemini.js';
import { Cerebro } from '../src/cerebro/index.js';
import { hablado, inventaTirada } from '../src/cerebro/jugador.js';

const discoFalso = () => { const m = new Map(); return { getAllKeys: async () => [...m.keys()], getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); } }; };
const N = ['Kaelen Sombra', 'Kaelen', 'Kae'];
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

test('comandos de voz', () => {
  for (const [frase, esperado] of [
    ['vas vos Kaelen', 'turno'], ['Kaelen, ¿qué hacés?', 'turno'], ['Dale, te toca, Kailen', 'turno'], ['Kae tirá percepción', 'turno'],
    ['vas vos Martín', null], ['Kaelen no te toca todavía', 'mencion'], ['el orco mira a Kaelen', 'mencion'],
    ['Kaelen silencio', 'pausa'], ['Kaelen podés hablar', 'seguir'], ['el orco ataca', null],
    ['Silencio, Kaelen', 'pausa'], ['Kaelen hacé silencio que habla el DM', 'pausa'], ['Kaelen quedate en silencio', 'pausa'], ['Kaelen, en silencio, abre la puerta', 'mencion'], ['Kaelen, entrás y hay un silencio sepulcral', 'mencion'], ['Kaelen escucha el silencio de la cripta', 'mencion'],
  ]) assert.equal(detectarComando(frase, N), esperado, frase);
  assert.equal(detectarComando('vas vos', []), null);
});

test('dados', () => {
  assert.equal(tirar('2d6+3', 'normal', () => 4).total, 11);
  assert.equal(tirar('1d8-1d4-1', 'normal', () => 2).total, -1);
  const s = [5, 17]; assert.equal(tirar('1d20+2', 'ventaja', () => s.shift()).total, 19);
  for (let i = 0; i < 500; i++) { const { total } = tirar('d20'); assert.ok(total >= 1 && total <= 20); }
  assert.throws(() => tirar('process.exit()')); assert.throws(() => tirar('999d6'));
});

test('ficha: prohibidos, espacios, vida y objetos', () => {
  const c = new Almacen(discoFalso()).crear('X');
  c.prohibidos = ['Artífices', 'Bola de fuego'];
  assert.throws(() => actualizarFicha(c, { nombre: 'A', clase: 'Artífice' }), /prohibido/);
  assert.equal(c.personaje.nombre, '');
  assert.equal(estaProhibido(c, 'Mago'), null);
  actualizarFicha(c, { clase: 'Mago', nivel: 99, vida: { actual: 50, max: 20 }, hechizos: [{ nombre: 'Escudo', nivel: 1 }, { nombre: 'Luz', nivel: 0 }], espacios: [{ nivel: 1, max: 1, usados: 0 }] });
  assert.equal(c.personaje.nivel, 20); assert.equal(c.personaje.vida.actual, 20);
  lanzarHechizo(c, 'escudo'); assert.throws(() => lanzarHechizo(c, 'Escudo'), /No te quedan/);
  lanzarHechizo(c, 'Luz'); assert.throws(() => lanzarHechizo(c, 'Deseo'), /No tenés/);
  cambiarVida(c, -500); assert.equal(c.personaje.vida.actual, 0);
  cambiarObjeto(c, 'Flecha', 2); assert.throws(() => cambiarObjeto(c, 'flecha', -3)); cambiarObjeto(c, 'flecha', -2); assert.equal(c.personaje.equipo.length, 0);
});

test('enlaces de Nivel20', () => {
  assert.equal(urlPdf('https://nivel20.com/games/dnd-5/characters/12-ana?x=1'), 'https://nivel20.com/games/dnd-5/characters/12-ana/print.pdf');
  assert.equal(urlPdf('nivel20.com/campaigns/63962-repent/characters/853949-yveltal'), 'https://nivel20.com/campaigns/63962-repent/characters/853949-yveltal/print.pdf');
  assert.equal(urlPdf('Mirá mi pj: https://nivel20.com/games/dnd-5/campaigns/1-a/characters/17-kaezrik/print.pdf'), 'https://nivel20.com/games/dnd-5/campaigns/1-a/characters/17-kaezrik/print.pdf');
  for (const malo of ['http://localhost/games/a/characters/1', 'https://nivel20.com.malo.io/games/a/characters/1', 'hola', 'https://nivel20.com/games/dnd-5']) assert.throws(() => urlPdf(malo));
});

// Gemini simulado a nivel HTTP: usa el mismo formato que la API.
const res = (status, d) => ({ ok: status < 400, status, json: async () => d });
const dice = (parts) => res(200, { candidates: [{ content: { role: 'model', parts } }] });

function geminiFalso(guion) {
  const pedidos = [];
  const traer = async (url, op) => {
    const cuerpo = op.body && JSON.parse(op.body);
    pedidos.push({ url, cuerpo });
    const forzado = guion.antes?.(url);
    if (forzado) return forzado;
    if (cuerpo.generationConfig.responseJsonSchema) return dice([{ text: JSON.stringify(guion.evaluar()) }]);
    if (cuerpo.contents.length === 1 && guion.herramienta && cuerpo.tools) return dice([{ thought: true, text: 'pienso' }, { functionCall: { id: 'f1', ...guion.herramienta }, thoughtSignature: 'firma' }]);
    return dice([{ thought: true, text: 'pienso' }, { text: guion.texto }]);
  };
  return { pedidos, ia: new Gemini('k', { traer }) };
}

async function montar(guion, tiempos = {}) {
  const disco = discoFalso();
  const { ia, pedidos } = geminiFalso(guion);
  const dichos = [], avisos = [];
  const c = await new Cerebro({ disco, ia, tiempos: { espera: 60, esperaDirecta: 20, entreEvaluaciones: 0, silencio: 10, reintento: 15, ...tiempos }, emitir: (e, d) => { if (e === 'decir') dichos.push(d); if (e === 'aviso') avisos.push(d); } }).cargar();
  await c.pedir('crear', { nombre: 'Prueba' });
  await c.pedir('ficha', { cambios: { nombre: 'Kaelen' } });
  await c.pedir('ajustes', { dm: 'Lucas' });
  return { c, disco, pedidos, ia, dichos, avisos, get est() { return c.mesa.c; } };
}

test('partida: turno, iniciativa, pausa, reglas y persistencia', async () => {
  let eva = { ganas: 1, regla: '', prohibe: [] };
  const guion = { evaluar: () => eva, texto: 'Me adelanto con la antorcha.', herramienta: { name: 'tirar_dado', args: { expresion: '1d20+3', motivo: 'Percepción' } } };
  const m = await montar(guion);
  await m.c.pedir('oir', { texto: 'vas vos Kaelen', quien: 'Lucas' }); await dormir(150);
  assert.deepEqual(m.dichos, ['Me adelanto con la antorcha.'], 'responde cuando lo llaman, sin leer su razonamiento');
  assert.ok(m.est.registro.some((r) => /Percepción.*= \d+/.test(r.texto)));
  const vuelta = m.pedidos.find((p) => p.cuerpo.contents.length === 3).cuerpo.contents;
  assert.equal(vuelta[1].parts[1].thoughtSignature, 'firma'); assert.equal(vuelta[2].parts[0].functionResponse.id, 'f1');

  await m.c.pedir('oir', { texto: 'pedimos unas pizzas' }); await dormir(150);
  assert.equal(m.dichos.length, 1, 'no se mete en charlas ajenas');

  eva = { ganas: 9, regla: '', prohibe: [] }; guion.texto = '¡Corran, yo sostengo la soga!';
  await m.c.pedir('oir', { texto: 'el puente empieza a caerse', quien: 'Lucas' }); await dormir(150);
  assert.equal(m.dichos.length, 2, 'toma la iniciativa');

  await m.c.pedir('oir', { texto: 'Kaelen silencio' }); await m.c.pedir('oir', { texto: 'aparece un dragón', quien: 'Lucas' }); await dormir(150);
  assert.equal(m.dichos.length, 2, 'en pausa no habla');

  eva = { ganas: 0, regla: 'No se permiten artífices', prohibe: ['artífice'] };
  await m.c.pedir('oir', { texto: 'nada de artífices', quien: 'Ana' }); await dormir(150);
  assert.deepEqual(m.est.prohibidos, []); assert.equal(m.est.pendientes.length, 1);
  await m.c.pedir('pendiente', { indice: 0, aceptar: false });
  await m.c.pedir('oir', { texto: 'nada de artífices', quien: 'Lucas' }); await dormir(150);
  assert.deepEqual(m.est.prohibidos, ['artífice']);
  await assert.rejects(m.c.pedir('ficha', { cambios: { clase: 'Artífice' } }), /prohibido/);

  await m.c.almacen.cola;
  const releido = (await new Almacen(m.disco).cargar()).obtener(m.est.id);
  assert.deepEqual(releido.prohibidos, ['artífice']); assert.equal(releido.personaje.nombre, 'Kaelen');
});

test('cupo agotado: cambia de modelo y avisa si no queda ninguno', async () => {
  let agotados = ['gemini-3.5-flash-lite'];
  const m = await montar({ evaluar: () => ({ ganas: 0, regla: '', prohibe: [] }), texto: 'Voy.',
    antes: (u) => (agotados.some((x) => u.includes(`${x}:`)) ? res(429, { error: { message: 'quota', details: [{ retryDelay: '30s' }] } }) : null) });
  await m.c.pedir('turno'); await dormir(60);
  assert.deepEqual(m.dichos, ['Voy.']); assert.match(m.pedidos.at(-1).url, /3\.1-flash-lite/, 'en la mesa sigue el otro liviano');
  agotados = ['gemini'].concat(m.ia.modelos.mesa);
  await m.c.pedir('turno'); await dormir(60);
  assert.match(m.avisos.at(-1), /cupo gratuito/);
  const antes = m.pedidos.length; await m.c.pedir('turno'); await dormir(60);
  assert.equal(m.pedidos.length, antes, 'no insiste mientras espera el cupo');
});

test('modelo lento: consulta a otro en paralelo y gana el primero', async () => {
  const pedidos = [];
  const lento = (op) => new Promise((_, mal) => { op.signal.addEventListener('abort', () => mal(new Error('aborted'))); });
  const g = new Gemini('k', { traer: (u, op) => { pedidos.push(u); return u.includes('4-hydrogen') ? lento(op) : Promise.resolve(dice([{ text: 'rápido' }])); } });
  const p = { modelos: 'jugador', paciencia: 40, system: '', contents: [] };
  const t = Date.now(); assert.equal((await g.generar(p)).texto, 'rápido'); assert.ok(Date.now() - t < 500);
  await g.generar(p); assert.match(pedidos[2], /3\.6-flash/, 'la próxima vez deja al lento para el final');
});

test('si el modelo cae a mitad de la jugada, otro la termina sin repetir la tirada', async () => {
  let n = 0;
  const m = await montar({ evaluar: () => ({ ganas: 0, regla: '', prohibe: [] }), texto: 'Listo.', herramienta: { name: 'tirar_dado', args: { expresion: '1d20', motivo: 'Fuerza' } },
    antes: (u) => (u.includes('3.5-flash-lite') && n++ > 0 ? res(503, { error: { message: 'high demand' } }) : null) });
  m.pedidos.length = 0;
  const original = m.ia.traer;
  m.ia.traer = async (u, op) => (JSON.stringify(op.body).includes('Ya usaste herramientas') ? dice([{ text: 'Listo.' }]) : original(u, op));
  await m.c.pedir('turno'); await dormir(80);
  assert.deepEqual(m.dichos, ['Listo.']); assert.equal(m.est.registro.filter((r) => /Fuerza/.test(r.texto)).length, 1);
});

test('respuesta cortada: prueba otro modelo', async () => {
  let n = 0;
  const g = new Gemini('k', { traer: async () => (n++ ? dice([{ text: 'ok' }]) : res(200, { candidates: [{ content: {}, finishReason: 'MAX_TOKENS' }] })) });
  assert.equal((await g.generar({ modelos: 'jugador', system: '', contents: [] })).texto, 'ok');
  assert.match(g.diario.join(), /MAX_TOKENS/); assert.doesNotMatch(g.diario.join(), /"k"/);
});

test('las evaluaciones espontáneas se espacian, el turno directo no', async () => {
  const m = await montar({ evaluar: () => ({ ganas: 0, regla: '', prohibe: [] }), texto: 'Voy.' }, { espera: 20, esperaDirecta: 10, entreEvaluaciones: 5000 });
  await m.c.pedir('oir', { texto: 'uno' }); await dormir(80);
  await m.c.pedir('oir', { texto: 'dos' }); await dormir(80);
  assert.equal(m.pedidos.length, 1);
  await m.c.pedir('oir', { texto: 'vas vos Kaelen' }); await dormir(80);
  assert.equal(m.dichos.length, 1);
  m.c.cerrar();
});

test('sesión larga: resume y conserva lo reciente', async () => {
  const m = await montar({ evaluar: () => ({ ganas: 0, regla: '', prohibe: [] }), texto: 'Resumen de la aventura.' });
  for (let i = 0; i < 170; i++) await m.c.pedir('oir', { texto: `frase ${i}`, quien: 'Lucas' });
  await dormir(300);
  assert.equal(m.est.resumen, 'Resumen de la aventura.');
  assert.equal(m.est.registro.length, 70); assert.equal(m.est.registro.at(-1).texto, 'frase 169');
});

test('Nivel20: manda el PDF y arma la ficha; clave y modelos', async () => {
  const m = await montar({ evaluar: () => ({}), texto: 'Traje a Raist.', herramienta: { name: 'editar_ficha', args: { nombre: 'Raist', clase: 'Mago' } } });
  m.c.traer = async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode('%PDF-1.7 prueba').buffer });
  assert.equal(await m.c.pedir('nivel20', { enlace: 'https://nivel20.com/games/dnd-5/characters/1-raist' }), 'Ficha guardada: Raist, Mago, nivel 1.');
  assert.equal(m.pedidos.length, 1, 'el PDF se manda una sola vez');
  assert.equal(m.est.nivel20, 'https://nivel20.com/games/dnd-5/characters/1-raist');
  m.c.traer = async () => ({ ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('<html>').buffer });
  await assert.rejects(m.c.pedir('nivel20', { enlace: 'nivel20.com/campaigns/2-b/characters/9-priv' }), /privado/);
  assert.equal(m.est.nivel20, 'https://nivel20.com/campaigns/2-b/characters/9-priv', 'guarda el enlace aunque sea privado');
  await assert.rejects(m.c.pedir('ajustes', { nivel20: 'https://otro.com/characters/1' }));
  assert.equal(atob(m.pedidos[0].cuerpo.contents[0].parts[0].inlineData.data), '%PDF-1.7 prueba'); assert.equal(m.est.personaje.nombre, 'Raist');

  await assert.rejects(new Gemini('mala', { traer: async () => res(400, { error: { message: 'API key not valid' } }) }).comprobar(), /no aceptó esa clave/);
  const g = new Gemini('k', { traer: async () => res(200, { models: [{ name: 'models/gemini-5.0-flash', supportedGenerationMethods: ['generateContent'] }] }) });
  assert.deepEqual((await g.comprobar()).jugador, ['gemini-5.0-flash'], 'si Google retira los conocidos, usa el Flash que haya');
});

test('no se queda trabada narrando silencios ni copiándose', async () => {
  for (const x of ['*Silencio sepulcral.*', 'Kaelen guarda silencio.', '(Silencio incómodo)', '...']) assert.equal(hablado(x), '', x);
  assert.equal(hablado('*Silencio sepulcral.* ¿Nadie abre la puerta?'), '¿Nadie abre la puerta?');
  const tirada = [{ tipo: 'sistema', texto: 'Iniciativa: 1d20 [5] +3 = 8' }];
  for (const [x, inventa] of [['Dieciocho de iniciativa.', true], ['Saqué un 17 en Percepción.', true], ['Tengo ocho de iniciativa.', false], ['Saqué 8.', false], ['Saco la daga y tiro 2d6.', false]]) assert.equal(inventaTirada(x, tirada), inventa, x);
  for (const x of ['¡Hagan silencio!', 'Hago silencio y apoyo la oreja en la puerta.', 'Saqué 17 (13 más 4).']) assert.equal(hablado(x), x);

  const m = await montar({ evaluar: () => ({ ganas: 0, regla: '', prohibe: [] }), texto: '' });
  const pedidos = []; let respuestas = [];
  m.c.jugador.ia.generar = async (p) => { pedidos.push({ ...p, t: p.contents('x')[0].parts[0].text }); return { modelo: 'x', contenido: {}, llamadas: [], texto: respuestas.shift() }; };
  const turno = async (...l) => { respuestas = l; await m.c.pedir('turno'); await dormir(30); };
  // Una campaña que ya venía trabada: lo viejo no vuelve a la IA.
  for (let i = 0; i < 3; i++) m.est.registro.push({ t: i, quien: 'Kaelen', texto: 'Silencio sepulcral.', tipo: 'personaje' });
  await turno('Silencio sepulcral.', 'Reviso la puerta.');
  assert.deepEqual(m.dichos, ['Reviso la puerta.']);
  assert.ok(!/sepulcral/i.test(pedidos[0].t) && /Nadie dijo nada nuevo/.test(pedidos[0].t));
  assert.ok(!pedidos[0].herramientas.some((h) => h.name === 'pasar') && !pedidos[1].herramientas);
  await turno('Reviso la puerta.', 'Pregunto si alguien trajo ganzúas.');
  assert.equal(m.dichos.at(-1), 'Pregunto si alguien trajo ganzúas.');
  await turno('Sí.'); await m.c.pedir('oir', { texto: '¿Y a la izquierda también, Kaelen?', quien: 'Lucas' }); await turno('Sí.');
  assert.deepEqual(m.dichos.slice(2), ['Sí.', 'Sí.'], 'una respuesta corta puede repetirse');
  await turno('Le lanzo un rayo de fuego a la araña.', 'Rayo de fuego: 17 para impactar.', 'El rayo sale torcido.');
  assert.match(pedidos.at(-1).t, /todavía no lo hiciste/); assert.equal(m.dichos.at(-1), 'Rayo de fuego: 17 para impactar.', 'un ataque anunciado sin tirar se rehace');
  await turno('Silencio total.', '...');
  assert.equal(m.dichos.length, 5); assert.match(m.avisos.at(-1), /No supo qué decir/);
});

test('reacciona: nombre mal oído, charla abierta, silencios, gente que no para de hablar y caídas de Gemini', async () => {
  let eva = { le_hablan: false, ganas: 0, regla: '', prohibe: [] }, caidas = 0, n = 0;
  const guion = { evaluar: () => eva, get texto() { return `Paso${++n}.`; }, antes: () => (caidas-- > 0 ? res(503, { error: { message: 'high demand' } }) : null) };
  const m = await montar(guion, { espera: 40, esperaDirecta: 10, entreEvaluaciones: 60000, hueco: 60, tope: 120 });
  const oir = async (texto, ms = 80) => { await m.c.pedir('oir', { texto, quien: 'Ana' }); await dormir(ms); };
  await oir('qué lindo día'); // gasta la evaluación espontánea
  await oir('la puerta es de hierro'); assert.equal(m.dichos.length, 0);
  eva = { ...eva, le_hablan: true };
  await oir('kalen abrí la puerta'); assert.equal(m.dichos.length, 1, 'un nombre parecido se mira enseguida');
  await oir('bueno pero apurate'); assert.equal(m.dichos.length, 2, 'lo que sigue a su respuesta no espera');
  eva = { ...eva, le_hablan: false };
  caidas = 4; await oir('Kaelen escuchame', 150); assert.equal(m.dichos.length, 3, 'si Gemini se cae, prueba de nuevo');
  assert.deepEqual(m.avisos, []);

  await m.c.pedir('microfono', { activo: true }); await oir('se quedan en la sala', 900);
  assert.equal(m.dichos.length, 5, 'llena el silencio dos veces y después espera a que alguien hable');
  await m.c.pedir('microfono', { activo: false }); await oir('sigue todo igual', 300);
  assert.equal(m.dichos.length, 5, 'con el micrófono apagado no habla sola');

  await m.c.pedir('oir', { texto: 'todos corran', quien: 'Lucas' }); eva = { ...eva, ganas: 9 };
  for (let i = 0; i < 25; i++) { await m.c.pedir('hablando'); await dormir(10); }
  await dormir(60);
  assert.equal(m.dichos.length, 6, 'si nadie se calla, igual reacciona');
  m.c.cerrar();
});

test('si le hablan mientras piensa, contesta una sola vez y a lo último', async () => {
  const m = await montar({ evaluar: () => ({ le_hablan: false, ganas: 9, regla: '', prohibe: [] }), texto: '' }, { espera: 10 });
  const vistos = [], original = m.ia.generar.bind(m.ia); let falla = 0;
  m.ia.generar = async (p) => {
    if (p.esquema) return original(p);
    const t = p.contents('x')[0].parts[0].text; vistos.push(t); await dormir(60);
    if (vistos.length === falla) throw new Error('saturado');
    return { modelo: 'x', contenido: {}, llamadas: [], texto: `Respuesta ${vistos.length}.` };
  };
  await m.c.pedir('oir', { texto: 'cae una viga', quien: 'Lucas' }); await dormir(50);
  await m.c.pedir('oir', { texto: 'Kaelen iluminá', quien: 'Ana' }); await dormir(300);
  assert.deepEqual(m.dichos, ['Respuesta 2.']); assert.match(vistos[1], /Kaelen iluminá[\s\S]*Te hablan a vos/);

  falla = 4; // se cae justo cuando vuelve a pensar porque le hablaron
  await m.c.pedir('oir', { texto: 'cae otra viga', quien: 'Lucas' }); await dormir(50);
  await m.c.pedir('oir', { texto: 'Kaelen corré', quien: 'Ana' }); await dormir(400);
  assert.equal(m.dichos.length, 2, 'y si Gemini se cae ahí, no se pierde'); assert.deepEqual(m.avisos, []);
});
