import test from 'node:test';
import assert from 'node:assert/strict';
import { cantaTirada, turnoDeOtro, detectarComando } from '../src/cerebro/comandos.js';
import { leerGolpe } from '../src/cerebro/golpes.js';
import { tirar } from '../src/cerebro/dados.js';
import { Almacen } from '../src/cerebro/estado.js';
import { actualizarFicha, caActual, lanzarHechizo, cambiarVida, cambiarObjeto, estaProhibido } from '../src/cerebro/ficha.js';
import { urlPdf } from '../src/cerebro/nivel20.js';
import { Gemini } from '../src/cerebro/gemini.js';
import { Cerebro } from '../src/cerebro/index.js';
import { acortar, guion, hablado, inventaTirada, instrucciones } from '../src/cerebro/jugador.js';
import { Locutor, Vivo } from '../src/cerebro/locutor.js';
import { VOCES, vozDe } from '../src/cerebro/voces.js';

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

async function montar(guion, tiempos = {}, vivo) {
  const disco = discoFalso();
  const { ia, pedidos } = geminiFalso(guion);
  const dichos = [], avisos = [];
  const c = await new Cerebro({ disco, ia, vivo, tiempos: { espera: 60, esperaDirecta: 20, entreEvaluaciones: 0, silencio: 10, reintento: 15, ...tiempos }, emitir: (e, d) => { if (e === 'decir') dichos.push(d); if (e === 'aviso') avisos.push(d); } }).cargar();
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
  let eva = { para: 'otro', ganas: 0, regla: '', prohibe: [] }, caidas = 0, n = 0, pasa = false;
  const guion = { evaluar: () => eva, get texto() { return pasa ? 'pasar' : `Paso${++n}.`; }, antes: () => (caidas-- > 0 ? res(503, { error: { message: 'high demand' } }) : null) };
  const m = await montar(guion, { espera: 40, esperaDirecta: 10, entreEvaluaciones: 60000, hueco: 60, tope: 120 });
  const oir = async (texto, ms = 80) => { await m.c.pedir('oir', { texto, quien: 'Ana' }); await dormir(ms); };
  await oir('qué lindo día'); // gasta la evaluación espontánea
  await oir('la puerta es de hierro'); assert.equal(m.dichos.length, 0);
  eva = { ...eva, para: 'vos' };
  await oir('kalen abrí la puerta'); assert.equal(m.dichos.length, 1, 'un nombre parecido se mira enseguida');
  await oir('bueno pero apurate'); assert.equal(m.dichos.length, 2, 'lo que sigue a su respuesta no espera');
  eva = { ...eva, para: 'otro' };
  caidas = 4; await oir('Kaelen escuchame', 150); assert.equal(m.dichos.length, 3, 'si Gemini se cae, prueba de nuevo');
  assert.deepEqual(m.avisos, []);

  await m.c.pedir('microfono', { activo: true }); await oir('se quedan en la sala', 900);
  assert.equal(m.dichos.length, 5, 'llena el silencio dos veces y después espera a que alguien hable');
  await m.c.pedir('microfono', { activo: false }); pasa = true; await oir('sigue todo igual', 300); pasa = false;
  assert.equal(m.dichos.length, 5, 'con el micrófono apagado no habla sola, y si no era para ella puede pasar');

  await m.c.pedir('oir', { texto: 'todos corran', quien: 'Lucas' }); eva = { ...eva, para: 'todos', ganas: 9 };
  for (let i = 0; i < 25; i++) { await m.c.pedir('hablando'); await dormir(10); }
  await dormir(60);
  assert.equal(m.dichos.length, 6, 'si nadie se calla, igual reacciona');
  m.c.cerrar();
});

test('si le hablan mientras piensa, contesta una sola vez y a lo último', async () => {
  const m = await montar({ evaluar: () => ({ para: 'todos', ganas: 9, regla: '', prohibe: [] }), texto: '' }, { espera: 10 });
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

test('la voz: reusa la conexión, reintenta con otra si se cayó y descansa si falla', async () => {
  const abiertas = [], bruma = { nombre: 'Bruma', genero: 'femenino', voz: 'es-419-tutor-9', habla: 'ronca' };
  let muda = false;
  const abrir = () => {
    const ws = { enviado: [], close() { setTimeout(() => ws.onclose({ code: 1000 })); }, send(t) {
      const d = JSON.parse(t); ws.enviado.push(d);
      const contesta = (x) => setTimeout(() => ws.onmessage({ data: new TextEncoder().encode(JSON.stringify(x)).buffer }));
      if (d.setup) return contesta({ setupComplete: {} });
      if (muda === true || muda === ws) return undefined;
      contesta({ serverContent: { modelTurn: { parts: [{ inlineData: { data: 'AAAA' } }] } } }); return contesta({ serverContent: { turnComplete: true } });
    } };
    abiertas.push(ws); setTimeout(() => ws.onopen()); return ws;
  };
  const l = new Locutor('clave', { abrir, espera: 40, descanso: 50 }), sono = []; const decir = (t, pj = bruma) => l.decir(pj, t, (d) => sono.push(d));
  await decir('Hola.'); await decir('"Atrás."');
  assert.equal(abiertas.length, 1); assert.equal(sono.length, 2);
  const { setup } = abiertas[0].enviado[0]; assert.equal(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'es-419-tutor-9'); assert.match(setup.systemInstruction.parts[0].text, /Suena así: ronca/);
  await decir('Soy otro.', { ...bruma, genero: 'masculino', voz: 'es-419-tutor-7' }); assert.equal(abiertas.length, 2, 'otra voz, otra conexión');
  [, muda] = abiertas; await decir('¿Me oyen?', { ...bruma, genero: 'masculino', voz: 'es-419-tutor-7' }); assert.equal(abiertas.length, 3, 'la conexión caída se cambia'); assert.equal(sono.length, 4);
  muda = true; await assert.rejects(decir('Nada.'), /tardó/); await assert.rejects(decir('Nada.'), /descansando/);
  await dormir(60); const t = decir('Me callan.'); setTimeout(() => l.callar(), 15); await t; // callarla no es una falla
  muda = false; await decir('Sigo.'); assert.equal(sono.length, 5);
  assert.equal(new Set(VOCES.map((x) => x.id)).size, VOCES.length); assert.equal(vozDe({ genero: 'masculino' }).genero, 'masculino'); assert.ok(vozDe({}));
});

test('un personaje de antes recibe historia y voz sin perder lo suyo', async () => {
  const m = await montar({ evaluar: () => ({ historia: 'Naciste en un barco.', genero: 'masculino', voz: 'es-419-tutor-7', habla: 'pausada', personalidad: 'Otra.' }), texto: 'x' });
  const { id } = m.c.mesa.c; m.c.mesa.c.personaje.personalidad = 'La mía.'; for (const k of ['historia', 'genero', 'voz', 'habla']) delete m.c.mesa.c.personaje[k];
  await m.c.pedir('abrir', { id }); await dormir(30);
  const { personaje: p } = m.c.mesa.c;
  assert.deepEqual([p.personalidad, p.historia, p.voz], ['La mía.', 'Naciste en un barco.', 'es-419-tutor-7']);
  assert.match(instrucciones(m.c.mesa.c), /# Tu historia\nNaciste en un barco/); assert.match(m.avisos.join(), /historia y voz propias/);
});

test('no monologa: corta en una oración entera y cierra las comillas', () => {
  assert.equal(acortar('Me agacho. "Vengan."'), 'Me agacho. "Vengan."');
  assert.equal(acortar('Uno dos tres. Cuatro cinco seis.', 4), 'Uno dos tres.');
  assert.equal(acortar('Abro la puerta. "¡Quietos! Acá hay algo que no me gusta nada de nada."', 6), 'Abro la puerta. "¡Quietos!"');
  assert.equal(hablado('“Atrás.”'), '"Atrás."');
});

test('marca lo que dice el personaje y saca las etiquetas', () => {
  assert.equal(guion('HAGO: Me agacho.\nDIGO: «Vengan.»'), 'Me agacho. "Vengan."');
  assert.equal(guion('**HAGO:** -\nJUEGO: Saqué diez.'), 'Saqué diez.');
  assert.equal(guion('DIGO: No.'), '"No."');
  assert.equal(guion('Abro la puerta. "¡Quietos!"'), 'Abro la puerta. "¡Quietos!"');
  assert.equal(guion(null), '');
});

test('un "te toca" repetido mientras juega su turno no le da otro', async () => {
  const m = await montar({ evaluar: () => ({ para: 'vos', ganas: 9, regla: '', prohibe: [] }), texto: '' }, { espera: 10, esperaDirecta: 5 });
  const original = m.ia.generar.bind(m.ia); let n = 0;
  m.ia.generar = async (p) => {
    if (p.esquema) return original(p);
    await dormir(60);
    return { modelo: 'x', contenido: {}, texto: `Turno ${++n}.`, llamadas: n === 1 ? [{ name: 'tirar_dado', args: { expresion: '1d20', motivo: 'Ataque' } }] : [] };
  };
  await m.c.pedir('oir', { texto: 'Kaelen, ¿qué hacés?', quien: 'Lucas' }); await dormir(40);
  await m.c.pedir('oir', { texto: 'Kaelen, te toca a vos', quien: 'Lucas' }); await dormir(400);
  assert.deepEqual(m.dichos, ['Turno 2.']);
  m.c.cerrar();
});

test('el turno de otro no gasta pedidos y corta la charla con el personaje', async () => {
  const otros = ['Ana', 'Tormund'], es = (t) => turnoDeOtro(t, ['Kaelen'], otros);
  assert.ok(es('Tormund, vas vos')); assert.ok(es('Tormund Pasgós'), 'como lo entiende el micrófono'); assert.ok(es('Bueno, seguimos. Tormund, el guardia te corta el paso, ¿qué hacés?'));
  for (const t of ['Yo saqué dieciocho', 'Saqué catorce.', 'Yo ocho, un desastre.', 'uh saqué un 3']) assert.ok(cantaTirada(t, ['Kaelen']), t);
  for (const t of ['Sacaste quince', 'Saqué quince para Kaelen', 'Yo dos veces te lo dije, ¿no?', 'Yo digo que vayamos', 'Saqué ocho de daño al orco']) assert.ok(!cantaTirada(t, ['Kaelen']), t);
  for (const t of ['Tormund te pregunta qué pensás', 'Tormund, ayudá a Kaelen, ¿qué hacés?', 'Tormund abre la puerta', '¿Qué hacen?']) assert.ok(!es(t), t);

  const m = await montar({ evaluar: () => ({ para: 'otro', ganas: 9, regla: '', prohibe: [] }), texto: 'Voy.' }, { espera: 10, esperaDirecta: 5, entreEvaluaciones: 5 });
  await m.c.pedir('ajustes', { jugadores: ['Ana, que juega a Tormund'] });
  let n = 0; const original = m.ia.generar.bind(m.ia); m.ia.generar = (p) => { n += 1; return original(p); };
  await m.c.pedir('oir', { texto: 'Tormund, ¿qué hacés?', quien: 'Lucas' }); await dormir(60);
  assert.equal(n, 0); assert.equal(m.est.registro.at(-1).texto, 'Tormund, ¿qué hacés?');
  m.c.cerrar();
});

test('dice la tirada sin otro pedido, si la frase trae el lugar del número', async () => {
  const m = await montar({ evaluar: () => ({ para: 'otro', ganas: 0, regla: '', prohibe: [] }), texto: '' });
  let n = 0, args;
  m.ia.generar = async () => ({ modelo: 'x', contenido: {}, texto: '¡Crítico!', llamadas: n++ ? [] : [{ name: 'tirar_dado', args }] });
  const actuar = (a) => { n = 0; args = { motivo: 'Percepción', decir: 'HAGO: Miro.\nJUEGO: Saqué {total}.', ...a }; return m.c.jugador.actuar(m.est, { modo: 'directo', alUsar: (_, t) => m.est.registro.push({ quien: 'Sistema', texto: t, tipo: 'sistema' }) }); };
  assert.match(await actuar({ expresion: '1d4+12' }), /^Miro\. Saqué 1[3-6]\.$/); assert.equal(n, 1);
  assert.equal(await actuar({ expresion: '1d4+12', decir: 'JUEGO: Tiro.' }), '¡Crítico!'); assert.equal(n, 2);
  m.c.cerrar();
});

test('un golpe no se descuenta dos veces', async () => {
  const m = await montar({ evaluar: () => ({}), texto: '' }), usar = (cantidad) => { const t = m.c.jugador.usar(m.est, 'cambiar_vida', { cantidad }); m.est.registro.push({ t: 0, quien: 'Sistema', texto: t, tipo: 'sistema' }); }, oye = (texto) => m.est.registro.push({ quien: 'Lucas', texto, tipo: 'mesa' });
  m.est.personaje.vida = { actual: 17, max: 17, temporales: 0 };
  oye('te muerde, son cinco de daño'); usar(-5); oye('Tormund, vas vos'); assert.throws(() => usar(-5), /ya está aplicado/); assert.equal(m.est.personaje.vida.actual, 12);
  oye('dieciocho'); assert.throws(() => usar(-5), /ya está aplicado/, 'otro número no habilita a repetir el golpe'); oye('otra te clava tres más'); usar(-3); m.est.registro.push({ quien: 'Sistema', texto: 'Curar: 1d8 [4] = 4', tipo: 'sistema' }); usar(4); assert.equal(m.est.personaje.vida.actual, 13);
  assert.equal(detectarComando('Glumas, es la primera, ¿qué haces', ['Bruma']), 'quizas');
  m.c.cerrar();
});

test('ataques contra el personaje: entiende el total y el daño como se dicen en la mesa', () => {
  const lee = (texto, golpe, ajeno) => { const g = leerGolpe(texto, { nombres: ['Bruma'], otros: ['Tormund', 'Pip'], golpe: golpe && { totales: [], ...golpe }, ajeno }); return g && [g.para, g.fase, g.danio ?? g.totales?.join(' ')].filter(Boolean).join(' '); };
  const ataque = { fase: 'ataque' }, pega = { fase: 'pega' };
  for (const [texto, espera, golpe, ajeno] of [
    ['El orco te ataca, Bruma', 'ella ataque'], ['Saqué diecisiete', 'ella total 17', ataque], ['17', 'ella total 17', ataque], ['un diecisiete', 'ella total 17', ataque], ['Bruma, diecisiete, ¿qué hacés?', 'ella total 17', ataque], ['trece más cuatro, diecisiete', 'ella total 17', ataque],
    ['diecinueve te pega', 'ella total 19'], ['¿Un 15 te da?', 'ella total 15'], ['te pego con un dieciocho', 'ella total 18'], ['me dio catorce contra tu armadura', 'ella total 14'], ['¿Supera tu CA un 16?', 'ella total 16'],
    ['El orco te ataca, veintiuno', 'ella total 21'], ['El orco te ataca con dos hachas', 'ella ataque'], ['te ataca dos veces, diecisiete y doce', 'ella total 17 12'], ['El orco le pega a Bruma', 'ella pega'], ['El goblin le dispara a plumas', 'ella ataque'],
    ['La araña te muerde', 'ella pega'], ['te pega', 'ella pega', ataque], ['¿te pega?', 'ella total 9', { fase: 'total', totales: [9] }], ['veinte natural, crítico', 'ella pega', ataque], ['el otro saca quince', 'ella total 15', { fase: 'total', totales: [9] }],
    ['El orco te pega con el hacha, son siete de daño', 'ella danio 7'], ['recibís cuatro de daño', 'ella danio 4'], ['La araña chilla y te muerde, son cinco de', 'ella danio 5'], ['te pegó, son cinco', 'ella danio 5'], ['te muerde, son cinco del año', 'ella danio 5'], ['Son seis del ánimo', 'ella danio 6', pega], ['Un narco teataca, saqué diecisiete', 'ella total 17'], ['dieciséis contra tu sea', 'ella total 16'], ['la mina cerró hace cinco años'], ['siete', 'ella danio 7', pega], ['son siete puntos', 'ella danio 7', pega], ['te saco cinco', 'ella danio 5'], ['treinta y cinco de daño', 'ella danio 35', pega], ['El orco le hace seis de daño a Bruma', 'ella danio 6'],
    ['diecisiete te pega, ocho de daño', 'ella danio 8'], ['te hace doce de daño, la mitad si pasás la salvación', 'ella resta 12'], ['te hace siete de daño cortante y tres de daño de fuego', 'ella danio 10'],
    ['Tormund, el orco te ataca', 'otro', ataque], ['El orco ataca a Pip', 'otro'], ['te ataca el orco', 'quizas ataque', undefined, true],
    ['Saqué dieciocho'], ['Ataco a la araña que mordió a Bruma, saqué dieciocho', 'otro'], ['Bruma, le hacés siete de daño'], ['le hago siete de daño', 'otro', pega], ['Ataco al orco, saqué dieciocho', 'otro', pega], ['Ataco a la que mordió a Bruma, saqué dieciocho', 'otro', ataque], ['te curás siete puntos'], ['te quedan cinco puntos de vida'], ['El guardia te corta el paso'], ['te da dos monedas'], ['Te clava la mirada'], ['caminan treinta metros'], ['¿Le pego a la araña con 16?', 'otro'], ['Bruma, ¿qué hacés?'], ['Hay dos goblins', undefined, ataque],
  ]) assert.equal(lee(texto, golpe, ajeno) ?? undefined, espera, texto);
});

test('la app compara con la armadura, descuenta el daño una vez y siempre contesta', async () => {
  const guion = { evaluar: () => ({ para: 'otro', ganas: 0, regla: '', prohibe: [] }), texto: 'DIGO: ¡Ay!' };
  const m = await montar(guion, { esperaGolpe: 120 }), { mesa, jugador } = m.c, sistema = () => m.est.registro.filter((r) => r.tipo === 'sistema').at(-1)?.texto, pedido = () => m.pedidos.at(-1).cuerpo.contents[0].parts[0].text;
  Object.assign(m.est, { jugadores: ['Ana, que juega a Tormund'] }); Object.assign(m.est.personaje, { ca: 13, vida: { actual: 17, max: 17 }, hechizos: [{ nombre: 'Escudo', nivel: 1 }, { nombre: 'Manos ardientes', nivel: 1 }, { nombre: 'Armadura de mago', nivel: 1 }], espacios: { 1: { max: 4, usados: 0 } } });
  const oye = async (texto, ms = 60) => { const n = m.dichos.length; await m.c.pedir('oir', { texto }); await dormir(ms); return m.dichos.length - n; }, usar = (n, d) => jugador.usar(m.est, n, d);
  assert.equal(await oye('Kaelen, el orco te ataca'), 0, 'espera a que el DM tire'); assert.equal(await oye('saqué trece'), 1, 'y contesta'); assert.equal(sistema(), 'Ataque de 13 contra CA 13: te pega.'); assert.match(pedido(), /SÍ TE PEGA/);
  assert.throws(() => usar('tirar_dado', { expresion: '1d8+3', motivo: 'Daño del orco' }), /lo tira el DM/); assert.throws(() => usar('cambiar_vida', { cantidad: -9 }), /Nadie dijo/); assert.throws(() => usar('lanzar_hechizo', { nombre: 'Manos ardientes' }), /No es tu turno/);
  assert.equal(await oye('siete'), 1); assert.equal(m.est.personaje.vida.actual, 10); assert.match(pedido(), /Recibiste 7/); assert.throws(() => usar('cambiar_vida', { cantidad: -7 }), /ya está aplicado/);
  await oye('el orco te ataca, doce'); assert.equal(sistema(), 'Ataque de 12 contra CA 13: no te pega.'); assert.throws(() => usar('lanzar_hechizo', { nombre: 'Escudo' }), /Ahora no lo uses/);
  mesa.golpear('dieciséis te pega', {}, null); assert.match(usar('lanzar_hechizo', { nombre: 'Escudo' }), /CA 18.*ya no te pega/); await oye('siete de daño'); assert.equal(m.est.personaje.vida.actual, 10, 'lo frenó: no hay daño'); mesa.golpear('Kaelen, vas vos', {}, 'turno'); assert.equal(caActual(m.est), 13);
  assert.match(usar('lanzar_hechizo', { nombre: 'Manos ardientes' }), /Lanzás/); const nota = (n, otras = []) => jugador.nota('lanzar_hechizo', { nombre: n }, 'Lanzás algo.', otras); assert.match(nota('manos ardientes'), /lleva dados/); assert.equal(nota('Luz'), undefined); assert.equal(nota('Manos ardientes', [{ name: 'tirar_dado' }]), undefined, 'si ya lo tiró, no se lo pide'); assert.ok(usar('tirar_dado', { expresion: '3d6', motivo: 'Daño de Manos ardientes' }));
  m.est.golpe = null; assert.equal(await oye('la araña te muerde', 200), 1, 'si el DM no dice el daño, lo pregunta');
  mesa.anotar('Lucas', 'te saca tres'); usar('cambiar_vida', { cantidad: -3 }); await oye('tres'); assert.equal(m.est.personaje.vida.actual, 7, 'si ya lo descontó el modelo, repetir el número no es otro golpe');
  guion.antes = () => ({ ok: false, status: 500, json: async () => ({ error: { message: 'x' } }) }); mesa.golpear('Kaelen, el orco te ataca, veinte', {}, 'mencion'); mesa.nuevos = [mesa.anotar('Lucas', 'x')]; await mesa.pensar(); assert.match(m.dichos.at(-1), /Me pega/, 'aunque Gemini falle');
  guion.antes = undefined; m.est.personaje.rasgos = ['Furia']; const { actual } = m.est.personaje.vida; mesa.golpear('te hace ocho de daño', mesa.anotar('Lucas', 'te hace ocho de daño'), null); assert.equal(m.est.personaje.vida.actual, actual, 'con resistencia no lo resta sola'); usar('cambiar_vida', { cantidad: -4 });
  assert.equal(await oye('Ataco al que lastimó a Kaelen, saqué quince'), 0, 'es la jugada de otro');
  await oye('Tormund, el orco te ataca'); assert.equal(m.est.golpe, null); assert.equal(await oye('saqué diecisiete'), 0, 'el ataque a otro no es suyo');
  mesa.golpear('Kaelen, te hacen dos de daño', mesa.anotar('Lucas', 'Kaelen, te hacen dos de daño'), 'mencion'); const { vida } = m.est.personaje; assert.throws(() => usar('cambiar_vida', { cantidad: 2 }), /Nadie te curó|ya está/, 'recibir daño no cura');
  m.est.golpe = null; for (let i = 0; i < 10; i++) mesa.anotar('Ana', 'seguimos por el túnel'); assert.throws(() => usar('cambiar_vida', { cantidad: 2 }), /Nadie/);
  mesa.anotar('Ana', 'te doy una poción, te curás tres'); const antes = vida.actual; usar('cambiar_vida', { cantidad: 3 }); assert.ok(vida.actual > antes, 'curarse sí se puede');
  m.c.cerrar();
});

test('la voz siempre es del género del personaje', () => {
  assert.equal(vozDe({ genero: 'femenino', voz: 'es-419-podcaster-9' }).id, 'es-419-podcaster-9');
  assert.equal(vozDe({ genero: 'femenino', voz: 'es-419-tutor-7' }).genero, 'femenino');
  assert.equal(vozDe({ voz: 'es-419-tutor-7' }).id, 'es-419-tutor-7'); assert.equal(vozDe({}).genero, 'neutro');
});

test('en vivo: piensa y habla a la vez, y si no puede contesta por escrito', async () => {
  const S = (d) => ({ serverContent: d }), di = (t) => [S({ outputTranscription: { text: t } }), S({ modelTurn: { parts: [{ inlineData: { data: 'AAAA' } }] } })], FIN = S({ turnComplete: true });
  const usa = (name, args = {}) => [{ toolCall: { functionCalls: [{ id: 'f1', name, args }] } }, FIN];
  let guion, abiertas = 0, envios = 0; const escenas = [], respuestas = [];
  const abrir = () => {
    abiertas += 1;
    const ws = { close() { setTimeout(() => ws.onclose({ code: 1000 })); }, send(t) {
      const d = JSON.parse(t), dar = (l) => l.forEach((x, i) => setTimeout(() => ws.onmessage({ data: JSON.stringify(x) }), 4 * i));
      if (d.setup) { assert.ok(!t.includes('HAGO') && !t.includes('{total}') && !t.includes('armar_personaje')); return dar([{ setupComplete: {} }]); }
      if (d.toolResponse) { respuestas.push(...d.toolResponse.functionResponses); envios += 1; return dar(guion.luego); }
      escenas.push(d.clientContent.turns[0].parts[0].text); return dar(guion.va);
    } };
    setTimeout(() => ws.onopen()); return ws;
  };
  let eva = { para: 'vos', ganas: 9, regla: '', prohibe: [] };
  const vivo = new Vivo('k', { abrir, espera: 60, descanso: 200 }), m = await montar({ evaluar: () => eva, texto: 'HAGO: Escribo.' }, {}, vivo);
  const decir = async (texto, g, espera = 150) => { guion = g; const n = m.dichos.length; await m.c.pedir('oir', { texto, quien: 'Lucas' }); await dormir(espera); return m.dichos.slice(n); }, ultimo = () => m.est.registro.findLast((r) => r.tipo === 'personaje').texto;

  await m.c.pedir('hablando'); await dormir(20); assert.equal(abiertas, 1, 'se conecta mientras todavía hablan');
  const [d] = await decir('Kaelen, tirame percepción', { va: usa('tirar_dado', { expresion: '1d4+4', motivo: 'Percepción' }), luego: [...di('*Saqué* cinco'), ...di(' en percepción.'), FIN] });
  assert.equal(abiertas, 1); assert.match(respuestas[0].response.result, /^Percepción = [5-8]$/, 'le llega el total, no cada dado'); assert.equal(respuestas[0].id, 'f1');
  const sono = []; await d.sonar((x) => sono.push(x)); assert.equal(sono.length, 2); assert.equal(ultimo(), 'Saqué cinco en percepción.', 'el texto se completa mientras habla');
  assert.match(escenas[0], /tirame percepción/); assert.equal(m.pedidos.length, 0, 'sin gastar los otros modelos');

  assert.deepEqual(await decir('Kaelen, qué frío', { va: [...di('Pa'), ...di('sar.'), FIN] }), [], 'si dice pasar en voz alta, no se oye');
  assert.deepEqual(await decir('¿trajeron la pizza?', { va: usa('pasar') }), []);
  eva = { para: 'afuera', ganas: 0, regla: '', prohibe: [] };
  assert.deepEqual(await decir('¿y las empanadas?', { va: [...di('Dejen de comer.'), FIN] }), [], 'si la evaluación dice que no es para él, lo que pensó no suena');
  await decir('Kaelen, seguí', { va: [...di('Abro la puerta.'), ...di(' tirar_dado{'), ...di('expresion'), FIN] }); assert.equal(ultimo(), 'Abro la puerta.', 'se corta si se pone a leer código');

  await decir('Kaelen, prendé algo', { va: [...di('Prendo la antorcha.'), ...usa('recordar', { hecho: 'x' })], luego: [...di('Prendo la antorcha.'), FIN] }); assert.equal(ultimo(), 'Prendo la antorcha.', 'si ya lo contó, no lo repite');
  await decir('Kaelen, tapate', { va: [...di('Me cubro con'), ...usa('recordar', { hecho: 'y' })], luego: [...di('la capa.'), FIN] }); assert.equal(ultimo(), 'Me cubro con la capa.', 'pero no corta una frase por la mitad');
  const dado = usa('tirar_dado', { expresion: '1d20', motivo: 'Ataque' })[0], tiradas = () => m.est.registro.filter((r) => /^Ataque: /.test(r.texto)).length;
  await decir('Kaelen, pegale', { va: [dado, dado, FIN], luego: [...di('Le pego.'), FIN] }); assert.equal(tiradas(), 1, 'si pide dos veces lo mismo, vale una');
  const van2 = envios; await decir('Kaelen, atacalo', { va: [dado, usa('tirar_dado', { expresion: '1d6', motivo: 'Daño' })[0], FIN], luego: [...di('Listo.'), FIN] }); assert.equal(envios, van2 + 1, 'contesta juntas las tiradas de una jugada: si no, habla sin leer la segunda');
  const largo = 'Uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte.';
  await decir('Kaelen, contá', { va: [...di(largo), ...di(' Y sigo de largo.'), FIN] }); assert.equal(ultimo(), largo, 'no monologa');
  const [corte] = await decir('Kaelen, hablame', { va: di('Empiezo y no termino') }, 30); assert.ok(m.c.mesa.ocupado); corte.callar(); await dormir(5); assert.ok(!m.c.mesa.ocupado, 'si la cortan, la mesa sigue');
  const van = escenas.length;
  assert.deepEqual(await decir('Kaelen, qué ves', { va: usa('tirar_dado', { expresion: '1d2+6', motivo: 'Arcanos' }), luego: [FIN] }, 250), ['Escribo.'], 'si no dice nada, prueba otra vez y contesta por escrito'); assert.equal(escenas.length, van + 2);
  const { cuerpo } = m.pedidos.at(-1); assert.match(cuerpo.contents[0].parts[0].text, /Ya usaste herramientas.*\n.*= [78]/); assert.equal(cuerpo.tools, undefined, 'sin repetir la tirada');
  const antes = escenas.length;
  assert.deepEqual(await decir('Kaelen, abrí', { va: [] }, 250), ['Escribo.']); await decir('Kaelen, dale', { va: [] }, 110); await decir('Kaelen, ya', { va: [] }, 60);
  assert.equal(escenas.length, antes + 2, 'tras dos demoras seguidas descansa un rato'); assert.deepEqual(m.avisos, []);
  vivo.hasta = 0; vivo.fallas = 0; const ya = escenas.length; await m.c.mesa.hablar('hueco'); assert.equal(escenas.length, ya, 'si viene hablando mucho, guarda el cupo por minuto para cuando le hablan');
  vivo.turnos = [];
  assert.equal((await decir('Kaelen, vamos', { va: [...di('Voy.'), FIN] }))[0].texto, 'Voy.', 'y después vuelve');
  await decir('Kaelen, subiste de nivel', { va: [] }); assert.equal(escenas.length, antes + 3, 'la ficha la cambian los otros modelos');
  guion = { va: [...di('Aprovecho y abro.'), FIN] }; m.c.mesa.silencio = 40; const n = m.dichos.length, h = m.c.mesa.hablar('hueco'); await dormir(5); await m.c.pedir('hablando'); await h;
  assert.equal(m.dichos.length, n, 'si alguien habla mientras llena un silencio, le da lugar');
  m.c.cerrar();
});
