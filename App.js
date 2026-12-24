import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useCerebro } from './src/usarCerebro';
import { useVoz } from './src/voz';
import { PonerClave, Campanas } from './src/Inicio';
import { Mesa } from './src/Mesa';
import { Ficha } from './src/Ficha';
import { Campana } from './src/Campana';
import { useFonts } from 'expo-font';
import { Montserrat_500Medium } from '@expo-google-fonts/montserrat/500Medium';
import { Montserrat_600SemiBold } from '@expo-google-fonts/montserrat/600SemiBold';
import { C, F } from './src/tema';

const PESTANAS = ['Mesa', 'Ficha', 'Campaña'];

function Principal() {
  useKeepAwake();
  const [pestana, setPestana] = useState('Mesa');
  const [aviso, setAviso] = useState('');
  const [escuchando, setEscuchando] = useState(false);
  const [quien, setQuien] = useState('');
  const [verCharla, setVerCharla] = useState(false);
  const [fuentes, sinFuentes] = useFonts({ Montserrat_500Medium, Montserrat_600SemiBold });
  const [tono, setTonoLocal] = useState(1);
  const voz = useRef(null);
  const ultimoParcial = useRef(0);

  const con = useCerebro({ alDecir: (t) => voz.current.hablar(t), alCallar: () => voz.current.callar(), alAviso: setAviso });
  const c = con.campana;
  const mandar = useCallback((evento, d) => con.pedir(evento, d).catch((x) => setAviso(x.message)), [con.pedir]);

  voz.current = useVoz({
    activo: escuchando && !!c, tono,
    nombres: c ? [c.personaje.nombre, ...c.personaje.apodos, c.dm, ...c.jugadores].filter(Boolean) : [],
    alFrase: (texto) => mandar('oir', { texto, quien }),
    alParcial: () => {
      if (Date.now() - ultimoParcial.current < 700) return;
      ultimoParcial.current = Date.now();
      mandar('hablando');
    },
    alAviso: setAviso,
    alDetener: () => setEscuchando(false),
  });

  useEffect(() => { AsyncStorage.getItem('rol-ia:tono').then((v) => v && setTonoLocal(Number(v))).catch(() => {}); }, []);
  const setTono = (v) => { setTonoLocal(v); AsyncStorage.setItem('rol-ia:tono', String(v)).catch(() => {}); };
  useEffect(() => { if (!aviso) return undefined; const t = setTimeout(() => setAviso(''), 9000); return () => clearTimeout(t); }, [aviso]);
  const salir = () => { setEscuchando(false); setQuien(''); setPestana('Mesa'); con.salir(); };

  let pantalla = null;
  if (!con.listo || (!fuentes && !sinFuentes)) pantalla = null;
  else if (!con.conClave) pantalla = <PonerClave alGuardar={con.guardarClave} alAviso={setAviso} />;
  else if (!c) pantalla = <Campanas con={con} alAviso={setAviso} />;
  else if (pestana === 'Mesa') pantalla = <Mesa {...{ c, estado: con.estado, voz: voz.current, escuchando, setEscuchando, quien, setQuien, mandar, verCharla, setVerCharla }} enviar={(texto) => mandar('oir', { texto, quien })} />;
  else if (pestana === 'Ficha') pantalla = <Ficha {...{ c, cat: con.cat, libros: con.libros, pedir: con.pedir, mandar, tono, setTono }} alAviso={setAviso} />;
  else pantalla = <Campana c={c} mandar={mandar} alSalir={salir} diagnostico={con.diagnostico} />;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.barra }}><SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: C.panel }}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.fondo }}>
        <View style={{ flex: 1 }}>{pantalla}</View>
        {aviso ? (
          <Pressable accessibilityRole="alert" onPress={() => setAviso('')} style={{ backgroundColor: C.texto, margin: 12, padding: 14, borderRadius: 10 }}>
            <Text style={{ color: C.fondo, fontSize: 15, lineHeight: 21 }}>{aviso}</Text>
          </Pressable>
        ) : null}
        {c ? (
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: C.borde, backgroundColor: C.panel }}>
            {PESTANAS.map((p) => (
              <Pressable key={p} accessibilityRole="tab" accessibilityState={{ selected: p === pestana }} onPress={() => setPestana(p)} style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 16, fontFamily: F.titulo, color: p === pestana ? C.barra : C.tenue }}>
                  {p}{p === 'Campaña' && c.pendientes.length ? ` (${c.pendientes.length})` : ''}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView></SafeAreaView>
  );
}

export default function App() { return <SafeAreaProvider><Principal /></SafeAreaProvider>; }
