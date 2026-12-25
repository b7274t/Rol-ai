// Las piezas de la pestaña Ficha: barra roja, tarjetas blancas y letra Montserrat.
import { Pressable, Text, View } from 'react-native';
import { vestir } from './ui';
import { CLARO as C, LETRA as F } from './tema';

export const { Boton, Chip, Entrada, Campo, e } = vestir(C, F, {
  boton: { borderRadius: 8, paddingHorizontal: 12 },
  botonTexto: { fontSize: 15, textAlign: 'center' },
  chip: { borderRadius: 8, backgroundColor: C.panel },
  entrada: { borderRadius: 8 },
  titulo: { fontSize: 18 },
  hoja: { padding: 12 },
  seccion: { padding: 14, paddingBottom: 14, marginBottom: 12, borderRadius: 8, borderWidth: 1, borderColor: C.borde, backgroundColor: C.panel },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: C.barra },
  barraTitulo: { color: C.sobreBarra, fontSize: 21, lineHeight: 27, fontFamily: F.titulo },
  barraNota: { color: C.sobreBarra, fontSize: 14, lineHeight: 19 },
  enBarra: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
});

/** Barra roja de arriba. atras y derecha son opcionales. */
export const Barra = ({ titulo, nota, atras, derecha }) => (
  <View style={e.barra}>
    {atras ? <EnBarra titulo="Volver" alTocar={atras} /> : null}
    <View style={{ flex: 1 }}>
      <Text accessibilityRole="header" style={e.barraTitulo} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{titulo}</Text>
      {nota ? <Text style={e.barraNota} numberOfLines={2}>{nota}</Text> : null}
    </View>
    {derecha}
  </View>
);
export const EnBarra = ({ titulo, alTocar, desactivado }) => (
  <Pressable accessibilityRole="button" disabled={desactivado} onPress={alTocar} style={({ pressed }) => [e.enBarra, pressed && { opacity: 0.6 }]}><Text style={{ color: C.sobreBarra, fontSize: 15, fontFamily: F.titulo }}>{titulo}</Text></Pressable>
);

/** Tarjeta con título. derecha: algo a la altura del título. */
export const Seccion = ({ titulo, nota, derecha, children }) => (
  <View style={e.seccion}>
    <View style={[e.fila, { minHeight: 30 }]}><Text accessibilityRole="header" style={[e.titulo, { flex: 1 }]}>{titulo}</Text>{derecha}</View>
    {nota ? <Text style={e.nota}>{nota}</Text> : null}
    {children}
  </View>
);
