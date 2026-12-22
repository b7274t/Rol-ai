/** Tira expresiones como "1d20+5", "2d6 + 1d4 - 1". modo: normal | ventaja | desventaja */
export function tirar(expresion, modo = 'normal', azar = (caras) => 1 + Math.floor(Math.random() * caras)) {
  const limpia = String(expresion).toLowerCase().replace(/\s+/g, '');
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(limpia)) throw new Error(`No entiendo la tirada "${expresion}"`);
  let total = 0;
  let natural = null;
  const detalle = [];
  for (const [, signo, parte] of limpia.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
    const s = signo === '-' ? -1 : 1;
    if (!parte.includes('d')) { total += s * Number(parte); detalle.push(`${signo || '+'}${parte}`); continue; }
    const [c, caras] = parte.split('d');
    const cantidad = Number(c || 1);
    const lados = Number(caras);
    if (cantidad < 1 || cantidad > 100 || lados < 2 || lados > 1000) throw new Error('Tirada fuera de rango');
    let dados;
    if (lados === 20 && cantidad === 1 && modo !== 'normal') {
      const par = [azar(20), azar(20)];
      const elegido = modo === 'ventaja' ? Math.max(...par) : Math.min(...par);
      dados = [elegido];
      detalle.push(`${signo}d20 ${modo} [${par.join(', ')}]`);
    } else {
      dados = Array.from({ length: cantidad }, () => azar(lados));
      detalle.push(`${signo}${parte} [${dados.join(', ')}]`);
    }
    if (lados === 20 && cantidad === 1) natural = dados[0];
    total += s * dados.reduce((a, b) => a + b, 0);
  }
  return { expresion: limpia, total, natural, detalle: detalle.join(' ') };
}
