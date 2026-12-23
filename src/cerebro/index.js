// El cerebro completo, dentro del celular. La interfaz le manda pedidos y recibe eventos.
import { Almacen } from './estado.js';
import { Mesa } from './mesa.js';
import { Jugador } from './jugador.js';
import { bajarPdf, urlPersonaje } from './nivel20.js';
import { actualizarFicha } from './ficha.js';

const corto = (v, n) => String(v ?? '').trim().slice(0, n);
const listaCorta = (v) => (Array.isArray(v) ? [...new Set(v.map((x) => corto(x, 300)).filter(Boolean))].slice(0, 100) : []);

export class Cerebro {
  constructor({ disco, ia, emitir, tiempos, traer }) {
    this.almacen = new Almacen(disco);
    this.jugador = new Jugador(ia);
    Object.assign(this, { emitir, tiempos, traer, mesa: null });
  }
  async cargar() { await this.almacen.cargar(); return this; }
  cerrar() { this.mesa?.cancelar(); this.mesa = null; }

  abrir(id) {
    const campana = this.almacen.obtener(id);
    if (!campana) throw new Error('Esa campaña no existe');
    this.cerrar();
    const mesa = new Mesa({
      campana, almacen: this.almacen, jugador: this.jugador, ...this.tiempos,
      emitir: (e, d) => { if (this.mesa === mesa) this.emitir(e, e === 'campana' ? JSON.parse(JSON.stringify(d)) : d); },
    });
    this.mesa = mesa;
    mesa.publicar();
    return campana.id;
  }

  async pedir(evento, d = {}) {
    if (evento === 'campanas') return this.almacen.lista();
    if (evento === 'crear') return this.abrir(this.almacen.crear(corto(d.nombre, 80) || 'Campaña nueva').id);
    if (evento === 'abrir') return this.abrir(d.id);
    const { mesa } = this;
    if (!mesa) throw new Error('Primero abrí una campaña');
    const { c } = mesa;
    switch (evento) {
      case 'oir': return mesa.oir(d);
      case 'hablando': return mesa.hablando();
      case 'turno': return mesa.darTurno();
      case 'ajustes':
        if (d.nombre !== undefined) c.nombre = corto(d.nombre, 80) || c.nombre;
        if (d.nivel20 !== undefined) c.nivel20 = d.nivel20 ? urlPersonaje(d.nivel20) : '';
        if (d.dm !== undefined) c.dm = corto(d.dm, 40) || 'DM';
        if (d.jugadores) c.jugadores = listaCorta(d.jugadores);
        if (d.reglas) c.reglas = listaCorta(d.reglas);
        if (d.prohibidos) c.prohibidos = listaCorta(d.prohibidos);
        if (['virtual', 'fisico'].includes(d.dados)) c.dados = d.dados;
        if (Number.isInteger(d.iniciativa)) c.iniciativa = Math.min(10, Math.max(0, d.iniciativa));
        if (typeof d.pausado === 'boolean') { c.pausado = d.pausado; if (d.pausado) mesa.cancelar(); }
        return mesa.publicar();
      case 'pendiente': {
        const [p] = c.pendientes.splice(Number(d.indice), 1);
        if (p && d.aceptar) mesa.aceptarRegla(p);
        return mesa.publicar();
      }
      case 'ficha': actualizarFicha(c, d.cambios); return mesa.publicar();
      case 'pedirFicha': {
        const mensaje = await this.jugador.trabajarFicha(c, corto(d.pedido, 2000));
        mesa.publicar();
        return mensaje;
      }
      case 'nivel20': {
        // El enlace se guarda antes de bajar el PDF: si el personaje es privado, igual sirve para verlo.
        if (!d.pdf) { c.nivel20 = urlPersonaje(d.enlace); mesa.publicar(); }
        const pdf = d.pdf ?? await bajarPdf(d.enlace, this.traer);
        const mensaje = await this.jugador.trabajarFicha(c, 'Importá este personaje desde el PDF de Nivel20. Si no trae personalidad, creale una acorde a su historia.', pdf);
        mesa.publicar();
        return mensaje;
      }
      default: throw new Error(`Pedido desconocido: ${evento}`);
    }
  }
}
