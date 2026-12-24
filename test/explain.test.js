import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ready } from '../src/index.js';

await ready();
import { STANDING, createExplainer } from '../src/index.js';

const RIVER = {
  board: 'Ks7d2c3h9s', pot: 10, stack: 40,
  oop: 'AA,KK,77,AK,KQ,QJs,JTs,65s,A5s', ip: 'KK,99,22,AK,KJ,KT,QJs,T8s,A4s,88',
  betting: { betSizes: [[0.5, 1]], raiseSizes: [{ times: 2.5 }], maxRaises: 2 }
};

test('a river spot end to end', () => {
  const explainer = createExplainer(RIVER);
  try {
    assert.ok(explainer.session.exploitability <= 0.05);
    const set = explainer.explain('7h7c');
    assert.equal(set.facts.bar, 'Two pair+');
    assert.equal(set.facts.standing, 'way ahead');
    assert.equal(explainer.explain('6h5h').facts.standing, 'way behind');
    assert.equal(explainer.explain('AhAd').facts.place, 'middle third');
    assert.equal(explainer.explain('AhKh').facts.place, 'strongest third');
    assert.equal(explainer.explain('KhQh').facts.place, 'weakest third');
    assert.equal(set.audit.play.length, set.audit.actions.length);
    assert.ok(Math.abs(set.audit.play.reduce((a, b) => a + b, 0) - 1) < 1e-4);
    assert.ok(Math.min(...set.audit.gaps) === 0);
    assert.ok(set.audit.floor >= 0.05);
    assert.notEqual(set.audit.standing, STANDING.ABSENT);
    assert.equal(explainer.explain('2h2d').inRange, false);
    const facing = explainer.explain('KhJh', ['check']);
    assert.equal(facing.facts.bar, 'Top pair');
  } finally {
    explainer.close();
  }
});

test('a bad spot is refused before any solve', () => {
  assert.throws(() => createExplainer({ ...RIVER, board: 'Ks7d' }), TypeError);
  assert.throws(() => createExplainer({ ...RIVER, pot: 0 }), TypeError);
});
