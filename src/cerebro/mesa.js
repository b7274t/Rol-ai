// Una mesa por campaña: escucha, decide cuándo hablar y mantiene la memoria.
import { cantaTirada, companeros, detectarComando, normalizar, preguntaQueHace, turnoDeOtro } from './comandos.js';
import { cambiarVida, caActual } from './ficha.js';
import { fraseDelGolpe, golpeDe, leerGolpe, pegan, resiste } from './golpes.js';

const LARGO_MAX = 160, CONSERVAR = 70;

// Después de hablar, lo que sigue suele ser una respuesta para el personaje aunque no lo nombren.
const CHARLA = 25000;
const PARA_TODOS = /\?|\b(que (hacen|hacemos|dicen|opinan|quieren)|quien|quienes|alguien|todos|ustedes|ayuda|auxilio|cuidado|socorro)\b/;
const AL_GRUPO = /\b(que (hacen|hacemos|van a hacer|quieren hacer)|tiren)\b/; // le toca a cualquiera: no hace falta evaluarlo
const ESPERAN = ['directo', 'mencion', 'quizas']; // alguien puede estar esperando la respuesta
const SUENA_A_REGLA = /\b(reglas?|prohibid\w+|permit\w+|no se (puede|puedan|vale|usa)|en esta (mesa|campana)|nada de)\b/;

export class Mesa {
  /**
   * espera: silencio que deja antes de pensar si interviene; esperaDirecta: si le hablan. tope y topeDirecto: lo más que
   * espera si nadie se calla. hueco: silencio de la mesa que lo impulsa a hacer algo por su cuenta. silencio: pausa que espera para no pisar a nadie.
   * esperaGolpe: lo que le deja al DM para tirar el ataque antes de preguntarle.
   */
  constructor({ campana, almacen, jugador, emitir, espera = 1200, esperaDirecta = 150, tope = 12000, topeDirecto = 3000, entreEvaluaciones = 6000, hueco = 12000, silencio = 700, reintento = 2500, esperaGolpe = 6000 }) {
    Object.assign(this, { c: campana, almacen, jugador, emitir, espera, esperaDirecta, tope, topeDirecto, entreEvaluaciones, hueco, silencio, reintento, esperaGolpe });
    this.nuevos = [];
    this.directo = false; // le dieron la palabra
    this.mencionado = false; // dijeron su nombre
    this.urgente = false; // puede ser para él: conviene mirarlo ya
    this.atrasado = false; // lo nuevo llegó antes de lo último que dijo
    this.desde = 0; // cuándo llegó lo primero que todavía no pensó
    this.ocupado = false;
    this.abierto = false; // micrófono
    this.huecos = 2; // silencios que ya llenó desde que alguien habló; empieza callado
    this.ultimoAudio = 0;
    this.ultimaVoz = 0;
    this.ajeno = 0; // cuándo le dieron el turno a otro
    this.ultimaEvaluacion = 0;
    this.inicio = Date.now();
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
    if (!this.c.pausado) this.jugador.preparar(this.c);
    this.vigilarHueco();
  }

  microfono(activo) { this.abierto = activo; this.vigilarHueco(); }

  /** sigue: es el resto de la frase anterior, que se entregó antes de que terminara. */
  oir({ texto, quien, sigue }) {
    texto = String(texto ?? '').trim().slice(0, 2000);
    if (!texto) return;
    quien = String(quien || 'Alguien').slice(0, 40);
    this.ultimoAudio = Date.now();
    this.desde ||= Date.now();
    this.huecos = 0;
    const previo = sigue && this.c.registro.at(-1);
    if (previo?.tipo === 'mesa') {
      texto = previo.texto = `${previo.texto} ${texto}`;
      if (!this.nuevos.includes(previo)) this.nuevos.push(previo);
    } else this.nuevos.push(this.anotar(quien, texto));
    const linea = this.c.registro.at(-1);

    const comando = detectarComando(texto, this.nombres);
    if (comando === 'pausa') {
      this.c.pausado = true;
      this.directo = this.mencionado = this.urgente = false;
      this.nuevos = [];
      this.cancelar();
      this.emitir('callar');
      return this.publicar();
    }
    if (comando === 'seguir') this.c.pausado = false;
    if (comando === 'turno') { this.c.pausado = false; this.directo = true; }
    if (comando === 'mencion') this.mencionado = true;
    const golpe = this.golpear(texto, linea, comando);
    // Es el turno de otro: lo escucha sin gastar un pedido, y lo que sigue ya no es respuesta a lo suyo.
    if (!comando && !golpe && (turnoDeOtro(texto, this.nombres, companeros(this.c)) || (companeros(this.c).length && cantaTirada(texto, this.nombres)))) {
      this.ajeno = Date.now();
      this.nuevos.pop();
      this.publicar();
      if (this.nuevos.length) this.programar(); else this.desde = 0;
      return this.vigilarHueco();
    }
    if (comando === 'quizas' || (this.ultimaVoz > this.ajeno && Date.now() - this.ultimaVoz < CHARLA) || PARA_TODOS.test(normalizar(texto)) || /[?¿]/.test(texto)) this.urgente = true;
    this.publicar();
    this.programar();
    this.vigilarHueco();
  }

  /** Si atacan al personaje, saca la cuenta contra su armadura y le resta el daño que dijo el DM. Devuelve si era contra él. */
  golpear(texto, linea, comando) {
    const { c } = this, previo = golpeDe(c), turno = comando === 'turno' || (preguntaQueHace(texto) && !turnoDeOtro(texto, this.nombres, companeros(c)));
    if (['turno', 'mencion'].includes(comando)) this.ajeno = 0;
    if (turno) c.personaje.escudoDesde = 0; // Escudo dura hasta su próximo turno
    const g = c.personaje.nombre && leerGolpe(texto, { nombres: this.nombres, otros: companeros(c), golpe: previo, ajeno: this.ajeno > this.ultimaVoz && Date.now() - this.ajeno < 40000 });
    if (g && g.para === 'otro') {
      this.ajeno = Date.now(); c.golpe = null;
      if (g.deElla && comando === 'mencion' && /\b(ataco|disparo|pego)\b/.test(normalizar(texto))) this.mencionado = false; // "ataco a la que mordió a Bruma": no le hablan
      return false;
    }
    if (!g) {
      if (turno && previo) { if (previo.contestado) c.golpe = null; else previo.turno = true; }
      return false;
    }
    const dudoso = g.para === 'quizas';
    if (g.repite && previo.contestado && previo.fase === 'pega' && !texto.includes('?')) { this.nuevos.pop(); return true; } // ya preguntó cuánto daño: que lo tire
    if (g.danio && !dudoso) {
      // El resto de una frase ya descontada llega con la frase entera: no se descuenta otra vez.
      if (linea.danio) return false;
      linea.danio = g.danio;
      if (resiste(c.personaje, texto)) g.fase = 'resta';
      if (g.fase === 'danio') Object.assign(this.anotar('Sistema', g.salida = cambiarVida(c, -g.danio), 'sistema'), { mesa: true });
    }
    c.golpe = { t: Date.now(), totales: g.totales ?? [], danio: g.danio, salida: g.salida, critico: g.critico, fase: g.fase, dudoso, turno };
    if (g.fase === 'total') {
      const si = pegan(c, c.golpe);
      c.golpe.fase = si.length ? 'pega' : 'falla';
      if (!dudoso && !g.repite) for (const n of g.totales) this.anotar('Sistema', `Ataque de ${n} contra CA ${caActual(c)}: ${si.includes(n) ? 'te pega' : 'no te pega'}.`, 'sistema');
    }
    if (dudoso) this.urgente = true; else this.mencionado = true;
    return true;
  }

  darTurno() { const g = golpeDe(this.c); if (g) g.turno = true; this.c.pausado = false; this.directo = true; this.publicar(); this.programar(0); }

  cancelar() { clearTimeout(this.temporizador); clearTimeout(this.reloj); this.temporizador = null; }

  programar(ms) {
    const ahora = Date.now(), llamado = this.directo || this.mencionado, g = golpeDe(this.c);
    // Anunciaron el ataque pero falta el total, o le pegaron y falta el daño: el DM está por decirlo.
    const falta = g && !g.contestado && !g.turno && !this.directo && (g.fase === 'ataque' ? 1 : g.fase === 'pega' && !g.totales.length && 0.4);
    ms ??= falta ? this.esperaGolpe * falta : llamado ? this.esperaDirecta : this.urgente ? this.esperaDirecta * 2 : this.espera;
    // Espacia las evaluaciones espontáneas para cuidar el cupo gratuito.
    if (!llamado && !this.urgente && !falta) ms = Math.max(ms, this.ultimaEvaluacion + this.entreEvaluaciones - ahora);
    // Si nadie para de hablar, no espera para siempre.
    if (this.desde && !falta) ms = Math.min(ms, Math.max(0, this.desde + (llamado ? this.topeDirecto : this.tope) - ahora));
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      this.temporizador = null;
      this.pensar().catch((e) => { this.emitir('aviso', e.message); });
    }, ms);
  }

  /** Si la mesa se queda callada, el personaje hace algo por su cuenta. Dos veces como mucho, hasta que alguien hable. */
  vigilarHueco() {
    clearTimeout(this.reloj);
    if (!this.abierto || this.c.pausado || !this.c.iniciativa || !this.c.personaje.nombre || this.huecos >= 2) return;
    const callados = Math.max(this.ultimoAudio, this.ultimaVoz), ms = this.hueco * (1.5 - this.c.iniciativa / 10) * (1 + this.huecos);
    this.reloj = setTimeout(() => {
      if (this.ocupado || this.temporizador) return this.vigilarHueco();
      this.huecos += 1;
      this.pensar('hueco').catch((e) => console.warn('hueco:', e.message));
    }, Math.max(1000 * Math.min(1, this.hueco / 1000), callados + ms - Date.now()));
  }

  async pensar(modo) {
    if (this.ocupado) return;
    this.ocupado = true;
    const { directo, mencionado, urgente, atrasado, nuevos } = this;
    this.directo = this.mencionado = this.urgente = this.atrasado = false;
    this.nuevos = []; this.desde = 0;
    const dicho = normalizar(nuevos.map((n) => n.texto).join(' '));
    modo ??= directo ? 'directo' : mencionado ? 'mencion' : this.c.iniciativa && !atrasado && AL_GRUPO.test(dicho) ? 'propia' : urgente ? 'quizas' : undefined;
    try {
      if (nuevos.length && (!modo || SUENA_A_REGLA.test(dicho)) && (modo !== 'quizas' || this.c.pausado)) { // en 'quizas' lo averigua hablar()
        const evaluacion = this.evaluar(nuevos, atrasado);
        // Si ya sabe que le hablan no espera la evaluación, para no demorar la respuesta.
        if (modo) evaluacion.catch((e) => console.warn('evaluar:', e.message));
        // Sin cupo para evaluar, no se mete por su cuenta; en vivo igual contesta cuando le hablan.
        else modo = await evaluacion.catch((e) => { if (!this.jugador.vivo) throw e; console.warn('evaluar:', e.message); });
      }
      if (modo && !this.c.pausado) await this.hablar(modo, nuevos, atrasado);
      this.reintentado = false;
      this.compactar(); // en segundo plano, para no demorar el próximo turno
    } catch (e) {
      // Una caída de Gemini no puede dejar a alguien esperando: prueba una vez más antes de avisar.
      modo = e.modo ?? modo; // mientras pensaba le pudieron haber hablado
      if (!ESPERAN.includes(modo) || this.reintentado || this.c.pausado) { this.reintentado = false; throw e; }
      this.reintentado = true;
      if (modo === 'directo') this.directo = true; else if (modo === 'mencion') this.mencionado = true; else this.urgente = true;
      clearTimeout(this.temporizador);
      this.temporizador = setTimeout(() => this.programar(0), this.reintento);
    } finally {
      this.ocupado = false;
      this.emitir('estado', 'escuchando');
      if (!this.reintentado && (this.nuevos.length || this.directo)) this.programar();
      this.vigilarHueco();
    }
  }

  /** Con qué modo le toca hablar, o undefined si no le toca. */
  async evaluar(nuevos, atrasado) {
    this.ultimaEvaluacion = Date.now();
    const e = await this.jugador.evaluar(this.c, nuevos);
    this.anotarRegla(e, nuevos);
    return e.leHablan ? 'mencion' : this.quiereHablar(e.ganas - (atrasado ? 3 : 0)) ? 'propia' : undefined;
  }

  /** Cuánto motivo necesita. iniciativa 0: solo habla si le hablan. 10: interviene ante cualquier cosa. */
  quiereHablar(ganas) {
    if (this.c.pausado || !this.c.iniciativa) return false;
    const callado = Date.now() - Math.max(this.ultimaVoz, this.inicio);
    // Recién habló: que dé lugar. Cuanto más tiempo lleva callado, menos motivo necesita.
    const umbral = 10 - this.c.iniciativa + (callado < 12000 ? 1 : -Math.min(2, Math.floor(callado / 45000)));
    return ganas >= Math.min(10, Math.max(1, umbral));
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

  /** modo: 'directo' (le dieron la palabra), 'mencion' (le hablan), 'quizas' (puede ser para él), 'propia' (tiene un motivo) o 'hueco' (la mesa se calló). */
  async hablar(modo, nuevos = [], atrasado) {
    this.emitir('estado', 'pensando');
    const empezo = Date.now(); let texto, golpe, uso = false;
    const alUsar = (herramienta, salida) => {
      uso = true;
      // Lo que lee en los libros es para ella; del creador alcanza con cómo quedó.
      if (herramienta !== 'consultar') this.anotar('Sistema', herramienta === 'armar_personaje' ? salida.split('\n').at(-1) : salida, 'sistema');
      this.publicar();
    };
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      // Lo que ya llegó entra en esta respuesta: que no lo conteste otra vez después.
      if (this.nuevos.length && !SUENA_A_REGLA.test(normalizar(this.nuevos.map((n) => n.texto).join(' ')))) {
        modo = this.directo ? 'directo' : this.mencionado && modo !== 'directo' ? 'mencion' : modo;
        this.directo = this.mencionado = this.urgente = false;
        nuevos = [...nuevos, ...this.nuevos];
        this.nuevos = []; this.desde = 0;
      }
      // Si puede ser para él, lo averigua mientras piensa qué decir: hacerlo antes demoraba a quien espera. Si no se puede saber, contesta, salvo que ya haya contestado algo.
      const permiso = modo === 'quizas' && nuevos.length ? this.evaluar(nuevos, atrasado).catch(() => !atrasado) : undefined;
      golpe = golpeDe(this.c); if (golpe?.contestado) golpe = undefined;
      const responde = golpe && !golpe.dudoso;
      texto = await this.jugador.actuar(this.c, { modo, alUsar, permiso, golpe }).catch((e) => { if (responde) return console.warn('golpe:', e.message); throw Object.assign(e, { modo }); });
      if (responde) texto ||= fraseDelGolpe(this.c, golpe); // al DM que ataca se le contesta siempre
      // Si dijeron algo más mientras pensaba, lo piensa de nuevo una vez para no contestar tarde. Lo que ya tiró, vale.
      if (uso || !this.nuevos.length || this.c.pausado || vuelta) break;
      texto?.callar?.();
    }
    if (!texto && modo === 'directo' && !this.c.pausado) this.emitir('aviso', 'No supo qué decir. Contale algo de la escena y dale la palabra de nuevo.');
    if (!texto || this.c.pausado) { texto?.callar?.(); return; }
    // Espera un hueco en la conversación: poco si le hablaron, más si se mete por su cuenta.
    const limite = Date.now() + (ESPERAN.includes(modo) ? 4000 : 6000), pausa = this.silencio * (['directo', 'mencion'].includes(modo) ? 1 : 1.7);
    while (Date.now() < limite && Date.now() - this.ultimoAudio < pausa) await new Promise((r) => setTimeout(r, Math.min(200, this.silencio)));
    if (this.c.pausado || (modo === 'hueco' && !uso && this.ultimoAudio > empezo)) { texto.callar?.(); return; } // el silencio ya lo llenó otro
    const ahora = golpeDe(this.c);
    if (ahora && ahora !== golpe && !ahora.contestado && this.nuevos.length) { texto.callar?.(); return; } // el ataque siguió: contesta a lo último
    if (golpe) golpe.contestado = true;
    // Lo que dijeron mientras pensaba puede ser lo mismo repetido o el final de la frase: que lo mire antes de contestar dos veces.
    // Si era otro "te toca", ya está jugando ese turno: no juega dos.
    if (this.nuevos.length && this.directo) { this.directo = this.mencionado = this.urgente = false; this.nuevos = []; this.desde = 0; }
    if (this.nuevos.length) { this.mencionado = false; this.urgente = this.atrasado = true; }
    const inicio = Date.now(), suyo = this.anotar(this.c.personaje.nombre || 'Personaje', '', 'personaje');
    const poner = (t) => { suyo.texto = t; this.ultimaVoz = inicio + t.split(/\s+/).length * 370; }; // cuando termine de decirlo
    poner(texto.texto ?? texto);
    if (texto.fin) texto.alTexto = (t) => { poner(t); this.emitir('campana', this.c); };
    this.publicar();
    this.emitir('decir', texto);
    if (texto.fin) { await texto.fin; this.publicar(); } // en vivo, el texto se completa mientras habla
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
