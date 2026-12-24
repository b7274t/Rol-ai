// Una mesa por campaña: escucha, decide cuándo hablar y mantiene la memoria.
import { detectarComando } from './comandos.js';

const LARGO_MAX = 160, CONSERVAR = 70;

export class Mesa {
  constructor({ campana, almacen, jugador, emitir, espera = 3500, esperaDirecta = 1200, entreEvaluaciones = 8000 }) {
    Object.assign(this, { c: campana, almacen, jugador, emitir, espera, esperaDirecta, entreEvaluaciones });
    this.nuevos = [];
    this.directo = false;
    this.mencionado = false;
    this.ocupado = false;
    this.ultimoAudio = 0;
    this.ultimaVoz = 0;
    this.ultimaEvaluacion = 0;
  }

  get nombres() { return [this.c.personaje.nombre, this.c.personaje.nombre.split(' ')[0], ...this.c.personaje.apodos].filter(Boolean); }

  publicar() { this.almacen.guardar(this.c); this.emitir('campana', this.c); }

  anotar(quien, texto, tipo = 'mesa') {
    const r = { t: Date.now(), quien, texto, tipo };
    this.c.registro.push(r);
    return r;
  }

  /** Alguien está hablando (resultado parcial): corre la espera para no interrumpir. */
  hablando() {
    this.ultimoAudio = Date.now();
    if (this.temporizador) this.programar();
  }

  oir({ texto, quien }) {
    texto = String(texto ?? '').trim().slice(0, 2000);
    if (!texto) return;
    quien = String(quien || 'Alguien').slice(0, 40);
    this.ultimoAudio = Date.now();
    this.nuevos.push(this.anotar(quien, texto));

    const comando = detectarComando(texto, this.nombres);
    if (comando === 'pausa') {
      this.c.pausado = true;
      this.directo = this.mencionado = false;
      this.nuevos = [];
      this.cancelar();
      this.emitir('callar');
      return this.publicar();
    }
    if (comando === 'seguir') this.c.pausado = false;
    if (comando === 'turno') { this.c.pausado = false; this.directo = true; }
    if (comando === 'mencion') this.mencionado = true;
    this.publicar();
    this.programar();
  }

  darTurno() { this.c.pausado = false; this.directo = true; this.publicar(); this.programar(0); }

  cancelar() { clearTimeout(this.temporizador); this.temporizador = null; }

  programar(ms = this.directo || this.mencionado ? this.esperaDirecta : this.espera) {
    // Espacia las evaluaciones espontáneas para cuidar el cupo gratuito. Si lo llaman, no espera.
    if (!this.directo) ms = Math.max(ms, this.ultimaEvaluacion + this.entreEvaluaciones - Date.now());
    this.cancelar();
    this.temporizador = setTimeout(() => {
      this.temporizador = null;
      this.pensar().catch((e) => { this.emitir('aviso', e.message); });
    }, ms);
  }

  async pensar() {
    if (this.ocupado) return;
    this.ocupado = true;
    const { directo, mencionado, nuevos } = this;
    this.directo = this.mencionado = false;
    this.nuevos = [];
    try {
      let hablar = directo;
      if (nuevos.length) {
        // En un turno directo no se espera la evaluación para no demorar la respuesta.
        this.ultimaEvaluacion = Date.now();
        const evaluacion = this.jugador.evaluar(this.c, nuevos).then((e) => { this.anotarRegla(e, nuevos); return e; });
        if (directo) evaluacion.catch((e) => console.warn('evaluar:', e.message));
        else hablar = this.quiereHablar((await evaluacion).ganas, mencionado);
      }
      if (hablar && !this.c.pausado) await this.hablar(directo);
      this.compactar(); // en segundo plano, para no demorar el próximo turno
    } finally {
      this.ocupado = false;
      this.emitir('estado', 'escuchando');
      if (this.nuevos.length || this.directo) this.programar();
    }
  }

  /** iniciativa 0: solo habla si lo llaman. 10: interviene ante cualquier motivo. */
  quiereHablar(ganas, mencionado) {
    if (this.c.pausado) return false;
    if (this.c.iniciativa === 0) return mencionado && ganas >= 6;
    let umbral = Math.max(1, 10 - this.c.iniciativa);
    if (Date.now() - this.ultimaVoz < 25000) umbral += 2; // recién habló: que dé lugar
    if (mencionado) umbral = Math.min(umbral, 5);
    return ganas >= Math.min(10, umbral);
  }

  anotarRegla({ regla, prohibe }, nuevos) {
    if (!regla || this.c.reglas.includes(regla)) return;
    // Solo el DM pone reglas. Si no se sabe quién habló, queda para confirmar en la app.
    if (nuevos.every((n) => n.quien === this.c.dm)) this.aceptarRegla({ regla, prohibe });
    else this.c.pendientes.push({ regla, prohibe });
    this.publicar();
  }

  aceptarRegla({ regla, prohibe }) {
    if (regla && !this.c.reglas.includes(regla)) this.c.reglas.push(regla);
    for (const p of prohibe ?? []) if (!this.c.prohibidos.includes(p)) this.c.prohibidos.push(p);
    this.anotar('Sistema', `Regla de la mesa: ${regla}`, 'sistema');
  }

  async hablar(directo) {
    this.emitir('estado', 'pensando');
    const texto = await this.jugador.actuar(this.c, {
      directo,
      alUsar: (herramienta, salida) => {
        // Lo que lee en los libros es para ella; del creador alcanza con cómo quedó.
        if (herramienta !== 'consultar') this.anotar('Sistema', herramienta === 'armar_personaje' ? salida.split('\n').at(-1) : salida, 'sistema');
        this.publicar();
      },
    });
    if (!texto && directo && !this.c.pausado) this.emitir('aviso', 'No supo qué decir. Contale algo de la escena y dale la palabra de nuevo.');
    if (!texto || this.c.pausado) return;
    // Si habla por iniciativa propia, espera un hueco en la conversación (hasta 6 segundos).
    for (let i = 0; !directo && i < 20 && Date.now() - this.ultimoAudio < 1200; i++) await new Promise((r) => setTimeout(r, 300));
    if (this.c.pausado) return;
    this.ultimaVoz = Date.now();
    this.anotar(this.c.personaje.nombre || 'Personaje', texto, 'personaje');
    this.publicar();
    this.emitir('decir', texto);
  }

  async compactar() {
    if (this.resumiendo || this.c.registro.length < LARGO_MAX) return;
    this.resumiendo = true;
    const viejos = this.c.registro.slice(0, -CONSERVAR);
    try {
      const resumen = await this.jugador.resumir(this.c, viejos);
      if (!resumen) return;
      this.c.resumen = resumen;
      this.c.registro.splice(0, viejos.length);
      this.publicar();
    } catch (e) { console.warn('No se pudo resumir, se reintenta después:', e.message); } finally { this.resumiendo = false; }
  }
}
