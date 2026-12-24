import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Boton, Chip, Entrada, e } from './ui';
import { Orbe } from './Orbe';
import { C, F } from './tema';

const COLOR = { apagado: C.tenue, pausado: C.tenue, escuchando: C.acento, pensando: C.violeta, hablando: C.ambar };

/** Reconoce una tirada en el registro: "Sigilo: 1d20 [13] +7 = 20 (20 natural)". */
export function leerTirada(r) {
  if (r?.tipo !== 'sistema') return null;
  const m = r.texto.match(/^(.*): .*d\d+.*\[.*\].* = (-?\d+)(?: \((\d+) natural\))?$/);
  return m && { motivo: m[1], total: m[2], natural: m[3] };
}

/** La última tirada, visible unos segundos. */
function useTirada(registro) {
  const [dado, setDado] = useState(null);
  const visto = useRef(registro.at(-1)?.t ?? 0);
  useEffect(() => {
    const nuevas = registro.filter((r) => r.t > visto.current);
    visto.current = registro.at(-1)?.t ?? visto.current;
    const t = nuevas.map(leerTirada).filter(Boolean).at(-1);
    if (t) setDado(t);
  }, [registro]);
  useEffect(() => { if (!dado) return undefined; const t = setTimeout(() => setDado(null), 4500); return () => clearTimeout(t); }, [dado]);
  return dado;
}

/** Lo que hace el personaje va más apagado que lo que dice, que viene entre comillas. */
const Dicho = ({ texto }) => (texto.includes('"') ? texto.split(/("[^"]*"?)/).filter(Boolean).map((x, i) => <Text key={i} style={!x.startsWith('"') && { color: C.tenue }}>{x}</Text>) : texto);

export function Mesa({ c, voz, estado, escuchando, setEscuchando, quien, setQuien, enviar, mandar, verCharla, setVerCharla }) {
  const [t, setT] = useState('');
  const [zona, setZona] = useState({ width: 0, height: 0 });
  const lista = useRef(null);
  const dado = useTirada(c.registro);
  const pj = c.personaje;
  const nombre = pj.nombre.split(' ')[0];
  const animo = c.pausado ? 'pausado' : voz.hablando ? 'hablando' : estado === 'pensando' ? 'pensando' : voz.oyendo ? 'escuchando' : 'apagado';
  const situacion = { pausado: 'En pausa', hablando: 'Hablando', pensando: 'Pensando', escuchando: 'Escuchando la mesa', apagado: escuchando ? 'Abriendo el micrófono' : 'Micrófono apagado' }[animo];
  const mandarTexto = () => { if (t.trim()) { enviar(t.trim()); setT(''); } };
  const dicho = c.registro.findLast((r) => r.tipo === 'personaje');
  const lado = Math.floor(Math.min(zona.width, zona.height));

  const accion = voz.hablando ? { titulo: 'Cortar', tipo: 'peligro', alTocar: voz.callar }
    : c.pausado ? { titulo: 'Reanudar', alTocar: () => mandar('ajustes', { pausado: false }) }
      : { titulo: 'Te toca', tipo: escuchando ? 'principal' : 'normal', desactivado: !pj.nombre, alTocar: () => mandar('turno') };

  return (
    <View style={{ flex: 1 }}>
      <View style={s.cabeza}>
        {verCharla ? <Orbe lado={56} animo={animo} nivel={voz.nivel} dado={!!dado} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={s.nombre} numberOfLines={1}>{pj.nombre || 'Sin personaje'}</Text>
          {verCharla ? <Text style={{ color: COLOR[animo], fontSize: 15, fontFamily: F.cuerpo }}>{situacion}</Text> : null}
        </View>
        {pj.vida.max > 0 && (
          <View style={{ alignItems: 'flex-end', gap: 5 }}>
            <Text style={s.vida}>{pj.vida.actual}<Text style={s.vidaMax}> / {pj.vida.max} PG</Text></Text>
            <View style={s.barra}><View style={{ height: 4, borderRadius: 2, width: `${(100 * pj.vida.actual) / pj.vida.max}%`, backgroundColor: pj.vida.actual * 3 <= pj.vida.max ? C.rojo : C.acento }} /></View>
          </View>
        )}
      </View>

      {verCharla ? (
        <FlatList ref={lista} data={c.registro} keyExtractor={(r, i) => `${r.t}-${i}`} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}
          keyboardShouldPersistTaps="handled" onContentSizeChange={() => lista.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={<Text style={e.nota}>Todavía no se dijo nada. Escribí abajo o prendé el micrófono.</Text>}
          renderItem={({ item: r }) => r.tipo === 'sistema'
            ? <Text style={s.sistema}>{r.texto}</Text>
            : r.tipo === 'personaje'
              ? <Text style={s.dichoCharla}><Dicho texto={r.texto} /></Text>
              : <Text style={e.texto}><Text style={{ color: C.tenue }}>{r.quien}: </Text>{r.texto}</Text>}
          ListFooterComponent={voz.parcial ? <Text style={[e.texto, { color: C.tenue }]}>{voz.parcial}…</Text> : null} />
      ) : (
        <View style={{ flex: 1 }}>
          <Pressable style={s.escena} onLayout={(ev) => setZona(ev.nativeEvent.layout)} disabled={accion.desactivado} onPress={accion.alTocar}
            accessible={false} importantForAccessibility="no">
            {lado > 0 ? <Orbe lado={lado} animo={animo} nivel={voz.nivel} dado={!!dado} /> : null}
            {dado ? (
              <View pointerEvents="none" style={s.tirada} accessibilityLiveRegion="polite">
                <Text style={[s.total, dado.natural === '20' && { color: C.ambar }, dado.natural === '1' && { color: C.rojo }]}>{dado.total}</Text>
                <Text style={s.motivo} numberOfLines={2}>{dado.motivo}</Text>
              </View>
            ) : null}
          </Pressable>
          <View style={s.leyenda}>
            <Text style={{ color: COLOR[animo], fontSize: 17, fontFamily: F.titulo }}>{situacion}</Text>
            {voz.parcial
              ? <Text style={[s.frase, { color: C.tenue }]} numberOfLines={3} ellipsizeMode="head">{voz.parcial}</Text>
              : <Text style={s.frase} numberOfLines={5}>{dicho ? <Dicho texto={dicho.texto} /> : (pj.nombre ? `Prendé el micrófono y decí "vas vos, ${nombre}".` : 'Primero armá el personaje en la pestaña Ficha.')}</Text>}
          </View>
        </View>
      )}

      <View style={s.pie}>
        <View style={e.fila}>
          <ScrollView horizontal style={{ flex: 1 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
            <Text style={e.rotulo}>Habla:</Text>
            {['', c.dm, ...c.jugadores].map((q) => <Chip key={q} titulo={q || 'Cualquiera'} activo={quien === q} alTocar={() => setQuien(q)} />)}
          </ScrollView>
          <Pressable accessibilityRole="button" style={s.cambiar} onPress={() => setVerCharla(!verCharla)}>
            <Text style={{ color: C.acento, fontSize: 15, fontFamily: F.titulo }}>{verCharla ? 'Ver orbe' : 'Ver charla'}</Text>
          </Pressable>
        </View>
        {verCharla ? (
          <View style={e.fila}>
            <Entrada estilo={{ flex: 1 }} accessibilityLabel="Escribir a la mesa" value={t} onChangeText={setT} placeholder="Escribí a la mesa" onSubmitEditing={mandarTexto} />
            <Boton titulo="Enviar" alTocar={mandarTexto} desactivado={!t.trim()} />
          </View>
        ) : null}
        <View style={e.fila}>
          <Boton estilo={{ flex: 1 }} titulo={escuchando ? 'Apagar micrófono' : 'Escuchar la mesa'} tipo={escuchando ? 'normal' : 'principal'} alTocar={() => setEscuchando(!escuchando)} />
          <Boton estilo={{ flex: 1 }} {...accion} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cabeza: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 12 },
  nombre: { color: C.texto, fontSize: 25, fontFamily: F.titulo },
  vida: { color: C.texto, fontSize: 22, fontFamily: F.titulo, fontVariant: ['tabular-nums'] },
  vidaMax: { color: C.tenue, fontSize: 15, fontFamily: F.cuerpo },
  barra: { width: 88, height: 4, borderRadius: 2, backgroundColor: C.borde },
  escena: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tirada: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  total: { color: C.texto, fontSize: 76, lineHeight: 84, fontFamily: F.titulo, textShadowColor: C.fondo, textShadowRadius: 18 },
  motivo: { color: C.texto, fontSize: 15, fontFamily: F.cuerpo, textAlign: 'center', maxWidth: 170, textShadowColor: C.fondo, textShadowRadius: 10 },
  leyenda: { minHeight: 132, paddingHorizontal: 24, paddingBottom: 10, alignItems: 'center', gap: 8 },
  frase: { color: C.texto, fontSize: 17, lineHeight: 24, textAlign: 'center' },
  sistema: { color: C.violeta, fontSize: 14, lineHeight: 20 },
  dichoCharla: { color: C.texto, fontSize: 18, lineHeight: 26, borderLeftWidth: 3, borderLeftColor: C.ambar, paddingLeft: 12 },
  cambiar: { minHeight: 44, justifyContent: 'center', paddingLeft: 8 },
  pie: { padding: 12, gap: 10 },
});
