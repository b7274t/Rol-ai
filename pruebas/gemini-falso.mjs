import http from 'node:http';
const F = { nombre: 'Kaelen Sombra', apodos: ['Kae'], especie: 'Semielfo', clase: 'Picaro', nivel: 3, personalidad: 'Desconfiado.', ca: 14, vida: { actual: 24, max: 24 } };
http.createServer((q, r) => {
  let t = ''; q.on('data', (d) => { t += d; }); q.on('end', () => {
    let d;
    if (q.url.includes('/models?')) d = { models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'].map((m) => ({ name: `models/${m}`, supportedGenerationMethods: ['generateContent'] })) };
    else {
      const b = JSON.parse(t); const pdf = b.contents[0].parts[0].inlineData?.data; let p;
      if (b.generationConfig.responseJsonSchema) p = [{ text: JSON.stringify({ ganas: 1, regla: '', prohibe: [] }) }];
      else if (b.contents.length === 1) { const ficha = b.tools[0].functionDeclarations.length === 1; p = [{ functionCall: { name: ficha ? 'editar_ficha' : 'tirar_dado', args: ficha ? F : { expresion: '1d20+7', motivo: 'Sigilo' } } }]; }
      else p = [{ text: pdf ? `Ficha importada de un PDF de ${Math.round(pdf.length / 1024)} KB.` : 'Avanzo pegado a la pared, sin hacer ruido.' }];
      console.log(q.url, t.length, 'pdf', pdf?.length ?? 0);
      d = { candidates: [{ content: { role: 'model', parts: p }, finishReason: 'STOP' }] };
    }
    r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(d));
  });
}).listen(8080);
