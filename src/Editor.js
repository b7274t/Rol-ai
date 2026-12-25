import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Boton, Campo, Chip, Entrada, Seccion, e } from './ui-ficha';
import { Elegir, Enlace, Fila, Pestanas, Renglon, Texto } from './Reglas';
import { Pasos } from './Hoja';
import { ALINEAMIENTOS, CAR } from './cerebro/catalogo.js';
import { estaProhibido } from './cerebro/ficha.js';
import { CARS, conSigno, ESTANDAR, METODOS, mod, MONEDAS, pasoDe, puntosUsados } from './cerebro/hoja.js';
import { GENEROS, VOCES, vozDe } from './cerebro/voces.js';
import { CLARO as C, LETRA as F } from './tema';

export const PASOS = [['raza', 'Raza'], ['clase', 'Clase'], ['caracteristicas', 'Características'], ['trasfondo', 'Trasfondo'], ['equipo', 'Equipo'], ['conjuros', 'Conjuros'], ['identidad', 'Identidad']];
const SUMAS = [['Nada', ''], ['CA', 'ca'], ['PG', 'vida'], ['Salvaciones', 'salv'], ['Velocidad (pies)', 'velocidad'], ['Iniciativa', 'iniciativa'], ...CARS.map((k) => [CAR[k], k])];

/** El creador paso a paso. Cada cambio se guarda al momento y recalcula todo. */
export function Editor({ c, f, cat, pedir, alAviso, paso, setPaso, hablar, pestanas, children }) {
  const { hoja, personaje: pj } = c;
  const [panel, setPanel] = useState(null);
  const guardar = (cambios, mas) => pedir('hoja', { cambios, ...mas }).then(() => true, (x) => { alAviso(x.message); return false; });
  const prohibido = (o) => { const p = estaProhibido(c, o.nombre); return p ? 'Prohibido en esta campaña' : o.ya ? 'Ya lo tiene' : ''; };
  const elegir = (d) => setPanel({ motivo: prohibido, ...d });
  const cerrar = () => setPanel(null);
  const [inventando, setInventando] = useState(false);
  const inventar = () => { setInventando(true); pedir('completar').catch((x) => alAviso(x.message)).finally(() => setInventando(false)); };

  const decisiones = f.decisiones.filter((d) => pasoDe(d, hoja) === paso);
  const Decisiones = decisiones.length ? <View style={{ gap: 8, paddingBottom: 12 }}>{decisiones.map((d) => <Decision key={d.clave} d={d} alTocar={() => elegir({
    titulo: d.titulo, opciones: d.opciones, n: d.n, libre: d.libre, repetible: d.repetible, elegidos: d.elegidos.map((o) => o.id),
    nota: d.libre ? `Al menos ${d.n}. Podés sumar los que encuentre jugando.` : undefined,
    alGuardar: (ids) => { cerrar(); guardar({ elecciones: [{ clave: d.clave, valores: ids }] }); },
  })} />)}</View> : null;
  const unico = (titulo, opciones, actual, alElegir) => elegir({ titulo, opciones, elegidos: actual ? [actual] : [], alGuardar: ([id]) => { cerrar(); if (id) alElegir(id); } });

  const raza = cat.de.razas.get(hoja.raza), tras = cat.de.trasfondos.get(hoja.trasfondo);
  const total = hoja.clases.reduce((s, x) => s + x.nivel, 0);
  const clases = (l) => guardar({ clases: l.map((x) => ({ clase: x.id, nivel: x.nivel })) });

  const vista = {
    raza: () => (
      <>
        <Elegido titulo="Raza" x={raza} vacio="Elegir raza" alTocar={() => unico('Raza', cat.razas, hoja.raza, (id) => guardar({ raza: id }))} />
        {Decisiones}
        {raza ? <Rasgos l={f.rasgos.filter((r) => r.id.startsWith(`${raza.id}/`) || raza.subs?.some((x) => r.id.startsWith(`${x.id}/`)))} /> : null}
      </>
    ),
    clase: () => (
      <>
        {hoja.clases.map((x, i) => {
          const k = cat.de.clases.get(x.id);
          const tiradas = Array.from({ length: x.nivel }, (_, n) => n + 1).filter((n) => i || n > 1);
          return (
            <Seccion key={x.id} titulo={k?.nombre ?? x.id} nota={k ? `Dado de golpe d${k.dg}${i ? ', clase sumada' : ''}` : 'Su libro ya no está cargado.'}>
              <View style={e.fila}>
                <Text style={[e.texto, { flex: 1 }]}>Nivel</Text>
                <Pasos valor={x.nivel} min={1} max={x.nivel + 20 - total} que={`nivel de ${k?.nombre}`} alCambiar={(nivel) => clases(hoja.clases.map((y) => (y.id === x.id ? { ...y, nivel } : y)))} />
              </View>
              {k && tiradas.length ? (
                <>
                  <Campo key={tiradas.length} rotulo={`Puntos de golpe tirados, del nivel ${tiradas[0]} al ${tiradas.at(-1)}. Vacío usa el promedio (${k.dg / 2 + 1})`} keyboardType="numbers-and-punctuation" placeholder="5, 8, 3"
                    valor={tiradas.some((n) => hoja.pg[`${x.id}:${n}`]) ? tiradas.map((n) => hoja.pg[`${x.id}:${n}`] ?? '').join(', ') : ''}
                    alGuardar={(t) => { const v = t.split(','); guardar({ pg: Object.fromEntries(tiradas.map((n, j) => [`${x.id}:${n}`, parseInt(v[j], 10) || null])) }); }} />
                  <Boton titulo={`Tirar ${tiradas.length}d${k.dg}`} alTocar={() => guardar({ pg: Object.fromEntries(tiradas.map((n) => [`${x.id}:${n}`, 1 + Math.floor(Math.random() * k.dg)])) })} />
                </>
              ) : null}
              <View style={e.fila}>
                <Boton estilo={{ flex: 1 }} titulo="Cambiar" alTocar={() => unico('Clase', cat.clases.filter((y) => y.id === x.id || !hoja.clases.some((z) => z.id === y.id)), x.id, (id) => clases(hoja.clases.map((y) => (y.id === x.id ? { ...y, id } : y))))} />
                {hoja.clases.length > 1 ? <Boton estilo={{ flex: 1 }} tipo="peligro" titulo="Quitar" alTocar={() => clases(hoja.clases.filter((y) => y.id !== x.id))} /> : null}
              </View>
            </Seccion>
          );
        })}
        {total < 20 ? <Boton estilo={{ marginBottom: 12 }} titulo={hoja.clases.length ? 'Sumar otra clase' : 'Elegir clase'} tipo={hoja.clases.length ? 'normal' : 'principal'}
          alTocar={() => unico(hoja.clases.length ? 'Otra clase' : 'Clase', cat.clases.filter((y) => !hoja.clases.some((z) => z.id === y.id)), null, (id) => clases([...hoja.clases, { id, nivel: 1 }]))} /> : null}
        {Decisiones}
      </>
    ),
    caracteristicas: () => <Caracteristicas {...{ hoja, f, guardar, pedir, alAviso }} />,
    trasfondo: () => (
      <>
        <Elegido titulo="Trasfondo" x={tras} vacio="Elegir trasfondo" alTocar={() => unico('Trasfondo', cat.trasfondos, hoja.trasfondo, (id) => guardar({ trasfondo: id }))} />
        {tras?.propio ? (
          <Seccion titulo="Tu trasfondo">
            <Campo rotulo="Cómo se llama" valor={hoja.propio.nombre} alGuardar={(nombre) => guardar({ trasfondo_propio: { ...hoja.propio, nombre } })} />
            <Campo rotulo="Rasgo e historia" multiline valor={hoja.propio.texto} alGuardar={(texto) => guardar({ trasfondo_propio: { ...hoja.propio, texto } })} />
          </Seccion>
        ) : null}
        {Decisiones}
        {tras ? <Rasgos l={f.rasgos.filter((r) => r.origen === tras.nombre)} /> : null}
        {tras?.ideas ? (
          <Seccion titulo="Ideas de personalidad" nota="Tocá una para sumarla a su personalidad.">
            {Object.entries(tras.ideas).map(([k, l]) => (
              <View key={k}><Text style={[e.rotulo, { paddingTop: 8 }]}>{k}</Text>
                {l.map((x) => { const ya = pj.personalidad.includes(x); return <Renglon key={x} titulo={x} color={ya ? C.acento : C.texto} alTocar={() => guardar({ personalidad: ya ? pj.personalidad.replace(x, '').replace(/\n{2,}/g, '\n').trim() : `${pj.personalidad}\n${x}`.trim() })} />; })}
              </View>
            ))}
          </Seccion>
        ) : null}
      </>
    ),
    equipo: () => <Equipo {...{ c, f, cat, guardar, pedir, elegir, cerrar, Decisiones }} />,
    conjuros: () => (f.magia.length || decisiones.length ? (
      <>
        <Text style={[e.nota, { paddingBottom: 16 }]}>{f.magia.map((m) => `${m.clase}: CD ${m.cd}, ataque ${conSigno(m.ataque)}`).join('. ')}</Text>
        {Decisiones}
      </>
    ) : <Text style={e.nota}>Esta clase no lanza conjuros a este nivel.</Text>),
    identidad: () => (
      <>
        <Seccion titulo="Quién es">
          <Campo rotulo="Nombre" valor={pj.nombre} alGuardar={(nombre) => guardar({ nombre })} />
          <Campo rotulo="También responde a (separado por comas)" valor={pj.apodos.join(', ')} alGuardar={(t) => guardar({ apodos: t.split(',').map((x) => x.trim()).filter(Boolean) })} />
          <Campo rotulo="Personalidad" multiline valor={pj.personalidad} alGuardar={(personalidad) => guardar({ personalidad })} />
          <Text style={e.rotulo}>Alineamiento</Text>
          <View style={s.chips}>{ALINEAMIENTOS.map((x) => <Chip key={x} titulo={x} activo={pj.alineamiento === x} alTocar={() => guardar({ alineamiento: x })} />)}</View>
        </Seccion>
        <Seccion titulo="Historia" nota="Lo que vivió antes de la campaña. La usa para decidir y para contar cosas suyas.">
          <Campo rotulo="Trasfondo propio" multiline valor={pj.historia} alGuardar={(historia) => guardar({ historia })} />
          {pj.historia ? null : <Boton titulo="Que la IA la invente" ocupado={inventando} desactivado={inventando || !pj.nombre} alTocar={inventar} />}
        </Seccion>
        <Voz {...{ pj, guardar, hablar }} />
        <Extras hoja={hoja} guardar={guardar} />
        <Boton titulo="Empezar de cero" tipo="peligro" alTocar={() => Alert.alert('¿Borrar este personaje?', 'Se pierden todas sus elecciones, su equipo y su personalidad.', [
          { text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => guardar(undefined, { nueva: true, vacia: true }).then((ok) => ok && setPaso('raza')) }])} />
      </>
    ),
  }[paso];

  const cuenta = (p) => f.faltan.filter((x) => x.paso === p).length;
  const siguiente = PASOS[PASOS.findIndex(([p]) => p === paso) + 1];
  return (
    <View style={{ flex: 1 }}>
      {pestanas}
      <Pestanas lista={PASOS.map(([p, n]) => [p, cuenta(p) ? `${n} (${cuenta(p)})` : n])} activa={paso} alElegir={setPaso} />
      <ScrollView key={paso} contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
        {vista()}
        {siguiente ? <Boton titulo={`Seguir con ${siguiente[1].toLowerCase()}`} tipo={cuenta(paso) ? 'normal' : 'principal'} estilo={{ marginBottom: 24 }} alTocar={() => setPaso(siguiente[0])} /> : null}
        {children}
      </ScrollView>
      {panel ? <Elegir {...panel} alCerrar={cerrar} /> : null}
    </View>
  );
}

const Elegido = ({ titulo, x, vacio, alTocar }) => (
  <Seccion titulo={x?.nombre ?? titulo} nota={x?.libro}>
    {x?.texto ? <Texto>{x.texto.split('\n')[0]}</Texto> : null}
    <Boton titulo={x ? 'Cambiar' : vacio} tipo={x ? 'normal' : 'principal'} alTocar={alTocar} />
  </Seccion>
);
const Rasgos = ({ l }) => (l.length ? <Seccion titulo="Lo que le da">{l.map((r) => <Desplegable key={r.id} titulo={r.nombre} texto={r.texto} />)}</Seccion> : null);
function Desplegable({ titulo, texto }) {
  const [ver, setVer] = useState(false);
  return <View><Renglon titulo={titulo} alTocar={() => setVer(!ver)} derecha={<Enlace titulo={ver ? 'Menos' : 'Leer'} alTocar={() => setVer(!ver)} />} />{ver ? <View style={{ paddingVertical: 10 }}><Texto>{texto}</Texto></View> : null}</View>;
}

function Decision({ d, alTocar }) {
  return (
    <Pressable accessibilityRole="button" onPress={alTocar} style={[s.decision, d.faltan > 0 && { borderColor: C.ambar }]}>
      <Text style={{ color: C.texto, fontSize: 16, fontFamily: F.titulo }}>{d.titulo}</Text>
      <Text style={e.nota}>{d.elegidos.map((o) => o.nombre).join(', ') || (d.opciones.length < 5 ? d.opciones.map((o) => o.nombre).join(', o ') : d.origen)}</Text>
      {d.faltan ? <Text style={{ color: C.ambar, fontSize: 14, fontFamily: F.cuerpo }}>Falta{d.faltan > 1 ? 'n' : ''} {d.faltan}</Text> : null}
    </Pressable>
  );
}

function Caracteristicas({ hoja, f, guardar, pedir, alAviso }) {
  const { metodo, base } = hoja;
  const poner = (v, m = metodo) => guardar({ caracteristicas: { metodo: m, ...v } });
  const cambiar = (m) => {
    if (m === metodo) return;
    if (m === 'tirada') pedir('hoja', { tirar: true }).catch((x) => alAviso(x.message));
    else poner(m === 'puntos' ? Object.fromEntries(CARS.map((k) => [k, 8])) : m === 'libre' ? base : {}, m);
  };
  const reparto = metodo === 'tirada' ? hoja.tirada : metodo === 'estandar' ? ESTANDAR : null;
  // De quién es cada valor del reparto; puede haber valores repetidos.
  const dueno = reparto?.map(() => null);
  if (reparto) for (const k of CARS) { const i = reparto.findIndex((v, j) => v === base[k] && !dueno[j]); if (i >= 0) dueno[i] = k; }
  const usados = puntosUsados(base);
  const COSTO = (v) => puntosUsados({ fue: v });
  return (
    <Seccion titulo="Características" nota={{ estandar: `Repartí ${ESTANDAR.join(', ')}.`, puntos: `Quedan ${27 - usados} de 27 puntos.`, tirada: `Salieron ${hoja.tirada?.join(', ')}. Repartilos.`, libre: 'Escribí los valores, sin sumar la raza.' }[metodo]}>
      <Fila>{Object.entries(METODOS).map(([m, n]) => <Chip key={m} titulo={n} activo={m === metodo} alTocar={() => cambiar(m)} />)}</Fila>
      {metodo === 'tirada' ? <Boton titulo="Tirar de nuevo" alTocar={() => pedir('hoja', { tirar: true }).catch((x) => alAviso(x.message))} /> : null}
      {CARS.map((k) => (
        <View key={k} style={{ paddingVertical: 8, gap: 6, borderTopWidth: 1, borderColor: C.borde }}>
          <View style={e.fila}>
            <Text style={[e.texto, { flex: 1, fontFamily: F.cuerpo }]}>{CAR[k]}</Text>
            {metodo === 'puntos' ? <Pasos valor={base[k] ?? 8} min={8} max={(base[k] ?? 8) < 15 && usados + COSTO((base[k] ?? 8) + 1) - COSTO(base[k] ?? 8) <= 27 ? 15 : base[k] ?? 8} que={CAR[k]} alCambiar={(v) => poner({ [k]: v })} /> : null}
            {metodo === 'libre' ? <View style={{ width: 90 }}><Campo rotulo="" accessibilityLabel={CAR[k]} valor={`${base[k] ?? ''}`} keyboardType="number-pad" alGuardar={(t) => poner({ [k]: parseInt(t, 10) || null })} /></View> : null}
            <Text style={{ color: base[k] ? C.acento : C.tenue, fontSize: 18, fontFamily: F.titulo, minWidth: 84, textAlign: 'right' }}>{base[k] ? `${f.car[k]} (${conSigno(mod(f.car[k]))})` : 'Falta'}</Text>
          </View>
          {reparto ? (
            <View style={[e.fila, { gap: 6 }]}>
              {reparto.map((v, i) => {
                const mio = dueno[i] === k;
                return (
                  <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${CAR[k]} ${v}`} accessibilityState={{ selected: mio }} style={[s.valor, mio && e.principal, dueno[i] && !mio && { opacity: 0.45 }]}
                    onPress={() => poner(mio ? { [k]: null } : { ...(dueno[i] && { [dueno[i]]: base[k] ?? null }), [k]: v })}>
                    <Text style={{ color: mio ? C.sobreAcento : C.texto, fontSize: 16, fontFamily: F.cuerpo }}>{v}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ))}
      <Text style={e.nota}>A la derecha, el valor final con la raza, las mejoras y los objetos.</Text>
    </Seccion>
  );
}

function Equipo({ c, f, cat, guardar, pedir, elegir, cerrar, Decisiones }) {
  const pj = c.personaje;
  const [otro, setOtro] = useState('');
  const sumar = (comprar) => elegir({
    titulo: comprar ? 'Comprar' : 'Agregar objetos', opciones: comprar ? cat.objetos.filter((o) => /\d.* (ppt|po|pe|pp|pc)/.test(o.precio ?? '')) : cat.objetos, n: 99, boton: comprar ? 'Comprar' : 'Agregar',
    nota: comprar ? `Tenés ${MONEDAS.filter((k) => pj.monedas?.[k]).map((k) => `${pj.monedas[k]} ${k}`).join(', ') || 'cero monedas'}.` : undefined, repetible: true,
    alGuardar: (ids) => { cerrar(); guardar({ objetos: [...new Set(ids)].map((id) => ({ nombre: cat.de.objetos.get(id).nombre, cantidad: ids.filter((x) => x === id).length, comprar })) }); },
  });
  return (
    <>
      {c.hoja.equipoInicial ? null : (
        <Seccion titulo="Equipo inicial" nota="Lo que dan la clase y el trasfondo.">
          {Decisiones ?? <Text style={e.nota}>Primero elegí la clase.</Text>}
          <Boton titulo="Recibir equipo inicial" tipo="principal" desactivado={!c.hoja.clases.length || f.faltan.some((x) => x.paso === 'equipo')} alTocar={() => guardar(undefined, { equipoInicial: true })} />
        </Seccion>
      )}
      <Seccion titulo="Lo que lleva" nota={`Carga: ${Math.round(f.peso)} de ${f.carga} kg.`}>
        {pj.equipo.map((x) => <Renglon key={x.nombre} titulo={x.nombre} nota={x.equipado ? 'Puesto' : undefined} derecha={<Pasos valor={x.cantidad} min={0} max={9999} que={x.nombre} alCambiar={(n) => guardar({ objetos: [{ nombre: x.nombre, cantidad: n - x.cantidad }] })} />} />)}
        <View style={e.fila}><Boton estilo={{ flex: 1 }} titulo="Agregar" alTocar={() => sumar(false)} /><Boton estilo={{ flex: 1 }} titulo="Comprar" alTocar={() => sumar(true)} /></View>
        <View style={e.fila}>
          <Entrada accessibilityLabel="Otro objeto" estilo={{ flex: 1 }} value={otro} onChangeText={setOtro} placeholder="Otro: Espada larga +1, carta del rey…" />
          <Boton titulo="Sumar" desactivado={!otro.trim()} alTocar={() => guardar({ objetos: [{ nombre: otro.trim(), cantidad: 1 }] }).then((ok) => ok && setOtro(''))} />
        </View>
      </Seccion>
      <Seccion titulo="Monedas">
        <View style={e.fila}>{MONEDAS.map((k) => <View key={k} style={{ flex: 1 }}><Campo rotulo={k} accessibilityLabel={`Monedas ${k}`} keyboardType="number-pad" valor={`${pj.monedas?.[k] ?? 0}`} alGuardar={(t) => guardar({ monedas: { [k]: parseInt(t, 10) || 0 } })} /></View>)}</View>
      </Seccion>
    </>
  );
}

function Extras({ hoja, guardar }) {
  const [d, setD] = useState({ nombre: '', texto: '', suma: '', valor: '' });
  const pon = (x) => setD({ ...d, ...x });
  return (
    <Seccion titulo="Dado por el DM" nota="Bendiciones, dones y premios que no salen del libro.">
      {hoja.extras.map((x) => <Renglon key={x.nombre} titulo={x.nombre} nota={x.texto} derecha={<Enlace titulo="Quitar" color={C.rojo} alTocar={() => guardar({ extras: [{ nombre: x.nombre, quitar: true }] })} />} />)}
      <Entrada accessibilityLabel="Nombre del beneficio" value={d.nombre} onChangeText={(nombre) => pon({ nombre })} placeholder="Bendición del dragón" />
      <Entrada accessibilityLabel="Qué hace" value={d.texto} onChangeText={(texto) => pon({ texto })} placeholder="Qué hace" multiline />
      <Fila>{SUMAS.map(([n, k]) => <Chip key={n} titulo={n} activo={d.suma === k} alTocar={() => pon({ suma: k })} />)}</Fila>
      {d.suma ? <Entrada accessibilityLabel="Cuánto suma" value={d.valor} onChangeText={(valor) => pon({ valor })} keyboardType="numbers-and-punctuation" placeholder="Cuánto suma" /> : null}
      <Boton titulo="Agregar beneficio" desactivado={!d.nombre.trim() || (!!d.suma && !parseInt(d.valor, 10))} alTocar={() => guardar({ extras: [{ nombre: d.nombre, texto: d.texto, ...(d.suma && { [d.suma]: parseInt(d.valor, 10) }) }] }).then((ok) => ok && setD({ nombre: '', texto: '', suma: '', valor: '' }))} />
    </Seccion>
  );
}

const DE_GENERO = { femenino: 'Femenina', masculino: 'Masculina', neutro: 'Neutra' };
/** Con qué voz habla y cómo la actúa. Al elegir una, se escucha. */
export function Voz({ pj, guardar, hablar }) {
  const actual = vozDe(pj);
  const elegir = (x) => { guardar({ voz: x.id }); hablar(`Me acomodo la capa y miro la puerta. "Soy ${pj.nombre || 'quien esperaban'}. ¿Entramos o seguimos charlando?"`, { ...pj, voz: x.id }); };
  return (
    <Seccion titulo="Voz" nota="Tocá una para escucharla.">
      <View style={s.chips}>{GENEROS.map((g) => <Chip key={g} titulo={DE_GENERO[g]} activo={actual.genero === g} alTocar={() => { const x = VOCES.find((y) => y.genero === g); guardar({ genero: g, voz: x.id }); }} />)}</View>
      <View>{VOCES.filter((x) => x.genero === actual.genero).map((x) => <Renglon key={x.id} titulo={x.nombre} color={x === actual ? C.acento : C.texto} nota={x === actual ? 'Es la que usa' : undefined} alTocar={() => elegir(x)} />)}</View>
      <Campo rotulo="Cómo la actúa" multiline valor={pj.habla} alGuardar={(habla) => guardar({ habla })} />
    </Seccion>
  );
}

const s = StyleSheet.create({
  decision: { padding: 14, gap: 3, borderRadius: 8, borderWidth: 1, borderColor: C.borde, backgroundColor: C.panel },
  valor: { flex: 1, minHeight: 44, borderRadius: 6, borderWidth: 1, borderColor: C.borde, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
