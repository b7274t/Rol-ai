import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { C, F } from './tema';

/** Las piezas comunes, vestidas con una paleta y una letra. cambios: estilos que esa estética pisa. */
export function vestir(C, F, cambios = {}) {
  const base = {
    boton: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1, borderColor: C.borde, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel },
    principal: { backgroundColor: C.acento, borderColor: C.acento },
    botonTexto: { fontSize: 16, fontFamily: F.titulo },
    chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: C.borde, justifyContent: 'center' },
    seccion: { gap: 10, paddingBottom: 24 },
    titulo: { color: C.texto, fontSize: 21, fontFamily: F.titulo },
    nota: { color: C.tenue, fontSize: 14, lineHeight: 20 },
    rotulo: { color: C.tenue, fontSize: 14 },
    texto: { color: C.texto, fontSize: 16, lineHeight: 23 },
    entrada: { minWidth: 0, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: C.borde, backgroundColor: C.panel, color: C.texto, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
    fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    quitar: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
    hoja: { padding: 16, paddingBottom: 40 },
  };
  const e = StyleSheet.create(Object.fromEntries(Object.entries({ ...base, ...cambios }).map(([k, v]) => [k, { ...base[k], ...v }])));

  function Boton({ titulo, alTocar, tipo = 'normal', ocupado, desactivado, estilo }) {
    const principal = tipo === 'principal';
    const color = principal ? C.sobreAcento : tipo === 'peligro' ? C.rojo : C.texto;
    return (
      <Pressable accessibilityRole="button" disabled={ocupado || desactivado} onPress={alTocar}
        style={({ pressed }) => [e.boton, principal && e.principal, (pressed || desactivado) && { opacity: 0.55 }, estilo]}>
        {ocupado ? <ActivityIndicator color={color} /> : <Text style={[e.botonTexto, { color }]}>{titulo}</Text>}
      </Pressable>
    );
  }

  function Chip({ titulo, activo, alTocar }) {
    return (
      <Pressable accessibilityRole="button" accessibilityState={{ selected: !!activo }} onPress={alTocar} style={[e.chip, activo && e.principal]}>
        <Text style={{ color: activo ? C.sobreAcento : C.texto, fontSize: 15, fontFamily: F.cuerpo }}>{titulo}</Text>
      </Pressable>
    );
  }

  const Entrada = ({ estilo, ...p }) => <TextInput placeholderTextColor={C.tenue} style={[e.entrada, estilo]} {...p} />;

  /** Campo que guarda al salir, para no mandar un cambio por letra. */
  function Campo({ rotulo, valor, alGuardar, ...p }) {
    const [t, setT] = useState(valor);
    const r = useRef({});
    r.current = { t, alGuardar, guardado: r.current.guardado ?? valor };
    const guardar = () => { if (r.current.t !== r.current.guardado) { r.current.guardado = r.current.t; r.current.alGuardar(r.current.t); } };
    useEffect(() => { setT(valor); r.current.t = valor; r.current.guardado = valor; }, [valor]);
    useEffect(() => guardar, []); // también guarda si se cambia de pestaña sin salir del campo
    return (
      <View style={{ gap: 6 }}>
        <Text style={e.rotulo}>{rotulo}</Text>
        <Entrada accessibilityLabel={rotulo} value={t} onChangeText={setT} onBlur={guardar} onSubmitEditing={guardar} {...p} />
      </View>
    );
  }

  return { Boton, Chip, Entrada, Campo, e };
}

export const { Boton, Chip, Entrada, Campo, e } = vestir(C, F);

export const Seccion = ({ titulo, nota, children }) => (
  <View style={e.seccion}>
    <Text accessibilityRole="header" style={e.titulo}>{titulo}</Text>
    {nota ? <Text style={e.nota}>{nota}</Text> : null}
    {children}
  </View>
);

export function ListaEditable({ items, alCambiar, ejemplo }) {
  const [t, setT] = useState('');
  const agregar = () => { if (t.trim()) { alCambiar([...items, t.trim()]); setT(''); } };
  return (
    <View style={{ gap: 8 }}>
      {items.map((x) => (
        <View key={x} style={e.fila}>
          <Text style={[e.texto, { flex: 1 }]}>{x}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${x}`} hitSlop={8} style={e.quitar} onPress={() => alCambiar(items.filter((y) => y !== x))}>
            <Text style={{ color: C.rojo, fontSize: 15 }}>Quitar</Text>
          </Pressable>
        </View>
      ))}
      <View style={e.fila}>
        <Entrada estilo={{ flex: 1 }} value={t} onChangeText={setT} placeholder={ejemplo} onSubmitEditing={agregar} />
        <Boton titulo="Agregar" alTocar={agregar} desactivado={!t.trim()} />
      </View>
    </View>
  );
}
