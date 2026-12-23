import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tirar } from '../src/cerebro/dados.js';
import { Jugador } from '../src/cerebro/jugador.js';

// Usa la misma expresión que la pantalla para no desfasarse.
const re = new RegExp(fs.readFileSync(new URL('../src/Mesa.js', import.meta.url), 'utf8').match(/match\(\/(.*)\/\)/)[1]);
test('la pantalla reconoce las tiradas del registro', () => {
  const j = new Jugador({});
  const c = { dados: 'virtual' };
  for (const [expresion, modo] of [['1d20+7'], ['2d6+3'], ['1d20-2', 'ventaja'], ['1d4']]) {
    const texto = j.usar(c, 'tirar_dado', { expresion, modo, motivo: 'Sigilo: sin ruido' });
    const m = texto.match(re); assert.ok(m, texto); assert.equal(m[1], 'Sigilo: sin ruido'); assert.ok(Number.isInteger(Number(m[2])));
  }
  for (const t of ['Vida: 27 → 20 de 27.', 'Recuerdo guardado: 3d6 = 9', 'Regla de la mesa: 1d20 [x]']) assert.equal(t.match(re), null, t);
  assert.ok(tirar('d20'));
});
