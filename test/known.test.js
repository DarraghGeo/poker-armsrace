// A river spot with a textbook answer: one player holds only the best hand or nothing, the other
// only hands that beat nothing but a bluff. With one pot-sized bet and no raise, the best hand must
// bet, the bluffs must be about half as many as the value bets, and the caller must call about half.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, defineSpot } from 'poker-flopsolve';
import { STANDING, createExplainer, ready } from '../src/index.js';

await ready();

const POLAR = {
  board: 'Kd8c5h3s2d', pot: 10, stack: 10,
  oop: 'AA,QJ', ip: 'KT',
  betting: { betSizes: [[1]], maxRaises: 1, allowAllIn: false }
};

const betShare = (result) => 1 - result.play.check;

test('the best hand is forced to bet and the bluffs are on the cut', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const value = explainer.explain('AhAd');
  const bluff = explainer.explain('QhJd');
  explainer.close();
  assert.equal(value.facts.bar, 'Overpair');
  assert.ok(betShare(value) > 0.98);
  assert.equal(value.audit.standing, STANDING.FORCED);
  assert.equal(bluff.facts.bar, 'Air');
  assert.equal(bluff.audit.standing, STANDING.INDIFFERENT);
  assert.equal(bluff.rule.onTheCut, true);
});

test('bluffs are about half the value bets, and the caller calls about half', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const scene = explainer.explain('AhAd') && [...explainer.session.scenes.values()][0];
  const reach = scene.view.reach[scene.view.player];
  const bets = [0, 0];
  for (let h = 0; h < 1326; h++) {
    if (!(reach[h] > 0)) continue;
    bets[scene.board.bars[h] === 5 ? 1 : 0] += reach[h] * (1 - scene.view.probs[h * scene.view.n]);
  }
  const caller = explainer.explain('KhTh', [scene.view.actions[1]]);
  explainer.close();
  assert.ok(Math.abs(bets[1] / bets[0] - 0.5) < 0.12, `bluff to value ${bets[1] / bets[0]}`);
  assert.equal(caller.audit.standing, STANDING.INDIFFERENT);
  assert.equal(caller.rule.onTheCut, true);
});

test('swap test: the best hand is needed; one bluff is interchangeable with its twins, all of them are not', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const value = explainer.swap('AhAd');
  const bluff = explainer.swap('QhJd');
  explainer.close();
  assert.equal(value.alone.verdict, 'needed');
  assert.ok(value.alone.audit.cost < -10);
  assert.ok(Math.abs(value.alone.audit.cost - value.alone.audit.ownCost) < 2);
  assert.equal(bluff.alone.verdict, 'interchangeable');
  assert.ok(bluff.alone.takers.every((name) => /^Q.J.$/.test(name)));
  assert.equal(bluff.alone.shared.bar, 'Air');
  assert.equal(bluff.twins.verdict, 'needed');
});

test('explain joins the swap test when asked', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const plain = explainer.explain('QhJd');
  const joined = explainer.explain('QhJd', [], { swap: true });
  explainer.close();
  assert.equal(plain.swap, undefined);
  assert.equal(joined.swap.alone.verdict, 'interchangeable');
  assert.deepEqual(joined.facts, plain.facts);
});

test('a passed run is explained and re-solved by its own recipe', () => {
  const options = { algorithm: 'dcfr' };
  const run = createRun(defineSpot({ ...POLAR, ...POLAR.betting, betting: undefined }), options);
  run.step(400);
  const explainer = createExplainer({ run, options });
  const bluff = explainer.swap('QhJd');
  assert.equal(explainer.session.lab.iterations, 400);
  assert.equal(explainer.session.lab.run.totalIterations <= 400, true);
  assert.equal(bluff.twins.verdict, 'needed');
  assert.equal(run.locks.length, 0);
  explainer.close();
  run.close();
});

test('re-solve tests leave the solve being read as it was', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const before = JSON.stringify(explainer.explain('QhJd').play);
  const range = Array.from(explainer.session.solution.reachAt(0, 0, 1)).join();
  const sizes = explainer.sizes();
  explainer.explain('QhJd', [], { chosen: Object.keys(sizes.play)[1], test: true });
  assert.equal(Array.from(explainer.session.run.snapshot().reachAt(0, 0, 1)).join(), range);
  assert.equal(JSON.stringify(explainer.explain('QhJd').play), before);
  assert.ok(sizes.moves.length + sizes.still > 0);
  explainer.close();
});

test('why gives words and data, top down, for a bluff that does not bet', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const hands = ['QhJd', 'QsJs', 'QcJh', 'QdJc', 'AhAs'];
  for (const hand of hands) {
    const why = explainer.why(hand);
    assert.equal(why.hand, hand);
    assert.ok(why.words.length >= 4);
    assert.ok(why.words.every((line) => typeof line === 'string' && !line.includes('undefined') && !line.includes('NaN')));
    assert.ok(Math.abs(Object.values(why.play).reduce((a, b) => a + b, 0) - 1) < 1e-6);
  }
  assert.throws(() => explainer.why('KhTh'), RangeError);
  explainer.close();
});

test('why works before the river, wording strength as ahead and behind', () => {
  const turn = { board: 'Kd8c5h3s', pot: 10, stack: 30, oop: 'AA,KQ,88,QJ,76s,A5s', ip: 'KK,AK,KT,T9,65s,99', betting: { betSizes: [[0.5], [0.75]], raiseSizes: [{ times: 2.5 }], maxRaises: 1 } };
  const explainer = createExplainer(turn, { stop: { cap: 200 } });
  for (const hand of ['KhQh', 'QhJd', '7s6s']) {
    const why = explainer.why(hand);
    assert.ok(why.words.every((line) => !line.includes('undefined') && !line.includes('NaN') && !/ beat | lose to /.test(line)));
  }
  explainer.close();
});
