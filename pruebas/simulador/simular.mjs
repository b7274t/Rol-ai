// Juega partidas con la app de verdad en un navegador y mide si el personaje reacciona.
//   npm run simular                        partidas guionadas con una IA simulada, a 10 veces la velocidad
//   GEMINI_API_KEY=... npm run simular     las mismas, con Gemini de verdad y en tiempo real (gasta cupo)
// Opciones: --partidas=llamados,combate  --libre=4 (tandas inventadas por Gemini)  --voces (audio real)  --app=carpeta  --salida=carpeta
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Cerebro } from '../../src/cerebro/index.js';
import { Gemini } from '../../src/cerebro/gemini.js';
import { PARTIDAS, PERSONAJE } from './partidas.mjs';
import { inventar, juzgar } from './gente.mjs';

const require = createRequire(import.meta.url), { chromium } = require('playwright');
const AQUI = import.meta.dirname, RAIZ = path.resolve(AQUI, '../..');
const op = Object.fromEntries(process.argv.slice(2).map((x) => { const [k, ...v] = x.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const CLAVE = process.env.GEMINI_API_KEY, K = CLAVE ? 1 : 10;
const APP = path.resolve(op.app ?? RAIZ), SALIDA = path.resolve(op.salida ?? path.join(os.tmpdir(), 'rol-ia-simulador'));
fs.mkdirSync(SALIDA, { recursive: true });

/** Compila la app para el navegador en una carpeta aparte. */
function compilar() {
  const t = path.join(SALIDA, 'app');
  fs.rmSync(t, { recursive: true, force: true }); fs.mkdirSync(t);
  for (const f of ['src', 'assets', 'App.js', 'index.js', 'app.json', 'package.json']) fs.cpSync(path.join(APP, f), path.join(t, f), { recursive: true });
  fs.symlinkSync(path.join(RAIZ, 'node_modules'), path.join(t, 'node_modules'));
  // La caja fuerte del celular no existe en el navegador.
  const f = path.join(t, 'src/usarCerebro.js');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace("import * as SecureStore from 'expo-secure-store';", 'const SecureStore = { getItemAsync: async (k) => localStorage.getItem(k), setItemAsync: async (k, v) => localStorage.setItem(k, v), deleteItemAsync: async (k) => localStorage.removeItem(k) };'));
  if (fs.existsSync(path.join(t, 'src/parlante.js'))) fs.writeFileSync(path.join(t, 'src/parlante.js'), 'export default window.__parlante;');
  execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', 'dist'], { cwd: t, stdio: ['ignore', 'ignore', 'pipe'] });
  return path.join(t, 'dist');
}

function servir(dir) {
  const TIPO = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf' };
  return new Promise((ok) => { const s = http.createServer((q, r) => {
    let f = path.join(dir, path.normalize(q.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
    r.setHeader('content-type', TIPO[path.extname(f)] ?? 'application/octet-stream'); fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => ok(s)); });
}

/** Una campaña con el personaje ya armado, como la guarda el celular. */
async function campana() {
  const m = new Map(), disco = { getAllKeys: async () => [...m.keys()], getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); }, removeItem: async (k) => { m.delete(k); } };
  const c = await new Cerebro({ disco, ia: {}, emitir() {} }).cargar();
  const id = await c.pedir('crear', { nombre: 'Las minas de Phandelver' });
  await c.pedir('hoja', { nueva: true, cambios: PERSONAJE });
  await c.pedir('ajustes', { dm: 'Lucas', jugadores: ['Ana, que juega a Tormund, un paladín enano', 'Tomi, que juega a Pip, un pícaro mediano'] });
  await c.almacen.cola;
  return { ...Object.fromEntries(m), 'rol-ia:ultima': id, 'gemini-clave': 'simulador' };
}

// Un azar que se repite igual en cada corrida.
const azar = (semilla) => { let s = [...semilla].reduce((a, x) => (a * 31 + x.charCodeAt(0)) >>> 0, 7); return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; };
const MAL = { bruma: ['bruma', 'bruma', 'bruma', 'brumas', 'gruma', 'pluma'], tormund: ['tormund', 'tormún', 'tormenta'], pip: ['pip', 'pipo', 'pim'] };
/** Lo que entendería el reconocedor: sin signos, con nombres mal escritos y alguna palabra perdida. */
export function malEntendido(texto) {
  const r = azar(texto); let t = 0.2;
  return texto.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter((p) => p && r() > 0.03).map((p) => {
    t += 0.18 + p.length * 0.035;
    return { p: MAL[p]?.[Math.floor(r() * 6)] ?? p, t };
  });
}

/** Una IA de mentira con las demoras y caídas que se midieron en la de verdad. */
function iaSimulada(cuerpo, r) {
  const t = cuerpo.contents.at(-1).parts.map((p) => p.text ?? '').join(' ');
  if (r() < 0.08) return { demora: 400, estado: 503, d: { error: { message: 'saturado' } } };
  if (cuerpo.generationConfig.responseJsonSchema) {
    const nuevo = t.split('Nuevo:').at(-1);
    return { demora: 700 + r() * 900, d: { texto: JSON.stringify({ para: /[gbp]l?r?u?l?uma|tu hermana|sola|muerde/.test(nuevo) ? 'vos' : /pizza|plata|muzza/.test(nuevo) ? 'afuera' : /tormund|saqu[eé]|reviso|muestro/.test(nuevo) ? 'otro' : 'todos', ganas: /[?¿]|que hacen|qué hacen|ayuda/.test(nuevo) ? 7 : /bruma/.test(nuevo) ? 5 : 3, regla: '', prohibe: [] }) } };
  }
  return { demora: 600 + r() * 900, d: { texto: `Digo la frase número ${Math.floor(r() * 1e6)} y sigo adelante.` } };
}

async function partida(b, url, inicio, nombre, lineas) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(), r = azar(nombre);
  const pedidos = [], errores = [], audio = [], vivos = []; let cero = 0;
  p.on('pageerror', (e) => errores.push(e.message));
  await ctx.addInitScript((g) => { window.__K = g.K; if (!localStorage.length) for (const [k, v] of Object.entries(g.inicio)) localStorage.setItem(k, v); }, { K, inicio });
  await ctx.addInitScript({ path: path.join(AQUI, 'sala.js') });
  await p.route('**/generativelanguage.googleapis.com/**', async (ruta) => {
    const q = ruta.request(), cab = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    const da = (status, json) => ruta.fulfill({ status, headers: cab, json }).catch(() => {}); // la app pudo haberlo cortado
    if (q.method() === 'OPTIONS') return da(200, {});
    if (CLAVE) {
      const t = Date.now();
      try {
        const x = await fetch(q.url(), { method: q.method(), headers: { 'content-type': 'application/json', 'x-goog-api-key': CLAVE }, body: q.postData() ?? undefined });
        const d = await x.json();
        if (q.method() === 'POST') pedidos.push({ t: +((t - cero) / 1000).toFixed(1), modelo: q.url().match(/models\/([^:]+)/)?.[1], estado: x.status, usa: d.candidates?.[0]?.content?.parts?.filter((y) => y.functionCall).map((y) => y.functionCall.name).join(), ms: Date.now() - t, ...(x.status === 429 && { cupo: JSON.stringify(d.error?.details?.find((y) => y.violations)?.violations) }), evalua: !!q.postDataJSON().generationConfig.responseJsonSchema });
        return da(x.status, d);
      } catch (e) { return ruta.abort().catch(() => {}); }
    }
    if (q.method() === 'GET') return da(200, { models: ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'].map((m) => ({ name: `models/${m}`, supportedGenerationMethods: ['generateContent'] })) });
    const s = iaSimulada(q.postDataJSON(), r);
    pedidos.push({ modelo: 'simulado', estado: s.estado ?? 200, ms: s.demora, evalua: !!q.postDataJSON().generationConfig.responseJsonSchema });
    await new Promise((ok) => setTimeout(ok, s.demora / K));
    return s.estado ? da(s.estado, s.d) : da(200, { candidates: [{ content: { role: 'model', parts: [{ text: s.d.texto }] }, finishReason: 'STOP' }] });
  });
  // El modelo en vivo: pasa por acá para ponerle la clave, o contesta un silencio del largo de la frase si la IA es simulada.
  await p.routeWebSocket(/BidiGenerateContent/, (pagina) => {
    let turno; const leer = (m) => { const t = JSON.parse(m).clientContent?.turns[0].parts[0].text; if (t && !t.startsWith('Leé: ')) vivos.push(turno = { t: +((Date.now() - cero) / 1000).toFixed(1), inicio: Date.now() }); };
    if (CLAVE) {
      const ws = new WebSocket(pagina.url().replace(/key=[^&]*/, `key=${CLAVE}`)), cola = []; ws.binaryType = 'arraybuffer';
      ws.onopen = () => cola.splice(0).forEach((m) => ws.send(m));
      ws.onmessage = (e) => { const t = typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString(); const d = JSON.parse(t); if (turno) { turno.tokens = d.usageMetadata?.totalTokenCount ?? turno.tokens; if (d.toolCall) turno.usa = [turno.usa, ...d.toolCall.functionCalls.map((y) => y.name)].filter(Boolean).join(); } for (const [, x] of t.matchAll(/"data":\s*"([^"]+)"/g)) { if (turno) turno.ms ??= Date.now() - turno.inicio; audio.push(Buffer.from(x, 'base64')); } pagina.send(t); };
      ws.onclose = (e) => { if (e.code !== 1000 && !/inactivity/.test(e.reason)) errores.push(`voz: ${e.code} ${e.reason}`); pagina.close({ code: 1000, reason: e.reason.slice(0, 100) }).catch(() => {}); };
      pagina.onMessage((m) => { leer(m); if (ws.readyState === 1) ws.send(m); else cola.push(m); }); pagina.onClose(() => ws.close());
      return;
    }
    pagina.onMessage((m) => {
      const d = JSON.parse(m), dar = (x, ms) => setTimeout(() => pagina.send(JSON.stringify(x)), ms / K);
      if (d.setup) return dar({ setupComplete: {} }, 450);
      leer(m);
      const leido = d.clientContent.turns[0].parts[0].text, dice = leido.startsWith('Leé: ') ? leido : `Digo la frase número ${Math.floor(r() * 1e6)} y sigo adelante.`, s = 0.4 + dice.split(/\s+/).length / 2.7;
      dar({ serverContent: { outputTranscription: { text: dice } } }, 540);
      dar({ serverContent: { modelTurn: { parts: [{ inlineData: { data: Buffer.alloc(Math.round(s * 24000) * 2).toString('base64') } }] } } }, 550);
      return dar({ serverContent: { turnComplete: true } }, 700);
    });
  });
  cero = Date.now();
  await p.goto(url);
  await p.getByRole('button', { name: 'Escuchar la mesa' }).click({ timeout: 15000 });
  const jugar = async (l) => { await vestir(l); await p.evaluate((x) => window.__sala.jugar(x), l); };
  const guardadas = () => p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('rol-ia:campana:')).map(([, v]) => JSON.parse(v)));
  // El parlante sabe cuándo sonó; qué dijo está en la charla.
  const ver = async () => { const h = await p.evaluate(() => window.__sala.hechos), suyas = (await guardadas())[0].registro.filter((x) => x.tipo === 'personaje'); h.filter((x) => x.tipo === 'ia').forEach((x, i) => { x.texto ??= suyas[i]?.texto ?? '?'; }); return h; };
  await new Promise((ok) => setTimeout(ok, 1500 / K));
  if (lineas) await jugar(lineas);
  else for (let i = 0; i < Number(op.libre); i++) {
    await jugar(await inventar(gemini, await ver(), i, Number(op.libre)));
    console.error(`Tanda ${i + 1} lista a los ${Math.round((Date.now() - cero) / 1000)} s`);
  }
  await new Promise((ok) => setTimeout(ok, 8000 / K));
  const hechos = await ver(), duracion = await p.evaluate(() => window.__sala.ya());
  await p.screenshot({ path: path.join(SALIDA, `${nombre}.png`) });
  const campanas = await guardadas();
  await ctx.close();
  if (audio.length) fs.writeFileSync(path.join(SALIDA, `${nombre}.pcm`), Buffer.concat(audio)); // lo que dijo, para escucharlo
  return { nombre, hechos, duracion, pedidos, vivos, errores, registro: campanas[0]?.registro ?? [] };
}

/** Le pone a cada línea lo que oiría el celular. */
async function vestir(lineas) {
  if (!op.voces) { for (const l of lineas) { l.oido = malEntendido(l.texto); if (l.repite) l.oidoRepite = malEntendido(l.repite); } return; }
  const textos = lineas.flatMap((l) => [{ quien: l.quien, texto: l.texto }, ...(l.repite ? [{ quien: l.quien, texto: l.repite }] : [])]);
  const oidos = JSON.parse(execFileSync(process.env.PYTHON ?? 'python3', [path.join(AQUI, 'voces.py'), path.join(SALIDA, 'voces')], { input: JSON.stringify(textos), maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'inherit'] }));
  for (const l of lineas) { l.oido = oidos.shift(); if (l.repite) l.oidoRepite = oidos.shift(); }
}

export function medir({ hechos, duracion, pedidos, vivos, errores }) {
  const ia = hechos.filter((h) => h.tipo === 'ia'), mesa = hechos.filter((h) => h.tipo === 'mesa');
  const usadas = new Set();
  // ¿Habló entre que terminó esta línea y que empezó la siguiente?
  const contesta = (h) => { const sig = mesa[mesa.indexOf(h) + 1]?.ini ?? Infinity, r = ia.find((x) => x.ini >= (h.para === 'pj' ? h.fin : h.ini) && x.ini < sig); if (r) usadas.add(r); return r; };
  const de = (para, f = () => true) => mesa.filter((h) => h.para === para && !h.repite && f(h));
  const parte = (l) => { const si = l.map(contesta).filter(Boolean); return { de: l.length, si: si.length }; };
  const pj = de('pj'), demoras = pj.map((h) => [h, contesta(h)]).filter(([, r]) => r).map(([h, r]) => Math.max(0, r.ini - h.fin)).sort((a, b) => a - b);
  const m = {
    llamadoPorNombre: parte(de('pj', (h) => !h.sinNombre)), leContestanSinNombrarlo: parte(de('pj', (h) => h.sinNombre)),
    repetir: mesa.filter((h) => h.repite).length, ignoradoDosVeces: mesa.filter((h) => h.repite && !contesta(h)).length,
    demora: demoras.length ? +demoras[demoras.length >> 1].toFixed(1) : null, demoraMax: demoras.length ? +demoras.at(-1).toFixed(1) : null,
    situacionesDelGrupo: parte(de('grupo')), huecosLargos: parte(mesa.filter((h) => h.hueco)),
    seMeteDondeNo: parte([...de('fuera'), ...de('otro', (h) => !h.hueco)]),
  };
  const veces = {}; for (const x of ia) veces[x.texto] = (veces[x.texto] ?? 0) + 1;
  return { ...m, intervenciones: ia.length, porMinuto: +((ia.length * 60) / duracion).toFixed(1), pisaAOtros: ia.filter((x) => x.encima).length, frasesRepetidas: Object.values(veces).filter((n) => n > 1).length,
    pedidos: pedidos.length, pedidosPorMinuto: +((pedidos.length * 60) / duracion).toFixed(1), pedidosFallidos: pedidos.filter((x) => x.estado !== 200).length,
    turnosEnVivo: vivos.length, tokensEnVivoPorMinuto: Math.round((vivos.reduce((s, x) => s + (x.tokens ?? 0), 0) * 60) / duracion), errores: errores.length };
}

export function sumar(lista) {
  const t = {}; const num = (k) => lista.map((m) => m[k]).filter((x) => x !== null);
  for (const k of Object.keys(lista[0])) {
    const l = num(k);
    t[k] = typeof l[0] === 'object' ? `${l.reduce((s, x) => s + x.si, 0)} de ${l.reduce((s, x) => s + x.de, 0)}` : !l.length ? '-' : k === 'demoraMax' ? Math.max(...l) : k === 'demora' || /PorMinuto|porMinuto/.test(k) ? +(l.reduce((s, x) => s + x, 0) / l.length).toFixed(1) : l.reduce((s, x) => s + x, 0);
  }
  return t;
}

export const guion = (hechos) => hechos.filter((h) => h.tipo !== 'oido').sort((a, b) => a.ini - b.ini)
  .map((h) => `${h.ini.toFixed(0).padStart(4)}s ${h.tipo === 'ia' ? `>>> BRUMA${h.encima ? ' (pisando a otro)' : ''}: ${h.texto}` : `${h.quien}${h.repite ? ' (REPITE)' : ''} [${h.para}]: ${h.texto}`}`).join('\n');

const gemini = CLAVE && new Gemini(CLAVE);
const url = await servir(compilar()), inicio = await campana(), b = await chromium.launch();
const nombres = op.libre ? ['libre'] : String(op.partidas ?? Object.keys(PARTIDAS)).split(',');
// De a dos con la IA real: el cupo gratuito es de 15 pedidos por minuto.
const listas = [], juntas = CLAVE ? 2 : nombres.length;
while (listas.length < nombres.length) listas.push(...await Promise.all(nombres.slice(listas.length, listas.length + juntas).map((n) => partida(b, `http://127.0.0.1:${url.address().port}`, inicio, n, op.libre ? null : structuredClone(PARTIDAS[n])))));
const medidas = listas.map(medir);
for (const l of listas) {
  console.log(`\n=== ${l.nombre} (${l.duracion.toFixed(0)} s)\n${guion(l.hechos)}`);
  for (const r of l.registro.filter((x) => x.tipo === 'sistema')) console.log(`      · ${r.texto}`);
  if (l.errores.length) console.log('ERRORES', l.errores);
}
console.log('\n=== Medidas'); console.table(sumar(medidas));
const juicio = CLAVE && await juzgar(gemini, listas.map((l) => guion(l.hechos)).join('\n\n')).catch((e) => ({ error: e.message }));
if (juicio) console.log('=== Opinión de un jurado (otra IA)\n', JSON.stringify(juicio, null, 1));
fs.writeFileSync(path.join(SALIDA, 'resultado.json'), JSON.stringify({ medidas: sumar(medidas), porPartida: Object.fromEntries(listas.map((l, i) => [l.nombre, medidas[i]])), juicio, listas }, null, 1));
await b.close(); url.close(); process.exit(0);
