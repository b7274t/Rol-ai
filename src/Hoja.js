import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Boton, Chip, Entrada, Seccion, e } from './ui';
import { Detalle, Enlace, Fila, Renglon } from './Reglas';
import { conSigno, metros, MONEDAS, objetoDe } from './cerebro/hoja.js';
import { C, F } from './tema';

const CORTO = { fue: 'Fue', des: 'Des', con: 'Con', int: 'Int', sab: 'Sab', car: 'Car' };
const MODOS = [['Normal', 'normal'], ['Ventaja', 'ventaja'], ['Desventaja', 'desventaja'], ['Crítico', 'critico']];

/** La hoja para jugar: todo lo calculado, con tiradas al tocar. f: el resultado de calcular(). */
export function Hoja({ c, f, cat, pedir, alAviso, editar, pestanas, children }) {
  const pj = c.personaje;
  const [modo, setModo] = useState('normal');
  const [cantidad, setCantidad] = useState('');
  const [dados, setDados] = useState(0);
  const [ver, setVer] = useState(null);

  const jugar = (d, contar) => pedir('jugar', d).then((r) => { if (contar) alAviso(contar === true ? r : contar(r)); }, (x) => alAviso(x.message));
  const mandar = (evento, d) => pedir(evento, d).catch((x) => alAviso(x.message));
  const tirar = (motivo, bono) => pedir('tirar', { motivo, expresion: `1d20${conSigno(bono)}`, modo: modo === 'critico' ? 'normal' : modo }).then(alAviso, (x) => alAviso(x.message));
  const danio = (a) => {
    const x = a.danio.match(/^[\dd+-]+/)?.[0];
    if (x) pedir('tirar', { motivo: `Daño de ${a.nombre}`, expresion: modo === 'critico' ? x.replace(/(\d*)d/g, (_, n) => `${2 * (n || 1)}d`) : x }).then((r) => alAviso(`${r} ${a.danio.split(' ').at(-1)}`), (y) => alAviso(y.message));
  };
  const vida = (signo) => {
    const n = Math.abs(parseInt(cantidad, 10));
    if (!n) { alAviso('Escribí cuántos puntos.'); return; }
    setCantidad('');
    jugar(signo ? { vida: signo * n } : { temporales: n }, (r) => r.replace(/^Vida: [^.]*\.\s*/, ''));
  };
  const v = pj.vida, baja = v.actual * 3 <= v.max;
  const mostrarConjuro = (x) => setVer({ tipo: 'Conjuro', x, origen: x.origen });
  const niveles = [...new Set(f.conjuros.map((x) => x.nivel))];
  const estados = cat.reglas.filter((x) => x.grupo === 'Estados');

  return (
    <View style={{ flex: 1 }}>
      {pestanas}
      <ScrollView contentContainerStyle={[e.hoja, { paddingTop: 6 }]} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 4, paddingBottom: 16 }}>
          <Text accessibilityRole="header" style={s.nombre}>{pj.nombre || 'Sin nombre'}</Text>
          <Text style={e.nota}>{[f.nombreRaza, `${f.nombreClase}${f.nombreSub ? ` (${f.nombreSub})` : ''}`, `nivel ${f.nivel}`, f.nombreTrasfondo, pj.alineamiento].filter(Boolean).join(', ')}</Text>
          {f.faltan.length ? <Boton titulo={`Falta decidir ${f.faltan.length} ${f.faltan.length > 1 ? 'cosas' : 'cosa'}`} tipo="principal" estilo={{ marginTop: 8 }} alTocar={() => editar(f.faltan[0].paso)} /> : null}
          {f.avisos.map((x) => <Text key={x} style={{ color: C.ambar, fontSize: 14, lineHeight: 20 }}>{x}</Text>)}
        </View>

        <Seccion titulo="Puntos de golpe">
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={[s.vida, baja && { color: C.rojo }]}>{v.actual}</Text>
            <Text style={e.nota}>de {v.max}{pj.temporales ? `, más ${pj.temporales} temporales` : ''}</Text>
          </View>
          <View style={s.barra}><View style={{ height: 6, borderRadius: 3, width: `${v.max ? (100 * v.actual) / v.max : 0}%`, backgroundColor: baja ? C.rojo : C.acento }} /></View>
          <View style={e.fila}>
            <Entrada accessibilityLabel="Cantidad de puntos" estilo={{ width: 76, textAlign: 'center' }} value={cantidad} onChangeText={setCantidad} keyboardType="number-pad" placeholder="0" maxLength={3} />
            <Boton estilo={s.tercio} titulo="Daño" tipo="peligro" alTocar={() => vida(-1)} />
            <Boton estilo={s.tercio} titulo="Curar" alTocar={() => vida(1)} />
            <Boton estilo={s.tercio} titulo="Temp." alTocar={() => vida(0)} />
          </View>
          {!v.actual && v.max ? (
            <>
              <Cuenta titulo="Éxitos contra la muerte" n={3} usados={3 - (pj.muerte?.exitos ?? 0)} alCambiar={(x) => jugar({ muerte: { ...pj.muerte, exitos: 3 - x } })} />
              <Cuenta titulo="Fallos contra la muerte" n={3} usados={3 - (pj.muerte?.fallos ?? 0)} color={C.rojo} alCambiar={(x) => jugar({ muerte: { ...pj.muerte, fallos: 3 - x } })} />
              <Boton titulo="Tirar salvación de muerte" alTocar={() => tirar('Salvación de muerte', 0)} />
            </>
          ) : null}
        </Seccion>

        <View style={[s.grilla, { paddingBottom: 24 }]}>
          <Dato rotulo="CA" valor={f.ca} />
          <Dato rotulo="Iniciativa" valor={conSigno(f.iniciativa)} alTocar={() => tirar('Iniciativa', f.iniciativa)} />
          <Dato rotulo="Velocidad" valor={metros(f.velocidad)} />
          <Dato rotulo="Competencia" valor={conSigno(f.comp)} />
          <Dato rotulo="Percep. pasiva" valor={f.pasiva} />
          {f.magia.slice(0, 1).map((m) => <Dato key={m.clase} rotulo="CD conjuros" valor={m.cd} />)}
        </View>

        <Seccion titulo="Tiradas" nota="Tocá un número y se tira el dado. Queda en la charla de la mesa.">
          <Fila>{MODOS.map(([n, m]) => <Chip key={m} titulo={n} activo={modo === m} alTocar={() => setModo(m)} />)}</Fila>
          <View style={s.grilla}>
            {Object.keys(CORTO).map((k) => {
              const sal = f.salvaciones.find((x) => x.id === k);
              return (
                <View key={k} style={s.atributo}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Prueba de ${sal.nombre} ${conSigno(f.mod[k])}`} onPress={() => tirar(`Prueba de ${sal.nombre}`, f.mod[k])} style={s.arriba}>
                    <Text style={e.rotulo}>{CORTO[k]} {f.car[k]}</Text>
                    <Text style={s.mod}>{conSigno(f.mod[k])}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Salvación de ${sal.nombre} ${conSigno(sal.bono)}`} onPress={() => tirar(`Salvación de ${sal.nombre}`, sal.bono)} style={s.abajo}>
                    <Text style={{ color: sal.competente ? C.acento : C.tenue, fontSize: 14, fontFamily: F.cuerpo }}>Salv. {conSigno(sal.bono)}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          <View style={s.habilidades}>
            {f.habilidades.map((h) => (
              <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.nombre} ${conSigno(h.bono)}${h.pericia ? ', pericia' : h.competente ? ', competente' : ''}`} onPress={() => tirar(h.nombre, h.bono)} style={s.habilidad}>
                <Text style={[s.bono, { color: h.competente ? C.acento : C.texto }]}>{conSigno(h.bono)}</Text>
                <Text style={{ color: h.competente ? C.texto : C.tenue, fontSize: 14, flex: 1, textDecorationLine: h.pericia ? 'underline' : 'none' }}>{h.nombre}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={e.nota}>En color, las que tienen competencia. Subrayadas, con pericia.</Text>
        </Seccion>

        <Seccion titulo="Ataques">
          {f.ataques.map((a) => (
            <Renglon key={a.nombre} titulo={a.nombre} nota={a.nota} derecha={(
              <View style={e.fila}>
                <Boton estilo={s.tiro} titulo={conSigno(a.bono)} alTocar={() => tirar(`Ataque con ${a.nombre}`, a.bono)} />
                <Boton estilo={s.tiro} titulo={a.danio.match(/^[\dd+-]+/)?.[0] ?? a.danio} alTocar={() => danio(a)} />
              </View>
            )} />
          ))}
        </Seccion>

        {f.conjuros.length || Object.keys(pj.espacios).length ? (
          <Seccion titulo="Conjuros" nota={f.magia.map((m) => `${m.clase}: CD ${m.cd}, ataque ${conSigno(m.ataque)}`).join('. ')}>
            {pj.concentracion ? <Renglon titulo={`Concentrado en ${pj.concentracion}`} color={C.ambar} derecha={<Enlace titulo="Terminar" alTocar={() => jugar({ concentracion: '' })} />} /> : null}
            {Object.entries(pj.espacios).map(([n, x]) => <Cuenta key={n} titulo={`Espacios de nivel ${n}`} n={x.max} usados={x.usados} alCambiar={(u) => jugar({ espacio: n, cantidad: u - x.usados })} />)}
            {niveles.map((n) => (
              <View key={n}>
                <Text style={[e.rotulo, { paddingTop: 10 }]}>{n ? `Nivel ${n}` : 'Trucos'}</Text>
                {f.conjuros.filter((x) => x.nivel === n).map((x) => <Renglon key={x.id} titulo={x.nombre} nota={[x.tiempo, x.alcance, x.soloRitual ? 'solo como ritual' : x.comoRitual && 'ritual', /^Conc/.test(x.duracion) && 'concentración', x.siempre && 'siempre preparado'].filter(Boolean).join(', ')} alTocar={() => mostrarConjuro(x)} />)}
              </View>
            ))}
          </Seccion>
        ) : null}

        {pj.recursos?.length ? (
          <Seccion titulo="Usos">
            {pj.recursos.map((r) => (r.max >= 99 ? <Renglon key={r.nombre} titulo={r.nombre} nota="Sin límite" />
              : <Cuenta key={r.nombre} titulo={r.nombre} nota={`Vuelve con un descanso ${r.por}`} n={r.max} usados={r.usados} alCambiar={(u) => jugar({ recurso: r.nombre, cantidad: u - r.usados })} />))}
          </Seccion>
        ) : null}

        <Seccion titulo="Descansar">
          {pj.dados?.map((d) => <Text key={d.dado} style={e.texto}>Dados de golpe: {d.max - d.usados} de {d.max} {d.dado}</Text>)}
          <View style={e.fila}>
            <Text style={[e.texto, { flex: 1 }]}>Gastar en el descanso corto</Text>
            <Pasos valor={dados} min={0} max={(pj.dados ?? []).reduce((t, d) => t + d.max - d.usados, 0)} alCambiar={setDados} que="dados de golpe" />
          </View>
          <View style={e.fila}>
            <Boton estilo={{ flex: 1 }} titulo="Descanso corto" alTocar={() => { jugar({ descanso: 'corto', dados }, true); setDados(0); }} />
            <Boton estilo={{ flex: 1 }} titulo="Descanso largo" alTocar={() => jugar({ descanso: 'largo' }, true)} />
          </View>
        </Seccion>

        <Seccion titulo="Estado">
          <View style={s.chips}>
            <Chip titulo="Inspiración" activo={pj.inspiracion} alTocar={() => jugar({ inspiracion: !pj.inspiracion })} />
            {estados.map((x) => { const si = pj.condiciones?.includes(x.nombre); return <Chip key={x.id} titulo={x.nombre} activo={si} alTocar={() => jugar({ condiciones: si ? pj.condiciones.filter((y) => y !== x.nombre) : [...(pj.condiciones ?? []), x.nombre] })} />; })}
          </View>
          {estados.filter((x) => pj.condiciones?.includes(x.nombre)).map((x) => <Renglon key={x.id} titulo={`Qué hace ${x.nombre.toLowerCase()}`} color={C.acento} alTocar={() => setVer({ tipo: 'Regla', x })} />)}
        </Seccion>

        <Seccion titulo="Rasgos">
          {f.rasgos.map((r) => <Renglon key={r.id} titulo={`${r.nombre}${r.nota ? ` (${r.nota})` : ''}`} nota={r.origen} alTocar={() => setVer({ tipo: 'Rasgo', x: r, origen: r.origen })} />)}
        </Seccion>

        <Seccion titulo="Equipo" nota={`${[...MONEDAS].filter((k) => pj.monedas?.[k]).map((k) => `${pj.monedas[k]} ${k}`).join(', ') || 'Sin monedas'}. Carga: ${Math.round(f.peso)} de ${f.carga} kg.`}>
          {pj.equipo.map((x) => {
            const o = objetoDe(cat, x.nombre);
            const sePone = !o || ['armadura', 'escudo', 'arma', 'magico'].includes(o.tipo) || o.da;
            return <Renglon key={x.nombre} titulo={x.cantidad > 1 ? `${x.nombre} ×${x.cantidad}` : x.nombre} alTocar={o && (() => setVer({ tipo: 'Objeto', x: o }))}
              derecha={sePone ? <Chip titulo={x.equipado ? 'Puesto' : 'Ponerse'} activo={x.equipado} alTocar={() => mandar('hoja', { cambios: { objetos: [{ nombre: x.nombre, equipado: !x.equipado }] } })} /> : null} />;
          })}
          {pj.equipo.length ? null : <Text style={e.nota}>Todavía no lleva nada.</Text>}
          <Boton titulo="Agregar o quitar objetos" alTocar={() => editar('equipo')} />
        </Seccion>

        <Seccion titulo="Competencias">
          {[['Armas', f.armas], ['Armaduras', f.armaduras], ['Herramientas', f.herramientas], ['Idiomas', f.idiomas], ['Resistencias', f.resistencias], ['Sentidos', f.sentidos]].filter(([, l]) => l.length).map(([n, l]) => (
            <Text key={n} style={e.texto}><Text style={{ color: C.tenue }}>{n}: </Text>{l.join(', ')}</Text>
          ))}
        </Seccion>
        {children}
      </ScrollView>
      {ver ? <Detalle ver={ver} alCerrar={() => setVer(null)} pie={ver.tipo === 'Conjuro' ? <Lanzar x={ver.x} pj={pj} alLanzar={(d) => { setVer(null); jugar({ hechizo: ver.x.nombre, ...d }, true); }} /> : null} /> : null}
    </View>
  );
}

function Lanzar({ x, pj, alLanzar }) {
  const libres = Object.entries(pj.espacios).filter(([n, i]) => Number(n) >= x.nivel && i.usados < i.max).map(([n]) => Number(n));
  const gratis = x.uso && pj.recursos.some((r) => r.nombre === x.nombre && r.usados < r.max);
  if (!x.nivel) return <Boton titulo="Lanzar" tipo="principal" alTocar={() => alLanzar({})} />;
  return (
    <>
      {gratis ? <Boton titulo="Lanzar sin gastar espacio" tipo="principal" alTocar={() => alLanzar({})} /> : null}
      {!x.solo && !x.soloRitual && libres.length ? <Fila>{libres.map((n) => <Boton key={n} titulo={`Lanzar a nivel ${n}`} tipo={gratis ? 'normal' : 'principal'} alTocar={() => alLanzar({ nivel: n })} />)}</Fila> : null}
      {x.comoRitual ? <Boton titulo="Lanzar como ritual" alTocar={() => alLanzar({ ritual: true })} /> : null}
      {!gratis && !libres.length && !x.comoRitual ? <Text style={e.nota}>No quedan espacios para este conjuro. Vuelven al descansar.</Text> : null}
    </>
  );
}

const Dato = ({ rotulo, valor, alTocar }) => (
  <Pressable accessibilityRole={alTocar ? 'button' : 'text'} accessibilityLabel={`${rotulo} ${valor}`} disabled={!alTocar} onPress={alTocar} style={s.dato}>
    <Text style={[s.numero, alTocar && { color: C.acento }]}>{valor}</Text>
    <Text style={[e.rotulo, { fontSize: 13 }]}>{rotulo}</Text>
  </Pressable>
);

/** Usos que quedan: puntos para tocar si son pocos, botones de más y menos si son muchos. */
function Cuenta({ titulo, nota, n, usados, alCambiar, color = C.acento }) {
  const quedan = n - usados;
  return (
    <View style={s.cuenta}>
      <View style={{ flex: 1 }}>
        <Text style={e.texto}>{titulo}</Text>
        {nota ? <Text style={e.nota}>{nota}</Text> : null}
      </View>
      {n > 5 ? <Pasos valor={quedan} min={0} max={n} de={n} alCambiar={(x) => alCambiar(n - x)} que={titulo} /> : (
        <View style={{ flexDirection: 'row' }}>
          {Array.from({ length: n }, (_, i) => (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${titulo}: ${i < quedan ? 'gastar uno' : 'recuperar uno'}`} onPress={() => alCambiar(usados + (i < quedan ? 1 : -1))} style={{ paddingVertical: 11, paddingHorizontal: 6 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color, backgroundColor: i < quedan ? color : 'transparent' }} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export const Pasos = ({ valor, min, max, de, alCambiar, que }) => (
  <View style={[e.fila, { gap: 2 }]}>
    {[-1, 1].map((d) => {
      const no = d < 0 ? valor <= min : valor >= max;
      const b = (
        <Pressable key={d} accessibilityRole="button" accessibilityLabel={`${d < 0 ? 'Menos' : 'Más'} ${que}`} disabled={no} onPress={() => alCambiar(valor + d)} style={[s.paso, no && { opacity: 0.35 }]}>
          <Text style={{ color: C.texto, fontSize: 22, lineHeight: 26, fontFamily: F.titulo }}>{d < 0 ? '−' : '+'}</Text>
        </Pressable>
      );
      return d < 0 ? [b, <Text key="v" style={s.valor}>{valor}{de ? <Text style={e.rotulo}>/{de}</Text> : null}</Text>] : b;
    })}
  </View>
);

const s = StyleSheet.create({
  nombre: { color: C.texto, fontSize: 28, lineHeight: 34, fontFamily: F.titulo },
  vida: { color: C.texto, fontSize: 52, lineHeight: 58, fontFamily: F.titulo, fontVariant: ['tabular-nums'] },
  barra: { height: 6, borderRadius: 3, backgroundColor: C.borde },
  tercio: { flex: 1, paddingHorizontal: 6 },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dato: { flexBasis: '31%', flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: C.panel, minHeight: 68 },
  numero: { color: C.texto, fontSize: 24, fontFamily: F.titulo },
  atributo: { flexBasis: '31%', flexGrow: 1, borderRadius: 14, backgroundColor: C.panel, overflow: 'hidden' },
  arriba: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
  abajo: { alignItems: 'center', justifyContent: 'center', minHeight: 44, borderTopWidth: 1, borderColor: C.borde },
  mod: { color: C.texto, fontSize: 32, lineHeight: 38, fontFamily: F.titulo },
  habilidades: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
  habilidad: { flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  bono: { fontSize: 18, fontFamily: F.titulo, width: 34, textAlign: 'right', fontVariant: ['tabular-nums'] },
  tiro: { minWidth: 62, paddingHorizontal: 10, minHeight: 44 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cuenta: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  paso: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.borde, backgroundColor: C.panel, alignItems: 'center', justifyContent: 'center' },
  valor: { color: C.texto, fontSize: 18, fontFamily: F.titulo, minWidth: 46, textAlign: 'center' },
});
