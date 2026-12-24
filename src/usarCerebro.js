import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Cerebro } from './cerebro/index.js';
import { Gemini } from './cerebro/gemini.js';
import { Locutor, Vivo } from './cerebro/locutor.js';
import Parlante from './parlante';

const CLAVE = 'gemini-clave', ULTIMA = 'rol-ia:ultima';

export function useCerebro({ alDecir, alCallar, alAviso }) {
  const [listo, setListo] = useState(false);
  const [conClave, setConClave] = useState(false);
  const [campana, setCampana] = useState(null);
  const [estado, setEstado] = useState('escuchando');
  const [biblioteca, setBiblioteca] = useState({ cat: null, libros: [] });
  const cerebro = useRef(null);
  const locutor = useRef(null);
  const avisos = useRef({});
  avisos.current = { alDecir, alCallar, alAviso };

  const encender = useCallback(async (ia) => {
    locutor.current?.callar();
    locutor.current = new Locutor(ia.clave, { apuntar: (t) => ia.apuntar(t) });
    const vivo = Parlante ? new Vivo(ia.clave, { apuntar: (t) => ia.apuntar(t), espera: 3500, descanso: 15000 }) : undefined; // solo el parlante propio reproduce lo que va llegando
    const c = new Cerebro({
      disco: AsyncStorage, ia, vivo,
      emitir: (e, d) => {
        if (e === 'campana') setCampana(d);
        else if (e === 'estado') { setEstado(d); if (d === 'pensando' && (!vivo || vivo.descansando)) locutor.current.preparar(c.mesa.c.personaje); }
        else if (e === 'catalogo') setBiblioteca(d);
        else if (e === 'decir') avisos.current.alDecir(d);
        else if (e === 'callar') avisos.current.alCallar();
        else if (e === 'aviso') avisos.current.alAviso(d);
      },
    });
    await c.cargar();
    cerebro.current = c;
    setConClave(true);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const clave = await SecureStore.getItemAsync(CLAVE);
        if (!clave) return;
        const ia = new Gemini(clave);
        await encender(ia);
        ia.comprobar().catch((e) => avisos.current.alAviso(e.message)); // actualiza la lista de modelos en segundo plano
        const id = await AsyncStorage.getItem(ULTIMA);
        if (id && cerebro.current.almacen.obtener(id)) cerebro.current.abrir(id);
      } catch (e) { avisos.current.alAviso(e.message); } finally { setListo(true); }
    })();
    return () => cerebro.current?.cerrar();
  }, [encender]);

  const pedir = useCallback(async (evento, d) => {
    if (!cerebro.current) throw new Error('Falta la clave de la IA');
    return cerebro.current.pedir(evento, d);
  }, []);

  const guardarClave = async (texto) => {
    const clave = texto.trim();
    const ia = new Gemini(clave);
    await ia.comprobar();
    await SecureStore.setItemAsync(CLAVE, clave);
    await encender(ia);
  };
  const elegir = async (evento, d) => { AsyncStorage.setItem(ULTIMA, await pedir(evento, d)).catch(() => {}); };
  const salir = () => { cerebro.current?.cerrar(); setCampana(null); AsyncStorage.removeItem(ULTIMA).catch(() => {}); };
  const olvidarClave = async () => { salir(); await SecureStore.deleteItemAsync(CLAVE); cerebro.current = null; setConClave(false); };

  const diagnostico = () => cerebro.current?.jugador.ia.diario.join('\n') ?? '';

  return { ...biblioteca, locutor: locutor.current, diagnostico, listo, conClave, campana, estado, pedir, guardarClave, elegir, salir, olvidarClave };
}
