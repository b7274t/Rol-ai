// Escucha continua + habla. El micrófono se corta mientras el personaje habla, para que no se transcriba a sí mismo.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule as Oido, useSpeechRecognitionEvent } from 'expo-speech-recognition';

const CONTINUO = Platform.OS !== 'android' || Platform.Version >= 33;

export function useVoz({ activo, nombres, tono, alFrase, alParcial, alAviso, alDetener }) {
  const [oyendo, setOyendo] = useState(false);
  const [parcial, setParcial] = useState('');
  const [hablando, setHablando] = useState(false);
  const r = useRef({ encendido: false, enCola: 0, fallas: 0, timer: null, ultimoParcial: '' }).current;
  const nivel = useRef(0); // 0 a 1: volumen del micrófono o golpe de cada palabra. Lo lee el orbe sin redibujar la pantalla.
  r.p = { activo, nombres, tono, alFrase, alParcial, alAviso, alDetener };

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

  const entregar = useCallback((t) => {
    r.ultimoParcial = '';
    setParcial('');
    if (t.trim()) r.p.alFrase(t.trim());
  }, [r]);

  useSpeechRecognitionEvent('volumechange', (ev) => { if (r.enCola === 0) nivel.current = Math.max(nivel.current, Math.min(1, Math.max(0, ev.value / 9))); });
  useSpeechRecognitionEvent('start', () => setOyendo(true));
  useSpeechRecognitionEvent('result', (ev) => {
    if (r.enCola > 0) return;
    const t = ev.results[0]?.transcript ?? '';
    r.fallas = 0;
    if (ev.isFinal) entregar(t);
    else if (t) { r.ultimoParcial = t; setParcial(t); r.p.alParcial(); }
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
    return () => { s.remove(); clearTimeout(r.timer); Oido.abort(); Speech.stop(); };
  }, [r, reintentar]);

  const terminar = useCallback(() => {
    r.enCola = Math.max(0, r.enCola - 1);
    if (r.enCola === 0) { setHablando(false); r.fallas = 0; clearTimeout(r.timer); r.timer = setTimeout(iniciar, 150); }
  }, [r, iniciar]);

  const hablar = useCallback((texto) => {
    if (r.ultimoParcial && r.enCola === 0) entregar(r.ultimoParcial); // lo que alguien venía diciendo no se pierde
    r.enCola += 1;
    r.ultimoParcial = '';
    setHablando(true);
    if (r.encendido) Oido.abort();
    let listo = false;
    const fin = () => { if (!listo) { listo = true; clearInterval(vigia); terminar(); } };
    // Algunos celulares no avisan que terminó de hablar, y el micrófono quedaba apagado para siempre.
    const vigia = setInterval(() => Speech.isSpeakingAsync().then((si) => { if (!si) fin(); }, fin), 5000);
    Speech.speak(texto, { language: 'es-AR', pitch: r.p.tono, onBoundary: () => { nivel.current = 1; }, onDone: fin, onStopped: fin, onError: fin });
  }, [r, entregar, terminar]);

  const callar = useCallback(() => { Speech.stop(); r.enCola = 0; setHablando(false); reintentar(); }, [r, reintentar]);

  return { nivel, oyendo, parcial, hablando, hablar, callar };
}
