// Habla con la API gratuita de Gemini. Cada modelo tiene su propio cupo y sus momentos de saturación:
// si uno falla se pasa al siguiente, y si tarda se consulta a otro en paralelo y gana el primero que conteste.
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

// El plan gratuito da 20 pedidos por día a cada modelo grande: alcanzan para crear personajes y leer libros, no para
// una noche de juego. En la mesa hablan los livianos, que tienen mucho más cupo y contestan en un segundo.
export const MODELOS = {
  mesa: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen', 'gemini-3.6-flash', 'gemini-3.8-flash'],
  jugador: ['gemini-4-hydrogen', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'],
  rapido: ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.6-flash'], // al revés que en la mesa: cada uno tiene su cupo por minuto
};

export class Gemini {
  constructor(clave, { modelos = MODELOS, traer = (...a) => fetch(...a) } = {}) {
    Object.assign(this, { clave, modelos, traer });
    this.diario = []; // últimos pedidos, para el diagnóstico. Nunca incluye la clave.
    this.lentos = new Map(); // modelo → hasta cuándo dejarlo para el final
    this.descanso = new Map(); // modelo → hasta cuándo no usarlo
    this.ritmo = new Map(); // modelo → cuánto viene tardando
  }

  apuntar(t) { this.diario.push(`${new Date().toISOString().slice(11, 19)} ${t}`); this.diario = this.diario.slice(-60); }

  async pedir(ruta, cuerpo, limite = 30000, corte = new AbortController()) {
    const inicio = Date.now();
    let vencido = false;
    const reloj = setTimeout(() => { vencido = true; corte.abort(); }, limite);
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
      throw Object.assign(new Error(corte.signal.aborted ? 'La IA tardó demasiado.' : 'No hay conexión a internet.'), { estado: corte.signal.aborted ? 504 : 0, perdio: corte.signal.aborted && !vencido });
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
    const livianos = [...otros].sort((a, b) => b.endsWith('lite') - a.endsWith('lite'));
    const elegir = (pref, resto) => { const x = pref.filter((m) => hay.includes(m)); return x.length ? x : resto.slice(0, 3); };
    const modelos = { mesa: elegir(this.modelos.mesa, livianos), jugador: elegir(this.modelos.jugador, otros), rapido: elegir(this.modelos.rapido, livianos) };
    if (!modelos.jugador.length) throw new Error('Esa clave no tiene modelos Gemini Flash disponibles.');
    this.modelos = modelos;
    return modelos;
  }

  /** Sube un PDF a Google, que lo guarda 48 horas, para no mandarlo entero en cada pedido. archivo: { tamano, subir(url, cabeceras) }. */
  async subir({ tamano, subir }) {
    if (tamano > 50 * 1024 * 1024) throw new Error('Gemini acepta PDF de hasta 50 MB y 1000 páginas. Dividilo o comprimilo y probá de nuevo.');
    const tipo = 'application/pdf';
    const r = await this.traer(`${BASE.replace('/v1beta', '/upload/v1beta')}/files`, { method: 'POST', body: JSON.stringify({ file: { display_name: 'libro' } }),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.clave, 'x-goog-upload-protocol': 'resumable', 'x-goog-upload-command': 'start', 'x-goog-upload-header-content-length': `${tamano}`, 'x-goog-upload-header-content-type': tipo } });
    const url = r.headers.get('x-goog-upload-url');
    if (!r.ok || !url) throw new Error(`Google no aceptó el archivo (${r.status}).`);
    const s = await subir(url, { 'x-goog-upload-offset': '0', 'x-goog-upload-command': 'upload, finalize' });
    if (s.status !== 200) throw new Error(`No se pudo subir el libro (${s.status}).`);
    let { file } = JSON.parse(s.body);
    for (let i = 0; file.state === 'PROCESSING' && i < 60; i++) { await new Promise((ok) => setTimeout(ok, 2000)); file = await this.pedir(`/${file.name}`); }
    if (file.state && file.state !== 'ACTIVE') throw new Error('Google no pudo leer ese PDF. ¿Tiene contraseña?');
    return { parte: { fileData: { mimeType: tipo, fileUri: file.uri } }, vence: Date.now() + 47 * 36e5 };
  }

  /**
   * `modelos` puede ser 'mesa', 'jugador', 'rapido' o una lista. `contents` puede ser una función (modelo) => contents.
   * `paciencia`: milisegundos antes de consultar a otro modelo en paralelo.
   * Devuelve { modelo, contenido, texto, llamadas }.
   */
  generar({ modelos, paciencia = 4000, ...pedido }) {
    const lista = Array.isArray(modelos) ? modelos : this.modelos[modelos];
    const ahora = Date.now();
    const lento = (m) => (this.lentos.get(m) ?? 0) > ahora;
    // Entre los livianos va primero el que viene contestando más rápido: cambia de una hora a otra.
    const liviano = (m) => m.includes('-lite'), orden = (m) => (liviano(lista[0]) && liviano(m) ? this.ritmo.get(m) ?? 1200 : 1e6);
    const libres = lista.filter((m) => (this.descanso.get(m) ?? 0) < ahora).sort((a, b) => lento(a) - lento(b) || orden(a) - orden(b));
    return new Promise((ok, mal) => {
      let siguiente = 0, listo = false, reloj;
      let error = new Error('Se agotó por ahora el cupo gratuito de Gemini. Esperá un minuto; si sigue, se renueva mañana.');
      const enCurso = new Map();
      const terminar = (f, v) => {
        if (listo) return;
        listo = true;
        clearTimeout(reloj);
        for (const corte of enCurso.values()) corte.abort();
        f(v);
      };
      const lanzar = () => {
        clearTimeout(reloj);
        if (listo) return;
        const modelo = libres[siguiente++];
        if (!modelo) { if (!enCurso.size) terminar(mal, error); return; }
        const corte = new AbortController(), inicio = Date.now();
        const anotar = (peor) => { const ms = Date.now() - inicio, antes = this.ritmo.get(modelo) ?? ms; this.ritmo.set(modelo, peor ? Math.max(antes, ms) : antes * 0.6 + ms * 0.4); };
        enCurso.set(modelo, corte);
        // Con todo Google lento, apurarse solo gasta el cupo por minuto: espera según lo que ese modelo viene tardando, y de a dos.
        if (enCurso.size < 2) reloj = setTimeout(() => { this.lentos.set(modelo, Date.now() + 180000); lanzar(); }, Math.max(paciencia, Math.min(6000, 2 * (this.ritmo.get(modelo) ?? 0))));
        this.intentar(modelo, pedido, corte).then((r) => { anotar(); enCurso.delete(modelo); terminar(ok, r); }, (e) => {
          enCurso.delete(modelo);
          if (e.perdio) anotar(true); // otro contestó antes
          if (listo) return;
          if (e.fatal) { terminar(mal, e); return; }
          if (e.motivo) error = e.motivo;
          lanzar();
        });
      };
      lanzar();
    });
  }

  async intentar(modelo, { system, contents, herramientas, esquema, forzar, largo = 8000, razonar = 'LOW' }, corte) {
    try {
      const d = await this.pedir(`/models/${modelo}:generateContent`, {
        systemInstruction: { parts: [{ text: system }] },
        contents: typeof contents === 'function' ? contents(modelo) : contents,
        ...(herramientas && { tools: [{ functionDeclarations: herramientas }] }),
        ...(forzar && { toolConfig: { functionCallingConfig: { mode: 'ANY' } } }),
        generationConfig: {
          maxOutputTokens: largo, thinkingConfig: { thinkingLevel: razonar },
          ...(esquema && { responseMimeType: 'application/json', responseJsonSchema: esquema }),
        },
      }, largo > 8000 ? 150000 : 30000, corte);
      const contenido = d.candidates?.[0]?.content ?? { role: 'model', parts: [] };
      const partes = contenido.parts ?? [];
      const fin = d.candidates?.[0]?.finishReason ?? d.promptFeedback?.blockReason;
      if (!partes.some((p) => p.functionCall || (p.text && !p.thought)) && fin !== 'STOP') throw Object.assign(new Error(`La IA devolvió una respuesta incompleta (${fin}).`), { estado: 422 });
      return {
        modelo, contenido,
        texto: partes.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim(),
        llamadas: partes.filter((p) => p.functionCall).map((p) => p.functionCall),
      };
    } catch (e) {
      if (e.perdio) throw e; // lo cortamos porque contestó otro
      if (e.estado === 429) {
        const porDia = JSON.stringify(e.detalles).includes('PerDay');
        const espera = porDia ? 3600 : parseFloat(e.detalles.find((x) => x.retryDelay)?.retryDelay) || 60;
        this.descanso.set(modelo, Date.now() + espera * 1000);
      } else if (e.estado === 404) this.descanso.set(modelo, Date.now() + 864e5);
      else if (!e.estado || e.estado === 401 || e.estado === 403 || /api key/i.test(e.message)) e.fatal = true;
      else {
        this.lentos.set(modelo, Date.now() + 180000);
        e.motivo = e.estado < 500 ? new Error(e.message) : new Error('Gemini está saturado. Probá de nuevo en un momento.');
      }
      throw e;
    }
  }
}
