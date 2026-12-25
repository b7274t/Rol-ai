import { Children, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Barra, Boton, Chip, EnBarra, Entrada, e } from './ui-ficha';
import { buscar, cuerpoDe, datosDe } from './cerebro/catalogo.js';
import { CLARO as C, LETRA as F } from './tema';

// Texto que pide la licencia, tal cual.
export const AVISO_SRD = 'Esta obra incluye materiales extraídos del Documento de referencia del sistema 5.1 (“SRD 5.1”) de Wizards of the Coast LLC, que está disponible en https://dnd.wizards.com/es/resources/systems-reference-document. El SRD 5.1 tiene la licencia Creative Commons Atribución/Reconocimiento 4.0 Licencia Pública Internacional, que está disponible en https://creativecommons.org/licenses/by/4.0/legalcode.es.';

/** Muestra el texto de las reglas: negritas entre **, listas y filas de tabla entre |. */
export function Texto({ children }) {
  const bloques = [];
  for (const linea of String(children ?? '').split('\n')) {
    if (!linea.trim()) continue;
    if (!/^\|.*\|$/.test(linea)) { bloques.push(linea); continue; }
    const fila = linea.slice(1, -1).split('|');
    if (Array.isArray(bloques.at(-1))) bloques.at(-1).push(fila); else bloques.push([fila]);
  }
  return <View style={{ gap: 10 }}>{bloques.map((b, i) => (Array.isArray(b) ? <Tabla key={i} filas={b} /> : <Parrafo key={i} texto={b} />))}</View>;
}
const Parrafo = ({ texto }) => (
  <Text style={e.texto} selectable>{texto.split(/\*\*(.+?)\*\*/).map((t, i) => (i % 2 ? <Text key={i} style={{ fontFamily: F.titulo, color: C.acento }}>{t}</Text> : t))}</Text>
);
function Tabla({ filas }) {
  const ancha = filas[0].length > 4;
  const cuerpo = (
    <View style={[s.tabla, !ancha && { flex: 1 }]}>
      {filas.map((f, i) => (
        <View key={i} style={[s.fila, i > 0 && { borderTopWidth: 1, borderColor: C.borde }]}>
          {f.map((x, j) => <Text key={j} style={[s.celda, ancha ? { width: [56, 104, 200][j] ?? 86 } : { flex: x.length > 40 ? 2 : 1 }, i === 0 && { color: C.tenue }]}>{x}</Text>)}
        </View>
      ))}
    </View>
  );
  return ancha ? <ScrollView horizontal>{cuerpo}</ScrollView> : cuerpo;
}

/** Hoja que sube desde abajo, con título y botón para cerrar. */
export const Panel = ({ titulo, nota, alCerrar, children, pie }) => (
  <Modal visible animationType="slide" onRequestClose={alCerrar} statusBarTranslucent navigationBarTranslucent transparent>
    <SafeAreaProvider style={{ backgroundColor: C.barra }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}><SafeAreaView style={{ flex: 1, backgroundColor: C.fondo }} edges={['bottom']}>
        <Barra titulo={titulo} nota={nota} derecha={<EnBarra titulo="Cerrar" alTocar={alCerrar} />} />
        {children}
        {pie ? <View style={{ padding: 12, gap: 10 }}>{pie}</View> : null}
      </SafeAreaView></SafeAreaView>
    </SafeAreaProvider>
  </Modal>
);

/** Todo lo que dice el libro sobre un elemento. ver: { tipo, x, origen } */
export function Detalle({ ver, alCerrar, pie }) {
  const { tipo, x, origen } = ver;
  return (
    <Panel titulo={x.nombre} nota={[tipo, origen, x.libro].filter(Boolean).join(', ')} alCerrar={alCerrar} pie={pie}>
      <ScrollView contentContainerStyle={e.hoja}><View style={[e.seccion, { gap: 14 }]}>
        {datosDe(tipo, x).length ? <View style={{ gap: 2 }}>{datosDe(tipo, x).map((d) => <Text key={d} style={e.nota}>{d}</Text>)}</View> : null}
        {x.tabla ? <Tabla filas={x.tabla} /> : null}
        <Texto>{cuerpoDe(x) || 'El libro no da más detalles.'}</Texto>
        {x.ideas ? <Texto>{Object.entries(x.ideas).map(([k, l]) => `**${k}**\n${l.map((i) => `• ${i}`).join('\n')}`).join('\n')}</Texto> : null}
        {(x.subs ?? []).map((sub) => <View key={sub.id} style={{ gap: 10 }}><Text style={e.titulo}>{sub.nombre}</Text><Texto>{cuerpoDe(sub)}</Texto></View>)}
      </View></ScrollView>
    </Panel>
  );
}

export function Renglon({ titulo, nota, alTocar, derecha, color = C.texto }) {
  return (
    <View style={s.renglon}>
      <Pressable accessibilityRole="button" disabled={!alTocar} onPress={alTocar} style={{ flex: 1, paddingVertical: 9, minHeight: 48, justifyContent: 'center' }}>
        <Text style={{ color, fontSize: 16, fontFamily: F.cuerpo }}>{titulo}</Text>
        {nota ? <Text style={e.nota} numberOfLines={3}>{nota}</Text> : null}
      </Pressable>
      {derecha}
    </View>
  );
}

const FILTROS = [['Todo', undefined], ['Conjuros', ['conjuros']], ['Objetos', ['objetos']], ['Razas', ['razas']], ['Clases', ['clases']], ['Trasfondos', ['trasfondos']], ['Dotes', ['dotes']], ['Reglas', ['reglas']]];

/** Buscador de todo lo cargado: reglas libres y libros propios. */
export function Reglas({ cat, pestanas }) {
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState('Todo');
  const [nivel, setNivel] = useState(null);
  const [clase, setClase] = useState(null);
  const [ver, setVer] = useState(null);
  const buscado = useDeferredValue(q); // buscar en todos los textos tarda: no frena lo que se escribe
  const tipos = FILTROS.find(([n]) => n === filtro)[1];
  const lista = useMemo(() => {
    const r = buscar(cat, buscado, tipos ?? (buscado ? undefined : ['reglas']), 500);
    return filtro === 'Conjuros' ? r.filter(({ x }) => (nivel === null || x.nivel === nivel) && (!clase || x.clases.includes(clase))) : r;
  }, [cat, buscado, filtro, nivel, clase]);
  return (
    <View style={{ flex: 1 }}>
      {pestanas}
      <View style={{ paddingHorizontal: 12, paddingTop: 12, gap: 8 }}>
        <Entrada accessibilityLabel="Buscar en las reglas" value={q} onChangeText={setQ} placeholder="Buscar conjuros, objetos, reglas…" autoCorrect={false} />
        <Fila>{FILTROS.map(([n]) => <Chip key={n} titulo={n} activo={n === filtro} alTocar={() => setFiltro(n)} />)}</Fila>
        {filtro === 'Conjuros' ? (
          <>
            <Fila>{[null, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <Chip key={`${n}`} titulo={n === null ? 'Todos los niveles' : n ? `${n}` : 'Trucos'} activo={n === nivel} alTocar={() => setNivel(n)} />)}</Fila>
            <Fila><Chip titulo="Todas las clases" activo={!clase} alTocar={() => setClase(null)} />{cat.clases.filter((x) => x.magia).map((x) => <Chip key={x.id} titulo={x.nombre} activo={clase === x.id} alTocar={() => setClase(x.id)} />)}</Fila>
          </>
        ) : null}
      </View>
      <FlatList data={lista} keyExtractor={({ tipo, x, origen }) => `${tipo}${x.id ?? x.nombre}${origen ?? ''}`} style={s.lista} contentContainerStyle={s.dentro} keyboardShouldPersistTaps="handled" initialNumToRender={14}
        renderItem={({ item }) => <Renglon titulo={item.x.nombre} nota={[item.tipo, item.origen, item.tipo === 'Conjuro' ? datosDe('Conjuro', item.x)[0] : item.x.detalle ?? item.x.grupo, item.x.libro].filter(Boolean).join(', ')} alTocar={() => setVer(item)} />}
        ListEmptyComponent={<Text style={e.nota}>Nada con ese nombre. Probá con otra palabra, o cargá un libro que lo tenga.</Text>}
        ListFooterComponent={<Text style={[e.nota, { paddingTop: 24, fontSize: 12, lineHeight: 17 }]}>{AVISO_SRD}</Text>} />
      {ver ? <Detalle ver={ver} alCerrar={() => setVer(null)} /> : null}
    </View>
  );
}

/** Chips en una fila que se desliza. activo: posición del chip que tiene que quedar a la vista. */
export function Fila({ children, activo = -1, llenar }) {
  const lista = useRef(null), x = useRef([]);
  const mostrar = () => { if (activo >= 0 && x.current[activo] !== undefined) lista.current?.scrollTo({ x: Math.max(0, x.current[activo] - 60) }); };
  useEffect(mostrar, [activo]);
  return (
    <ScrollView ref={lista} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={llenar ? { flexGrow: 1 } : { gap: 8 }} onContentSizeChange={mostrar}>
      {activo < 0 ? children : Children.map(children, (h, i) => <View style={llenar && { flexGrow: 1 }} onLayout={(ev) => { x.current[i] = ev.nativeEvent.layout.x; }}>{h}</View>)}
    </ScrollView>
  );
}

/** Pestañas subrayadas. lista: [id, título] */
export const Pestanas = ({ lista, activa, alElegir }) => (
  <View style={s.pestanas} accessibilityRole="tablist">
    <Fila llenar activo={lista.findIndex(([id]) => id === activa)}>
      {lista.map(([id, n]) => (
        <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: id === activa }} onPress={() => alElegir(id)} style={[s.pestana, id === activa && { borderColor: C.barra }]}>
          <Text style={{ color: id === activa ? C.barra : C.texto, fontSize: 14, fontFamily: F.titulo }}>{n}</Text>
        </Pressable>
      ))}
    </Fila>
  </View>
);

const tipoDe = (o) => (o.escuela ? 'Conjuro' : o.tipo ? 'Objeto' : '');
/**
 * Lista para elegir una o varias opciones, con su texto a la vista. Lo prohibido y lo que ya se tiene se muestran apagados.
 * motivo(o) devuelve por qué no se puede elegir, o nada.
 */
export function Elegir({ titulo, nota, opciones, n = 1, libre, repetible, elegidos = [], motivo = () => '', alGuardar, alCerrar, boton = 'Guardar', arriba }) {
  const [ids, setIds] = useState(elegidos);
  const [q, setQ] = useState('');
  const [nivel, setNivel] = useState(null);
  const [abierto, setAbierto] = useState(null);
  const niveles = [...new Set(opciones.map((o) => (o.escuela ? o.nivel : null)))].filter((x) => x !== null).sort();
  const palabra = q.trim().toLowerCase();
  const lista = opciones.filter((o) => (!palabra || o.nombre.toLowerCase().includes(palabra)) && (nivel === null || o.nivel === nivel));
  const tocar = (id) => {
    if (repetible) { if (ids.length < n) setIds([...ids, id]); return; }
    if (ids.includes(id)) setIds(ids.filter((x) => x !== id));
    else if (n === 1) setIds([id]);
    else if (libre || ids.length < n) setIds([...ids, id]);
  };
  return (
    <Panel titulo={titulo} nota={nota ?? (n > 1 ? `Elegidos ${ids.length} de ${n}` : undefined)} alCerrar={alCerrar} pie={<Boton titulo={boton} tipo="principal" desactivado={!ids.length && !elegidos.length} alTocar={() => alGuardar(ids)} />}>
      <View style={{ paddingHorizontal: 12, paddingTop: 12, gap: 8 }}>
        {opciones.length > 12 ? <Entrada accessibilityLabel="Buscar opciones" value={q} onChangeText={setQ} placeholder="Buscar" autoCorrect={false} /> : null}
        {niveles.length > 1 ? <Fila>{[null, ...niveles].map((x) => <Chip key={`${x}`} titulo={x === null ? 'Todos' : x ? `Nivel ${x}` : 'Trucos'} activo={x === nivel} alTocar={() => setNivel(x)} />)}</Fila> : null}
        {arriba}
      </View>
      <FlatList data={lista} extraData={[ids, abierto]} keyExtractor={(o) => o.id} style={s.lista} contentContainerStyle={s.dentro} keyboardShouldPersistTaps="handled" initialNumToRender={14}
        renderItem={({ item: o }) => {
          const no = motivo(o), veces = ids.filter((x) => x === o.id).length, datos = datosDe(tipoDe(o), o), cuerpo = cuerpoDe(o);
          return (
            <View style={s.opcion}>
              <View style={e.fila}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: veces > 0, disabled: !!no }} accessibilityLabel={o.nombre} disabled={!!no} onPress={() => tocar(o.id)} style={[s.marcar, no && { opacity: 0.45 }]}>
                  <View style={[s.casilla, veces > 0 && { backgroundColor: C.acento, borderColor: C.acento }]}>{veces ? <Text style={{ color: C.sobreAcento, fontFamily: F.titulo }}>{repetible ? veces : '✓'}</Text> : null}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.texto, fontSize: 16, fontFamily: F.cuerpo }}>{o.nombre}</Text>
                    {no || datos.length ? <Text style={e.nota} numberOfLines={2}>{no || datos.slice(0, 2).join('. ')}</Text> : null}
                  </View>
                </Pressable>
                {repetible && veces ? <Enlace titulo="Quitar" color={C.rojo} alTocar={() => { const i = ids.lastIndexOf(o.id); setIds(ids.filter((_, j) => j !== i)); }} /> : null}
                {cuerpo ? <Enlace titulo={abierto === o.id ? 'Menos' : 'Leer'} alTocar={() => setAbierto(abierto === o.id ? null : o.id)} /> : null}
              </View>
              {abierto === o.id ? <View style={{ paddingBottom: 12, gap: 8 }}>{datos.map((d) => <Text key={d} style={e.nota}>{d}</Text>)}<Texto>{cuerpo}</Texto>{(o.subs ?? []).map((x) => <Texto key={x.id}>{`**${x.nombre}**\n${cuerpoDe(x)}`}</Texto>)}</View> : null}
            </View>
          );
        }}
        ListEmptyComponent={<Text style={e.nota}>No hay opciones con ese nombre.</Text>} />
    </Panel>
  );
}

export const Enlace = ({ titulo, alTocar, color = C.acento }) => (
  <Pressable accessibilityRole="button" onPress={alTocar} hitSlop={6} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}><Text style={{ color, fontSize: 15, fontFamily: F.titulo }}>{titulo}</Text></Pressable>
);

const s = StyleSheet.create({
  lista: { flex: 1, margin: 12, marginBottom: 0, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderWidth: 1, borderBottomWidth: 0, borderColor: C.borde, backgroundColor: C.panel },
  dentro: { marginTop: -1, paddingHorizontal: 14, paddingBottom: 16 }, // el borde de la primera fila queda tapado
  pestanas: { backgroundColor: C.panel, borderBottomWidth: 1, borderColor: C.borde },
  pestana: { minHeight: 48, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderColor: 'transparent' },
  tabla: { borderRadius: 6, borderWidth: 1, borderColor: C.borde, overflow: 'hidden' },
  fila: { flexDirection: 'row' },
  celda: { color: C.texto, fontSize: 14, lineHeight: 19, padding: 8 },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3, borderTopWidth: 1, borderColor: C.borde },
  opcion: { borderTopWidth: 1, borderColor: C.borde },
  marcar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 8 },
  casilla: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: C.tenue, alignItems: 'center', justifyContent: 'center' },
});
