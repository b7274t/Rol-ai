export const fichaVacia = () => ({
  nombre: '', apodos: [], especie: '', clase: '', subclase: '', nivel: 1, trasfondo: '', alineamiento: '',
  personalidad: '', historia: '', genero: '', voz: '', habla: '', // habla: cómo suena, para quien le pone la voz
  caracteristicas: { fue: 10, des: 10, con: 10, int: 10, sab: 10, car: 10 },
  ca: 10, velocidad: 30, vida: { actual: 0, max: 0 },
  competencias: [], ataques: [], rasgos: [],
  hechizos: [], espacios: {}, equipo: [],
  // Estado de juego
  recursos: [], dados: [], temporales: 0, condiciones: [], inspiracion: false, concentracion: '', muerte: { exitos: 0, fallos: 0 }, monedas: {},
});

/** Quién es, sin los números: se conserva cuando la ficha se hace de nuevo. */
export const identidad = ({ nombre = '', apodos = [], personalidad = '', historia = '', genero = '', voz = '', habla = '' }) => ({ nombre, apodos, personalidad, historia, genero, voz, habla });

const campanaNueva = (nombre) => ({
  id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, nombre, dm: 'DM', jugadores: [],
  personaje: fichaVacia(), hoja: null, nivel20: '', // hoja: las decisiones del creador; null si la ficha es importada
  reglas: [], prohibidos: [], pendientes: [],
  dados: 'virtual', iniciativa: 5, pausado: false,
  resumen: '', recuerdos: [], registro: [], actualizado: Date.now(),
});

const PREFIJO = 'rol-ia:campana:';

const LIBRO = 'rol-ia:libro:';

/** Guarda cada campaña y cada libro en el celular. `disco` tiene la forma de AsyncStorage. */
export class Almacen {
  constructor(disco) { this.disco = disco; this.campanas = new Map(); this.libros = new Map(); this.cola = Promise.resolve(); }
  async cargar() {
    const todas = await this.disco.getAllKeys(), claves = todas.filter((k) => k.startsWith(PREFIJO));
    for (const k of todas.filter((x) => x.startsWith(LIBRO))) {
      try { const x = JSON.parse(await this.disco.getItem(k)); this.libros.set(x.id, x); } catch (e) { console.warn('Libro ilegible', k); }
    }
    for (const k of claves) {
      try { const c = JSON.parse(await this.disco.getItem(k)); this.campanas.set(c.id, c); } catch (e) { console.warn('Campaña ilegible', k); }
    }
    return this;
  }
  crear(nombre) { const c = campanaNueva(nombre); this.guardar(c); return c; }
  obtener(id) { return this.campanas.get(id); }
  async guardarLibro(x) { await this.disco.setItem(LIBRO + x.id, JSON.stringify(x)); this.libros.set(x.id, x); }
  async borrarLibro(id) { await this.disco.removeItem(LIBRO + id); this.libros.delete(id); }
  lista() {
    return [...this.campanas.values()].sort((a, b) => b.actualizado - a.actualizado)
      .map((c) => ({ id: c.id, nombre: c.nombre, personaje: c.personaje.nombre }));
  }
  /** Las escrituras van en fila, así una vieja nunca pisa a una nueva. */
  guardar(c) {
    c.actualizado = Date.now();
    this.campanas.set(c.id, c);
    const foto = JSON.stringify(c);
    this.cola = this.cola.then(() => this.disco.setItem(PREFIJO + c.id, foto)).catch((e) => console.warn('No se pudo guardar:', e.message));
    return this.cola;
  }
}
