import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Boton, Campo, Chip, Entrada, Seccion, e } from './ui';
import { Nivel20 } from './Nivel20';
import { C, F } from './tema';

const NOMBRES = { fue: 'Fue', des: 'Des', con: 'Con', int: 'Int', sab: 'Sab', car: 'Car' };
const conSigno = (n) => (n >= 0 ? `+${n}` : `${n}`);
const mod = (v) => conSigno(Math.floor((v - 10) / 2));

export function Ficha({ c, pedir, mandar, alAviso, tono, setTono }) {
  const pj = c.personaje;
  const [enlace, setEnlace] = useState(c.nivel20);
  const [pedido, setPedido] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [verWeb, setVerWeb] = useState(false);
  const [piloto, setPiloto] = useState(null);

  const trabajar = async (cual, evento, datos) => {
    setOcupado(cual);
    try { alAviso((await pedir(evento, datos)) || 'Listo.'); if (cual === 'cambio') setPedido(''); } catch (x) { alAviso(x.message); }
    setOcupado('');
  };
  const elegirPdf = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      if (!r.canceled) await trabajar('nivel20', 'nivel20', { pdf: await new File(r.assets[0].uri).base64() });
    } catch (x) { alAviso(`No pude leer el PDF: ${x.message}`); }
  };
  const guardar = (cambios) => mandar('ficha', { cambios });
  const creado = !!pj.nombre && !!c.nivel20;
  const espacios = Object.entries(pj.espacios);
  const pestanas = (
    <View style={[e.fila, { paddingHorizontal: 16, paddingVertical: 10 }]}>
      <Chip titulo="En la app" activo={!verWeb} alTocar={() => setVerWeb(false)} />
      <Chip titulo="En Nivel20" activo={verWeb} alTocar={() => setVerWeb(true)} />
    </View>
  );
  if (verWeb) return <Nivel20 {...{ c, pedir, alAviso, pestanas }} ocupado={!!ocupado} alActualizar={(d) => trabajar('nivel20', 'nivel20', d)} piloto={piloto} alTerminar={() => { setPiloto(null); setPedido(''); }} />;

  return (
    <View style={{ flex: 1 }}>
    {pestanas}
    <ScrollView contentContainerStyle={[e.hoja, { paddingTop: 6 }]} keyboardShouldPersistTaps="handled">
      {pj.nombre ? (
        <Seccion titulo={pj.nombre} nota={[pj.especie, [pj.clase, pj.subclase && `(${pj.subclase})`].filter(Boolean).join(' '), `nivel ${pj.nivel}`].filter(Boolean).join(' · ')}>
          {c.nivel20 ? (
            <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => Linking.openURL(c.nivel20).catch((x) => alAviso(x.message))}>
              <Text style={{ color: C.acento, fontSize: 16, fontFamily: F.titulo, textDecorationLine: 'underline' }}>Abrir su ficha en Nivel20</Text>
            </Pressable>
          ) : null}
          <View style={s.grilla}>
            {Object.entries(pj.caracteristicas).map(([k, v]) => (
              <View key={k} style={s.celda}><Text style={e.rotulo}>{NOMBRES[k]}</Text><Text style={s.mod}>{mod(v)}</Text><Text style={e.rotulo}>{v}</Text></View>
            ))}
          </View>
          <Text style={e.texto}>CA {pj.ca} · Velocidad {pj.velocidad} pies · {pj.vida.actual} de {pj.vida.max} PG</Text>
          <View style={e.fila}>
            {[-5, -1, 1, 5].map((d) => (
              <Boton key={d} estilo={{ flex: 1 }} titulo={`${conSigno(d)} PG`} alTocar={() => guardar({ vida: { max: pj.vida.max, actual: Math.max(0, pj.vida.actual + d) } })} />
            ))}
          </View>
        </Seccion>
      ) : null}

      <Seccion titulo={pj.nombre ? 'Actualizar desde Nivel20' : 'Traer de Nivel20'} nota="Pegá el enlace si el personaje es público, o elegí el PDF que descargaste.">
        <Entrada accessibilityLabel="Enlace de Nivel20" value={enlace} onChangeText={setEnlace} placeholder="https://nivel20.com/games/…" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Boton titulo="Traer ficha" ocupado={ocupado === 'nivel20'} desactivado={!enlace.trim() || !!ocupado} alTocar={() => trabajar('nivel20', 'nivel20', { enlace })} />
        <Boton titulo="Elegir PDF" desactivado={!!ocupado} alTocar={elegirPdf} />
      </Seccion>

      <Seccion titulo={pj.nombre ? 'Pedir un cambio' : 'O que se cree solo'} nota={`${pj.nombre ? 'Por ejemplo: "subí a nivel 5" o "agregale una espada +1".' : 'Contale qué querés, o dejalo vacío para que elija todo. Respeta lo prohibido en la campaña.'} En Nivel20, la IA maneja la página con tu cuenta mientras la mirás. Su aviso legal prohíbe los programas automáticos sin permiso previo, así que podrían bloquear esa cuenta.`}>
        <Entrada accessibilityLabel="Pedido para la ficha" multiline value={pedido} onChangeText={setPedido} placeholder={pj.nombre ? 'Qué hay que cambiar' : 'Nivel 3, algo sigiloso y con mal genio'} />
        <Boton titulo={creado ? 'Hacerlo en Nivel20' : 'Crear en Nivel20'} tipo="principal" desactivado={!!ocupado || (creado && !pedido.trim())} alTocar={() => { setPiloto({ pedido }); setVerWeb(true); }} />
        <Boton titulo={pj.nombre ? 'Hacerlo solo en la app' : 'Crear solo en la app'} ocupado={ocupado === 'cambio'} desactivado={!!ocupado || (!!pj.nombre && !pedido.trim())}
          alTocar={() => trabajar('cambio', 'pedirFicha', { pedido: pj.nombre ? pedido : `Creá un personaje completo y original, con personalidad marcada. ${pedido || 'Elegí todo vos, nivel 1.'}` })} />
      </Seccion>

      {pj.nombre ? (
        <>
          <Seccion titulo="Identidad">
            <Campo rotulo="Nombre" valor={pj.nombre} alGuardar={(nombre) => guardar({ nombre })} />
            <Campo rotulo="También responde a (separado por comas)" valor={pj.apodos.join(', ')} alGuardar={(t) => guardar({ apodos: t.split(',').map((x) => x.trim()).filter(Boolean) })} />
            <Campo rotulo="Personalidad" multiline valor={pj.personalidad} alGuardar={(personalidad) => guardar({ personalidad })} />
            <Text style={e.rotulo}>Voz</Text>
            <View style={e.fila}>
              {[['Grave', 0.75], ['Normal', 1], ['Aguda', 1.3]].map(([n, v]) => <Chip key={n} titulo={n} activo={tono === v} alTocar={() => setTono(v)} />)}
            </View>
          </Seccion>
          <Lista titulo="Ataques" items={pj.ataques.map((a) => `${a.nombre}: ${conSigno(a.bono)}, ${a.danio}`)} />
          <Lista titulo="Espacios de conjuro" items={espacios.map(([n, x]) => `Nivel ${n}: quedan ${x.max - x.usados} de ${x.max}`)} />
          <Lista titulo="Hechizos" items={pj.hechizos.map((h) => `${h.nombre} (${h.nivel ? `nivel ${h.nivel}` : 'truco'})`)} />
          <Lista titulo="Equipo" items={pj.equipo.map((x) => (x.cantidad > 1 ? `${x.nombre} ×${x.cantidad}` : x.nombre))} />
          <Lista titulo="Competencias" items={pj.competencias} />
          <Lista titulo="Rasgos" items={pj.rasgos} />
        </>
      ) : null}
    </ScrollView>
    </View>
  );
}

const Lista = ({ titulo, items }) => (items.length ? <Seccion titulo={titulo}>{items.map((x, i) => <Text key={i} style={e.texto}>{x}</Text>)}</Seccion> : null);

const s = StyleSheet.create({
  grilla: { flexDirection: 'row', gap: 6 },
  celda: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: C.panel },
  mod: { color: C.texto, fontSize: 21, fontFamily: F.titulo },
});
