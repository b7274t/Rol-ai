import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, UploadType } from 'expo-file-system';
import { Boton, Chip, Entrada, Seccion, e } from './ui';
import { AVISO_SRD, Detalle, Renglon } from './Reglas';
import { TIPOS } from './cerebro/libros.js';

const UNO = { razas: 'Raza', subrazas: 'Subraza', clases: 'Clase', subclases: 'Subclase', trasfondos: 'Trasfondo', dotes: 'Dote', conjuros: 'Conjuro', objetos: 'Objeto' };
const cuantos = (o) => Object.values(o ?? {}).flat().length;

/** Libros propios: la IA lee el PDF y sus opciones se suman al creador de todas las campañas. */
export function Libros({ libros, pedir, alAviso, pestanas }) {
  const [paso, setPaso] = useState('');
  const [texto, setTexto] = useState('');
  const [nombre, setNombre] = useState('');
  const [sin, setSin] = useState({}); // libro → tipos que no se quieren traer
  const [abierto, setAbierto] = useState(null);
  const [ver, setVer] = useState(null);
  const sigue = useRef(true);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  // La lectura sigue aunque se cambie de pantalla; el resultado llega como aviso.
  const correr = async (d) => {
    sigue.current = true;
    setPaso('Empezando…');
    try { const r = await pedir('libro', { ...d, paso: (t) => vivo.current && setPaso(t), sigue: () => sigue.current }); if (d.accion !== 'leer') alAviso(r || 'Listo.'); else { setTexto(''); setNombre(''); } } catch (x) { alAviso(x.message); }
    if (vivo.current) setPaso('');
  };
  const elegirPdf = async (id) => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      if (r.canceled) return;
      const [a] = r.assets, archivo = new File(a.uri);
      await correr({ accion: 'leer', id, nombre: nombre.trim() || a.name.replace(/\.pdf$/i, ''), archivo: { tamano: archivo.size ?? a.size, subir: (url, headers) => archivo.upload(url, { httpMethod: 'POST', uploadType: UploadType.BINARY_CONTENT, headers }) } });
    } catch (x) { alAviso(`No pude leer el PDF: ${x.message}`); }
  };

  return (
    <View style={{ flex: 1 }}>
      {pestanas}
      <ScrollView contentContainerStyle={[e.hoja, { paddingTop: 6 }]} keyboardShouldPersistTaps="handled">
        {paso ? <Seccion titulo="Leyendo" nota={paso}><Boton titulo="Detener" tipo="peligro" alTocar={() => { sigue.current = false; setPaso('Termino esta parte y paro…'); }} /></Seccion> : null}

        {libros.map((x) => {
          const faltan = cuantos(x.pendientes), hay = Object.keys(TIPOS).filter((k) => x[k]?.length), fuera = sin[x.id] ?? [];
          const vencido = x.fuente?.vence < Date.now();
          return (
            <Seccion key={x.id} titulo={x.nombre} nota={hay.map((k) => `${x[k].length} ${(x[k].length === 1 ? UNO[k] : TIPOS[k].nombre).toLowerCase()}`).join(', ') || 'Todavía sin contenido.'}>
              {faltan ? (
                <>
                  <Text style={e.texto}>Por traer:</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {Object.keys(TIPOS).filter((k) => x.pendientes[k]?.length).map((k) => <Chip key={k} titulo={`${TIPOS[k].nombre} ${x.pendientes[k].length}`} activo={!fuera.includes(k)} alTocar={() => setSin({ ...sin, [x.id]: fuera.includes(k) ? fuera.filter((y) => y !== k) : [...fuera, k] })} />)}
                  </View>
                  <Text style={e.nota}>{Object.keys(TIPOS).filter((k) => !fuera.includes(k)).flatMap((k) => x.pendientes[k] ?? []).map((y) => y.nombre ?? y).slice(0, 40).join(', ')}</Text>
                  {vencido ? <Boton titulo="Elegir el PDF de nuevo" tipo="principal" desactivado={!!paso} alTocar={() => elegirPdf(x.id)} />
                    : <Boton titulo="Traer lo marcado" tipo="principal" desactivado={!!paso || Object.keys(TIPOS).every((k) => fuera.includes(k) || !x.pendientes[k]?.length)} alTocar={() => correr({ accion: 'traer', id: x.id, tipos: Object.keys(TIPOS).filter((k) => !fuera.includes(k)) })} />}
                </>
              ) : null}
              {hay.length ? <Boton titulo={abierto === x.id ? 'Ocultar contenido' : 'Revisar contenido'} alTocar={() => setAbierto(abierto === x.id ? null : x.id)} /> : null}
              {abierto === x.id ? hay.map((k) => <View key={k}><Text style={[e.rotulo, { paddingTop: 8 }]}>{TIPOS[k].nombre}</Text>{x[k].map((y) => <Renglon key={y.id} titulo={y.nombre} alTocar={() => setVer({ tipo: UNO[k], x: y, id: x.id, k })} />)}</View>) : null}
              <Boton titulo="Borrar libro" tipo="peligro" desactivado={!!paso} alTocar={() => Alert.alert(`¿Borrar ${x.nombre}?`, 'Los personajes que usen sus opciones van a tener que elegir otras.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => correr({ accion: 'borrar', id: x.id }) }])} />
            </Seccion>
          );
        })}

        <Seccion titulo="Sumar un libro" nota="Elegí el PDF de un libro tuyo, de hasta 50 MB y 1000 páginas. La IA busca razas, clases, subclases, trasfondos, dotes, conjuros y objetos, y los suma al creador. Un libro largo lleva varios minutos y gasta cupo gratuito; si se corta, seguís después.">
          <Entrada accessibilityLabel="Nombre del libro" value={nombre} onChangeText={setNombre} placeholder="Nombre del libro (opcional)" />
          <Boton titulo="Elegir PDF del libro" tipo="principal" desactivado={!!paso} alTocar={() => elegirPdf()} />
          <Entrada accessibilityLabel="Texto propio" multiline value={texto} onChangeText={setTexto} placeholder="O pegá acá contenido propio: una subclase, un objeto, una raza de tu mundo…" estilo={{ minHeight: 90, textAlignVertical: 'top' }} />
          <Boton titulo="Leer este texto" desactivado={!!paso || !texto.trim()} alTocar={() => correr({ accion: 'leer', nombre: nombre.trim() || 'Contenido propio', texto })} />
          <Text style={e.nota}>El PDF se sube a Google para que Gemini lo lea, y ahí se borra a los dos días. En el plan gratuito, Google puede usar lo que se le manda para mejorar sus productos. La IA puede equivocarse al copiar: revisá el contenido antes de jugar.</Text>
        </Seccion>

        <Seccion titulo="Reglas incluidas" nota={AVISO_SRD} />
      </ScrollView>
      {ver ? <Detalle ver={ver} alCerrar={() => setVer(null)} pie={<Boton titulo="Quitar del libro" tipo="peligro" alTocar={() => { setVer(null); correr({ accion: 'borrar', id: ver.id, tipo: ver.k, item: ver.x.id }); }} />} /> : null}
    </View>
  );
}
