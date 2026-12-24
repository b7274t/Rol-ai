import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, View } from 'react-native';
import { GLView } from 'expo-gl';
import { crearOrbe, ANIMO } from './orbe-gl';
import { NOCHE } from './tema';

export function Orbe({ lado, animo, nivel, dado }) {
  const [falla, setFalla] = useState(false);
  const vivo = useRef(true);
  const quieto = useRef(false);
  const p = useRef({});
  p.current = { animo, dado, nivel };
  const chico = lado < 120;

  useEffect(() => {
    vivo.current = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { quieto.current = v; }).catch(() => {});
    const s = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { quieto.current = v; });
    return () => { vivo.current = false; s.remove(); };
  }, []);

  const empezar = (gl) => {
    try {
      const cuadro = crearOrbe(gl, { fondo: NOCHE.fondo, chico });
      let antes = 0;
      const paso = (ahora) => {
        if (!vivo.current) return;
        requestAnimationFrame(paso);
        const { animo: a, dado: d, nivel: n } = p.current;
        // La sesión dura horas: menos cuadros cuando no pasa nada, ninguno con la app en segundo plano.
        const minimo = a === 'apagado' || a === 'pausado' ? 48 : 30;
        if (AppState.currentState !== 'active' || ahora - antes < minimo) return;
        const dt = Math.min(0.1, (ahora - antes) / 1000);
        antes = ahora;
        let v = n.current;
        n.current *= Math.exp(-dt * 6);
        if (a === 'hablando') v = Math.max(v * 0.8, 0.3 + 0.3 * Math.abs(Math.sin(ahora / 130) * Math.sin(ahora / 310)));
        else if (a !== 'escuchando') v = 0;
        cuadro(dt, { animo: a, nivel: v, dado: d, quieto: quieto.current });
        gl.endFrameEXP();
      };
      requestAnimationFrame(paso);
    } catch (e) { console.warn('Orbe:', e.message); setFalla(true); }
  };

  if (falla) return <View style={{ width: lado * 0.6, height: lado * 0.6, margin: lado * 0.2, borderRadius: lado, borderWidth: 2, borderColor: ANIMO[animo].color, backgroundColor: NOCHE.fondo }} />;
  return <GLView key={chico ? 'chico' : 'grande'} style={{ width: lado, height: lado }} msaaSamples={0} onContextCreate={empezar} />;
}
