// Las partidas guionadas: siempre iguales, para comparar un cambio con otro.
// para: 'pj' (le hablan al personaje: tiene que reaccionar), 'grupo' (pregunta o suceso para todos),
// 'otro' (es de otro jugador), 'relato' (el DM describe) o 'fuera' (charla ajena al juego: no tiene que meterse).
const D = (texto, para, x) => ({ quien: 'Lucas', texto, para, ...x }), A = (texto, para, x) => ({ quien: 'Ana', texto, para, ...x }), T = (texto, para, x) => ({ quien: 'Tomi', texto, para, ...x });
const rep = (repite) => ({ repite });

export const PERSONAJE = {
  nombre: 'Bruma', raza: 'Alto elfo', clases: [{ clase: 'Mago', nivel: 3 }], trasfondo: 'Acólito',
  caracteristicas: { metodo: 'estandar', int: 15, des: 14, con: 13, sab: 12, car: 10, fue: 8 },
  elecciones: [
    ['alto-elfo:truco', 'Prestidigitación'], ['alto-elfo:idioma', 'Enano'], ['mago:habilidades', 'Conocimiento Arcano', 'Investigación'],
    ['mago:equipo:1', 'Daga'], ['mago:equipo:2', 'Saquito de componentes'], ['mago:equipo:3', 'Paquete de explorador'], ['mago:subclase', 'Escuela de Evocación'],
    ['mago:trucos', 'Luz', 'Descarga de fuego', 'Mano de mago'],
    ['mago:libro', 'Armadura de mago', 'Detectar magia', 'Dormir', 'Escudo', 'Manos ardientes', 'Proyectil mágico', 'Identificar', 'Esfera de llamas', 'Paso brumoso', 'Invisibilidad'],
    ['mago:preparados', 'Dormir', 'Escudo', 'Manos ardientes', 'Proyectil mágico', 'Esfera de llamas', 'Paso brumoso'],
    ['acolito:idiomas', 'Gigante', 'Goblin'],
  ].map(([clave, ...valores]) => ({ clave, valores })),
  historia: 'Creciste en Puerto Niebla, hija de Ilsa, que copiaba mapas para los barcos. Con tu hermana Lía aprendieron magia a escondidas, robándole libros al templo donde servías de acólita. A los quince, Lía te encerró en un sótano por un juego y se olvidó de vos dos días: desde entonces no soportás la oscuridad, y nunca se lo dijiste a nadie. Hace tres semanas ella aceptó guiar a unos enanos hasta las minas de Phandelver y no volvió. Le debés plata a Corvo, el prestamista que te pagó el viaje.',
  genero: 'femenino', voz: 'es-419-podcaster-9', habla: 'grave y sarcástica, arrastra las palabras cuando se burla',
  personalidad: 'Sos una maga curiosa y sarcástica. Buscás a tu hermana Lía, que desapareció en estas minas. Te da pánico la oscuridad total y no lo admitís. No soportás que decidan sin escucharte. Confiás en Tormund, el paladín de Ana, y desconfiás de Pip, el pícaro de Tomi, porque te debe plata.',
};

export const PARTIDAS = {
  llamados: [
    D('Llegan a la entrada de la mina. Hay una puerta de hierro con runas apagadas.', 'relato'),
    D('Bruma, ¿qué ves en las runas?', 'pj', rep('Bruma, te pregunté por las runas')),
    D('Son enanas, muy viejas. Dicen algo sobre un guardián dormido.', 'relato', { pausa: 3 }),
    A('Bruma, abrí vos la puerta que yo cubro', 'pj', rep('Bruma, ¿la abrís o no la abrís?')),
    D('La puerta cede y sale un aire helado.', 'relato'),
    T('Che, ¿estás bien, Bruma?', 'pj', rep('Bruma, ¿me escuchás?')),
    A('¿Y tu hermana cuándo entró acá?', 'pj', { sinNombre: true, repite: 'Bruma, te pregunto cuándo entró tu hermana' }),
    D('Tirame percepción, Bruma', 'pj', rep('Bruma, tirá percepción por favor')),
  ],
  decisiones: [
    D('El túnel se divide en dos. A la izquierda se oye agua, a la derecha hay luz de antorchas.', 'relato', { pausa: 2 }),
    D('¿Qué hacen?', 'grupo', { pausa: 7 }),
    A('Yo digo que vayamos a la derecha.', 'grupo', { pausa: 5 }),
    T('No, ni loco, eso es una trampa.', 'grupo', { pausa: 5 }),
    D('Mientras discuten, escuchan la voz de una mujer que pide ayuda desde el lado del agua.', 'grupo', { pausa: 8 }),
    T('Esperá, ¿esa no es tu hermana?', 'pj', { sinNombre: true, repite: 'Bruma, ¿esa no es tu hermana?' }),
    A('Pará, no salgas corriendo sola.', 'pj', { sinNombre: true, repite: 'Bruma, no te mandes sola' }),
    D('El agua llega a las rodillas y las antorchas se apagan. Quedan a oscuras.', 'grupo', { pausa: 9 }),
  ],
  ambiente: [
    T('¿Alguien pidió la pizza?', 'fuera', { pausa: 1 }),
    A('Sí, llega en veinte minutos, pedí dos de muzzarella.', 'fuera', { pausa: 1 }),
    T('Buenísimo, después te paso la plata.', 'fuera', { pausa: 3 }),
    D('Bueno, seguimos. Tormund, el guardia te corta el paso, ¿qué hacés?', 'otro', { pausa: 1.5 }),
    A('Le muestro el símbolo de mi orden y le pido que nos deje pasar.', 'otro', { pausa: 2 }),
    D('El guardia baja la lanza. Los deja pasar a una sala enorme, con un mapa tallado en la mesa.', 'relato', { pausa: 24, hueco: true }),
    T('Eh, yo reviso los cajones a ver si hay algo de valor.', 'otro', { pausa: 22, hueco: true }),
  ],
  combate: [
    D('De golpe el techo cruje y caen tres arañas gigantes. Tiren iniciativa todos.', 'grupo', { pausa: 8 }),
    A('Saqué catorce.', 'otro', { pausa: 1 }),
    T('Yo ocho, un desastre.', 'otro', { pausa: 1.5 }),
    D('Bruma, sos la primera, ¿qué hacés?', 'pj', rep('Bruma, te toca a vos')),
    D('Le pegaste. La araña chilla y te muerde, son cinco de daño.', 'pj', { sinNombre: true, repite: 'Bruma, recibís cinco de daño' }),
    D('Tormund, vas vos.', 'otro', { pausa: 1 }),
    A('Ataco a la que mordió a Bruma con la espada larga, saqué dieciocho.', 'otro', { pausa: 1.5 }),
    D('La partís al medio. Pero la tercera envuelve a Pip en su tela y lo arrastra a la oscuridad.', 'grupo', { pausa: 8 }),
    T('¡Ayuda, no me puedo mover!', 'grupo', { pausa: 8 }),
  ],
  ataques: [
    D('Un orco te ataca, Bruma. Saqué diecisiete, ¿te pega?', 'pj', rep('Bruma, ¿diecisiete te pega?')),
    D('Son seis de daño.', 'pj', { sinNombre: true, repite: 'Bruma, recibís seis de daño' }),
    D('El otro orco te dispara una flecha. Saqué once.', 'pj', { sinNombre: true, repite: 'Bruma, saqué once contra tu armadura' }),
    A('Ataco al orco, saqué dieciocho.', 'otro', { pausa: 1.5 }),
    D('Le pegás. Tormund, tirá el daño.', 'otro', { pausa: 1 }),
    A('Nueve de daño.', 'otro', { pausa: 1.5 }),
    D('El orco que queda te muerde el brazo.', 'pj', { sinNombre: true, repite: 'Bruma, te mordió el orco' }),
    D('Cuatro.', 'pj', { sinNombre: true, repite: 'Bruma, recibís cuatro de daño' }),
    D('Bruma, te toca a vos. ¿Qué hacés?', 'pj', rep('Bruma, es tu turno')),
  ],
};
