// Cuando atacan al personaje: reconoce en la charla el ataque, el total y el daño. Si le pega y cuánto pierde
// lo resuelve la app con la ficha; el modelo solo reacciona, porque solo se equivocaba o tiraba el daño del DM.
import { caActual } from './ficha.js';
import { nombraAlPersonaje, normalizar, NUMEROS, suena } from './comandos.js';

const DECENAS = ['treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const DECENA = new RegExp(`\\b(${DECENAS.join('|')})(?: y (${NUMEROS.slice(1, 10).join('|')}))?\\b`, 'g'), SUELTO = new RegExp(`\\b(${NUMEROS.slice(2, 30).join('|')})\\b`, 'g');
/** "treinta y cinco de daño" → "35 de dano". Deja "uno", que casi siempre es "uno te ataca", y suma "trece más cuatro". */
export const cifras = (texto) => normalizar(texto)
  .replace(DECENA, (_, d, u) => 30 + 10 * DECENAS.indexOf(d) + Math.max(0, NUMEROS.indexOf(u))).replace(SUELTO, (x) => NUMEROS.indexOf(x)).replace(/\b(?:un|uno)(?= (?:punto|de dano|natural))/g, '1')
  .replace(/\b(\d+) del? (?:anos?|animo|danos)\b/g, '$1 de dano').replace(/\bteataca/g, 'te ataca') // el micrófono oye "cinco del año"
  .replace(/\b(\d+) mas (\d+)\b(?: (?:son |es |da |total |igual )?(\d+)\b)?/g, (_, a, b, c) => (c && +c !== +a + +b ? `${+a + +b} ${c}` : +a + +b));

const NN = '(\\d{1,3}(?: (?:y )?\\d{1,3})*)(?! (?!mas)\\w+s\\b)'; // "diecisiete y doce", pero no "dos espadas"
const ARMA = '(?:flecha\\w*|golpe\\w*|tajo|hachazo|lanza|lanzazo|piedra\\w*|zarpazo|mordisco|cuchill\\w+|dardo\\w*|virote|jabalina|espadazo|estocada|punetazo|garrazo|roca|hacha|daga|rayo|bola de fuego)';
const INTENTO = new RegExp(`\\bte (?:ataca\\w*|ataco|dispar\\w+|embist\\w+)\\b|\\b(?:atacarte|dispararte|golpearte|pegarte)\\b|\\bte (?:tira\\w*|tiro|lanza\\w*|lanzo) (?:un|una|el|la|con) ${ARMA}\\b|\\bte (?:tira|tiran|lanza|lanzan|abalanza|viene|vienen|echa)\\w* encima\\b`);
const GOLPE = /\bte (?:pega|pegan|pego|pegaron|golpea|golpean|golpeo|golpearon|muerde|muerden|mordio|impacta|impactan|impacto|hiere|aplasta|patea|rasguña|araña|apuñala|clava (?:el|la|los|las|sus|un|una)(?! mirada| vista| ojos))\b(?! (?:un |una )?(?:grito|susto|abrazo|mirada|vistazo))/;
const TERCERO = new RegExp(`\\b(?:ataca\\w*|ataco|pega|pegan|pego|golpe[ao]\\w*|muerde\\w*|mordio|dispara\\w*|embiste\\w*|apuñala\\w*|impact\\w+|(?:tira|lanza)\\w* (?:un|una|el|la) ${ARMA})\\b(?! (?:un |una )?(?:grito|susto|abrazo|mirada|vistazo))`);
const TE_DA = '(?:pega|pego|da|golpea|impacta|alcanza|acierta|entra|toca|llega)', TU_CA = '(?:tu |la |su |mi )?(?:armadura|ca|c a|sea|cea|ce a|se a|clase de armadura)';
const TOTAL = new RegExp(`\\b${NN} (?:si |no |apenas |tambien )?te ${TE_DA}\\b|\\bte ${TE_DA} (?:con |el |un )*${NN}|\\b${NN} (?:contra|a|para|en|supera|pasa|iguala) ${TU_CA}\\b|\\b(?:contra|supera|pasa|iguala) ${TU_CA} (?:con |un |el )*${NN}`, 'g');
const ANUNCIA = new RegExp(`\\b(?:saque|saco|saca|dio|da|sale|salio|con|total|tiro|tire|tengo|fue|es|ataque(?: de| es de)?)(?: un| una| el)? ${NN}|\\b${NN} (?:natural|de ataque|al ataque|para (?:pegar|golpear|impactar)|(?:le )?(?:pega|impacta|golpea|entra|acierta))\\b`, 'g');
const SOLO = new RegExp(`^(?:(?:uh|eh|ah|uy|a ver|bueno|che|y|son|fueron|es|un|dale|ok|si|creo que|el otro|la otra) )*${NN}(?: puntos)?$`, 'g'), AL_FINAL = new RegExp(`(?<!\\b(?:los|las|son|atacan|otros|unos|de)) ${NN}$`, 'g');
const DANIO = /\b(?:te (?:saco|saca|sacan|hago|hace|hacen|quito|quita|quitan|resto|resta|mete|meto|comes)|recibis|recibes|recibe|sufris|sufres|perdes|pierdes) (?:otros |unos |como |en total )?(\d{1,3})\b(?! (?!puntos)\w+s\b)(?: puntos)?(?: de (?:dano|golpe|vida))?|\b(\d{1,3}) (?:puntos de (?:dano|golpe|vida)|de dano|de vida|puntos|dano)\b/g;
const NO_LE_DUELE = /\b(?:haces|hiciste|hacemos|hicimos|sacaste|cur\w+|recuper\w+|gan\w+|temporal\w*|quedan?|tenes|tenias)\b|\bles? (?:hago|saco|hice|saque|meto|pego|di)\b/;
const CON_VUELTAS = /\b(?:mitad|salvacion|resist\w*|vulnerab\w*|cada|por turno|doble|si (?:pasas|pasaste|fallas|fallaste|no|superas|sacas))\b/;
const JUEGA_OTRO = /(?<!\bte )\b(?:ataco|atacamos|disparo)\b|\bles? (?:pego|doy|tiro|clavo|lanzo|disparo|hago|saco)\b|\byo (?:saque|tengo|hago)\b/; // "ataco al orco, saqué dieciocho"
const OTRO = /\b(?:otro|otra|segundo|segunda|tercer\w*|tambien)\b/, REPREGUNTA = new RegExp(`^(?:y |entonces |pero )*(?:te )?${TE_DA}(?: o no| no)?$`);
const TIPOS = /\b(?:fuego|frio|acido|veneno|necrotico|radiante|psiquico|trueno|relampago|electric\w+|fuerza|contundente|cortante|perforante)\b/;

const numeros = (t, re) => [...t.matchAll(re)].flatMap((m) => m.slice(1).filter(Boolean).flatMap((x) => x.match(/\d+/g).map(Number))).filter((n, i, l) => n <= 60 && l.indexOf(n) === i);
/** "El orco le pega a Bruma", pero no "ataco a la araña que mordió a Bruma". */
function atacaA(t, es) {
  const m = t.match(TERCERO), r = m && t.slice(m.index + m[0].length);
  return !!r && [...r.matchAll(/\b(?:a|contra|hacia|sobre) (\S+)/g)].some((x) => es(x[1]) && !/\b(?:a|al|que)\b/.test(r.slice(0, x.index)));
}

/**
 * golpe: el ataque que viene en curso. ajeno: le habían dado la palabra a otro. Devuelve null si no tiene que ver, o
 * { para: 'ella' | 'quizas' | 'otro', fase, totales, danio }. fase: 'ataque' (falta el total), 'total', 'pega' (falta el daño), 'danio' o 'resta' (hay que calcularlo). La mesa cambia 'total' por 'pega' o 'falla'.
 */
export function leerGolpe(texto, { nombres, otros = [], golpe, ajeno }) {
  let t = cifras(texto);
  const ella = (p) => nombraAlPersonaje(p, nombres) || nombres.some((n) => suena(p, normalizar(n))), companero = (p) => nombraAlPersonaje(p, otros);
  const aElla = atacaA(t, ella), pego = GOLPE.test(t), va = INTENTO.test(t) || pego || aElla, aLaVictima = t.split(' ').some((p, i, l) => l[i - 1] === 'a' && ella(p)), fase = golpe?.fase, espera = fase === 'ataque' || fase === 'pega';
  if (!aElla && JUEGA_OTRO.test(t) && !/\bte\b/.test(t)) return { para: 'otro', deElla: aLaVictima };
  if (companero(t) && !nombraAlPersonaje(t, nombres) && !aElla) return va || espera || atacaA(t, companero) ? { para: 'otro' } : null;
  const para = nombraAlPersonaje(t, nombres) || aElla ? 'ella' : golpe ? (golpe.dudoso ? 'quizas' : 'ella') : ajeno ? 'quizas' : 'ella';

  t = t.split(' ').filter((p) => !nombraAlPersonaje(p, nombres)).join(' ').replace(/ ?\b(?:que haces|que vas a hacer)\b/g, ''); // "Bruma, diecisiete, ¿qué hacés?" es solo un número
  const suyo = !NO_LE_DUELE.test(t) && (va || espera || /\b(?:te|recib\w+|sufr\w+|perdes|pierdes)\b/.test(t) || aLaVictima);
  if (pego) t = t.replace(/\bson (\d{1,3})(?: de)?$/, 'son $1 de dano'); // el micrófono cortó la frase antes de "daño"
  let danio = suyo ? [...t.matchAll(DANIO)].map((m) => Number(m[1] ?? m[2])) : [];
  if (danio.length) t = t.replace(DANIO, '#');
  const otro = OTRO.test(t), dichos = () => [ANUNCIA, SOLO, ...(va ? [AL_FINAL] : [])].map((re) => numeros(t, re)).find((l) => l.length) ?? [];
  let totales = numeros(t, TOTAL);
  if (!totales.length && fase === 'pega' && !otro && !va && !danio.length) danio = NO_LE_DUELE.test(t) ? [] : dichos(); // preguntó cuánto daño y le contestan "siete"
  else if (!totales.length && (va || fase === 'ataque' || (golpe && otro))) totales = dichos();
  if (/\b(?:critico|20 natural|natural 20)\b/.test(t) && (va || espera) && !danio.length) return { para, fase: 'pega', totales: [], critico: true };

  if (danio.length) return { para, fase: CON_VUELTAS.test(t) || /# y \d/.test(t) ? 'resta' : 'danio', totales, danio: danio.reduce((a, b) => a + b, 0) };
  if (totales.length) return { para, fase: 'total', totales };
  if (golpe?.totales?.length && REPREGUNTA.test(t)) return { para, fase: 'total', totales: golpe.totales, repite: true };
  if (pego || (aElla && !/\b(?:ataca|dispara|tira|lanza|embist)/.test(t)) || (fase === 'ataque' && REPREGUNTA.test(t) && !texto.includes('?'))) return { para, fase: 'pega', totales: [] };
  return va ? { para, fase: 'ataque', totales: [] } : null;
}

/** El ataque en curso, si sigue viniendo al caso. */
export const golpeDe = (c) => (c.golpe && Date.now() - c.golpe.t < 60000 ? c.golpe : undefined);
/** Todavía le toca al DM: no es momento de tirar daño ni de lanzar conjuros. */
export const enGolpe = (c) => { const g = golpeDe(c); return g && !g.dudoso && !(g.turno && g.fase !== 'pega') && !(g.contestado && g.fase !== 'pega') ? g : undefined; };
export const pegan = (c, g) => g.totales.filter((n) => n >= caActual(c));

/** Con resistencia o en furia puede ser la mitad: eso no lo resta la app sola. */
export function resiste({ competencias = [], rasgos = [], condiciones = [] }, texto) {
  const tiene = normalizar([...competencias, ...rasgos, ...condiciones].join(' ')), tipo = normalizar(texto).match(TIPOS)?.[0];
  return /\bfuria\b/.test(tiene) || (!!tipo && /resist|inmun/.test(tiene) && tiene.includes(tipo));
}

/** Lo que la app ya resolvió, para que el modelo lo cuente. */
export function hechosDelGolpe(c, g) {
  const ca = caActual(c), { actual, max } = c.personaje.vida, si = pegan(c, g), no = g.totales.filter((n) => n < ca), nuncaTires = 'Ese daño lo tira el DM: no lo tires, no lo calcules y no lo inventes.';
  // Ofrecido siempre, lo gasta en cada golpe: es para cuando está en apuros.
  const escudo = actual <= max / 2 && si.length && si.every((n) => n < ca + 5) && c.personaje.hechizos.some((h) => normalizar(h.nombre) === 'escudo') && Object.values(c.personaje.espacios).some((e) => e.usados < e.max);
  const pasa = {
    ataque: `Te atacan y el DM no dijo cuánto sacó. Preguntale cuánto sacó contra tu armadura de ${ca}. No digas si te pega ni tires nada.`,
    pega: si.length ? `El ataque sacó ${si.join(' y ')} y tu armadura es ${ca}: SÍ TE PEGA${no.length ? ` (el de ${no.join(' y ')} no)` : ''}. Empezá con "Me pega" o "Me da" y preguntale al DM cuánto daño es. ${nuncaTires}${escudo ? ` O frenalo con lanzar_hechizo Escudo, antes de hablar.` : ''}`
      : `Te pegaron${g.critico ? ' con un crítico' : ''} y falta el daño. Empezá con "Me pegó" y preguntale al DM cuánto daño es. ${nuncaTires}`,
    falla: `El ataque sacó ${no.join(' y ')} y tu armadura es ${ca}: NO TE PEGA. Empezá con "No me pega" o "No me da" y seguí con cómo lo esquivás. No tires ni lances nada.`,
    danio: `Recibiste ${g.danio} de daño y ya está descontado: ${actual ? `te quedan ${actual} de ${max}. Reaccioná al golpe en personaje, corto. No uses cambiar_vida ni tires daño por eso.` : 'quedaste en 0 y caés inconsciente. Contá en una oración cómo caés: no podés hacer nada más.'}${/CD \d+/.test(g.salida) && actual ? ` Antes tirá 1d20 más tu salvación de Constitución (${g.salida.match(/CD \d+/)[0]}) para no perder la concentración, y decí el total.` : ''}`,
    resta: 'El DM dijo un daño contra vos que hay que calcular (la mitad, una resistencia o varias partes). Descontalo con cambiar_vida antes de hablar y decí cuánto te saca. No tires ese daño.',
  }[g.fase];
  return `${g.dudoso ? 'Si el ataque es contra vos: ' : ''}${pasa} ${g.turno ? (g.fase === 'pega' || g.fase === 'ataque' ? 'Te preguntan qué hacés, pero primero hay que resolver ese golpe.' : 'Y te preguntan qué hacés: jugá tu turno, con sus tiradas.') : 'No es tu turno: no ataques ni lances conjuros que no sean una reacción.'}`;
}

/** Si el modelo no contesta, igual hay que contestarle al DM. */
export function fraseDelGolpe(c, g) {
  const ca = caActual(c);
  return { ataque: `¿Cuánto sacaste? Tengo ${ca} de armadura.`, falla: `No me pega, tengo ${ca} de armadura.`, pega: 'Me pega. ¿Cuánto daño me hace?',
    danio: c.personaje.vida.actual ? `Me quedan ${c.personaje.vida.actual} puntos de golpe.` : 'Caigo inconsciente.', resta: '¿Cuánto me saca en total?' }[g.fase];
}
