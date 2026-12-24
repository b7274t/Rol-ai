import { useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Barra, Boton, Entrada, Seccion, e } from './ui';

export function PonerClave({ alGuardar, alAviso }) {
  const [clave, setClave] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const ir = async () => {
    setOcupado(true);
    try { await alGuardar(clave); } catch (x) { alAviso(x.message); setOcupado(false); }
  };
  return (
    <View style={{ flex: 1 }}><Barra titulo="Rol IA" /><ScrollView contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
      <Seccion titulo="Activar la IA gratuita" nota="Entrá con tu cuenta de Google, creá una clave de API y pegala acá. No pide tarjeta. La clave queda guardada solo en este celular.">
        <Boton titulo="Conseguir mi clave" alTocar={() => Linking.openURL('https://aistudio.google.com/apikey')} />
        <Entrada accessibilityLabel="Clave de Gemini" value={clave} onChangeText={setClave} placeholder="Pegá la clave" autoCapitalize="none" autoCorrect={false} secureTextEntry />
        <Boton titulo="Empezar" tipo="principal" ocupado={ocupado} alTocar={ir} desactivado={!clave.trim()} />
      </Seccion>
      <Seccion titulo="Qué se envía" nota="El texto de lo que se habla en la mesa va a Gemini. En el plan gratuito, Google puede usarlo para mejorar sus productos. Avisales a los demás jugadores." />
    </ScrollView></View>
  );
}

export function Campanas({ con, alAviso }) {
  const [lista, setLista] = useState([]);
  const [nombre, setNombre] = useState('');
  useEffect(() => { con.pedir('campanas').then(setLista).catch((x) => alAviso(x.message)); }, []);
  const elegir = (ev, d) => con.elegir(ev, d).catch((x) => alAviso(x.message));
  return (
    <View style={{ flex: 1 }}><Barra titulo="Rol IA" /><ScrollView contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
      <Seccion titulo="Campañas" nota={lista.length === 0 ? 'Todavía no hay ninguna. Creá la primera.' : null}>
        {lista.map((c) => <Boton key={c.id} titulo={c.personaje ? `${c.nombre} · ${c.personaje}` : c.nombre} alTocar={() => elegir('abrir', { id: c.id })} />)}
      </Seccion>
      <Seccion titulo="Campaña nueva">
        <Entrada accessibilityLabel="Nombre de la campaña" value={nombre} onChangeText={setNombre} placeholder="Nombre de la campaña" />
        <Boton titulo="Crear campaña" tipo="principal" desactivado={!nombre.trim()} alTocar={() => elegir('crear', { nombre })} />
      </Seccion>
      <Boton titulo="Cambiar la clave de la IA" alTocar={() => con.olvidarClave().catch((x) => alAviso(x.message))} />
    </ScrollView></View>
  );
}
