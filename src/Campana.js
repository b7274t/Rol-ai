import { Platform, ScrollView, Share, Text, View } from 'react-native';
import { Barra, Boton, Campo, Chip, ListaEditable, Seccion, e } from './ui';

export function Campana({ c, mandar, alSalir, diagnostico }) {
  const cambiar = (d) => mandar('ajustes', d);
  return (
    <View style={{ flex: 1 }}><Barra titulo={c.nombre} nota="Campaña" /><ScrollView contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
      {c.pendientes.length > 0 && (
        <Seccion titulo="¿Es una regla del DM?" nota="Lo escuchó en la mesa, pero no sabe quién lo dijo.">
          {c.pendientes.map((p, i) => (
            <View key={i} style={{ gap: 8 }}>
              <Text style={e.texto}>{p.regla.replace(/\.$/, "")}.{p.prohibe.length ? ` Prohíbe: ${p.prohibe.join(', ')}.` : ''}</Text>
              <View style={e.fila}>
                <Boton estilo={{ flex: 1 }} titulo="Sí, aplicar" tipo="principal" alTocar={() => mandar('pendiente', { indice: i, aceptar: true })} />
                <Boton estilo={{ flex: 1 }} titulo="No" alTocar={() => mandar('pendiente', { indice: i, aceptar: false })} />
              </View>
            </View>
          ))}
        </Seccion>
      )}
      <Seccion titulo="Prohibido" nota="Clases, especies, hechizos u objetos que no puede usar.">
        <ListaEditable items={c.prohibidos} ejemplo="Artífice" alCambiar={(prohibidos) => cambiar({ prohibidos })} />
      </Seccion>
      <Seccion titulo="Reglas de la mesa">
        <ListaEditable items={c.reglas} ejemplo="Crítico hace daño máximo" alCambiar={(reglas) => cambiar({ reglas })} />
      </Seccion>
      <Seccion titulo="Iniciativa propia" nota="Cuánto motivo necesita para hablar sin que lo llamen.">
        <View style={[e.fila, { flexWrap: 'wrap' }]}>
          {[['Solo si lo llaman', 0], ['Reservado', 3], ['Equilibrado', 5], ['Lanzado', 8]].map(([n, v]) => <Chip key={v} titulo={n} activo={c.iniciativa === v} alTocar={() => cambiar({ iniciativa: v })} />)}
        </View>
      </Seccion>
      <Seccion titulo="Dados">
        <View style={e.fila}>
          <Chip titulo="Virtuales" activo={c.dados === 'virtual'} alTocar={() => cambiar({ dados: 'virtual' })} />
          <Chip titulo="Los tiramos nosotros" activo={c.dados === 'fisico'} alTocar={() => cambiar({ dados: 'fisico' })} />
        </View>
      </Seccion>
      <Seccion titulo="La mesa">
        <Campo rotulo="Nombre del DM" valor={c.dm} alGuardar={(dm) => cambiar({ dm })} />
        <Text style={e.rotulo}>Jugadores</Text>
        <ListaEditable items={c.jugadores} ejemplo="Nombre del jugador" alCambiar={(jugadores) => cambiar({ jugadores })} />
      </Seccion>
      {(c.resumen || c.recuerdos.length > 0) && (
        <Seccion titulo="Lo que recuerda">
          {c.resumen ? <Text style={e.texto}>{c.resumen}</Text> : null}
          {c.recuerdos.map((x, i) => <Text key={i} style={e.texto}>{x}</Text>)}
        </Seccion>
      )}
      <Seccion titulo="¿Algo anda mal?" nota="Comparte los últimos pedidos a la IA y sus errores. No incluye tu clave ni la conversación.">
        <Boton titulo="Compartir diagnóstico" alTocar={() => Share.share({ message: `Rol IA, Android ${Platform.Version}\n${diagnostico() || 'Sin pedidos todavía'}` })} />
      </Seccion>
      <Boton titulo="Cambiar de campaña" alTocar={alSalir} />
    </ScrollView></View>
  );
}
