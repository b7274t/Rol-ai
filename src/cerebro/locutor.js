// La voz del personaje: un modelo de audio en vivo de Gemini que va entregando el sonido a medida que lo genera.
// Vivo piensa y habla de un tirón; Locutor solo lee en voz alta un texto ya escrito.
import { normalizar } from './comandos.js';
import { direccion, lectura, vozDe } from './voces.js';

const DIRECCION = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
const MODELO = 'gemini-4-live'; // sin límite diario en el plan gratuito; sí 65.000 tokens por minuto
const FRASES = 12; // cada frase queda en la memoria de la conexión y gasta cupo: cada tanto se empieza otra
const LARGO = 20; // palabras: largo aburre

const perfilDe = (pj, system, herramientas) => JSON.stringify({ setup: { model: `models/${MODELO}`, systemInstruction: { parts: [{ text: system }] },
  ...(herramientas && { tools: [{ functionDeclarations: herramientas }], outputAudioTranscription: {} }),
  generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: vozDe(pj).id } } } } } });

export class Locutor {
  /** espera: milisegundos hasta el primer sonido antes de darse por vencido. */
  constructor(clave, { abrir = (u) => new WebSocket(u), apuntar = () => {}, espera = 2500, descanso = 60000 } = {}) {
    Object.assign(this, { clave, abrir, apuntar, espera, descanso, ws: null, actual: null, turno: 0, hasta: 0 });
  }

  /** Abre la conexión antes de que haga falta, para que la primera frase no espere. */
  preparar(pj) { return this.conectar(perfilDe(pj, direccion(pj))); }

  conectar(perfil, vence = Infinity) {
    if (this.ws && this.perfil === perfil && this.frases < FRASES && Date.now() - this.abierta < vence) return this.lista;
    if (this.actual) return this.lista; // está hablando: se cambia en la próxima
    this.cerrar();
    const ws = this.abrir(`${DIRECCION}?key=${this.clave}`);
    ws.binaryType = 'arraybuffer';
    Object.assign(this, { ws, perfil, frases: 0, abierta: Date.now() });
    this.lista = new Promise((ok, mal) => {
      ws.onopen = () => ws.send(perfil);
      ws.onmessage = ({ data }) => {
        const d = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data));
        if (d.setupComplete) return ok();
        const s = d.serverContent;
        if (s?.outputTranscription?.text) this.actual?.texto?.(s.outputTranscription.text); // llega apenas antes que su sonido
        for (const p of s?.modelTurn?.parts ?? []) if (p.inlineData) this.actual?.sonido(p.inlineData.data);
        if (d.toolCall) this.actual?.usar?.(d.toolCall.functionCalls);
        if (s?.turnComplete) this.actual?.completo();
        if (d.goAway) this.frases = FRASES; // Google avisa que la va a cortar
        return undefined;
      };
      ws.onerror = () => {}; // siempre sigue un cierre, que trae el motivo
      ws.onclose = (e) => {
        const error = Object.assign(new Error(`Se cortó la voz (${e.code ?? ''} ${e.reason ?? ''})`.slice(0, 200)), { codigo: e.code });
        if (this.ws === ws) { this.ws = null; this.actual?.fin(error); }
        mal(error);
      };
    });
    this.lista.catch(() => {}); // quien la use se entera al decir
    return this.lista;
  }

  /** Dice un texto. alSonido recibe PCM de 16 bits a 24000 Hz en base64. Falla solo si no llegó a sonar nada. */
  async decir(pj, texto, alSonido) {
    if (Date.now() < this.hasta) throw new Error('La voz está descansando.');
    const inicio = Date.now(), { turno } = this, usada = this.ws && this.frases > 0;
    try {
      // Una conexión vieja puede haberse caído sin avisar (cambió el wifi): se prueba una vez con otra.
      await this.intentar(pj, texto, alSonido).catch((e) => { if (!usada || turno !== this.turno) throw e; this.cerrar(); return this.intentar(pj, texto, alSonido); });
      this.apuntar(`voz ok ${Date.now() - inicio} ms`);
    } catch (e) {
      if (turno !== this.turno) return; // la callaron: no es una falla
      this.hasta = Date.now() + this.descanso; // que las próximas no esperen de gusto
      this.apuntar(`voz ERROR ${Date.now() - inicio} ms ${e.message}`);
      throw e;
    }
  }

  async intentar(pj, texto, alSonido) {
    let reloj;
    try {
      await new Promise((ok, mal) => {
        let empezo = false;
        const vigilar = (ms) => { clearTimeout(reloj); reloj = setTimeout(() => { fin(new Error('tardó demasiado')); this.cerrar(); }, ms); };
        const fin = (e) => (empezo ? ok() : mal(e ?? new Error('no dijo nada')));
        vigilar(this.espera);
        this.preparar(pj).then(() => {
          this.actual = { fin, completo: fin, sonido: (d) => { if (!empezo) this.apuntar('voz: primer sonido'); empezo = true; vigilar(5000); alSonido(d); } };
          this.frases += 1;
          this.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: lectura(texto) }] }], turnComplete: true } }));
        }).catch(mal);
      });
    } finally { clearTimeout(reloj); this.actual = null; }
  }

  callar() { this.turno += 1; this.cerrar(); }

  cerrar() { const { ws, actual } = this; this.ws = null; ws?.close(); actual?.fin(); }
}

export class Vivo extends Locutor {
  turnos = []; // cuándo fue cada uno, en el último minuto

  get descansando() { return Date.now() < this.hasta; }

  /** Cada turno gasta unos 10.000 de los 65.000 tokens por minuto: lo que queda es para cuando le hablan. */
  get apretado() { return this.turnos.filter((t) => t > Date.now() - 60000).length >= 5; }

  /** Deja la conexión abierta con el papel ya leído. Cada turno usa una nueva: lo acumulado gasta cupo, y a la larga se traba. */
  preparar({ pj, system, herramientas }) { return this.conectar(perfilDe(pj, system, herramientas), 60000); }

  /**
   * Un turno del personaje. Devuelve lo que dice apenas empieza a decirlo, o null si prefiere callarse. Falla si no dijo nada.
   * usar: recibe las herramientas que pide y lo que ya dijo; devuelve sus respuestas, o null para dejarlo ahí.
   * Lo que devuelve: `texto` crece mientras habla y avisa en alTexto; sonar(f) le va dando a f el sonido; callar() lo corta; `fin` se cumple al terminar.
   */
  async actuar({ escena, usar, ...papel }) {
    if (this.descansando) throw new Error('El modelo en vivo está descansando.');
    const inicio = Date.now(), apuntar = (t) => this.apuntar(`en vivo ${t} ${Date.now() - inicio} ms`);
    try {
      const r = await new Promise((ok, mal) => {
        const trozos = []; let reloj, acabar, listo = false, empezo = false, pedidas = [], oir = (x) => trozos.push(x);
        const dicho = { texto: '', alTexto() {}, fin: new Promise((f) => { acabar = f; }), sonar(f) { trozos.splice(0).forEach(f); oir = f; return dicho.fin; }, callar: () => fin() };
        const fin = (error) => {
          clearTimeout(reloj); listo = true;
          if (this.actual === yo) { this.actual = null; this.cerrar(); }
          acabar();
          if (!empezo && (yo.paso || normalizar(dicho.texto) === 'pasar')) ok(null); // a veces lo dice en vez de usarlo
          else mal(error ?? Object.assign(new Error('no dijo nada'), { muda: true })); // si ya empezó, no cambia nada
        };
        const vigilar = (ms = empezo ? 5000 : this.espera) => { clearTimeout(reloj); reloj = setTimeout(() => fin(new Error('tardó demasiado')), ms); };
        const yo = {
          fin,
          texto: (t) => {
            // Se corta si se pone a leer código, o si ya cerró una idea y sigue de largo.
            if (/[{}<>]|\p{L}_\p{L}/u.test(t) || (dicho.texto.split(/\s+/).length >= LARGO && /[.!?…]\W*$/.test(dicho.texto))) { fin(); return; }
            dicho.texto = (dicho.texto + t.replace(/[*_]+/g, '')).replace(/\s+/g, ' ').trimStart();
            dicho.alTexto(dicho.texto);
          },
          sonido: (x) => {
            vigilar(); oir(x);
            if (empezo || 'pasar'.startsWith(normalizar(dicho.texto))) return; // todavía puede ser que no quiera hablar
            empezo = true; apuntar('primer sonido'); ok(dicho);
          },
          usar: (llamadas) => { pedidas.push(...llamadas); vigilar(); },
          // Pedir herramientas también cierra un turno. Recién ahí se contestan, todas juntas: con la primera respuesta se pone a hablar y no lee las demás.
          completo: async () => {
            if (!pedidas.length) { fin(); return; }
            clearTimeout(reloj);
            const functionResponses = await usar(pedidas.splice(0), dicho.texto);
            if (this.actual !== yo) return;
            if (!functionResponses) { yo.paso = true; fin(); return; }
            dicho.texto &&= `${dicho.texto} `; // lo que sigue es otra frase
            this.ws.send(JSON.stringify({ toolResponse: { functionResponses } })); vigilar();
          },
        };
        vigilar();
        this.preparar(papel).then(() => {
          if (listo) return; // abrió tarde: queda para el próximo turno
          this.actual = yo; this.frases = FRASES;
          this.turnos = [...this.turnos.slice(-9), Date.now()];
          this.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: escena }] }], turnComplete: true } }));
        }).catch(fin);
      });
      this.fallas = 0;
      if (!r) apuntar('pasa');
      return r;
    } catch (e) {
      if (!e.muda) this.fallas = (this.fallas ?? 0) + 1;
      if (e.codigo === 1011 || this.fallas > 1) this.hasta = Date.now() + this.descanso; // 1011: se pasó del cupo por minuto
      apuntar(`ERROR ${e.message}`);
      throw e;
    }
  }
}
