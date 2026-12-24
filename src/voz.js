// Escucha continua + habla. El micrófono se corta mientras el personaje habla, para que no se transcriba a sí mismo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule as Oido, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import Parlante from './parlante';
import { vozDe } from './cerebro/voces.js';

const QUIETO = 700; // si lo que se va entendiendo no cambia en este tiempo, la frase terminó: Google tarda más en darla por cerrada
const CONTINUO = Platform.OS !== 'android' || Platform.Version >= 33;

/** pj: el personaje, para saber con qué voz habla. locutor: la voz de Gemini; sin ella, o si falla, habla la del celular. */
export function useVoz({ activo, nombres, pj, locutor, alFrase, alParcial, alAviso, alDetener }) {
  const [oyendo, setOyendo] = useState(false);
  const [parcial, setParcial] = useState('');
  const [hablando, setHablando] = useState(false);
  const r = useRef({ encendido: false, enCola: 0, fallas: 0, timer: null, ultimoParcial: '', entregadas: 0, quieto: null, turno: 0, cola: Promise.resolve() }).current;
  const nivel = useRef(0); // 0 a 1: volumen del micrófono o golpe de cada palabra. Lo lee el orbe sin redibujar la pantalla.
  r.p = { activo, nombres, pj, locutor, alFrase, alParcial, alAviso, alDetener };

  const iniciar = useCallback(() => {
    clearTimeout(r.timer);
    if (!r.p.activo || r.encendido || r.enCola > 0 || AppState.currentState !== 'active') return;
    r.encendido = true;
    try {
      Oido.start({
        lang: 'es-AR', interimResults: true, maxAlternatives: 1, continuous: CONTINUO, addsPunctuation: CONTINUO,
        volumeChangeEventOptions: { enabled: true, intervalMillis: 80 },
        contextualStrings: r.p.nombres, // ayuda a reconocer los nombres de fantasía
      });
    } catch (e) { r.encendido = false; r.fallas += 1; r.timer = setTimeout(iniciar, 3000); }
  }, [r]);

  const reintentar = useCallback(() => {
    clearTimeout(r.timer);
    r.timer = setTimeout(iniciar, Math.min(10000, 250 * 2 ** r.fallas));
  }, [r, iniciar]);

  /** Entrega lo que todavía no entregó de la frase. final: Google la cerró y lo que siga es otra. */
  const entregar = useCallback((t, final = true) => {
    clearTimeout(r.quieto);
    const palabras = t.trim().split(/\s+/).filter(Boolean), nuevas = palabras.slice(r.entregadas).join(' ');
    const sigue = r.entregadas > 0;
    r.entregadas = final ? 0 : Math.max(r.entregadas, palabras.length);
    r.ultimoParcial = '';
    setParcial('');
    if (nuevas) r.p.alFrase(nuevas, sigue);
  }, [r]);

  useSpeechRecognitionEvent('volumechange', (ev) => { if (r.enCola === 0) nivel.current = Math.max(nivel.current, Math.min(1, Math.max(0, ev.value / 9))); });
  useSpeechRecognitionEvent('start', () => setOyendo(true));
  useSpeechRecognitionEvent('result', (ev) => {
    if (r.enCola > 0) return;
    const t = ev.results[0]?.transcript ?? '';
    r.fallas = 0;
    if (ev.isFinal) entregar(t);
    else if (t && t !== r.ultimoParcial) {
      const sigue = t.trim().split(/\s+/).length > r.entregadas; // puede ser lo mismo que ya entregó, con otra puntuación
      if (!sigue) return;
      r.ultimoParcial = t; setParcial(t); r.p.alParcial();
      clearTimeout(r.quieto);
      r.quieto = setTimeout(() => entregar(t, false), QUIETO);
    }
  });
  useSpeechRecognitionEvent('error', (ev) => {
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed' || ev.error === 'language-not-supported') {
      r.p.alDetener();
      r.p.alAviso(ev.error === 'not-allowed' ? 'Falta el permiso del micrófono.' : 'El reconocimiento de voz de Google no está disponible en este celular.');
    } else if (!['no-speech', 'speech-timeout', 'aborted'].includes(ev.error)) r.fallas = Math.min(6, r.fallas + 1);
  });
  useSpeechRecognitionEvent('end', () => {
    r.encendido = false;
    setOyendo(false);
    // Si se cortó a mitad de una frase, no se pierde lo que ya había entendido.
    if (r.ultimoParcial && r.enCola === 0) entregar(r.ultimoParcial);
    clearTimeout(r.quieto); r.entregadas = 0;
    r.ultimoParcial = '';
    setParcial('');
    reintentar();
  });

  useEffect(() => {
    if (activo) {
      Oido.requestPermissionsAsync().then(({ granted }) => {
        if (granted) iniciar(); else { r.p.alDetener(); r.p.alAviso('Falta el permiso del micrófono.'); }
      }).catch((e) => { r.p.alDetener(); r.p.alAviso(e.message); });
    } else { clearTimeout(r.timer); if (r.encendido) Oido.abort(); }
  }, [activo, iniciar, r]);

  useEffect(() => {
    const s = AppState.addEventListener('change', (a) => {
      if (a === 'active') reintentar(); else if (r.encendido) Oido.abort();
    });
    const v = Parlante?.addListener('volumen', ({ valor }) => { nivel.current = Math.max(nivel.current, valor); });
    return () => { s.remove(); v?.remove(); clearTimeout(r.timer); clearTimeout(r.quieto); Oido.abort(); Speech.stop(); Parlante?.parar(); };
  }, [r, reintentar]);

  const terminar = useCallback(() => {
    r.enCola = Math.max(0, r.enCola - 1);
    if (r.enCola === 0) { setHablando(false); r.fallas = 0; clearTimeout(r.timer); r.timer = setTimeout(iniciar, 150); }
  }, [r, iniciar]);

  /** La voz del celular. */
  const robot = useCallback((texto, pj) => new Promise((ok) => {
    // Algunos celulares no avisan que terminó de hablar, y el micrófono quedaba apagado para siempre.
    const vigia = setInterval(() => Speech.isSpeakingAsync().then((si) => { if (!si) fin(); }, () => fin()), 5000);
    const fin = () => { clearInterval(vigia); ok(); };
    Speech.speak(texto.replace(/"/g, ''), { language: 'es-AR', pitch: vozDe(pj).tono, onBoundary: () => { nivel.current = 1; }, onDone: fin, onStopped: fin, onError: fin });
  }), []);

  /** dicho: un texto para leer, o lo que el personaje ya está diciendo en vivo. */
  const hablar = useCallback((dicho, pj = r.p.pj) => {
    if (r.ultimoParcial && r.enCola === 0) entregar(r.ultimoParcial); // lo que alguien venía diciendo no se pierde
    r.enCola += 1; r.dicho = dicho;
    r.ultimoParcial = '';
    setHablando(true);
    if (r.encendido) Oido.abort();
    const { turno } = r;
    r.cola = r.cola.then(async () => {
      if (turno !== r.turno) return;
      let suena = false;
      try {
        if (!Parlante || !r.p.locutor) throw new Error('sin voz de Gemini');
        const sonar = (pcm) => {
          if (turno !== r.turno) return;
          if (!suena) { suena = true; Parlante.empezar(); }
          Parlante.agregar(pcm);
        };
        await (dicho.sonar ? dicho.sonar(sonar) : r.p.locutor.decir(pj, dicho, sonar));
        if (suena && turno === r.turno) await Parlante.terminar();
      } catch (e) {
        console.warn('voz del celular:', e.message);
        await dicho.fin; // en vivo, el texto se completa mientras habla
        if (!suena && turno === r.turno) await robot(dicho.texto ?? dicho, pj);
      }
    }).finally(() => { if (turno === r.turno) terminar(); });
  }, [r, entregar, terminar, robot]);

  const callar = useCallback(() => {
    r.turno += 1; r.enCola = 0;
    r.dicho?.callar?.(); r.p.locutor?.callar(); Parlante?.parar(); Speech.stop();
    setHablando(false); reintentar();
  }, [r, reintentar]);

  return { nivel, oyendo, parcial, hablando, hablar, callar };
}
