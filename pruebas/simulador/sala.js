// Se inyecta en la app: una mesa con gente, un micrófono y un parlante de mentira. La app no nota la diferencia.
(() => {
  const K = window.__K || 1; // cuántas veces más rápido corre el tiempo (solo con la IA simulada)
  if (K > 1) {
    const real = Date.now.bind(Date), cero = real(), st = window.setTimeout.bind(window), si = window.setInterval.bind(window);
    Date.now = () => Math.round(cero + (real() - cero) * K);
    window.setTimeout = (f, ms = 0, ...a) => st(f, ms / K, ...a);
    window.setInterval = (f, ms = 0, ...a) => si(f, ms / K, ...a);
  }
  const cero = Date.now(), ya = () => (Date.now() - cero) / 1000;
  const dormir = (s) => new Promise((r) => setTimeout(r, s * 1000));
  const hechos = [];
  let oido = null, seg = [], ultima = 0, ia = null; // ia: lo que está diciendo el personaje

  // Se porta como el reconocedor de Android 13+: parciales mientras hablan y una frase cerrada tras 0,8 s de silencio.
  const evento = (tipo, d = {}) => Object.assign(new Event(tipo), d);
  const resultado = (r, final) => r.dispatchEvent(evento('result', { resultIndex: 0, results: [Object.assign([{ transcript: seg.join(' '), confidence: 0.9 }], { isFinal: final })] }));
  window.webkitSpeechRecognition = class extends EventTarget {
    start() { setTimeout(() => { if (this.muerto) return; oido = this; seg = []; ultima = ya(); this.dispatchEvent(evento('start')); }, 350); } // lo que tarda en abrir
    cerrar(error) { if (this.muerto) return; this.muerto = true; if (oido === this) oido = null; seg = []; setTimeout(() => { this.dispatchEvent(evento('error', { error, message: '' })); this.dispatchEvent(evento('end')); }, 60); }
    stop() { this.cerrar('no-speech'); }
    abort() { this.cerrar('aborted'); }
  };
  setInterval(() => {
    if (!oido) return;
    if (seg.length && ya() - ultima > 0.8) { hechos.push({ tipo: 'oido', t: ya(), texto: seg.join(' ') }); resultado(oido, true); seg = []; } else if (!seg.length && ya() - ultima > 12) oido.stop();
  }, 100);

  const cola = [];
  const avanzar = async () => {
    while (cola.length) {
      const m = cola[0];
      ia = { tipo: 'ia', texto: m.text, ini: ya(), encima: !!hablando }; hechos.push(ia);
      m.onstart?.(evento('start'));
      const fin = ya() + 0.4 + m.text.split(/\s+/).length / 2.7;
      while (cola[0] === m && ya() < fin) await dormir(0.1);
      ia.fin = ya(); ia = null;
      if (cola[0] === m) { cola.shift(); m.onend?.(evento('end')); } else m.onerror?.(evento('error', { error: 'interrupted' }));
    }
  };
  Object.defineProperty(window, 'speechSynthesis', { value: {
    get speaking() { return cola.length > 0; }, getVoices: () => [], pause() {}, resume() {},
    speak(m) { cola.push(m); if (cola.length === 1) avanzar(); }, cancel() { cola.length = 0; },
  } });

  // El parlante propio de la app: suena lo que dura el audio que le llega.
  let pista = null; const alVolumen = [];
  const soltar = (p) => { if (ia === p?.ia) { ia.fin = ya(); ia = null; } if (pista === p) pista = null; };
  window.__parlante = {
    addListener: (n, f) => { alVolumen.push(f); return { remove() {} }; },
    empezar() { soltar(pista); ia = { tipo: 'ia', texto: null, ini: ya(), encima: !!hablando }; hechos.push(ia); pista = { ia, hasta: ya() + 0.25 }; },
    agregar(b) { if (pista) { pista.hasta = Math.max(pista.hasta, ya()) + (b.length * 0.75) / 48000; alVolumen.forEach((f) => f({ valor: 0.6 })); } },
    async terminar() { const p = pista; while (p && p === pista && ya() < p.hasta) await dormir(0.05); soltar(p); },
    parar() { soltar(pista); },
  };

  let hablando = null;
  async function decir(l, repite = false) {
    while (ia) await dormir(0.1);
    await dormir(0.3);
    const oye = (repite && l.oidoRepite) || l.oido; // [{ p: palabra, t: segundo }]
    hablando = { tipo: 'mesa', quien: l.quien, texto: repite ? l.repite : l.texto, para: l.para, ini: ya(), repite, ...(l.sinNombre && { sinNombre: true }), ...(l.hueco && { hueco: true }) };
    hechos.push(hablando);
    const h = hablando;
    for (const { p, t } of oye) {
      const falta = h.ini + t - ya(); if (falta > 0) await dormir(falta);
      if (oido) { seg.push(p); ultima = ya(); resultado(oido, false); }
    }
    h.fin = ya(); hablando = null;
    return h;
  }
  /** Espera a que el personaje empiece a hablar. Los demás lo dejan terminar. Si ya venía hablando, no contestaba esto. */
  async function esperar(s, contestando) {
    if (contestando) while (ia) await dormir(0.1);
    const desde = ya(), n = hechos.filter((x) => x.tipo === 'ia').length;
    while (ya() - desde < s) {
      if (ia || hechos.filter((x) => x.tipo === 'ia').length > n) { while (ia) await dormir(0.1); await dormir(0.7); return true; }
      await dormir(0.1);
    }
    return false;
  }
  window.__sala = {
    hechos, ya,
    async jugar(lineas) {
      for (const l of lineas) {
        await decir(l);
        if (l.para === 'pj') { if (!(await esperar(10, true))) { await decir(l, true); await esperar(10, true); } } else await esperar(l.pausa ?? 1.2);
      }
    },
  };
})();
