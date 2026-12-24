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
const TURNO = /\b(vas vos|vas tu|te toca|tu turno|turno de|le toca a|dale vos|segui vos|que haces|que hace|que vas a hacer|que decis|que dices|que opinas|que pensas|que piensas|tira|tirate|responde|contesta|y vos)\b/;

/** Devuelve 'pausa' | 'seguir' | 'turno' | 'mencion' | null */
export function detectarComando(texto, nombres) {
  if (!nombraAlPersonaje(texto, nombres)) return null;
  const t = normalizar(texto);
  const partes = nombres.flatMap((n) => normalizar(n).split(' ')).filter(Boolean);
  if (PAUSA.test(t) || CALLA.test(t.split(' ').filter((p) => !partes.some((n) => parecido(p, n))).join(' '))) return 'pausa';
  if (SEGUIR.test(t)) return 'seguir';
  if (NEGADO.test(t)) return 'mencion';
  if (TURNO.test(t)) return 'turno';
  return 'mencion';
}
