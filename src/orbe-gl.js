// Orbe de partículas en WebGL puro: una esfera viva que, al tirar dados, cristaliza en un d20.
const PUNTOS = `
precision mediump float;
attribute vec3 esfera; attribute vec3 cristal; attribute float semilla;
uniform float t, voz, cristalizar, giro, escala, tam, remolino, caos;
varying float vLuz; varying float vMezcla;
mat3 rotar(float a, float b) {
  float c = cos(a), s = sin(a), d = cos(b), e = sin(b);
  return mat3(c, 0., -s, 0., 1., 0., s, 0., c) * mat3(1., 0., 0., 0., d, e, 0., -e, d);
}
void main() {
  vec3 p = esfera;
  float onda = sin(p.x * 3.1 + t * 1.3) * sin(p.y * 2.7 - t * 1.1) * sin(p.z * 3.3 + t * .9);
  float fina = sin(p.y * 11. + t * 5.) * sin(p.x * 9. - t * 4.);
  p *= 1. + onda * (.10 + caos) + fina * voz * .13 + voz * .07;
  float a = remolino * (p.y * 2.4 + sin(t * 2. + semilla * 6.28) * .3);
  p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
  p *= 1. - remolino * .16 * (.5 + .5 * sin(t * 3. + semilla * 6.28));
  p = mix(p, cristal * 1.12, smoothstep(semilla * .35, .65 + semilla * .35, cristalizar));
  p = rotar(giro, .42 + sin(t * .21) * .12) * p;
  float z = 3.2 / (3.2 - p.z);
  gl_Position = vec4(p.xy * escala * z, 0., 1.);
  float frente = smoothstep(-1.1, 1.1, p.z);
  vLuz = mix(.10, 1., frente * frente) * (.55 + .45 * sin(t * 2. + semilla * 40.));
  vMezcla = clamp(semilla * .6 + voz * .5 + onda * 1.5, 0., 1.);
  gl_PointSize = tam * (.55 + semilla * .8) * mix(.6, 1.5, frente) * (1. + voz * .5);
}`;
const COLOR_PUNTOS = `
precision mediump float;
uniform vec3 color, claro; uniform float brillo; varying float vLuz; varying float vMezcla;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float a = smoothstep(1., .1, d);
  gl_FragColor = vec4(mix(color, claro, vMezcla) * a * vLuz * brillo, 0.);
}`;
const PLANO = `attribute vec2 p; varying vec2 v; void main() { v = p; gl_Position = vec4(p, 0., 1.); }`;
// Resplandor, borde del cristal y corrientes internas.
const AURA = `
precision mediump float;
varying vec2 v; uniform vec3 color, claro, fondo; uniform float t, voz, brillo, escala, cristalizar;
void main() {
  float r = length(v) / escala; float an = atan(v.y, v.x);
  float limite = 1. - smoothstep(.78, 1., length(v));
  float halo = exp(-max(r - .9, 0.) * 3.4) * smoothstep(.2, 1.05, r) * (.17 + voz * .22);
  float centro = exp(-r * r * (5.5 - voz * 2.)) * (.26 + voz * .35);
  vec2 q = v / escala * 2.2;
  float flujo = sin(q.x * 2. + sin(q.y * 2.4 + t * .8) * 1.6 + t * .5) * sin(q.y * 1.8 + sin(q.x * 2.1 - t * .6) * 1.7);
  float plasma = pow(1. - abs(flujo), 5.) * smoothstep(1.02, .2, r) * .15 * (1. - cristalizar * .8);
  float radio = 1.24 + sin(an * 3. + t) * .006;
  float anillo = smoothstep(.013, .0, abs(r - radio)) * smoothstep(.25, .8, .5 + .5 * sin(an * 2. - t * .7)) * .55;
  float onda = 1.3 + fract(t * .35) * .5;
  float eco = smoothstep(.02, .0, abs(r - onda)) * (1. - fract(t * .35)) * voz * .5;
  vec3 c = color * (halo + plasma + anillo + eco) + mix(color, claro, .5) * centro;
  gl_FragColor = vec4(fondo + c * brillo * limite, 1.);
}`;
const LINEAS = `
precision mediump float;
attribute vec3 cristal; uniform float t, giro, escala; varying float vz;
void main() {
  float b = .42 + sin(t * .21) * .12, c = cos(giro), s = sin(giro), d = cos(b), e = sin(b);
  vec3 p = mat3(c, 0., -s, 0., 1., 0., s, 0., c) * mat3(1., 0., 0., 0., d, e, 0., -e, d) * cristal * 1.12;
  vz = p.z; gl_Position = vec4(p.xy * escala * 3.2 / (3.2 - p.z), 0., 1.);
}`;
const COLOR_LINEAS = `precision mediump float; uniform vec3 color; uniform float fuerza; varying float vz;
void main() { gl_FragColor = vec4(color * fuerza * mix(.15, 1., smoothstep(-1., 1., vz)), 0.); }`;

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

function geometria(densidad) {
  const f = (1 + Math.sqrt(5)) / 2, n = Math.hypot(1, f);
  const v = [];
  for (const a of [-1, 1]) for (const b of [-f, f]) v.push([0, a, b], [a, b, 0], [b, 0, a]);
  const vert = v.map((p) => p.map((x) => x / n));
  const aristas = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) {
    if (Math.hypot(...vert[i].map((x, k) => x - vert[j][k])) < 1.1) aristas.push([vert[i], vert[j]]);
  }
  const total = aristas.length * densidad, datos = [];
  for (let i = 0; i < total; i++) {
    const y = 1 - (2 * (i + 0.5)) / total, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    const orden = (i * 7919) % total; // reparte los puntos para que no crucen todos juntos
    const [p, q] = aristas[orden % aristas.length];
    const k = Math.floor(orden / aristas.length) / (densidad - 1);
    datos.push(r * Math.cos(a), y, r * Math.sin(a), ...p.map((x, m) => x + (q[m] - x) * k), (i * 0.61803398875) % 1);
  }
  return { total, puntos: new Float32Array(datos), lineas: new Float32Array(aristas.flat(2)), cantLineas: aristas.length * 2 };
}

function programa(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [tipo, fuente] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fuente); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  return { p, u: (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))), a: (n) => gl.getAttribLocation(p, n) };
}

// Cómo se comporta en cada momento.
export const ANIMO = {
  apagado: { color: '#3f7f86', claro: '#8fc3c4', vel: 0.35, brillo: 0.75, remolino: 0, caos: 0 },
  pausado: { color: '#4b6670', claro: '#8aa3ab', vel: 0.12, brillo: 0.42, remolino: 0, caos: 0 },
  escuchando: { color: '#2fc7b8', claro: '#c9fff4', vel: 0.8, brillo: 0.95, remolino: 0, caos: 0.02 },
  pensando: { color: '#7a68ff', claro: '#d9d2ff', vel: 2.6, brillo: 1, remolino: 1, caos: 0.05 },
  hablando: { color: '#ff9a3d', claro: '#fff0d0', vel: 1.1, brillo: 1.08, remolino: 0, caos: 0.03 },
};

export function crearOrbe(gl, { fondo, chico }) {
  const g = geometria(chico ? 16 : 64);
  const pts = programa(gl, PUNTOS, COLOR_PUNTOS), aura = programa(gl, PLANO, AURA), lin = programa(gl, LINEAS, COLOR_LINEAS);
  const cargar = (d) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; };
  const bp = cargar(g.puntos), bl = cargar(g.lineas), bq = cargar(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  const attr = (pr, n, tam, paso, desde) => { const i = pr.a(n); if (i < 0) return; gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, tam, gl.FLOAT, false, paso, desde); };
  const f = rgb(fondo);
  const x = { t: 0, giro: 0, voz: 0, cristal: 0, vel: 0.3, brillo: 0, remolino: 0, caos: 0, color: rgb(ANIMO.apagado.color), claro: rgb(ANIMO.apagado.claro) };

  /** dt en segundos; nivel 0..1; dado: true mientras muestra una tirada; quieto: el sistema pide menos movimiento. */
  return function cuadro(dt, { animo, nivel, dado, quieto }) {
    const o = ANIMO[animo] ?? ANIMO.apagado;
    const k = 1 - Math.exp(-dt * 4);
    const ir = (a, b) => a + (b - a) * k;
    for (const n of ['vel', 'brillo', 'remolino', 'caos']) x[n] = ir(x[n], quieto && n !== 'brillo' ? o[n] * 0.12 : o[n]);
    const color = rgb(o.color), claro = rgb(o.claro);
    x.color = x.color.map((v, i) => ir(v, color[i])); x.claro = x.claro.map((v, i) => ir(v, claro[i]));
    x.cristal = ir(x.cristal, dado ? 1 : 0);
    const meta = quieto ? 0 : nivel;
    x.voz += (meta - x.voz) * (1 - Math.exp(-dt * (meta > x.voz ? 22 : 7)));
    x.t += dt * (0.4 + x.vel * 0.7); x.giro += dt * (x.vel * 0.45 + (dado && !quieto ? 1.2 * (1 - x.cristal) * 4 : 0));

    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, escala = chico ? 0.66 : 0.6;
    gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const comun = (pr) => { gl.useProgram(pr.p); gl.uniform1f(pr.u('t'), x.t); gl.uniform1f(pr.u('escala'), escala); gl.uniform3fv(pr.u('color'), x.color); };
    comun(aura); gl.bindBuffer(gl.ARRAY_BUFFER, bq); attr(aura, 'p', 2, 0, 0);
    gl.uniform3fv(aura.u('claro'), x.claro); gl.uniform3fv(aura.u('fondo'), f);
    gl.uniform1f(aura.u('voz'), x.voz); gl.uniform1f(aura.u('brillo'), x.brillo); gl.uniform1f(aura.u('cristalizar'), x.cristal);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Suma luz sobre el fondo sin tocar la opacidad.
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    comun(pts); gl.bindBuffer(gl.ARRAY_BUFFER, bp);
    attr(pts, 'esfera', 3, 28, 0); attr(pts, 'cristal', 3, 28, 12); attr(pts, 'semilla', 1, 28, 24);
    gl.uniform3fv(pts.u('claro'), x.claro);
    for (const [n, v] of [['voz', x.voz], ['cristalizar', x.cristal], ['giro', x.giro], ['tam', Math.max(1.6, w / (chico ? 60 : 135))], ['remolino', x.remolino], ['caos', x.caos], ['brillo', x.brillo * (chico ? 0.8 : 0.72)]]) gl.uniform1f(pts.u(n), v);
    gl.drawArrays(gl.POINTS, 0, g.total);

    comun(lin); gl.bindBuffer(gl.ARRAY_BUFFER, bl); attr(lin, 'cristal', 3, 0, 0);
    gl.uniform1f(lin.u('giro'), x.giro); gl.uniform1f(lin.u('fuerza'), x.brillo * (0.05 + x.cristal * 0.6));
    gl.drawArrays(gl.LINES, 0, g.cantLineas);
  };
}
