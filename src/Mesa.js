import { useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Boton, Chip, Entrada, e } from './ui';
import { C } from './tema';

export function Mesa({ c, voz, estado, escuchando, setEscuchando, quien, setQuien, enviar, mandar }) {
  const [t, setT] = useState('');
  const lista = useRef(null);
  const pj = c.personaje;
  const situacion = c.pausado ? 'En pausa' : voz.hablando ? 'Hablando' : estado === 'pensando' ? 'Pensando…' : voz.oyendo ? 'Escuchando la mesa' : escuchando ? 'Abriendo el micrófono…' : 'Micrófono apagado';
  const mandarTexto = () => { if (t.trim()) { enviar(t.trim()); setT(''); } };

  return (
    <View style={{ flex: 1 }}>
      <View style={s.cabeza}>
        <View style={{ flex: 1 }}>
          <Text style={s.nombre} numberOfLines={1}>{pj.nombre || 'Sin personaje'}</Text>
          <Text style={{ color: voz.oyendo && !c.pausado ? C.verde : C.tenue, fontSize: 15 }}>{situacion}</Text>
        </View>
        {pj.vida.max > 0 && <Text style={s.vida}>{pj.vida.actual}<Text style={s.vidaMax}> / {pj.vida.max} PG</Text></Text>}
      </View>

      <FlatList ref={lista} data={c.registro} keyExtractor={(r, i) => `${r.t}-${i}`} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 10 }}
        onContentSizeChange={() => lista.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={<Text style={e.nota}>{pj.nombre ? `Prendé el micrófono y decí "vas vos, ${pj.nombre.split(' ')[0]}".` : 'Primero armá el personaje en la pestaña Ficha.'}</Text>}
        renderItem={({ item: r }) => r.tipo === 'sistema'
          ? <Text style={s.sistema}>{r.texto}</Text>
          : r.tipo === 'personaje'
            ? <View style={s.dicho}><Text style={s.dichoTexto}>{r.texto}</Text></View>
            : <Text style={e.texto}><Text style={{ color: C.tenue }}>{r.quien}: </Text>{r.texto}</Text>}
        ListFooterComponent={voz.parcial ? <Text style={[e.texto, { color: C.tenue }]}>{voz.parcial}…</Text> : null} />

      <View style={s.pie}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
          <Text style={e.rotulo}>Habla:</Text>
          {['', c.dm, ...c.jugadores].map((q) => <Chip key={q} titulo={q || 'Cualquiera'} activo={quien === q} alTocar={() => setQuien(q)} />)}
        </ScrollView>
        <View style={e.fila}>
          <Entrada estilo={{ flex: 1 }} accessibilityLabel="Escribir a la mesa" value={t} onChangeText={setT} placeholder="También podés escribir" onSubmitEditing={mandarTexto} />
          <Boton titulo="Enviar" alTocar={mandarTexto} desactivado={!t.trim()} />
        </View>
        <View style={e.fila}>
          <Boton estilo={{ flex: 1 }} titulo={escuchando ? 'Apagar micrófono' : 'Escuchar la mesa'} tipo={escuchando ? 'normal' : 'principal'} alTocar={() => setEscuchando(!escuchando)} />
          {voz.hablando
            ? <Boton estilo={{ flex: 1 }} titulo="Cortar" tipo="peligro" alTocar={voz.callar} />
            : c.pausado
              ? <Boton estilo={{ flex: 1 }} titulo="Reanudar" alTocar={() => mandar('ajustes', { pausado: false })} />
              : <Boton estilo={{ flex: 1 }} titulo="Te toca" tipo={escuchando ? 'principal' : 'normal'} desactivado={!pj.nombre} alTocar={() => mandar('turno')} />}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cabeza: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.borde, gap: 12 },
  nombre: { color: C.texto, fontSize: 26, fontFamily: 'serif', fontWeight: '700' },
  vida: { color: C.texto, fontSize: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  vidaMax: { color: C.tenue, fontSize: 15, fontWeight: '400' },
  sistema: { color: C.bronce, fontSize: 14, lineHeight: 20 },
  dicho: { backgroundColor: C.panel, borderRadius: 12, padding: 14 },
  dichoTexto: { color: C.texto, fontSize: 18, lineHeight: 26, fontFamily: 'serif' },
  pie: { padding: 12, gap: 10, borderTopWidth: 1, borderColor: C.borde },
});
