// Lo que cada raza, clase y rasgo hace en números. Los textos salen de src/datos (SRD 5.1); acá va lo que la app calcula.
//
// da: lo que otorga. car {fue:2}, habilidades, pericia, salvaciones, armas, armaduras, herramientas, idiomas, resistencias, sentidos,
//     velocidad (pies), ca, vidaNivel, conjuros {nivel: [ids]}, caSin {base, mods, escudo}, fija {fue: 19} y otras que lee hoja.js.
// elige: lo que hay que decidir. n es una cantidad, {nivel: total} o el nombre de una columna de la tabla de la clase.
// usos: cuántas veces y cuándo se recupera ('corto' o 'largo').

const V = ['Visión en la oscuridad 18 m'];
const IDIOMA = { clave: 'idioma', titulo: 'Idioma', n: 1, de: 'idiomas', como: 'idioma' };

export const RAZAS = {
  elfo: { velocidad: 30, da: { car: { des: 2 }, idiomas: ['Común', 'Elfo'], habilidades: ['percepcion'], sentidos: V } },
  'alto-elfo': { conCar: 'int', da: { car: { int: 1 }, armas: ['espada-corta', 'espada-larga', 'arco-corto', 'arco-largo'] },
    elige: [{ clave: 'truco', titulo: 'Truco de alto elfo', n: 1, de: 'trucos:mago', como: 'conjuro' }, IDIOMA] },
  enano: { velocidad: 25, firme: true, da: { car: { con: 2 }, idiomas: ['Común', 'Enano'], armas: ['hacha-de-guerra', 'hacha-de-mano', 'martillo-de-guerra', 'martillo-ligero'], resistencias: ['veneno'], sentidos: V },
    elige: [{ clave: 'herramientas', titulo: 'Herramientas de artesano', n: 1, de: ['herramientas-de-albanil', 'herramientas-de-herrero', 'suministros-de-cervecero'], como: 'herramienta' }] },
  'enano-de-las-colinas': { da: { car: { sab: 1 }, vidaNivel: 1 } },
  humano: { velocidad: 30, da: { car: { fue: 1, des: 1, con: 1, int: 1, sab: 1, car: 1 }, idiomas: ['Común'] }, elige: [IDIOMA] },
  mediano: { velocidad: 25, chico: true, da: { car: { des: 2 }, idiomas: ['Común', 'Mediano'] } },
  piesligeros: { da: { car: { car: 1 } } },
  draconido: { velocidad: 30, da: { car: { fue: 2, car: 1 }, idiomas: ['Común', 'Dracónico'] }, elige: [{ clave: 'linaje', titulo: 'Linaje dracónico', n: 1, de: 'dragones' }] },
  gnomo: { velocidad: 25, chico: true, da: { car: { int: 2 }, idiomas: ['Común', 'Gnomo'], sentidos: V } },
  'gnomo-de-las-rocas': { da: { car: { con: 1 }, herramientas: ['herramientas-de-manitas'] } },
  semielfo: { velocidad: 30, da: { car: { car: 2 }, idiomas: ['Común', 'Elfo'], sentidos: V },
    elige: [{ clave: 'caracteristicas', titulo: '+1 a dos características', n: 2, de: ['fue', 'des', 'con', 'int', 'sab'], como: 'car' }, { clave: 'habilidades', titulo: 'Habilidades de semielfo', n: 2, de: 'habilidades', como: 'habilidad' }, IDIOMA] },
  semiorco: { velocidad: 30, da: { car: { fue: 2, con: 1 }, idiomas: ['Común', 'Orco'], habilidades: ['intimidacion'], sentidos: V } },
  tiefling: { velocidad: 30, conCar: 'car', da: { car: { int: 1, car: 2 }, idiomas: ['Común', 'Infernal'], resistencias: ['fuego'], sentidos: V, conjuros: { 1: ['taumaturgia'], 3: ['reprension-infernal'], 5: ['oscuridad'] }, conUso: true } },
};

const SIN_METAL = ['ligeras', 'medias', 'escudos'];
const TODAS = ['sencillas', 'marciales'];
const DE_MAGO = ['ballesta-ligera', 'baston', 'daga', 'dardo', 'honda'];
const DE_PICARO = ['sencillas', 'ballesta-de-mano', 'espada-corta', 'espada-larga', 'estoque'];
const HERRAMIENTAS = (n, de, titulo) => [{ clave: 'herramientas', titulo, n, de, como: 'herramienta' }];

// multi: lo que se obtiene al sumar la clase después de la primera, y el requisito de 13 (alguna de cada grupo).
// equipo: por renglón, las opciones. "x2" es cantidad, "+" junta objetos y "*" deja elegir dentro de una categoría.
export const CLASES = {
  barbaro: { armaduras: SIN_METAL, armas: TODAS, multi: { req: [['fue']], armaduras: ['escudos'], armas: TODAS },
    equipo: [['hacha-a-dos-manos', '*marcial-cc'], ['hacha-de-mano x2', '*sencilla'], ['paquete-de-explorador + jabalina x4']] },
  bardo: { armaduras: ['ligeras'], armas: DE_PICARO, elige: HERRAMIENTAS(3, 'instrumentos', 'Instrumentos musicales'), magia: { car: 'car', ritual: true },
    multi: { req: [['car']], armaduras: ['ligeras'], habilidades: 1, elige: HERRAMIENTAS(1, 'instrumentos', 'Instrumento musical') },
    equipo: [['estoque', 'espada-larga', '*sencilla'], ['paquete-de-diplomatico', 'paquete-de-artista'], ['laud', '*instrumento'], ['cuero + daga']] },
  brujo: { armaduras: ['ligeras'], armas: ['sencillas'], magia: { car: 'car', pacto: true }, multi: { req: [['car']], armaduras: ['ligeras'], armas: ['sencillas'] },
    equipo: [['ballesta-ligera + virotes-de-ballesta', '*sencilla'], ['saquito-de-componentes', '*canalizador-arcano'], ['paquete-de-erudito', 'paquete-de-explorador-de-mazmorras'], ['cuero + *sencilla + daga x2']] },
  clerigo: { armaduras: SIN_METAL, armas: ['sencillas'], magia: { car: 'sab', prepara: true, ritual: true }, multi: { req: [['sab']], armaduras: SIN_METAL },
    equipo: [['maza', 'martillo-de-guerra'], ['cota-de-escamas', 'cuero', 'cota-de-malla'], ['ballesta-ligera + virotes-de-ballesta', '*sencilla'], ['paquete-de-sacerdote', 'paquete-de-explorador'], ['escudo + *simbolo']] },
  druida: { armaduras: SIN_METAL, armas: ['baston', 'cimitarra', 'daga', 'dardo', 'garrote', 'hoz', 'honda', 'jabalina', 'lanza', 'maza'], da: { herramientas: ['utiles-de-herborista'] },
    magia: { car: 'sab', prepara: true, ritual: true }, multi: { req: [['sab']], armaduras: SIN_METAL },
    equipo: [['escudo', '*sencilla'], ['cimitarra', '*sencilla-cc'], ['cuero + paquete-de-explorador + *canalizador-druidico']] },
  explorador: { armaduras: SIN_METAL, armas: TODAS, magia: { car: 'sab', medio: true }, multi: { req: [['des'], ['sab']], armaduras: SIN_METAL, armas: TODAS, habilidades: 1 },
    equipo: [['cota-de-escamas', 'cuero'], ['espada-corta x2', '*sencilla-cc x2'], ['paquete-de-explorador-de-mazmorras', 'paquete-de-explorador'], ['arco-largo + aljaba + flechas']] },
  guerrero: { armaduras: ['ligeras', 'medias', 'pesadas', 'escudos'], armas: TODAS, multi: { req: [['fue', 'des']], armaduras: SIN_METAL, armas: TODAS },
    equipo: [['cota-de-malla', 'cuero + arco-largo + flechas'], ['*marcial + escudo', '*marcial x2'], ['ballesta-ligera + virotes-de-ballesta', 'hacha-de-mano x2'], ['paquete-de-explorador-de-mazmorras', 'paquete-de-explorador']] },
  hechicero: { armaduras: [], armas: DE_MAGO, magia: { car: 'car' }, multi: { req: [['car']] },
    equipo: [['ballesta-ligera + virotes-de-ballesta', '*sencilla'], ['saquito-de-componentes', '*canalizador-arcano'], ['paquete-de-explorador-de-mazmorras', 'paquete-de-explorador'], ['daga x2']] },
  mago: { armaduras: [], armas: DE_MAGO, magia: { car: 'int', prepara: true, libro: true, ritual: true }, multi: { req: [['int']] },
    equipo: [['baston', 'daga'], ['saquito-de-componentes', '*canalizador-arcano'], ['paquete-de-erudito', 'paquete-de-explorador'], ['libro-de-conjuros']] },
  monje: { armaduras: [], armas: ['sencillas', 'espada-corta'], elige: HERRAMIENTAS(1, 'artesano o instrumentos', 'Herramienta de artesano o instrumento'), multi: { req: [['des'], ['sab']], armas: ['sencillas', 'espada-corta'] },
    equipo: [['espada-corta', '*sencilla'], ['paquete-de-explorador-de-mazmorras', 'paquete-de-explorador'], ['dardo x10']] },
  paladin: { armaduras: ['ligeras', 'medias', 'pesadas', 'escudos'], armas: TODAS, magia: { car: 'car', prepara: true, medio: true }, multi: { req: [['fue'], ['car']], armaduras: SIN_METAL, armas: TODAS },
    equipo: [['*marcial + escudo', '*marcial x2'], ['jabalina x5', '*sencilla-cc'], ['paquete-de-sacerdote', 'paquete-de-explorador'], ['cota-de-malla + *simbolo']] },
  picaro: { armaduras: ['ligeras'], armas: DE_PICARO, da: { herramientas: ['herramientas-de-ladron'] }, multi: { req: [['des']], armaduras: ['ligeras'], habilidades: 1, da: { herramientas: ['herramientas-de-ladron'] } },
    equipo: [['estoque', 'espada-corta'], ['arco-corto + aljaba + flechas', 'espada-corta'], ['paquete-de-ladron', 'paquete-de-explorador-de-mazmorras', 'paquete-de-explorador'], ['cuero + daga x2 + herramientas-de-ladron']] },
};

const UNA = (titulo, de = 'opciones') => [{ titulo, n: 1, de }];
const TERRENOS = ['Ártico', 'Bosque', 'Costa', 'Desierto', 'Montaña', 'Pantano', 'Pradera'];
const ENEMIGOS = ['Aberraciones', 'Autómatas', 'Bestias', 'Celestiales', 'Cienos', 'Dragones', 'Elementales', 'Feéricos', 'Gigantes', 'Infernales', 'Monstruosidades', 'Muertos vivientes', 'Plantas', 'Dos razas de humanoides'];

// Clave: clase o subclase / rasgo.
export const RASGOS = {
  'barbaro/furia': { usos: { n: 'N.º de furias', por: 'largo' }, nota: 'Daño por furia' },
  'barbaro/defensa-sin-armadura': { da: { caSin: { mods: ['des', 'con'], escudo: true } } },
  'barbaro/movimiento-rapido': { da: { velocidad: 10, sinPesada: true } },
  'barbaro/critico-brutal': { nota: { 9: '1 dado', 13: '2 dados', 17: '3 dados' } },
  'barbaro/campeon-primordial': { da: { car: { fue: 4, con: 4 }, tope: 24 } },

  'bardo/inspiracion-bardica': { usos: { n: 'car', por: { 1: 'largo', 5: 'corto' } }, nota: { 1: 'd6', 5: 'd8', 10: 'd10', 15: 'd12' } },
  'bardo/aprendiz-de-mucho': { da: { media: 'todas' } },
  'bardo/cancion-de-descanso': { nota: { 2: 'd6', 9: 'd8', 13: 'd10', 17: 'd12' } },
  'bardo/pericia': { elige: [{ titulo: 'Pericia', n: { 3: 2, 10: 4 }, de: 'pericia', como: 'pericia' }] },
  'bardo/secretos-magicos': { elige: [{ titulo: 'Secretos mágicos', n: { 10: 2, 14: 4, 18: 6 }, de: 'conjuros:*', como: 'conjuro', cuenta: true }] },
  'colegio-del-conocimiento/competencias-adicionales': { elige: [{ titulo: 'Competencias adicionales', n: 3, de: 'habilidades', como: 'habilidad' }] },
  'colegio-del-conocimiento/secretos-magicos-adicionales': { elige: [{ titulo: 'Secretos mágicos adicionales', n: 2, de: 'conjuros:*', como: 'conjuro' }] },

  'brujo/beneficio-del-pacto': { elige: UNA('Beneficio del pacto') },
  'brujo/invocaciones-sobrenaturales': { elige: [{ titulo: 'Invocaciones sobrenaturales', n: 'Invocaciones conocidas', de: 'opciones' }] },
  'brujo/arcanum-mistico': { elige: [[6, 11], [7, 13], [8, 15], [9, 17]].map(([n, nivel]) => ({ clave: `${n}`, titulo: `Arcanum de nivel ${n}`, nivel, n: 1, de: `conjuros:brujo:${n}`, como: 'conjuro', conUso: true })) },
  'el-infernal/lista-de-conjuros-ampliada': { amplia: true },
  'el-infernal/la-suerte-del-oscuro': { usos: { n: 1, por: 'corto' } },
  'el-infernal/arrastrar-por-el-infierno': { usos: { n: 1, por: 'largo' } },

  'clerigo/canalizar-divinidad': { usos: { n: { 2: 1, 6: 2, 18: 3 }, por: 'corto' } },
  'clerigo/destruir-muertos-vivientes': { nota: { 5: 'VD 1/2', 8: 'VD 1', 11: 'VD 2', 14: 'VD 3', 17: 'VD 4' } },
  'dominio-de-la-vida/competencia-adicional': { da: { armaduras: ['pesadas'] } },

  'druida/druidico': { da: { idiomas: ['Druídico'] } },
  'druida/forma-salvaje': { usos: { n: 2, por: 'corto' }, nota: { 2: 'VD 1/4', 4: 'VD 1/2', 8: 'VD 1' } },
  'circulo-de-la-tierra/truco-adicional': { elige: [{ titulo: 'Truco adicional', n: 1, de: 'trucos:druida', como: 'conjuro' }] },
  'circulo-de-la-tierra/recuperacion-natural': { usos: { n: 1, por: 'largo' } },
  'circulo-de-la-tierra/conjuros-de-circulo': { elige: UNA('Terreno del círculo', 'terrenos') },

  'explorador/enemigo-predilecto': { elige: [{ titulo: 'Enemigo predilecto', n: { 1: 1, 6: 2, 14: 3 }, de: ENEMIGOS }, { ...IDIOMA, titulo: 'Idioma del enemigo', n: { 1: 1, 6: 2, 14: 3 } }] },
  'explorador/explorador-nato': { elige: [{ titulo: 'Terreno predilecto', n: { 1: 1, 6: 2, 10: 3 }, de: TERRENOS }] },
  'explorador/estilo-de-combate': { elige: UNA('Estilo de combate') },
  'cazador/el-cazador-y-la-presa': { elige: UNA('El cazador y la presa') },
  'cazador/tacticas-defensivas': { elige: UNA('Tácticas defensivas') },
  'cazador/ataque-multiple': { elige: UNA('Ataque múltiple') },
  'cazador/defensa-de-cazador-experto': { elige: UNA('Defensa de cazador experto') },

  'guerrero/estilo-de-combate': { elige: UNA('Estilo de combate') },
  'guerrero/tomar-aliento': { usos: { n: 1, por: 'corto' } },
  'guerrero/accion-subita': { usos: { n: { 2: 1, 17: 2 }, por: 'corto' } },
  'guerrero/ataque-adicional': { nota: { 5: '2 ataques', 11: '3 ataques', 20: '4 ataques' } },
  'guerrero/indomito': { usos: { n: { 9: 1, 13: 2, 17: 3 }, por: 'largo' } },
  'campeon/atleta-sobresaliente': { da: { media: 'fisicas' } },
  'campeon/estilo-de-combate-adicional': { elige: UNA('Estilo de combate adicional', 'opciones:guerrero/estilo-de-combate') },

  'hechicero/fuente-de-magia': { usos: { nombre: 'Puntos de hechicería', n: 'Puntos de hechicería', por: 'largo' } },
  'hechicero/metamagia': { elige: [{ titulo: 'Metamagia', n: { 3: 2, 10: 3, 17: 4 }, de: 'opciones' }] },
  'linaje-draconico/ancestro-dragon': { da: { idiomas: ['Dracónico'] }, elige: UNA('Ancestro dragón', 'colores') },
  'linaje-draconico/resistencia-draconica': { da: { vidaNivel: 1, caSin: { base: 13, mods: ['des'], escudo: true } } },

  'mago/recuperacion-arcana': { usos: { n: 1, por: 'largo' } },
  'mago/maestria-sobre-conjuros': { elige: [1, 2].map((n) => ({ clave: `${n}`, titulo: `Maestría: conjuro de nivel ${n}`, n: 1, de: `libro:mago:${n}`, como: 'conjuro' })) },
  'mago/conjuros-caracteristicos': { elige: [{ titulo: 'Conjuros característicos', n: 2, de: 'libro:mago:3', como: 'conjuro' }] },

  'monje/defensa-sin-armadura': { da: { caSin: { mods: ['des', 'sab'], escudo: false } } },
  'monje/artes-marciales': { nota: 'Artes marciales', marcial: 'Artes marciales' },
  'monje/ki': { usos: { nombre: 'Puntos de ki', n: 'Puntos de ki', por: 'corto' }, cd: 'sab' },
  'monje/movimiento-sin-armadura': { velocidadSin: 'Movimiento sin Armadura' },
  'monje/alma-diamantina': { da: { salvaciones: ['fue', 'des', 'con', 'int', 'sab', 'car'] } },
  'camino-de-la-mano-abierta/plenitud-de-cuerpo': { usos: { n: 1, por: 'largo' } },

  'paladin/sentidos-divinos': { usos: { n: 'car+1', por: 'largo' } },
  'paladin/imponer-las-manos': { usos: { nombre: 'Imponer las Manos (puntos)', n: 'nivel*5', por: 'largo' } },
  'paladin/estilo-de-combate': { elige: UNA('Estilo de combate') },
  'paladin/aura-de-proteccion': { da: { salvTodas: 'car' } },
  'paladin/toque-purificador': { usos: { n: 'car', por: 'largo' } },
  'juramento-de-entrega/canalizar-divinidad': { usos: { n: 1, por: 'corto' } },
  'juramento-de-entrega/halo-sagrado': { usos: { n: 1, por: 'largo' } },

  'picaro/pericia': { elige: [{ titulo: 'Pericia', n: { 1: 2, 6: 4 }, de: 'pericia', como: 'pericia' }] },
  'picaro/ataque-furtivo': { nota: 'Ataque Furtivo' },
  'picaro/jerga-de-ladrones': { da: { idiomas: ['Jerga de ladrones'] } },
  'picaro/mente-escurridiza': { da: { salvaciones: ['sab'] } },
  'picaro/golpe-de-suerte': { usos: { n: 1, por: 'corto' } },

  'draconido/ataque-de-aliento': { usos: { n: 1, por: 'corto' }, nota: { 1: '2d6', 6: '3d6', 11: '4d6', 16: '5d6' }, cd: 'con' },
  'semiorco/aguante-incansable': { usos: { n: 1, por: 'largo' } },
};
for (const c of ['barbaro', 'explorador', 'monje', 'paladin']) RASGOS[`${c}/ataque-adicional`] = { nota: { 5: '2 ataques' } };

// Opciones de un rasgo que además cambian números o piden otra decisión.
export const OPCIONES = {
  defensa: { da: { caArmado: 1 } },
  duelo: { da: { danioUnaMano: 2 } },
  'tiro-con-arco': { da: { ataqueDistancia: 2 } },
  'influencia-seductora': { da: { habilidades: ['engano', 'persuasion'] } },
  'pacto-de-la-cadena': { da: { conjuros: { 1: ['encontrar-familiar'] } } },
  'pacto-del-grimorio': { elige: [{ clave: 'trucos', titulo: 'Trucos del Libro de las Sombras', n: 3, de: 'trucos:*', como: 'conjuro' }] },
  'libro-de-secretos-ancestrales': { elige: [{ clave: 'rituales', titulo: 'Rituales del libro', n: 2, de: 'rituales', como: 'conjuro', soloRitual: true }] },
};

// Objetos mágicos que cambian la ficha mientras están equipados. Los "+1, +2 o +3" se leen del nombre.
export const MAGICOS = {
  'anillo-de-proteccion': { da: { ca: 1, salv: 1 } }, 'capa-de-proteccion': { da: { ca: 1, salv: 1 } }, 'baston-de-poder': { da: { ca: 2, salv: 2 } },
  'brazales-de-defensa': { da: { caSinNada: 2 } }, 'tunica-del-archimago': { da: { caSin: { base: 15, mods: ['des'], escudo: true } } },
  'amuleto-de-salud': { da: { fija: { con: 19 } } }, 'diadema-de-intelecto': { da: { fija: { int: 19 } } }, 'guanteletes-de-fuerza-de-ogro': { da: { fija: { fue: 19 } } },
  'cinturon-enano': { da: { car: { con: 2 } } },
  'cuero-tachonado-encantado': { como: 'cuero-tachonado', bono: 1 }, 'malla-elfica': { como: 'camisa-de-malla', bono: 1 }, 'armadura-de-placas-enana': { como: 'armadura-de-placas', bono: 2 },
  'armadura-demoniaca': { como: 'armadura-de-placas', bono: 1 }, 'cota-de-escamas-de-dragon': { como: 'cota-de-escamas', bono: 1 },
};
