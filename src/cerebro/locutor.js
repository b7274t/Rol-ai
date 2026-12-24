// La voz del personaje: le manda el texto a un modelo de audio en vivo de Gemini y va entregando el sonido a medida que se genera.
import { direccion, lectura, vozDe } from './voces.js';

const DIRECCION = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
const MODELO = 'gemini-4-live'; // sin límite diario en el plan gratuito
const FRASES = 12; // cada frase queda en la memoria de la conexión y gasta cupo: cada tanto se empieza otra

export class Locutor {
  /** espera: milisegundos hasta el primer sonido antes de darse por vencido. */
  constructor(clave, { abrir = (u) => new WebSocket(u), apuntar = () => {}, espera = 2500, descanso = 60000 } = {}) {
    Object.assign(this, { clave, abrir, apuntar, espera, descanso, ws: null, actual: null, turno: 0, hasta: 0 });
  }

  /** Abre la conexión antes de que haga falta, para que la primera frase no espere. */
  preparar(pj) {
    const perfil = JSON.stringify({ setup: { model: `models/${MODELO}`, systemInstruction: { parts: [{ text: direccion(pj) }] },
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: vozDe(pj).id } } } } } });
    if (this.ws && this.perfil === perfil && this.frases < FRASES) return this.lista;
    if (this.actual) return this.lista; // está hablando: se cambia en la próxima
    this.cerrar();
    const ws = this.abrir(`${DIRECCION}?key=${this.clave}`);
    ws.binaryType = 'arraybuffer';
    Object.assign(this, { ws, perfil, frases: 0 });
    this.lista = new Promise((ok, mal) => {
      ws.onopen = () => ws.send(perfil);
      ws.onmessage = ({ data }) => {
        const d = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data));
        if (d.setupComplete) return ok();
        const s = d.serverContent;
        for (const p of s?.modelTurn?.parts ?? []) if (p.inlineData) this.actual?.sonido(p.inlineData.data);
        if (s?.turnComplete) this.actual?.fin();
        if (d.goAway) this.frases = FRASES; // Google avisa que la va a cortar
        return undefined;
      };
      ws.onerror = () => {}; // siempre sigue un cierre, que trae el motivo
      ws.onclose = (e) => {
        const error = new Error(`Se cortó la voz (${e.code ?? ''} ${e.reason ?? ''})`.slice(0, 200));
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
          this.actual = { fin, sonido: (d) => { if (!empezo) this.apuntar('voz: primer sonido'); empezo = true; vigilar(5000); alSonido(d); } };
          this.frases += 1;
          this.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: lectura(texto) }] }], turnComplete: true } }));
        }).catch(mal);
      });
    } finally { clearTimeout(reloj); this.actual = null; }
  }

  callar() { this.turno += 1; this.cerrar(); }

  cerrar() { const { ws, actual } = this; this.ws = null; ws?.close(); actual?.fin(); }
}
