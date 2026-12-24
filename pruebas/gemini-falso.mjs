import http from 'node:http';
import WS from 'ws'; // lo trae React Native
const F = { nombre: 'Kaelen Sombra', apodos: ['Kae'], especie: 'Semielfo', clase: 'Picaro', nivel: 3, personalidad: 'Desconfiado.', ca: 14, vida: { actual: 24, max: 24 } };
// En el creador contesta lo pendiente con las primeras opciones, leyendo lo que le devuelve la app.
const NUEVO = { nombre: 'Bruma', personalidad: 'Desconfiada.', historia: 'Creciste en un faro.', genero: 'femenino', voz: 'es-419-podcaster-9', habla: 'ronca y lenta', raza: 'Alto elfo', clases: [{ clase: 'Mago', nivel: 3 }], trasfondo: 'Acólito', caracteristicas: { metodo: 'estandar', int: 15, des: 14, con: 13, sab: 12, car: 10, fue: 8 } };
const elegir = (t) => ({ elecciones: [...t.matchAll(/^- (\S+) \| .*?, elegí (\d+).*Opciones: (.*)$/gm)].map(([, clave, n, ops]) => ({ clave, valores: ops.split(', ').slice(0, Number(n)).map((x) => x.replace(/ \d$/, '')) })) });
const servidor = http.createServer((q, r) => {
  let t = ''; q.on('data', (d) => { t += d; }); q.on('end', () => {
    let d;
    if (q.url.includes('/models?')) d = { models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'].map((m) => ({ name: `models/${m}`, supportedGenerationMethods: ['generateContent'] })) };
    else {
      const b = JSON.parse(t); const pdf = b.contents[0].parts[0].inlineData?.data; let p;
      if (b.generationConfig.responseJsonSchema) p = [{ text: JSON.stringify({ para: 'otro', ganas: 1, regla: '', prohibe: [] }) }];
      else if (b.toolConfig && b.tools[0].functionDeclarations.some((x) => x.name === 'armar_personaje')) {
        const x = b.contents.at(-1).parts[0].functionResponse?.response;
        p = [{ functionCall: { name: 'armar_personaje', args: x ? elegir(x.result ?? x.error) : NUEVO } }];
      } else if (b.contents.length === 1 && b.tools) { const ficha = b.tools[0].functionDeclarations.length === 1; p = [{ functionCall: { name: ficha ? 'editar_ficha' : 'tirar_dado', args: ficha ? F : { expresion: '1d20+7', motivo: 'Sigilo', decir: 'HAGO: Avanzo pegado a la pared, sin hacer ruido.\nJUEGO: {total} en sigilo.' } } }]; }
      else p = [{ text: pdf ? `Ficha importada de un PDF de ${Math.round(pdf.length / 1024)} KB.` : 'HAGO: Avanzo pegado a la pared, sin hacer ruido.' }];
      console.log(q.url, t.length, 'pdf', pdf?.length ?? 0);
      d = { candidates: [{ content: { role: 'model', parts: p }, finishReason: 'STOP' }] };
    }
    r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(d));
  });
}).listen(8080);
// El modelo en vivo: tira un dado y contesta un tono de dos segundos, en trozos y en binario como Google. La primera vez se queda mudo, para que la app reintente.
let turnos = 0;
new WS.Server({ server: servidor }).on('connection', (ws) => ws.on('message', (m) => {
  const d = JSON.parse(m), dar = (x) => ws.send(Buffer.from(JSON.stringify(x)));
  if (d.setup) return dar({ setupComplete: {} });
  const texto = d.clientContent?.turns[0].parts[0].text, FIN = { serverContent: { turnComplete: true } };
  if (texto && !texto.startsWith('Leé: ')) {
    console.log('en vivo', ++turnos, texto.length);
    if (turnos > 1) dar({ toolCall: { functionCalls: [{ id: `f${turnos}`, name: 'tirar_dado', args: { expresion: '1d20+7', motivo: 'Sigilo' } }] } });
    return dar(FIN);
  }
  console.log('voz', texto ?? d.toolResponse.functionResponses[0].response.result);
  if (d.toolResponse) dar({ serverContent: { outputTranscription: { text: 'Avanzo pegado a la pared, sin hacer ruido.' } } });
  for (let i = 0; i < 20; i++) dar({ serverContent: { modelTurn: { parts: [{ inlineData: { data: Buffer.from(Int16Array.from({ length: 2400 }, (_, j) => 9000 * Math.sin((i * 2400 + j) * 0.06)).buffer).toString('base64') } }] } } });
  return dar(FIN);
}));
