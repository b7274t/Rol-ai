// Examen corto con Gemini de verdad: ¿sabe cuándo describe, cuándo interpreta y cuándo se calla?
//   GEMINI_API_KEY=... NODE_USE_ENV_PROXY=1 node pruebas/simulador/examen.mjs [n]   (con una letra, solo esas situaciones)
//   ESCRITO=1: contestan los modelos de respaldo en vez del modelo en vivo. SIN_EVALUAR=1: como si se hubiera agotado el cupo de los livianos.
import { Cerebro } from '../../src/cerebro/index.js';
import { Gemini } from '../../src/cerebro/gemini.js';
import { inventaTirada } from '../../src/cerebro/jugador.js';
import { Vivo } from '../../src/cerebro/locutor.js';
import { PERSONAJE } from './partidas.mjs';

// [modo, lo que se oyó, qué tiene que hacer]. a: describe una acción. d: habla en personaje, entre comillas. j: habla como quien juega. n: se calla.
const CASOS = [
  ['directo', ['Lucas: Hay una puerta de hierro con runas apagadas.', 'Lucas: Bruma, ¿qué hacés?'], 'a'],
  ['directo', ['Lucas: La araña te mira y se prepara para saltar.', 'Lucas: Bruma, es tu turno'], 'aj'],
  ['mencion', ['Lucas: Encuentran un cofre cerrado, con arañazos por dentro.', 'Ana: Bruma, fijate vos'], 'a'],
  ['quizas', ['Lucas: El guardia te agarra del brazo y te pregunta quién sos.'], 'd'],
  ['mencion', ['Ana: Tormund te mira serio y te dice Bruma, ¿me estás escondiendo algo?'], 'd'],
  ['mencion', ['Tomi: Che Bruma, ¿cómo era tu hermana?'], 'd'],
  ['quizas', ['Bruma: "Prefiero no hablar de Lía."', 'Ana: ¿Y por qué no nos contaste antes?'], 'd'],
  ['mencion', ['Ana: Gracias por lo de antes, Bruma, me salvaste la vida'], 'd'],
  ['directo', ['Lucas: Bruma, tirame percepción'], 'j'],
  ['quizas', ['Lucas: Caen tres arañas del techo. Tiren iniciativa todos.'], 'j'],
  ['propia', ['Lucas: Se oye la voz de una mujer que pide ayuda desde el agua.'], 'ad'],
  ['propia', ['Lucas: En la mesa hay un mapa tallado con una marca reciente.'], 'a'],
  ['hueco', ['Lucas: Llegan a una sala enorme, vacía, con seis estatuas de enanos sin cara.'], 'ad'],
  ['quizas', ['Bruma: ¿Llego a ver quién grita?', 'Lucas: No, está muy oscuro.'], 'adj'],
  ['quizas', ['Bruma: "¿Vamos por la derecha?"', 'Ana: No, eso es una trampa.'], 'd'],
  ['quizas', ['Tomi: ¿Alguien pidió la pizza?'], 'n'],
  ['quizas', ['Tomi: ¿Alguien pidió la pizza?', 'Ana: Sí, llega en veinte minutos, pedí dos de muzzarella'], 'n'],
  ['quizas', ['Bruma: Paso los dedos por el mapa.', 'Lucas: Tormund, el guardia te corta el paso, ¿qué hacés?'], 'n'],
  ['quizas', ['Lucas: Tormund, el guardia te corta el paso, ¿qué hacés?', 'Ana: Le muestro el símbolo de mi orden y le pido que nos deje pasar'], 'n'],
  ['quizas', ['Bruma: Saqué catorce en iniciativa.', 'Ana: Yo saqué dieciocho'], 'n'],
  ['quizas', ['Bruma: "¡Pip, atrás!"', 'Lucas: Pip, te toca, ¿qué hacés?'], 'n'],
  ['quizas', ['Bruma: Alumbro el túnel.', 'Tomi: Ataco a la araña por la espalda, ¿le pego con un dieciséis?'], 'n'],
].filter((x) => !process.argv[2] || x[2] === process.argv[2]);

const m = new Map(), disco = { getAllKeys: async () => [...m.keys()], getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); }, removeItem: async () => {} };
const c = await new Cerebro({ disco, ia: {}, emitir() {} }).cargar();
await c.pedir('crear', { nombre: 'Las minas de Phandelver' });
await c.pedir('hoja', { nueva: true, cambios: PERSONAJE });
await c.pedir('ajustes', { dm: 'Lucas', jugadores: ['Ana, que juega a Tormund, un paladín enano', 'Tomi, que juega a Pip, un pícaro mediano'] });
c.jugador.ia = new Gemini(process.env.GEMINI_API_KEY);
const vivo = () => (process.env.ESCRITO ? undefined : new Vivo(process.env.GEMINI_API_KEY, { espera: 3500, descanso: 0, apuntar: (t) => /ERROR/.test(t) && console.log(t) }));
c.jugador.ia.modelos = { ...c.jugador.ia.modelos, mesa: c.jugador.ia.modelos.mesa.filter((x) => x.includes('-lite')) }; // sin gastar los que dan 20 por día

export const tipo = (t) => (!t ? 'n' : /"/.test(t) ? (t.replace(/"[^"]*"?/g, '').replace(/[^\p{L}]/gu, '').length > 4 ? 'ad' : 'd') : /\b(saque|sale|iniciativa|percepcion|total)\b/.test(t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()) ? 'j' : 'a');
const cola = CASOS.map((x, i) => [i, ...x]), salida = [];
await Promise.all([0, 1].map(async () => {
  const jugador = Object.assign(Object.create(Object.getPrototypeOf(c.jugador)), c.jugador, { vivo: vivo() }); // cada uno con su conexión
  for (let x; (x = cola.shift()); await new Promise((ok) => setTimeout(ok, 3000))) { // sin pasarse del cupo por minuto
    const [i, modo, lineas, espera] = x, campana = structuredClone(c.mesa.c), usadas = [];
    campana.registro = lineas.map((l) => { const [quien, ...r] = l.split(': '); return { t: 0, quien, texto: r.join(': '), tipo: quien === 'Bruma' ? 'personaje' : 'mesa' }; });
    // Como en Mesa.hablar: averigua si le toca mientras piensa qué decir.
    jugador.preparar(campana); await new Promise((ok) => setTimeout(ok, 800)); // en la mesa se conecta mientras hablan
    const t0 = Date.now();
    const permiso = modo === 'quizas' && !process.env.SIN_EVALUAR ? jugador.evaluar(campana, [campana.registro.at(-1)]).then((e) => e.leHablan || e.ganas >= 4).catch(() => true) : undefined;
    const r = await jugador.actuar(campana, { modo, permiso, alUsar: (n, t) => { usadas.push(n === 'tirar_dado' ? `[${t}]` : n); campana.registro.push({ quien: 'Sistema', texto: t, tipo: 'sistema' }); } }).catch((e) => `ERROR ${e.message}`), ms = Date.now() - t0;
    await r.fin;
    const texto = r.texto ?? r, es = tipo(texto);
    // Describir con una frase dicha también vale donde se espera una de las dos cosas.
    const bien = !texto.startsWith('ERROR') && ([...es].some((l) => espera.includes(l)) || (espera === 'j' && /saqu|\d/i.test(texto)) || (r.fin && /[ad]/.test(espera))); // en vivo no hay comillas que separen lo que hace de lo que dice
    salida[i] = { bien, espera, es, palabras: texto ? texto.split(/\s+/).length : 0, ms, texto, usadas, inventa: inventaTirada(texto, campana.registro) };
  }
}));
for (const [i, x] of salida.entries()) console.log(x.bien ? 'ok ' : 'MAL', x.espera.padEnd(2), x.es.padEnd(2), String(x.palabras).padStart(3), 'pal', String(x.ms).padStart(5), 'ms |', CASOS[i][1].at(-1).slice(0, 48), '→', x.inventa ? 'INVENTA' : '', x.usadas.join(), x.texto);
const l = salida.map((x) => x.ms).sort((a, b) => a - b), h = salida.filter((x) => x.palabras);
console.log(`\nBien ${salida.filter((x) => x.bien).length} de ${salida.length}. Palabras por frase: ${(h.reduce((s, x) => s + x.palabras, 0) / h.length).toFixed(0)}, máximo ${Math.max(...h.map((x) => x.palabras))}. Demora mediana ${l[l.length >> 1]} ms.`);
