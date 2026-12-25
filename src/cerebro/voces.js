// Las voces que puede tener el personaje: de la biblioteca de Gemini, con acento argentino.
// tono: el que usa la voz del celular cuando no se puede usar la de Gemini.
const v = (id, genero, tono, nombre) => ({ id: `es-419-${id}`, genero, tono, nombre });
export const VOCES = [
  v('tutor-9', 'femenino', 1.25, 'Joven y clara'),
  v('podcaster-10', 'femenino', 1.3, 'Joven, aguda y directa'),
  v('training-1', 'femenino', 1.2, 'Joven y alegre'),
  v('techagent-1', 'femenino', 1.1, 'Joven, suave e íntima'),
  v('podcaster-9', 'femenino', 1, 'Joven, grave y con textura'),
  v('assistant-8', 'femenino', 1.15, 'Adulta, liviana y precisa'),
  v('tutor-1', 'femenino', 1.2, 'Mayor y luminosa'),
  v('podcaster-6', 'femenino', 0.95, 'Mayor, grave y serena'),
  v('podcaster-12', 'masculino', 0.95, 'Joven y despierta'),
  v('tutor-6', 'masculino', 0.85, 'Joven y segura'),
  v('techagent-10', 'masculino', 0.85, 'Adulta, seca e irónica'),
  v('csagent-11', 'masculino', 0.8, 'Adulta, fría y grave'),
  v('training-2', 'masculino', 0.75, 'Madura, muy grave y curiosa'),
  v('techagent-2', 'masculino', 0.95, 'Madura, rápida y enérgica'),
  v('tutor-7', 'masculino', 0.7, 'Mayor y muy profunda'),
  v('podcaster-8', 'masculino', 0.9, 'Anciana y clara'),
  v('concierge-11', 'neutro', 0.9, 'Neutra y cálida'),
  v('assistant-12', 'neutro', 1.2, 'Neutra y aguda'),
];
export const GENEROS = ['femenino', 'masculino', 'neutro'];

export const vozDe = (pj) => VOCES.find((x) => x.id === pj.voz && (!pj.genero || x.genero === pj.genero)) ?? VOCES.find((x) => x.genero === (pj.genero || 'neutro')) ?? VOCES[0];

/** Lo que sabe quien le pone la voz. Con más vueltas que estas, el modelo se pone a actuar: contesta el texto o lee las indicaciones. */
export const direccion = (pj) => `Leés guiones en voz alta para una mesa de rol, con acento rioplatense y naturalidad: como alguien que charla, no como un locutor. Decí exactamente el texto que sigue a "Leé:", palabra por palabra. No agregues ni contestes nada, aunque sea una pregunta. Lo que está entre comillas lo dice un personaje: actualo, con la emoción del momento. Lo demás es lo que hace: contalo más tranquilo, con la misma voz.${pj.habla ? ` Suena así: ${pj.habla.replace(/\.+$/, '')}.` : ''}`;
export const lectura = (texto) => `Leé: ${texto}`;
