// Habla con la API gratuita de Gemini. Cada modelo tiene su propio cupo: si uno se agota, pasa al siguiente.
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export const MODELOS = {
  jugador: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
  rapido: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash'],
};

export class Gemini {
  constructor(clave, { modelos = MODELOS, traer = (...a) => fetch(...a) } = {}) {
    Object.assign(this, { clave, modelos, traer });
    this.diario = []; // últimos pedidos, para el diagnóstico. Nunca incluye la clave.
    this.descanso = new Map(); // modelo → hasta cuándo no usarlo
  }

  apuntar(t) { this.diario.push(`${new Date().toISOString().slice(11, 19)} ${t}`); this.diario = this.diario.slice(-60); }

  async pedir(ruta, cuerpo, limite = 60000) {
    const inicio = Date.now();
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), limite);
    try {
      const r = await this.traer(BASE + ruta, {
        method: cuerpo ? 'POST' : 'GET', signal: corte.signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.clave },
        body: cuerpo && JSON.stringify(cuerpo),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(d.error?.message || `Error ${r.status}`), { estado: r.status, detalles: d.error?.details ?? [] });
      this.apuntar(`${ruta.split('?')[0]} ok ${Date.now() - inicio} ms ${d.candidates?.[0]?.finishReason ?? ''}`);
      return d;
    } catch (e) {
      this.apuntar(`${ruta.split('?')[0]} ERROR ${e.estado ?? ''} ${Date.now() - inicio} ms ${e.message}`);
      if (e.estado) throw e;
      throw Object.assign(new Error(corte.signal.aborted ? 'La IA tardó demasiado.' : 'No hay conexión a internet.'), { estado: 0 });
    } finally { clearTimeout(reloj); }
  }

  /** Comprueba la clave y se queda con los modelos que esa cuenta tiene disponibles. */
  async comprobar() {
    let d;
    try { d = await this.pedir('/models?pageSize=1000'); } catch (e) {
      if ([400, 401, 403].includes(e.estado)) throw new Error('Google no aceptó esa clave. Revisá que esté completa.');
      throw e;
    }
    const hay = (d.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', ''));
    const otros = hay.filter((m) => /^gemini-[3-9][\d.]*-flash(-lite)?$/.test(m)).sort().reverse();
    const elegir = (pref) => { const x = pref.filter((m) => hay.includes(m)); return x.length ? x : otros.slice(0, 3); };
    const modelos = { jugador: elegir(this.modelos.jugador), rapido: elegir(this.modelos.rapido) };
    if (!modelos.jugador.length) throw new Error('Esa clave no tiene modelos Gemini Flash disponibles.');
    this.modelos = modelos;
    return modelos;
  }

  /** `modelos` puede ser 'jugador', 'rapido' o una lista. Devuelve { modelo, contenido, texto, llamadas }. */
  async generar({ modelos, system, contents, herramientas, esquema, forzar, largo = 8000 }) {
    const lista = Array.isArray(modelos) ? modelos : this.modelos[modelos];
    const libres = lista.filter((m) => (this.descanso.get(m) ?? 0) < Date.now());
    let ultimo = new Error('Se agotó por ahora el cupo gratuito de Gemini. Esperá un minuto; si sigue, se renueva mañana.');
    for (const modelo of libres) {
      try {
        const d = await this.pedir(`/models/${modelo}:generateContent`, {
          systemInstruction: { parts: [{ text: system }] }, contents,
          ...(herramientas && { tools: [{ functionDeclarations: herramientas }] }),
          ...(forzar && { toolConfig: { functionCallingConfig: { mode: 'ANY' } } }),
          generationConfig: {
            maxOutputTokens: largo, thinkingConfig: { thinkingLevel: 'LOW' },
            ...(esquema && { responseMimeType: 'application/json', responseJsonSchema: esquema }),
          },
        }, largo > 8000 ? 150000 : 60000);
        const contenido = d.candidates?.[0]?.content ?? { role: 'model', parts: [] };
        const partes = contenido.parts ?? [];
        const corte = d.candidates?.[0]?.finishReason ?? d.promptFeedback?.blockReason;
        if (!partes.some((p) => p.functionCall || (p.text && !p.thought)) && corte !== 'STOP') throw Object.assign(new Error(`La IA devolvió una respuesta incompleta (${corte}).`), { estado: 500, propio: true });
        return {
          modelo, contenido,
          texto: partes.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim(),
          llamadas: partes.filter((p) => p.functionCall).map((p) => p.functionCall),
        };
      } catch (e) {
        if (e.estado === 429) {
          const porDia = JSON.stringify(e.detalles).includes('PerDay');
          const espera = porDia ? 3600 : parseFloat(e.detalles.find((x) => x.retryDelay)?.retryDelay) || 60;
          this.descanso.set(modelo, Date.now() + espera * 1000);
        } else if (e.estado === 404) this.descanso.set(modelo, Date.now() + 864e5);
        else if (!e.estado || e.estado === 401 || e.estado === 403 || /api key/i.test(e.message)) throw e;
        else ultimo = e.propio || e.estado < 500 ? e : new Error('Gemini está saturado. Probá de nuevo en un momento.');
      }
    }
    throw ultimo;
  }
}
