import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ready } from '../src/index.js';

await ready();
import { createRun, defineSpot } from 'poker-flopsolve';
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
    assert.ok(Math.abs(Object.values(set.play).reduce((a, b) => a + b, 0) - 1) < 1e-4);
    assert.equal(set.facts.kind, 'set');
    assert.ok(Math.min(...set.audit.gaps) === 0);
    assert.ok(set.audit.floor >= 0.05);
    assert.notEqual(set.audit.standing, STANDING.ABSENT);
    assert.equal(explainer.explain('2h2d').inRange, false);
    const facing = explainer.explain('KhJh', ['check']);
    assert.equal(facing.facts.bar, 'Top pair');
    assert.equal(facing.facts.kicker, 'good kicker');
    assert.equal(explainer.explain('KhTh', ['check']).facts.kicker, 'weak kicker');
    assert.equal(explainer.explain('AhKh').facts.kicker, 'top kicker');
  } finally {
    explainer.close();
  }
});

test('a bad spot is refused before any solve', () => {
  assert.throws(() => createExplainer({ ...RIVER, board: 'Ks7d' }), TypeError);
  assert.throws(() => createExplainer({ ...RIVER, pot: 0 }), TypeError);
});

test('a solve the caller already has is used as it is', () => {
  const { betting, ...rest } = RIVER;
  const run = createRun(defineSpot({ ...rest, ...betting }), {});
  run.step(200);
  const explainer = createExplainer({ run });
  const before = run.totalIterations;
  const top = explainer.explain('AhKh');
  explainer.close();
  assert.equal(run.totalIterations, before);
  assert.equal(top.facts.bar, 'Top pair');
  assert.ok(run.exploitabilityPercent() >= 0);
  run.close();
});

test('a hand beside its bar', () => {
  const explainer = createExplainer(RIVER);
  const { compare, facts } = explainer.explain('KhQh');
  explainer.close();
  assert.ok(compare.handsInBar > 1);
  assert.equal(facts.missedDraw, 'no missed draw');
  assert.equal(compare.shared.bar, 'Top pair');
  for (const key of Object.keys(compare.shared)) assert.equal(compare.shared[key], facts[key]);
  for (const contrast of compare.contrasts) assert.ok(Array.isArray(contrast.differs));
});

test('ranges are described as the chart shows them', () => {
  const explainer = createExplainer(RIVER);
  const { ranges, facts } = explainer.explain('QhJh');
  explainer.close();
  const total = Object.values(ranges.acting.bars).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
  assert.ok(ranges.acting.missedDraws > 0);
  assert.equal(facts.missedDraw, 'missed straight draw');
});

test('reasons are table facts, and the rule is checked against its hands', () => {
  const explainer = createExplainer(RIVER);
  const result = explainer.explain('KhJh', ['check']);
  explainer.close();
  for (const reason of result.reasons) {
    assert.equal(result.facts[reason.fact], reason.value);
    assert.ok(['decides', 'leans'].includes(reason.strength));
    assert.ok(['because', 'despite'].includes(reason.role));
  }
  assert.ok(result.rule.hands.includes('KhJh'));
  assert.ok(result.rule.hands.length >= 6);
  assert.ok(result.rule.away >= 0 && result.rule.away <= 1);
  assert.ok(result.rule.twinsAway >= 0 && result.rule.twinsAway <= 1);
  assert.deepEqual(Object.keys(result.rule.play), Object.keys(result.play));
});

test('levels read the play from the range down to the hand', () => {
  const explainer = createExplainer(RIVER);
  const first = explainer.explain('KhQh').levels;
  const second = explainer.explain('KhJh', ['check']).levels;
  explainer.close();
  assert.equal(first.situation, 'acting first');
  assert.equal(second.situation, 'after a check');
  assert.equal(first.row.bar, 'Top pair');
  assert.ok(Math.abs(Object.values(first.range.play).reduce((a, b) => a + b, 0) - 1) < 1e-6);
  assert.ok(['clearly OOP\'s', 'about even', 'clearly IP\'s'].includes(first.range.readings.top.lean));
  assert.ok(first.hand.awayFromRow >= 0 && first.hand.awayFromRow <= 1);
});

test('versus sets a chosen action beside the solve', () => {
  const explainer = createExplainer(RIVER);
  const result = explainer.explain('7h7c', [], { chosen: 'check' });
  const actions = Object.keys(result.play);
  const other = explainer.explain('QhJh', [], { chosen: actions[actions.length - 1] }).versus;
  explainer.close();
  assert.equal(result.versus.chosen, 'check');
  assert.ok(result.versus.shares.range >= result.versus.shares.hand - 1);
  assert.ok(['the hand plays it', 'the range never does this here', 'its row does not do this', 'other hands of its row do this'].includes(other.where));
  assert.throws(() => createExplainer(RIVER).explain('7h7c', [], { chosen: 'bet 999' }), RangeError);
});
