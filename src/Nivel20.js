import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Boton, Entrada, Seccion, e } from './ui';
import { C, F } from './tema';
import { PREPARAR, Puente } from './cerebro/pagina.js';

/**
 * La página del personaje en Nivel20, dentro de la app. Si es privado, se puede iniciar sesión ahí mismo.
 * piloto: { pedido } para que la IA maneje la página; alTerminar se llama cuando acaba o se detiene.
 */
export function Nivel20({ c, pedir, alAviso, ocupado, alActualizar, pestanas, piloto, alTerminar }) {
  const [enlace, setEnlace] = useState(c.nivel20);
  const [cambiar, setCambiar] = useState(!c.nivel20 && !piloto);
  const [intento, setIntento] = useState(0);
  const [cargando, setCargando] = useState(true);
  const web = useRef(null);
  const puedeVolver = useRef(false);
  const puente = useRef(null);
  puente.current ??= new Puente((codigo) => web.current?.injectJavaScript(codigo));
  const [inicio, setInicio] = useState(c.nivel20 || 'https://nivel20.com/games/dnd-5'); // fijo: guardar el personaje nuevo no recarga la página
  const [paso, setPaso] = useState('Abre Nivel20…');
  const [espera, setEspera] = useState(''); // qué necesita la IA de la persona
  const seguir = useRef(null);
  const detenido = useRef(false);

  useEffect(() => {
    if (!piloto) return undefined;
    detenido.current = false;
    pedir('pilotar', {
      pedido: piloto.pedido, pagina: puente.current, paso: setPaso, sigue: () => !detenido.current,
      ayuda: (motivo) => new Promise((ok) => {
        setEspera(motivo);
        seguir.current = () => { setEspera(''); ok(); };
      }),
    }).then(alAviso, (x) => alAviso(x.message)).finally(alTerminar);
    return () => { detenido.current = true; seguir.current?.(); };
  }, [piloto]);
  const detener = () => { detenido.current = true; setPaso('Deteniendo…'); seguir.current?.(); };

  const actualizar = async () => {
    const pdf = await puente.current.pdf(c.nivel20).catch(() => undefined); // con la sesión de la página sirve aunque sea privado
    alActualizar({ enlace: c.nivel20, pdf });
  };

  // El botón Atrás del celular vuelve dentro de la página antes de salir de la app.
  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!puedeVolver.current) return false;
      web.current?.goBack();
      return true;
    });
    return () => s.remove();
  }, []);

  const guardar = async () => {
    try { await pedir('ajustes', { nivel20: enlace }); setInicio(''); setCambiar(false); } catch (x) { alAviso(x.message); }
  };

  if (cambiar) {
    return (
      <View style={{ flex: 1 }}>
      {pestanas}
      <ScrollView contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
        <Seccion titulo="Enlace de tu personaje" nota="Abrí el personaje en Nivel20, copiá la dirección y pegala acá. Sirve también si es privado.">
          <Entrada accessibilityLabel="Dirección del personaje" value={enlace} onChangeText={setEnlace} placeholder="https://nivel20.com/games/…" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <Boton titulo="Guardar enlace" tipo="principal" desactivado={!enlace.trim()} alTocar={guardar} />
          {c.nivel20 ? <Boton titulo="Cancelar" alTocar={() => { setEnlace(c.nivel20); setCambiar(false); }} /> : null}
        </Seccion>
      </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 16 }}>
        {pestanas}
        <Pressable accessibilityRole="button" disabled={ocupado || !!piloto} style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => setCambiar(true)}>
          <Text style={{ color: C.acento, fontSize: 15, fontFamily: F.titulo }}>Cambiar enlace</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1, backgroundColor: C.panel }}>
        <WebView key={intento} ref={web} source={{ uri: inicio || c.nivel20 }} style={{ flex: 1, backgroundColor: C.panel }}
          originWhitelist={['https://*']} setSupportMultipleWindows={false}
          injectedJavaScriptBeforeContentLoaded={PREPARAR}
          onMessage={({ nativeEvent }) => puente.current.mensaje(nativeEvent.data)}
          onLoadStart={() => { setCargando(true); puente.current.carga(true); }} onLoadEnd={() => { setCargando(false); puente.current.carga(false); }}
          onLoadProgress={({ nativeEvent }) => { if (nativeEvent.progress >= 0.5) setCargando(false); }}
          onNavigationStateChange={(n) => { puedeVolver.current = n.canGoBack; }}
          renderError={() => (
            <View style={s.centro}>
              <Text style={[e.texto, { textAlign: 'center' }]}>No pude abrir Nivel20. Revisá la conexión.</Text>
              <Boton titulo="Reintentar" alTocar={() => setIntento(intento + 1)} />
            </View>
          )} />
        {cargando ? <View pointerEvents="none" style={s.centro}><ActivityIndicator size="large" color={C.acento} /></View> : null}
      </View>
      {piloto ? (
        <View style={{ padding: 12, gap: 10 }}>
          <Text accessibilityLiveRegion="polite" numberOfLines={4} style={e.texto}>{espera || paso}</Text>
          <View style={e.fila}>
            <Boton estilo={{ flex: 1 }} titulo="Detener" tipo="peligro" alTocar={detener} />
            {espera ? <Boton estilo={{ flex: 1.6 }} titulo="Seguir" tipo="principal" alTocar={() => seguir.current()} /> : null}
          </View>
        </View>
      ) : (
        <View style={[e.fila, { padding: 12 }]}>
          <Boton estilo={{ flex: 1 }} titulo="Actualizar" ocupado={ocupado} desactivado={!c.nivel20} alTocar={actualizar} />
          <Boton estilo={{ flex: 1.6 }} titulo="Abrir en el navegador" tipo="principal" alTocar={() => Linking.openURL(c.nivel20 || inicio).catch((x) => alAviso(x.message))} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  centro: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: C.panel },
});
