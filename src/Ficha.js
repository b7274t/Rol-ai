import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Barra, Boton, Campo, EnBarra, Entrada, Seccion, e } from './ui-ficha';
import { Editor, Voz } from './Editor';
import { Hoja } from './Hoja';
import { Libros } from './Libros';
import { Nivel20 } from './Nivel20';
import { Reglas, Renglon } from './Reglas';
import { caActual } from './cerebro/ficha.js';
import { calcular, conSigno, mod } from './cerebro/hoja.js';
import { CLARO as C, LETRA as F } from './tema';

const NOMBRES = { fue: 'Fue', des: 'Des', con: 'Con', int: 'Int', sab: 'Sab', car: 'Car' };

/** La pestaña Ficha: el creador de personajes, que usan la persona y la IA. */
export function Ficha({ c, cat, libros, pedir, mandar, alAviso, hablar }) {
  const pj = c.personaje;
  const [vista, setVista] = useState('Hoja');
  const [parte, setParte] = useState('General');
  const [paso, setPaso] = useState('raza');
  const [pedido, setPedido] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [verWeb, setVerWeb] = useState(false);
  const f = useMemo(() => (c.hoja ? calcular(c, cat) : null), [c, cat]);
  const editar = (p) => { setPaso(p); setVista('Editar'); };

  const trabajar = async (cual, evento, datos) => {
    setOcupado(cual);
    try { alAviso((await pedir(evento, datos)) || 'Listo.'); if (cual === 'cambio') setPedido(''); return true; } catch (x) { alAviso(x.message); return false; } finally { setOcupado(''); }
  };
  const crear = () => trabajar('cambio', 'pedirFicha', { pedido: pj.nombre ? pedido : `Creá un personaje completo y original, con personalidad marcada. ${pedido || 'Elegí todo vos, nivel 1.'}` });

  const volver = () => { setVista('Hoja'); setVerWeb(false); };
  const enHoja = vista === 'Hoja' || (vista === 'Editar' && !f);
  // El botón Atrás del celular vuelve a la hoja antes de salir de la app.
  useEffect(() => {
    if (enHoja) return undefined;
    const s = BackHandler.addEventListener('hardwareBackPress', () => { volver(); return true; });
    return () => s.remove();
  }, [enHoja]);

  const nivel = f ? f.nivel : pj.nombre && pj.nivel;
  const quien = [f ? f.nombreRaza : pj.especie, f ? f.nombreClase : pj.clase, nivel ? `nivel ${nivel}` : ''].filter(Boolean).join(', ');
  const pestanas = enHoja ? (
    <Barra titulo={pj.nombre || (f ? 'Sin nombre' : 'Personaje')} nota={quien}
      derecha={<>{f ? <EnBarra titulo="Editar" alTocar={() => setVista('Editar')} /> : null}<EnBarra titulo="Más" alTocar={() => setVista('Más')} /></>} />
  ) : <Barra atras={volver} titulo={{ Editar: pj.nombre || 'Personaje nuevo', Más: 'Más opciones', Libros: 'Mis libros' }[vista] ?? vista} nota={vista === 'Editar' ? quien : undefined} />;
  const pedirIA = (
    <Seccion titulo="Pedírselo a la IA" nota={f ? 'Usa este mismo creador y respeta lo prohibido en la campaña.' : 'Por ejemplo: "agregale una espada +1". Respeta lo prohibido en la campaña.'}>
      <Entrada accessibilityLabel="Pedido para la ficha" multiline value={pedido} onChangeText={setPedido} placeholder={f ? 'Subí a nivel 5, comprá una armadura mejor, terminá lo que falta…' : 'Qué hay que cambiar'} />
      <Boton titulo="Hacer el cambio" ocupado={ocupado === 'cambio'} desactivado={!!ocupado || !pedido.trim()} alTocar={crear} />
    </Seccion>
  );

  if (vista === 'Más') {
    return (
      <View style={{ flex: 1 }}>
        {pestanas}
        <ScrollView contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
          {pj.nombre || f ? pedirIA : null}
          <Seccion titulo="Reglas y libros">
            <View>
              <Renglon titulo="Reglas" nota="Buscar conjuros, objetos, clases y estados" color={C.acento} alTocar={() => setVista('Reglas')} />
              <Renglon titulo="Libros" nota="Sumar opciones de un PDF o de un texto tuyo" color={C.acento} alTocar={() => setVista('Libros')} />
              <Renglon titulo="Nivel20" nota="Traer un personaje por enlace o PDF" color={C.acento} alTocar={() => setVista('Nivel20')} />
            </View>
          </Seccion>
        </ScrollView>
      </View>
    );
  }
  if (vista === 'Reglas') return <Reglas {...{ cat, pestanas }} />;
  if (vista === 'Libros') return <Libros {...{ libros, pedir, alAviso, pestanas }} />;
  if (vista === 'Nivel20') {
    return verWeb ? <Nivel20 {...{ c, pedir, alAviso, pestanas }} ocupado={!!ocupado} alActualizar={() => trabajar('nivel20', 'nivel20', { enlace: c.nivel20 })} />
      : <Importar {...{ c, pestanas, ocupado, trabajar, alAviso }} alVer={() => setVerWeb(true)} />;
  }
  if (f && vista === 'Editar') return <Editor {...{ c, f, cat, pedir, alAviso, paso, setPaso, hablar, pestanas }}>{pedirIA}</Editor>;
  if (f) return <Hoja {...{ c, f, cat, pedir, alAviso, editar, pestanas, parte, setParte }} />;

  if (!pj.nombre) {
    return (
      <View style={{ flex: 1 }}>
        {pestanas}
        <ScrollView contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
          <Seccion titulo="Que lo cree la IA" nota="Contale qué querés, o dejalo vacío para que elija todo. Decide raza, clase, conjuros y equipo con las reglas de 5ª edición.">
            <Entrada accessibilityLabel="Pedido para la ficha" multiline value={pedido} onChangeText={setPedido} placeholder="Nivel 3, algo sigiloso y con mal genio" />
            <Boton titulo="Crear personaje" tipo="principal" ocupado={ocupado === 'cambio'} desactivado={!!ocupado} alTocar={crear} />
          </Seccion>
          <Seccion titulo="Crearlo a mano" nota="Paso a paso. La app calcula los números y te marca lo que falta.">
            <Boton titulo="Empezar" desactivado={!!ocupado} alTocar={async () => { try { await pedir('hoja', { nueva: true }); editar('raza'); } catch (x) { alAviso(x.message); } }} />
          </Seccion>
          <Seccion titulo="¿Ya lo tenés en Nivel20?"><Boton titulo="Traer de Nivel20" alTocar={() => setVista('Nivel20')} /></Seccion>
        </ScrollView>
      </View>
    );
  }
  return <Importada {...{ c, mandar, hablar, trabajar, pestanas, ocupado }} alPasar={() => trabajar('rehacer', 'pedirFicha', { rehacer: true })}>{pedirIA}</Importada>;
}

function Importar({ c, pestanas, ocupado, trabajar, alAviso, alVer }) {
  const [enlace, setEnlace] = useState(c.nivel20);
  useEffect(() => setEnlace(c.nivel20), [c.nivel20]);
  const elegirPdf = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      if (!r.canceled) await trabajar('nivel20', 'nivel20', { pdf: await new File(r.assets[0].uri).base64() });
    } catch (x) { alAviso(`No pude leer el PDF: ${x.message}`); }
  };
  return (
    <View style={{ flex: 1 }}>
      {pestanas}
      <ScrollView contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
        <Seccion titulo="Traer de Nivel20" nota={`Pegá el enlace si el personaje es público, o elegí el PDF que descargaste. La app no cambia nada en tu cuenta.${c.hoja ? ' Reemplaza al personaje de esta campaña.' : ''}`}>
          <Entrada accessibilityLabel="Enlace de Nivel20" value={enlace} onChangeText={setEnlace} placeholder="https://nivel20.com/games/…" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <Boton titulo="Traer ficha" ocupado={ocupado === 'nivel20'} desactivado={!enlace.trim() || !!ocupado} alTocar={() => trabajar('nivel20', 'nivel20', { enlace })} />
          <Boton titulo="Elegir PDF" desactivado={!!ocupado} alTocar={elegirPdf} />
        </Seccion>
        {c.nivel20 ? (
          <Seccion titulo="Verlo en la página">
            <Boton titulo="Ver en Nivel20" alTocar={alVer} />
            <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => Linking.openURL(c.nivel20).catch((x) => alAviso(x.message))}>
              <Text style={{ color: C.acento, fontSize: 16, fontFamily: F.titulo }}>Abrir en el navegador</Text>
            </Pressable>
          </Seccion>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** Ficha traída de Nivel20: se muestra tal cual, sin recalcular. */
function Importada({ c, mandar, hablar, trabajar, pestanas, ocupado, alPasar, children }) {
  const pj = c.personaje;
  const guardar = (cambios) => mandar('ficha', { cambios });
  return (
    <View style={{ flex: 1 }}>
      {pestanas}
      <ScrollView contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
        <Seccion titulo="Puntos de golpe" derecha={<Text style={s.mod}>{pj.vida.actual} de {pj.vida.max}</Text>}>
          <View style={e.fila}>
            {[-5, -1, 1, 5].map((d) => <Boton key={d} estilo={{ flex: 1, paddingHorizontal: 4 }} titulo={conSigno(d)} alTocar={() => mandar('jugar', { vida: d })} />)}
          </View>
        </Seccion>
        <Seccion titulo="Características" nota={`Clase de armadura ${caActual({ personaje: pj })}, velocidad ${pj.velocidad} pies`}>
          <View style={s.grilla}>
            {Object.entries(pj.caracteristicas).map(([k, v]) => (
              <View key={k} style={s.celda}><Text style={e.rotulo}>{NOMBRES[k]}</Text><Text style={s.mod}>{conSigno(mod(v))}</Text><Text style={e.rotulo}>{v}</Text></View>
            ))}
          </View>
        </Seccion>
        <Seccion titulo="Pasarlo al creador" nota="Esta ficha no se hizo en el creador, así que la app no calcula sus números. La IA la puede rehacer lo más parecida posible. Si usa opciones de un libro, cargalo antes en Más, Libros.">
          <Boton titulo="Rehacer en el creador" tipo="principal" ocupado={ocupado === 'rehacer'} desactivado={!!ocupado} alTocar={alPasar} />
        </Seccion>
        {children}
        <Seccion titulo="Identidad">
          <Campo rotulo="Nombre" valor={pj.nombre} alGuardar={(nombre) => guardar({ nombre })} />
          <Campo rotulo="También responde a (separado por comas)" valor={pj.apodos.join(', ')} alGuardar={(t) => guardar({ apodos: t.split(',').map((x) => x.trim()).filter(Boolean) })} />
          <Campo rotulo="Personalidad" multiline valor={pj.personalidad} alGuardar={(personalidad) => guardar({ personalidad })} />
          <Campo rotulo="Historia" multiline valor={pj.historia} alGuardar={(historia) => guardar({ historia })} />
          {pj.historia ? null : <Boton titulo="Que la IA invente su historia" ocupado={ocupado === 'historia'} desactivado={!!ocupado} alTocar={() => trabajar('historia', 'completar')} />}
        </Seccion>
        <Voz {...{ pj, guardar, hablar }} />
        <Lista titulo="Ataques" items={pj.ataques.map((a) => `${a.nombre}: ${conSigno(a.bono)}, ${a.danio}`)} />
        <Lista titulo="Espacios de conjuro" items={Object.entries(pj.espacios).map(([n, x]) => `Nivel ${n}: quedan ${x.max - x.usados} de ${x.max}`)} />
        <Lista titulo="Hechizos" items={pj.hechizos.map((h) => `${h.nombre} (${h.nivel ? `nivel ${h.nivel}` : 'truco'})`)} />
        <Lista titulo="Equipo" items={pj.equipo.map((x) => (x.cantidad > 1 ? `${x.nombre} ×${x.cantidad}` : x.nombre))} />
        <Lista titulo="Competencias" items={pj.competencias} />
        <Lista titulo="Rasgos" items={pj.rasgos} />
      </ScrollView>
    </View>
  );
}

const Lista = ({ titulo, items }) => (items.length ? <Seccion titulo={titulo}>{items.map((x, i) => <Text key={i} style={e.texto}>{x}</Text>)}</Seccion> : null);

const s = StyleSheet.create({
  grilla: { flexDirection: 'row', gap: 6 },
  celda: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 6, borderWidth: 1, borderColor: C.borde },
  mod: { color: C.texto, fontSize: 21, fontFamily: F.titulo },
});
