// Reconoce los comandos de voz. Es código puro: responde al instante y no gasta IA.

export const normalizar = (t) =>
  String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();

function distancia(a, b) {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    fila = nueva;
  }
  return fila[b.length];
}

// Los nombres de fantasía se transcriben mal: se tolera alguna letra cambiada.
function parecido(palabra, nombre) {
  if (palabra === nombre) return true;
  const margen = nombre.length >= 7 ? 2 : nombre.length >= 5 ? 1 : 0;
  return margen > 0 && palabra[0] === nombre[0] && distancia(palabra, nombre) <= margen;
}

// Cómo suena una palabra: el micrófono confunde "Bruma" con "gruma", "plumas" o "guluma".
const sonido = (p) => p.replace(/h/g, '').replace(/qu(?=[ei])|c(?=[aou])|g(?=[aourl])|q/g, 'k').replace(/c(?=[ei])|z|x/g, 's').replace(/ll/g, 'y').replace(/[bvf]/g, 'p').replace(/d/g, 't').replace(/r+/g, 'l').replace(/[nñ]/g, 'm').replace(/(.)\1/g, '$1').replace(/s$/, '');
export function suena(palabra, nombre) {
  const a = sonido(palabra), b = sonido(nombre);
  return b.length >= 4 && Math.abs(a.length - b.length) <= 1 && a.slice(-2) === b.slice(-2) && distancia(a, b) <= (b.length >= 5 ? 2 : 1);
}

export function nombraAlPersonaje(texto, nombres) {
  const palabras = normalizar(texto).split(' ');
  return nombres.some((n) => {
    const partes = normalizar(n).split(' ').filter(Boolean);
    if (!partes.length) return false;
    return palabras.some((_, i) =>
      i + partes.length <= palabras.length && partes.every((p, k) => parecido(palabras[i + k], p)));
  });
}

const PAUSA = /\b(callate|pausa|no hables|deja de hablar)\b/;
// "Silencio" es una orden solo si abre la frase; "hay un silencio sepulcral" es parte del relato.
const CALLA = /^(che |bueno |por favor |podes |hace |haceme |hacer |hagan |guarda |mantene |quedate en |un poco de )*silencio(?! (sepulcral|absoluto|total|incomodo|profundo|mortal|en|de|del)\b)/;
const SEGUIR = /\b(segui jugando|volve a jugar|podes hablar|ya podes|despertate|reanuda)\b/;
const NEGADO = /\b(no te toca|no es tu turno|todavia no)\b/;
const TURNO = /\b([vp]as ?[vgb]os|vas tu|te toca|tu turno|turno de|le toca a|dale vos|segui vos|que haces|que hace|que vas a hacer|que decis|que dices|que opinas|que pensas|que piensas|tira|tirate|tirame|responde|contesta|y vos)\b/;

/** Los nombres propios que hay en la lista de jugadores: "Ana, que juega a Tormund". */
export const companeros = (c) => [...new Set(c.jugadores.join(' ').match(/\p{Lu}\p{L}{2,}/gu))];

/** "Tormund, ¿qué hacés?" le da el turno a otro. "Tormund te pregunta qué hacés", no: habla con alguien. */
export function turnoDeOtro(texto, nombres, otros) {
  const p = normalizar(texto).split(' '), i = p.slice(0, 5).findIndex((x) => otros.some((n) => parecido(x, normalizar(n))));
  return i >= 0 && TURNO.test(p.join(' ')) && !/^(te|le|les|me|se|dice|pregunta|mira)$/.test(p[i + 1]) && !nombraAlPersonaje(texto, nombres);
}

export const NUMEROS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco', 'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve', 'treinta'];
const CANTA = new RegExp(`^(ah |uh |bueno |che |y )?(yo )?((saque|me salio|me dio)( un)? |(?<=yo ))(\\d+|${NUMEROS.join('|')})\\b(?! (de dano|metros|pies))`);
/** "¿Qué hacés?", aunque no la nombren. */
export const preguntaQueHace = (texto) => /\b([vp]as ?[vgb]os|te toca|tu turno|que haces|que vas a hacer)\b/.test(normalizar(texto));

/** "Yo saqué dieciocho": otro canta su tirada. */
export const cantaTirada = (texto, nombres) => CANTA.test(normalizar(texto)) && !texto.includes('?') && !nombraAlPersonaje(texto, nombres);

/** Devuelve 'pausa' | 'seguir' | 'turno' | 'mencion' | 'quizas' (algo que suena como su nombre) | null */
export function detectarComando(texto, nombres) {
  if (!nombraAlPersonaje(texto, nombres)) return normalizar(texto).split(' ').some((p) => nombres.some((n) => suena(p, normalizar(n)))) ? 'quizas' : null;
  const t = normalizar(texto);
  const partes = nombres.flatMap((n) => normalizar(n).split(' ')).filter(Boolean);
  if (PAUSA.test(t) || CALLA.test(t.split(' ').filter((p) => !partes.some((n) => parecido(p, n))).join(' '))) return 'pausa';
  if (SEGUIR.test(t)) return 'seguir';
  if (NEGADO.test(t)) return 'mencion';
  if (TURNO.test(t)) return 'turno';
  return 'mencion';
}
