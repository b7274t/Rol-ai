// Prueba los servicios reales desde GitHub. Con el secreto GEMINI_API_KEY juega de verdad; sin él, solo valida el formato de los pedidos.
import { Cerebro } from '../src/cerebro/index.js';
import { Gemini } from '../src/cerebro/gemini.js';
import { bajarPdf } from '../src/cerebro/nivel20.js';

const clave = process.env.GEMINI_API_KEY || 'clave-falsa';
const real = clave !== 'clave-falsa';
const FICHAS = ['https://nivel20.com/games/dnd-5/characters/1050659-gimli', 'https://nivel20.com/campaigns/63962-repent/characters/853949-yveltal'];
for (const f of FICHAS) {
  try { console.log('NIVEL20 ok', Math.round((await bajarPdf(f)).length / 1024), 'KB'); } catch (e) { console.log('NIVEL20 FALLA', e.message, e.cause?.message ?? ''); }
}
const m = new Map();
const disco = { getAllKeys: async () => [...m.keys()], getItem: async (k) => m.get(k), setItem: async (k, v) => { m.set(k, v); } };
const ia = new Gemini(clave);
if (real) console.log('MODELOS', JSON.stringify(await ia.comprobar()));
const dichos = [];
const c = await new Cerebro({ disco, ia, emitir: (e, d) => { if (e === 'decir' || e === 'aviso') { dichos.push(d); console.log(e.toUpperCase(), d); } } }).cargar();
await c.pedir('crear', { nombre: 'Sonda' });
const intentar = async (n, f) => { const t = Date.now(); try { const r = await f(); console.log(n, 'ok', Date.now() - t, 'ms', r ?? ''); } catch (e) { console.log(n, 'FALLA', Date.now() - t, 'ms', e.message); } };
await intentar('FICHA NIVEL20', () => c.pedir('nivel20', { enlace: FICHAS[0] }));
if (real) { const p = c.mesa.c.personaje; console.log('CAMPOS', p.clase, p.nivel, JSON.stringify(p.vida), 'ca', p.ca, 'ataques', p.ataques.length, 'rasgos', p.rasgos.length, JSON.stringify([p.caracteristicas, p.equipo, p.ataques])); }
await intentar('FICHA NUEVA', () => c.pedir('pedirFicha', { pedido: 'Creá un personaje completo y original, con personalidad marcada: mago elfo de nivel 5, se llama Kaelen.' }));
if (real) { const p = c.mesa.c.personaje; console.log('CAMPOS', p.nombre, p.clase, p.nivel, 'hechizos', p.hechizos.length, JSON.stringify(p.espacios)); }
if (!real) await c.pedir('ficha', { cambios: { nombre: 'Kaelen' } });
const esperar = async (n, ms) => { const a = dichos.length, t = Date.now(); while (dichos.length === a && Date.now() - t < ms) await new Promise((r) => setTimeout(r, 200)); console.log(n, dichos.length > a ? `respuesta en ${Date.now() - t} ms` : 'sin respuesta'); };
await c.pedir('ajustes', { dm: 'Lucas' });
await c.pedir('oir', { quien: 'Lucas', texto: 'Están en una taberna. Kaelen, qué hacés' }); await esperar('TURNO', 60000);
await new Promise((r) => setTimeout(r, 9000));
await c.pedir('oir', { quien: 'Lucas', texto: 'un ogro rompe la puerta y los ataca, todos en peligro' }); await esperar('INICIATIVA', 60000);
await new Promise((r) => setTimeout(r, 9000));
for (const t of ['Kaelen, te toca, tirá iniciativa', 'Kaelen, vas vos, atacá con un hechizo', 'el ogro te pega y te hace 7 de daño. Kaelen, qué hacés']) { await c.pedir('oir', { quien: 'Lucas', texto: t }); await esperar('TURNO', 60000); await new Promise((r) => setTimeout(r, 3000)); }
if (real) { const p = c.mesa.c.personaje; console.log('ESTADO', JSON.stringify(p.vida), JSON.stringify(p.espacios)); console.log(c.mesa.c.registro.filter((r) => r.tipo === 'sistema').map((r) => r.texto).join(' | ')); }
await c.pedir('oir', { quien: 'Lucas', texto: 'en esta mesa no se puede usar bola de fuego' }); await new Promise((r) => setTimeout(r, 25000));
console.log('REGLAS', JSON.stringify([c.mesa.c.reglas, c.mesa.c.prohibidos]));
console.log('DIARIO\n' + ia.diario.join('\n'));
process.exit(0);
