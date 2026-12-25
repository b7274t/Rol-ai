import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Boton, Chip, Entrada, Seccion, e } from './ui-ficha';
import { Detalle, Enlace, Fila, Pestanas, Renglon } from './Reglas';
import { CAR } from './cerebro/catalogo.js';
import { caActual } from './cerebro/ficha.js';
import { conSigno, metros, MONEDAS, objetoDe } from './cerebro/hoja.js';
import { CLARO as C, LETRA as F } from './tema';

const CORTO = { fue: 'Fue', des: 'Des', con: 'Con', int: 'Int', sab: 'Sab', car: 'Car' };
const MODOS = [['Normal', 'normal'], ['Ventaja', 'ventaja'], ['Desventaja', 'desventaja'], ['Crítico', 'critico']];
const dado = (a) => a.danio.match(/^[\dd+-]+/)?.[0];

/** La hoja para jugar, en pestañas: todo lo calculado, con tiradas al tocar. f: el resultado de calcular(). */
export function Hoja({ c, f, cat, pedir, alAviso, editar, pestanas, parte, setParte }) {
  const pj = c.personaje;
  const [modo, setModo] = useState('normal');
  const [ver, setVer] = useState(null);

  const jugar = (d, contar) => pedir('jugar', d).then((r) => { if (contar) alAviso(contar === true ? r : contar(r)); }, (x) => alAviso(x.message));
  const mandar = (evento, d) => pedir(evento, d).catch((x) => alAviso(x.message));
  const tirar = (motivo, bono) => pedir('tirar', { motivo, expresion: `1d20${conSigno(bono)}`, modo: modo === 'critico' ? 'normal' : modo }).then(alAviso, (x) => alAviso(x.message));
  const danio = (a) => {
    const x = dado(a);
    if (x) pedir('tirar', { motivo: `Daño de ${a.nombre}`, expresion: modo === 'critico' ? x.replace(/(\d*)d/g, (_, n) => `${2 * (n || 1)}d`) : x }).then((r) => alAviso(`${r} ${a.danio.split(' ').at(-1)}`), (y) => alAviso(y.message));
  };

  const vistas = {
    General: General, Tiradas, ...((f.conjuros.length || Object.keys(pj.espacios).length) && { Conjuros }), Rasgos, Equipo,
  };
  const actual = vistas[parte] ? parte : 'General';
  const Vista = vistas[actual];
  return (
    <View style={{ flex: 1 }}>
      {pestanas}
      <Pestanas lista={Object.keys(vistas).map((x) => [x, x])} activa={actual} alElegir={setParte} />
      <ScrollView key={actual} contentContainerStyle={e.hoja} keyboardShouldPersistTaps="handled">
        <Vista {...{ c, pj, f, cat, jugar, mandar, tirar, danio, setVer, editar, alAviso }} />
      </ScrollView>
      {actual === 'General' || actual === 'Tiradas' ? (
        <View style={s.modos}>
          {MODOS.map(([n, m]) => (
            <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: modo === m }} onPress={() => setModo(m)} style={[s.modo, modo === m && e.principal]}>
              <Text style={{ color: modo === m ? C.sobreAcento : C.texto, fontSize: 14, fontFamily: F.cuerpo }}>{n}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {ver ? <Detalle ver={ver} alCerrar={() => setVer(null)} pie={ver.tipo === 'Conjuro' ? <Lanzar x={ver.x} pj={pj} alLanzar={(d) => { setVer(null); jugar({ hechizo: ver.x.nombre, ...d }, true); }} /> : null} /> : null}
    </View>
  );
}

function General({ pj, f, cat, jugar, tirar, danio, setVer, editar, alAviso }) {
  const [cantidad, setCantidad] = useState('');
  const [gastar, setGastar] = useState(null); // dados de golpe del descanso corto; null: sin empezar
  const [todos, setTodos] = useState(false);
  const v = pj.vida, baja = v.actual * 3 <= v.max;
  const estados = cat.reglas.filter((x) => x.grupo === 'Estados'), tiene = pj.condiciones ?? [];
  const quedan = (pj.dados ?? []).reduce((t, d) => t + d.max - d.usados, 0);
  const vida = (signo) => {
    const n = Math.abs(parseInt(cantidad, 10));
    if (!n) { alAviso('Escribí cuántos puntos.'); return; }
    setCantidad('');
    jugar(signo ? { vida: signo * n } : { temporales: n }, (r) => r.replace(/^Vida: [^.]*\.\s*/, ''));
  };
  const corto = () => { jugar({ descanso: 'corto', dados: gastar ?? 0 }, true); setGastar(null); };
  return (
    <>
      {f.faltan.length ? <Boton titulo={`Falta decidir ${f.faltan.length} ${f.faltan.length > 1 ? 'cosas' : 'cosa'}`} tipo="principal" estilo={{ marginBottom: 12 }} alTocar={() => editar(f.faltan[0].paso)} /> : null}
      {f.avisos.length ? <View style={s.avisos}>{f.avisos.map((x) => <Text key={x} style={{ color: C.ambar, fontSize: 15, lineHeight: 21 }}>{x}</Text>)}</View> : null}

      <Seccion titulo="Puntos de golpe" derecha={<Text style={[s.vida, baja && { color: C.rojo }]}>{v.actual}<Text style={s.vidaMax}> de {v.max}</Text></Text>}>
        <View style={s.barra}><View style={{ height: 8, borderRadius: 4, width: `${v.max ? (100 * v.actual) / v.max : 0}%`, backgroundColor: baja ? C.rojo : C.acento }} /></View>
        {pj.temporales ? <Text style={e.texto}>Más {pj.temporales} temporales</Text> : null}
        <View style={e.fila}>
          <Entrada accessibilityLabel="Cantidad de puntos" estilo={{ width: 76, textAlign: 'center' }} value={cantidad} onChangeText={setCantidad} keyboardType="number-pad" placeholder="0" maxLength={3} />
          <Boton estilo={{ flex: 1 }} titulo="Daño" tipo="peligro" alTocar={() => vida(-1)} />
          <Boton estilo={{ flex: 1 }} titulo="Curar" alTocar={() => vida(1)} />
        </View>
        {cantidad ? <Enlace titulo={`Sumar ${cantidad} temporales`} alTocar={() => vida(0)} /> : null}
        {!v.actual && v.max ? (
          <>
            <Cuenta titulo="Éxitos contra la muerte" n={3} usados={3 - (pj.muerte?.exitos ?? 0)} alCambiar={(x) => jugar({ muerte: { ...pj.muerte, exitos: 3 - x } })} />
            <Cuenta titulo="Fallos contra la muerte" n={3} usados={3 - (pj.muerte?.fallos ?? 0)} color={C.rojo} alCambiar={(x) => jugar({ muerte: { ...pj.muerte, fallos: 3 - x } })} />
            <Boton titulo="Tirar salvación de muerte" alTocar={() => tirar('Salvación de muerte', 0)} />
          </>
        ) : null}
      </Seccion>

      <Seccion titulo="Características">
        <View style={s.grilla}>
          {Object.keys(CORTO).map((k) => <Dato key={k} arriba={CORTO[k]} valor={conSigno(f.mod[k])} abajo={f.car[k]} rotulo={`Prueba de ${CAR[k]} ${conSigno(f.mod[k])}`} alTocar={() => tirar(`Prueba de ${CAR[k]}`, f.mod[k])} />)}
        </View>
        <View style={s.grilla}>
          <Dato valor={caActual({ personaje: pj })} abajo="Armadura" rotulo={`Clase de armadura ${caActual({ personaje: pj })}`} />
          <Dato valor={conSigno(f.iniciativa)} abajo="Iniciativa" rotulo={`Iniciativa ${conSigno(f.iniciativa)}`} alTocar={() => tirar('Iniciativa', f.iniciativa)} />
          <Dato valor={metros(f.velocidad)} abajo="Velocidad" rotulo={`Velocidad ${metros(f.velocidad)}`} />
        </View>
        <Text style={e.nota}>Tocá un número en azul y se tira el dado.</Text>
      </Seccion>

      <Seccion titulo="Ataques">
        <View>
          {f.ataques.map((a) => (
            <Renglon key={a.nombre} titulo={a.nombre} nota={a.nota} derecha={(
              <>
                <Tiro valor={conSigno(a.bono)} abajo="ataque" rotulo={`Atacar con ${a.nombre} ${conSigno(a.bono)}`} alTocar={() => tirar(`Ataque con ${a.nombre}`, a.bono)} />
                <Tiro ancho valor={dado(a) ?? a.danio} abajo="daño" rotulo={`Daño de ${a.nombre} ${a.danio}`} alTocar={() => danio(a)} />
              </>
            )} />
          ))}
        </View>
      </Seccion>

      {pj.recursos?.length ? (
        <Seccion titulo="Usos">
          <View>
            {pj.recursos.map((r) => (r.max >= 99 ? <Renglon key={r.nombre} titulo={r.nombre} nota="Sin límite" />
              : <Cuenta key={r.nombre} titulo={r.nombre} nota={`Vuelve con un descanso ${r.por}`} n={r.max} usados={r.usados} alCambiar={(u) => jugar({ recurso: r.nombre, cantidad: u - r.usados })} />))}
          </View>
        </Seccion>
      ) : null}

      <Seccion titulo="Estado" derecha={<Enlace titulo={todos ? 'Listo' : 'Cambiar'} alTocar={() => setTodos(!todos)} />}>
        {pj.concentracion ? <Renglon titulo={`Concentrado en ${pj.concentracion}`} color={C.ambar} derecha={<Enlace titulo="Terminar" alTocar={() => jugar({ concentracion: '' })} />} /> : null}
        {todos ? (
          <View style={s.chips}>
            <Chip titulo="Inspiración" activo={pj.inspiracion} alTocar={() => jugar({ inspiracion: !pj.inspiracion })} />
            {estados.map((x) => { const si = tiene.includes(x.nombre); return <Chip key={x.id} titulo={x.nombre} activo={si} alTocar={() => jugar({ condiciones: si ? tiene.filter((y) => y !== x.nombre) : [...tiene, x.nombre] })} />; })}
          </View>
        ) : (
          <View>
            {pj.inspiracion ? <Renglon titulo="Inspiración" /> : null}
            {estados.filter((x) => tiene.includes(x.nombre)).map((x) => <Renglon key={x.id} titulo={x.nombre} alTocar={() => setVer({ tipo: 'Regla', x })} />)}
            {!pj.inspiracion && !tiene.length && !pj.concentracion ? <Text style={e.nota}>Ninguno.</Text> : null}
          </View>
        )}
      </Seccion>

      <Seccion titulo="Descansar" nota={pj.dados?.length ? `Dados de golpe: ${pj.dados.map((d) => `${d.max - d.usados} de ${d.max} ${d.dado}`).join(', ')}` : undefined}>
        {gastar === null ? null : (
          <View style={e.fila}>
            <Text style={[e.texto, { flex: 1 }]}>¿Cuántos dados gastás para curarte?</Text>
            <Pasos valor={gastar} min={0} max={quedan} alCambiar={setGastar} que="dados de golpe" />
          </View>
        )}
        <View style={e.fila}>
          <Boton estilo={{ flex: 1 }} titulo={gastar === null ? 'Corto' : 'Descansar'} tipo={gastar === null ? 'normal' : 'principal'} alTocar={() => (gastar === null && quedan ? setGastar(0) : corto())} />
          <Boton estilo={{ flex: 1 }} titulo={gastar === null ? 'Largo' : 'Cancelar'} alTocar={() => (gastar === null ? jugar({ descanso: 'largo' }, true) : setGastar(null))} />
        </View>
      </Seccion>
    </>
  );
}

const Tiradas = ({ f, tirar }) => (
  <>
    <Seccion titulo="Salvaciones" nota="El círculo lleno marca las que domina.">
      <View>{f.salvaciones.map((x) => <Tirada key={x.id} nombre={x.nombre} x={x} alTocar={() => tirar(`Salvación de ${x.nombre}`, x.bono)} />)}</View>
    </Seccion>
    <Seccion titulo="Habilidades" nota={`Percepción pasiva: ${f.pasiva}. Bono de competencia: ${conSigno(f.comp)}.`}>
      <View>{f.habilidades.map((x) => <Tirada key={x.id} nombre={x.nombre} de={CORTO[x.car]} x={x} alTocar={() => tirar(x.nombre, x.bono)} />)}</View>
    </Seccion>
  </>
);

function Conjuros({ pj, f, jugar, setVer }) {
  const niveles = [...new Set([...f.conjuros.map((x) => x.nivel), ...Object.keys(pj.espacios).map(Number)])].sort((a, b) => a - b);
  // Casi siempre todas las clases comparten números: en ese caso se muestran una vez.
  const magia = f.magia.filter((m, i) => f.magia.findIndex((y) => y.cd === m.cd && y.ataque === m.ataque) === i);
  return (
    <>
      {pj.concentracion ? <Seccion titulo={`Concentrado en ${pj.concentracion}`} derecha={<Enlace titulo="Terminar" alTocar={() => jugar({ concentracion: '' })} />} /> : null}
      {magia.length ? (
        <Seccion titulo="Para lanzar">
          {magia.map((m) => (
            <View key={m.clase} style={s.grilla}>
              <Dato valor={m.cd} abajo="Dificultad" rotulo={`Dificultad de la salvación ${m.cd}`} arriba={magia.length > 1 ? m.clase : undefined} />
              <Dato valor={conSigno(m.ataque)} abajo="Ataque" rotulo={`Ataque de conjuro ${conSigno(m.ataque)}`} arriba={magia.length > 1 ? m.clase : undefined} />
            </View>
          ))}
        </Seccion>
      ) : null}
      {niveles.map((n) => {
        const x = pj.espacios[n], l = f.conjuros.filter((y) => y.nivel === n);
        return (
          <Seccion key={n} titulo={n ? `Nivel ${n}` : 'Trucos'} derecha={x ? <Usos titulo={`Espacios de nivel ${n}`} n={x.max} usados={x.usados} alCambiar={(u) => jugar({ espacio: n, cantidad: u - x.usados })} /> : null}>
            {l.length ? <View>{l.map((y) => <Renglon key={y.id} titulo={y.nombre} alTocar={() => setVer({ tipo: 'Conjuro', x: y, origen: y.origen })}
              nota={[y.tiempo.split(',')[0], y.alcance, y.soloRitual ? 'solo como ritual' : y.comoRitual && 'ritual', /^Conc/.test(y.duracion) && 'concentración'].filter(Boolean).join(', ')} />)}</View>
              : <Text style={e.nota}>Sin conjuros propios. Sirve para potenciar los de nivel menor.</Text>}
          </Seccion>
        );
      })}
    </>
  );
}

function Rasgos({ pj, f, setVer }) {
  // Lo elegido dentro de un rasgo va con la clase o la raza que da ese rasgo.
  const grupo = (r) => (f.rasgos.find((x) => x.nombre === r.origen) ?? { origen: r.origen }).origen;
  const domina = [['Armas', f.armas], ['Armaduras', f.armaduras], ['Herramientas', f.herramientas], ['Idiomas', f.idiomas], ['Resistencias', f.resistencias], ['Sentidos', f.sentidos]].filter(([, l]) => l.length);
  return (
    <>
      {[...new Set(f.rasgos.map(grupo))].map((g) => (
        <Seccion key={g} titulo={g}>
          <View>{f.rasgos.filter((r) => grupo(r) === g).map((r) => <Renglon key={r.id} titulo={`${r.nombre}${r.nota ? ` (${r.nota})` : ''}`} alTocar={() => setVer({ tipo: 'Rasgo', x: r, origen: r.origen })} />)}</View>
        </Seccion>
      ))}
      {domina.length ? <Seccion titulo="Competencias e idiomas">{domina.map(([n, l]) => <View key={n}><Text style={e.rotulo}>{n}</Text><Text style={e.texto}>{l.join(', ')}</Text></View>)}</Seccion> : null}
      <Seccion titulo="Quién es" nota={[f.nombreTrasfondo, pj.alineamiento].filter(Boolean).join(', ') || undefined}>
        <Text style={e.texto}>{pj.personalidad || 'Sin personalidad escrita. Se agrega en Editar, Identidad.'}</Text>
      </Seccion>
      {pj.historia ? <Seccion titulo="Su historia"><Text style={e.texto}>{pj.historia}</Text></Seccion> : null}
    </>
  );
}

const Equipo = ({ pj, f, cat, mandar, setVer, editar }) => (
  <>
    <Seccion titulo="Monedas">
      <View style={s.grilla}>{MONEDAS.map((k) => <Dato key={k} valor={pj.monedas?.[k] ?? 0} abajo={k} rotulo={`${pj.monedas?.[k] ?? 0} ${k}`} />)}</View>
    </Seccion>
    <Seccion titulo="Lo que lleva" nota={`Carga: ${Math.round(f.peso)} de ${f.carga} kg`}>
      {pj.equipo.length ? (
        <View>
          {pj.equipo.map((x) => {
            const o = objetoDe(cat, x.nombre);
            const sePone = x.equipado || ['armadura', 'escudo', 'arma', 'magico'].includes(o?.tipo) || o?.da;
            return <Renglon key={x.nombre} titulo={x.cantidad > 1 ? `${x.nombre} ×${x.cantidad}` : x.nombre} alTocar={o && (() => setVer({ tipo: 'Objeto', x: o }))}
              derecha={sePone ? <Chip titulo={x.equipado ? 'Puesto' : 'Ponerse'} activo={x.equipado} alTocar={() => mandar('hoja', { cambios: { objetos: [{ nombre: x.nombre, equipado: !x.equipado }] } })} /> : null} />;
          })}
        </View>
      ) : <Text style={e.nota}>Todavía no lleva nada.</Text>}
      <Boton titulo="Agregar o quitar objetos" alTocar={() => editar('equipo')} />
    </Seccion>
  </>
);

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

/** Casilla con un número grande. En azul, las que tiran el dado al tocarlas. */
const Dato = ({ arriba, valor, abajo, rotulo, alTocar }) => (
  <Pressable accessibilityRole={alTocar ? 'button' : 'text'} accessibilityLabel={rotulo} disabled={!alTocar} onPress={alTocar} style={({ pressed }) => [s.dato, pressed && { backgroundColor: C.fondo }]}>
    {arriba ? <Text style={s.chico}>{arriba}</Text> : null}
    <Text style={[s.numero, alTocar && { color: C.acento }]} numberOfLines={1} adjustsFontSizeToFit>{valor}</Text>
    <Text style={s.chico}>{abajo}</Text>
  </Pressable>
);

const Tiro = ({ valor, abajo, rotulo, alTocar, ancho }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={rotulo} onPress={alTocar} style={({ pressed }) => [s.tiro, ancho && { minWidth: 82 }, pressed && { backgroundColor: C.fondo }]}>
    <Text style={{ color: C.acento, fontSize: 17, fontFamily: F.titulo }}>{valor}</Text>
    <Text style={s.chico}>{abajo}</Text>
  </Pressable>
);

const Tirada = ({ nombre, de, x, alTocar }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={`${nombre} ${conSigno(x.bono)}${x.pericia ? ', pericia' : x.competente ? ', competente' : ''}`} onPress={alTocar} style={({ pressed }) => [s.tirada, pressed && { backgroundColor: C.fondo }]}>
    <View style={[s.circulo, x.competente && { backgroundColor: C.acento, borderColor: C.acento }]} />
    <Text style={[e.texto, { flex: 1 }, x.competente && { fontFamily: F.cuerpo }]}>{nombre}{de ? <Text style={e.nota}>  {de}{x.pericia ? ', pericia' : ''}</Text> : null}</Text>
    <Text style={{ color: C.acento, fontSize: 18, fontFamily: F.titulo }}>{conSigno(x.bono)}</Text>
  </Pressable>
);

/** Usos que quedan: puntos para tocar si son pocos, botones de más y menos si son muchos. */
function Usos({ titulo, n, usados, alCambiar, color = C.acento }) {
  const quedan = n - usados;
  if (n > 5) return <Pasos valor={quedan} min={0} max={n} de={n} alCambiar={(x) => alCambiar(n - x)} que={titulo} />;
  return (
    <View style={{ flexDirection: 'row' }}>
      {Array.from({ length: n }, (_, i) => (
        <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${titulo}: ${i < quedan ? 'gastar uno' : 'recuperar uno'}`} onPress={() => alCambiar(usados + (i < quedan ? 1 : -1))} style={{ paddingVertical: 11, paddingHorizontal: 5 }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color, backgroundColor: i < quedan ? color : 'transparent' }} />
        </Pressable>
      ))}
    </View>
  );
}
const Cuenta = ({ nota, ...p }) => <Renglon titulo={p.titulo} nota={nota} derecha={<Usos {...p} />} />;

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
  avisos: { gap: 6, padding: 14, marginBottom: 12, borderRadius: 8, borderWidth: 1, borderColor: '#e6cfa6', backgroundColor: '#fff8ea' },
  vida: { color: C.texto, fontSize: 30, lineHeight: 36, fontFamily: F.titulo },
  vidaMax: { color: C.tenue, fontSize: 17, fontFamily: F.cuerpo },
  barra: { height: 8, borderRadius: 4, backgroundColor: C.borde },
  grilla: { flexDirection: 'row', gap: 6 },
  dato: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 2, borderRadius: 6, borderWidth: 1, borderColor: C.borde, minHeight: 62 },
  numero: { color: C.texto, fontSize: 21, lineHeight: 28, fontFamily: F.titulo },
  chico: { color: C.tenue, fontSize: 13, lineHeight: 17 },
  tiro: { minWidth: 58, minHeight: 48, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: C.borde },
  tirada: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingRight: 6, borderTopWidth: 1, borderColor: C.borde },
  circulo: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: C.tenue },
  modos: { flexDirection: 'row', gap: 6, padding: 8, backgroundColor: C.panel, borderTopWidth: 1, borderColor: C.borde },
  modo: { flexGrow: 1, minHeight: 42, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: C.borde },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  paso: { width: 44, height: 44, borderRadius: 8, borderWidth: 1, borderColor: C.borde, backgroundColor: C.panel, alignItems: 'center', justifyContent: 'center' },
  valor: { color: C.texto, fontSize: 18, fontFamily: F.titulo, minWidth: 46, textAlign: 'center' },
});
