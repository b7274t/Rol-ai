// Puente con la página de Nivel20 abierta en la app: la IA la lee como texto y toca, escribe o elige en ella.
import { urlPersonaje } from './nivel20.js';

// Los guiones van como texto porque Hermes no conserva el código fuente de las funciones.
/** Se inyecta antes de que cargue cada página, para saber cuándo terminó de pedir datos y de cambiar. */
export const PREPARAR = String.raw`(() => {
  if (window.__rolia) return;
  const R = window.__rolia = { n: 0, ids: new WeakMap(), els: new Map(), red: 0, cambio: 0, sale: false };
  addEventListener('beforeunload', () => { R.sale = true; setTimeout(() => { R.sale = false; }, 15000); });
  new MutationObserver(() => { R.cambio = Date.now(); }).observe(document, { childList: true, subtree: true, characterData: true });
  const f = window.fetch, enviar = XMLHttpRequest.prototype.send;
  window.fetch = (...x) => { R.red++; return f.apply(window, x).finally(() => { R.red--; }); };
  XMLHttpRequest.prototype.send = function (...x) { R.red++; this.addEventListener('loadend', () => { R.red--; }); return enviar.apply(this, x); };
})();`;

const GUION = String.raw`(async (id, a) => {
  const R = window.__rolia;
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const calma = async () => {
    const t = Date.now();
    await dormir(400);
    while (R.sale || ((R.red > 0 || Date.now() - R.cambio < 400) && Date.now() - t < 8000)) await dormir(100);
  };
  const limpio = (t, n = 160) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const plano = (t) => limpio(t, 300).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const visible = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const TOCABLE = 'a[href],button,input,select,textarea,summary,[role=button],[role=option],[role=tab],[role=radio],[role=checkbox],[role=combobox],[role=menuitem],[role=switch],[onclick],[contenteditable=true]';
  const mano = (e) => getComputedStyle(e).cursor === 'pointer';
  const tocable = (e) => !e.control && (e.matches(TOCABLE) || (mano(e) && !(e.parentElement && mano(e.parentElement))));
  const rotulo = (l) => { if (!l) return ''; const x = l.cloneNode(true); x.querySelectorAll('select,textarea,input').forEach((h) => h.remove()); return x.textContent; };
  const nombre = (e) => limpio(e.getAttribute('aria-label') || rotulo(e.labels?.[0]) || (e.matches('input,select,textarea') ? '' : e.innerText)
    || e.placeholder || e.title || e.querySelector?.('img[alt]')?.alt || e.querySelector?.('title')?.textContent || (/submit|button/.test(e.type) && e.value) || e.name || '');
  const numero = (e) => { if (!R.ids.has(e)) { R.ids.set(e, ++R.n); R.els.set(R.n, e); } return R.ids.get(e); };
  const describir = (e) => {
    const n = numero(e), t = e.type, no = e.disabled ? ' (desactivado)' : '';
    if (e.matches('select')) return '[' + n + ' lista ' + nombre(e) + ': ' + [...e.options].slice(0, 150).map((o) => (o.selected ? '*' : '') + limpio(o.text, 60)).join(' | ') + ']' + no;
    if (t === 'checkbox' || t === 'radio') return '[' + n + ' opción ' + (e.checked ? '(elegida) ' : '') + nombre(e) + ']' + no;
    if (t === 'password') return '[contraseña: solo la escribe la persona]';
    if (e.matches('textarea,[contenteditable=true]') || (e.matches('input') && !/submit|button|image|reset/.test(t))) return '[' + n + ' campo ' + nombre(e) + ' = "' + limpio(e.value ?? e.innerText, 300) + '"]' + no;
    const elegido = e.matches('[aria-selected=true],[aria-checked=true],[aria-pressed=true],.active,.selected') ? '(elegido) ' : '';
    return '[' + n + (e.matches('a[href]') ? ' enlace ' : ' botón ') + elegido + nombre(e) + ']' + no;
  };
  const leer = () => {
    const capas = [...document.querySelectorAll('dialog[open],[role=dialog],[aria-modal=true],.modal')].filter(visible);
    const s = [];
    const andar = (x) => {
      if (x.nodeType === 3) { const t = limpio(x.data, 2000); if (t) s.push(t); return; }
      if (x.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|IFRAME|svg)$/.test(x.tagName) || x.type === 'hidden' || x.type === 'file') return;
      const st = getComputedStyle(x);
      if (st.display === 'none') return;
      if (tocable(x)) {
        // Un control escondido con estilo propio se maneja desde su etiqueta, que sí se ve.
        if (visible(x) || (x.matches('input') && x.labels?.[0] && visible(x.labels[0]))) s.push(describir(x));
        if (x.matches('input,select,textarea') || !x.querySelector(TOCABLE)) return;
      }
      const bloque = !/^inline/.test(st.display);
      if (bloque) s.push('\n');
      for (const h of x.childNodes) andar(h);
      if (x.shadowRoot) for (const h of x.shadowRoot.childNodes) andar(h);
      if (bloque) s.push('\n');
    };
    andar(capas.at(-1) ?? document.body);
    const t = s.join(' ').replace(/ *\n[\s]*/g, '\n').trim();
    return { url: location.href, titulo: document.title, texto: t.length > 60000 ? t.slice(0, 60000) + '\n(La página sigue: usá su buscador o sus filtros.)' : t,
      personajes: [...new Set([...document.querySelectorAll('a[href*="/characters/"]')].map((x) => Number(x.pathname?.match(/\/characters\/(\d+)/)?.[1])).filter(Boolean))] };
  };
  const poner = (e, v) => {
    if (e.isContentEditable) e.textContent = v;
    else Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, v); // React ignora la asignación directa
    for (const t of ['input', 'keyup', 'change']) e.dispatchEvent(t === 'keyup' ? new KeyboardEvent(t, { bubbles: true }) : new Event(t, { bubbles: true }));
  };
  const actuar = async () => {
    if (a.tipo === 'ver') { await calma(); return leer(); }
    if (a.tipo === 'ir') {
      const u = new URL(a.ruta, 'https://nivel20.com');
      if (u.host !== 'nivel20.com' || u.pathname.startsWith('/users')) throw new Error('Esa dirección no se puede abrir.');
      location.href = u.href; R.sale = true;
      await calma();
      return {};
    }
    if (a.tipo === 'pdf') {
      const r = await fetch(a.url), b = await r.blob();
      if (!r.ok || await b.slice(0, 4).text() !== '%PDF' || b.size > 12e6) throw new Error('Nivel20 no entregó el PDF (' + r.status + ').');
      return await new Promise((ok) => { const l = new FileReader(); l.onload = () => ok({ pdf: l.result.split(',')[1] }); l.readAsDataURL(b); });
    }
    const e = R.els.get(Number(a.n));
    if (!e?.isConnected) throw new Error('El elemento ' + a.n + ' ya no está en la página.');
    if (e.disabled) throw new Error('"' + nombre(e) + '" está desactivado.');
    if (e.type === 'password') throw new Error('Las contraseñas las escribe la persona.');
    e.scrollIntoView({ block: 'center' });
    if (a.tipo === 'escribir') { e.focus(); poner(e, String(a.texto)); }
    else if (a.tipo === 'elegir') {
      if (!e.matches('select')) throw new Error('El elemento ' + a.n + ' no es una lista. Usá tocar.');
      const o = [...e.options].find((x) => plano(x.text) === plano(a.opcion)) ?? [...e.options].find((x) => plano(x.text).includes(plano(a.opcion)));
      if (!o || !plano(a.opcion)) throw new Error('"' + a.opcion + '" no está en la lista.');
      poner(e, o.value);
    } else {
      if (/eliminar|borrar|suscri|premium|patreon|pagar|cerrar sesion|darse de baja/.test(plano(nombre(e)))) throw new Error('"' + nombre(e) + '" solo lo puede tocar la persona. Si hace falta, usá pedir_ayuda.');
      const b = visible(e) ? e : e.labels?.[0] ?? e;
      for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) b.dispatchEvent(new (t[0] === 'p' ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true }));
      b.click();
    }
    await calma();
    return { sigue: true };
  };
  let r;
  try { r = { valor: await actuar() }; } catch (x) { r = { error: x.message }; }
  window.ReactNativeWebView.postMessage(JSON.stringify({ rolia: id, ...r }));
})`;

export class Puente {
  /** inyectar(codigo): ejecuta código en la página. Las respuestas llegan por mensaje(). */
  constructor(inyectar) { Object.assign(this, { inyectar, n: 0, cargando: true, avisar: [] }); }

  carga(empieza) {
    this.cargando = empieza;
    if (empieza) return;
    this.avisar.splice(0).forEach((f) => f());
    this.fin?.({ valor: {} }); // la acción llevó a otra página: no va a contestar la anterior
  }

  mensaje(texto) {
    let m;
    try { m = JSON.parse(texto); } catch { return; }
    if (m?.rolia === this.n) this.fin?.(m);
  }

  async correr(accion, limite = 40000) {
    if (this.cargando) await new Promise((ok) => { this.avisar.push(ok); setTimeout(ok, limite); });
    const id = ++this.n;
    return new Promise((ok, mal) => {
      const reloj = setTimeout(() => this.fin({ error: 'La página de Nivel20 no respondió.', caida: true }), limite);
      this.fin = ({ valor, error, caida }) => {
        clearTimeout(reloj);
        this.fin = null;
        if (error) mal(Object.assign(new Error(error), { caida })); else ok(valor);
      };
      this.inyectar(`${PREPARAR}${GUION}(${id}, ${JSON.stringify(accion)}); true;`);
    });
  }

  async ver() {
    for (let i = 0; i < 4; i++) { const p = await this.correr({ tipo: 'ver' }); if (p.url) return p; } // sin url: justo cambió de página
    throw new Error('La página de Nivel20 no termina de cargar.');
  }
  /** El PDF del personaje, pedido desde la página: así usa la sesión iniciada y sirve aunque sea privado. */
  async pdf(enlace) { return (await this.correr({ tipo: 'pdf', url: `${urlPersonaje(enlace)}/print.pdf` })).pdf; }
}
