import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ready } from '../src/index.js';

await ready();
import { BAR, barsOf, comboOf } from '../src/index.js';
import { cardsOf } from '../src/cards/combos.js';

const bar = (board, hand) => barsOf(cardsOf(board))[comboOf(hand)];

test('unpaired flop', () => {
  assert.equal(bar('Ks7d2c', '7h7c'), BAR.TWO_PAIR_PLUS);
  assert.equal(bar('Ks7d2c', 'Kh7h'), BAR.TWO_PAIR_PLUS);
  assert.equal(bar('Ks7d2c', 'AhAd'), BAR.OVERPAIR);
  assert.equal(bar('Ks7d2c', 'AhKh'), BAR.TOP_PAIR);
  assert.equal(bar('Ks7d2c', 'QhQd'), BAR.MID_PAIR);
  assert.equal(bar('Ks7d2c', 'Ah7h'), BAR.MID_PAIR);
  assert.equal(bar('Ks7d2c', '5h5d'), BAR.MID_PAIR);
  assert.equal(bar('Ks7d2c', 'Ah2h'), BAR.LOW_PAIR);
  assert.equal(bar('Ks7d2c', 'AhQh'), BAR.AIR);
});

test('paired board: two pair plays as the pair held', () => {
  assert.equal(bar('9s9d5c', 'KhKd'), BAR.OVERPAIR);
  assert.equal(bar('9s9d5c', '7h7d'), BAR.MID_PAIR);
  assert.equal(bar('9s9d5c', 'Ah5h'), BAR.LOW_PAIR);
  assert.equal(bar('9s9d5c', '3h3d'), BAR.LOW_PAIR);
  assert.equal(bar('9s9d5c', 'AhKh'), BAR.AIR);
  assert.equal(bar('9s9d5c', 'Ah9h'), BAR.TWO_PAIR_PLUS);
});

test('two held pairs on a paired board go by the higher', () => {
  assert.equal(bar('AsKd8c4h4s', 'Kh8h'), BAR.MID_PAIR);
  assert.equal(bar('AsKd8c4h4s', 'Ah8h'), BAR.TOP_PAIR);
});

test('five cards: fourth pair and underpairs are low pairs', () => {
  assert.equal(bar('KsTd7c4h2s', 'Ad4d'), BAR.LOW_PAIR);
  assert.equal(bar('KsTd7c4h2s', '3h3d'), BAR.LOW_PAIR);
  assert.equal(bar('KsTd7c4h2s', '9h9d'), BAR.MID_PAIR);
});

test('the board\'s own hand is not the player\'s', () => {
  assert.equal(bar('7s7d7c2h3s', 'AhKh'), BAR.AIR);
  assert.equal(bar('7s7d7c2h3s', 'AhAd'), BAR.TWO_PAIR_PLUS);
  assert.equal(bar('2s5s8sJsKs', 'AhAd'), BAR.AIR);
  assert.equal(bar('2s5s8sJsKs', 'AsQd'), BAR.TWO_PAIR_PLUS);
});

test('dead combos have no bar', () => {
  assert.equal(bar('Ks7d2c', 'KsQs'), -1);
});
