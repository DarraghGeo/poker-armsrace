import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ready } from '../src/index.js';

await ready();
import { PLACE, STANDING_BANDS, bandOf, comboOf, placesOf, ruleOfTwoAndFour, tableOuts } from '../src/index.js';
import { cardsOf } from '../src/cards/combos.js';
import { boardFeatures } from '../src/features/board.js';

test('outs as a player counts them', () => {
  const { flags } = boardFeatures(cardsOf('Ks7h2h'));
  assert.equal(tableOuts(flags, comboOf('AhQh')), 9);
  assert.equal(tableOuts(flags, comboOf('AsQd')), 0);
  const wet = boardFeatures(cardsOf('9h8h2c')).flags;
  assert.equal(tableOuts(wet, comboOf('JhTh')), 15);
  assert.equal(tableOuts(wet, comboOf('JsTs')), 8);
  assert.equal(tableOuts(wet, comboOf('QsJs')), 4);
});

test('the 2-and-4 rule', () => {
  assert.equal(ruleOfTwoAndFour(9, 2), 36);
  assert.equal(ruleOfTwoAndFour(9, 1), 18);
  assert.equal(ruleOfTwoAndFour(9, 0), 0);
});

test('thirds of a bar by weight', () => {
  const bars = new Int8Array(1326).fill(-1);
  const weight = new Float64Array(1326);
  const strength = new Float64Array(1326);
  for (let h = 0; h < 6; h++) [bars[h], weight[h], strength[h]] = [2, 1, h];
  const place = placesOf(bars, weight, strength);
  assert.deepEqual(Array.from(place.subarray(0, 6)), [2, 2, 1, 1, 0, 0]);
  assert.equal(place[5], PLACE.STRONGEST);
  assert.equal(place[100], 255);
  strength.fill(1);
  assert.deepEqual(Array.from(placesOf(bars, weight, strength).subarray(0, 6)), [1, 1, 1, 1, 1, 1]);
});

test('standing bands', () => {
  const name = (equity) => STANDING_BANDS[bandOf(equity)];
  assert.deepEqual([0, 0.15, 0.16, 0.30, 0.31, 0.45].map(name), ['way behind', 'way behind', 'behind', 'behind', 'slightly behind', 'slightly behind']);
  assert.deepEqual([0.46, 0.55, 0.56, 0.70, 0.71, 0.85, 0.86, 1].map(name), ['even', 'even', 'slightly ahead', 'slightly ahead', 'ahead', 'ahead', 'way ahead', 'way ahead']);
});

test('missed draws are read from the cards as they lie', () => {
  const missed = (board, hand) => {
    const cards = cardsOf(board);
    const features = boardFeatures(cards);
    return features.missed[comboOf(hand)];
  };
  assert.equal(missed('Ks9h7h3c2d', 'AhQh'), 1);
  assert.equal(missed('Ks9h7h3c2d', 'Jh8h'), 0);
  assert.equal(missed('Ks9h7h3c2d', 'JsTs'), 2);
  assert.equal(missed('Ks9h7h3c2d', '8s6s'), 2);
  assert.equal(missed('Ks9h7h3c2d', 'AhKd'), 3);
  assert.equal(missed('Ks9h7h3c2d', 'AsQd'), 3);
  assert.equal(missed('Ks9h7h3c2d', '5s4s'), 2);
  assert.equal(missed('7h3c9hKs2d', 'AhQh'), 1);
  assert.equal(missed('Ks9h7h3c', 'AhQh'), 255);
});
