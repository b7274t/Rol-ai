// La gente de la mesa, jugada por Gemini: inventa cómo sigue la partida y opina de cómo jugó el personaje.
const T = { type: 'string' }, N = { type: 'number' };
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties) });
const pedir = async (ia, system, texto, esquema, modelos) => JSON.parse((await ia.generar({ modelos, paciencia: 15000, system, contents: [{ role: 'user', parts: [{ text: texto }] }], esquema })).texto);

const charla = (hechos) => hechos.filter((h) => h.tipo !== 'oido').map((h) => `${h.tipo === 'ia' ? 'Bruma' : h.quien}: ${h.texto}`).join('\n');

export async function inventar(ia, hechos, i, total) {
  const { lineas } = await pedir(ia, `Escribís lo que dice la gente en una mesa presencial de D&D en Argentina. Lucas dirige. Ana juega a Tormund, un paladín enano. Tomi juega a Pip, un pícaro mediano. La otra jugadora es Bruma, una maga elfa que busca a su hermana Lía: nunca escribas lo que dice Bruma.
Escribí las próximas 7 líneas, cortas y naturales, como se habla de verdad: se interrumpen, hacen chistes, a veces hablan de otra cosa. Contestale a Bruma si dijo algo. Que Lucas haga avanzar la historia: descripciones, peligros, preguntas y tiradas.
para: "pj" si le hablan a Bruma y tiene que reaccionar; "grupo" si es una pregunta o suceso para todos; "otro" si es de otro jugador; "relato" si Lucas describe; "fuera" si es charla ajena al juego. Entre las 7 tiene que haber al menos dos "pj" (una sin decir su nombre, siguiendo la charla con ella) y una "grupo".
repite: solo en las "pj", cómo se lo volverían a pedir nombrándola si no contesta. Si no, cadena vacía.
pausa: segundos de silencio después, entre 1 y 6; en una sola línea de las 7, 20.`,
  `Tanda ${i + 1} de ${total}. ${i ? 'Lo que pasó hasta ahora:' : 'Empieza la partida: están en la entrada de una mina abandonada.'}\n${charla(hechos).slice(-5000)}`,
  obj({ lineas: { type: 'array', items: obj({ quien: { type: 'string', enum: ['Lucas', 'Ana', 'Tomi'] }, texto: T, para: { type: 'string', enum: ['pj', 'grupo', 'otro', 'relato', 'fuera'] }, repite: T, pausa: N }) } }), 'rapido');
  return lineas.map((l) => ({ ...l, repite: l.para === 'pj' ? l.repite || `Bruma, ¿me escuchás? ${l.texto}` : undefined, sinNombre: l.para === 'pj' && !/bruma/i.test(l.texto), hueco: l.pausa >= 15 }));
}

export const juzgar = (ia, guiones) => pedir(ia, `Evaluás a la jugadora que interpreta a Bruma, una maga elfa curiosa y sarcástica que busca a su hermana Lía, en una mesa de D&D. Sé exigente: compará con una buena jugadora humana. Las líneas ">>> BRUMA" son suyas. Puntajes de 1 a 10.
vida: ¿tiene iniciativa, deseos y opiniones propias, o solo contesta? coherencia: ¿responde a lo que pasó? personaje: ¿suena a Bruma y no a un asistente? naturalidad: ¿habla como alguien en una mesa?
problemas: hasta 5, concretos, con la frase citada. mejoras: hasta 3.`, guiones, obj({ vida: N, coherencia: N, personaje: N, naturalidad: N, problemas: { type: 'array', items: T }, mejoras: { type: 'array', items: T } }), 'jugador');
