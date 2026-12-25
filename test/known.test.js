// A river spot with a textbook answer: one player holds only the best hand or nothing, the other
// only hands that beat nothing but a bluff. With one pot-sized bet and no raise, the best hand must
// bet, the bluffs must be about half as many as the value bets, and the caller must call about half.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compressRanges, createRun, defineSpot } from 'poker-flopsolve';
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
  const value = explainer.facts('AhAd');
  const bluff = explainer.facts('QhJd');
  explainer.close();
  assert.equal(value.facts.bar, 'Overpair');
  assert.ok(betShare(value) > 0.98);
  assert.equal(value.audit.standing, STANDING.FORCED);
  assert.equal(bluff.facts.bar, 'Air');
  assert.equal(bluff.audit.standing, STANDING.INDIFFERENT);
});

test('bluffs are about half the value bets, and the caller calls about half', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const scene = explainer.facts('AhAd') && [...explainer.session.scenes.values()][0];
  const reach = scene.view.reach[scene.view.player];
  const bets = [0, 0];
  for (let h = 0; h < 1326; h++) {
    if (!(reach[h] > 0)) continue;
    bets[scene.board.bars[h] === 5 ? 1 : 0] += reach[h] * (1 - scene.view.probs[h * scene.view.n]);
  }
  const caller = explainer.facts('KhTh', [scene.view.actions[1]]);
  explainer.close();
  assert.ok(Math.abs(bets[1] / bets[0] - 0.5) < 0.12, `bluff to value ${bets[1] / bets[0]}`);
  assert.equal(caller.audit.standing, STANDING.INDIFFERENT);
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

test('the swap test is its own call and leaves the facts as they were', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const plain = explainer.facts('QhJd');
  const swap = explainer.swap('QhJd');
  const after = explainer.facts('QhJd');
  explainer.close();
  assert.equal(swap.alone.verdict, 'interchangeable');
  assert.deepEqual(after.facts, plain.facts);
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
  const before = JSON.stringify(explainer.facts('QhJd').play);
  const range = Array.from(explainer.session.solution.reachAt(0, 0, 1)).join();
  const sizes = explainer.sizes();
  explainer.why('QhJd', [], Object.keys(sizes.play)[1]);
  assert.equal(Array.from(explainer.session.run.snapshot().reachAt(0, 0, 1)).join(), range);
  assert.equal(JSON.stringify(explainer.facts('QhJd').play), before);
  assert.ok(sizes.moves.length + sizes.still > 0);
  explainer.close();
});

test('why gives words and data, top down, for a bluff that does not bet', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const hands = ['QhJd', 'QsJs', 'QcJh', 'QdJc', 'AhAs'];
  for (const hand of hands) {
    const why = explainer.why(hand);
    assert.equal(why.hand, hand);
    assert.ok(why.words.length >= 1 && why.prose === why.words.join(' '));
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

test('a decision on a later street of a longer solve is read on its own board', () => {
  const turn = { board: 'Kd8c5h3s', pot: 10, stack: 30, oop: 'AA,KQ,88,QJ,76s,A5s', ip: 'KK,AK,KT,T9,65s,99', betting: { betSizes: [[0.5], [0.75]], raiseSizes: [{ times: 2.5 }], maxRaises: 1 } };
  const explainer = createExplainer(turn, { stop: { cap: 400 } });
  assert.throws(() => explainer.facts('KhQh', ['check', 'check']), RangeError);
  const line = ['check', 'check', '2d'];
  const facts = explainer.facts('QhJd', line);
  assert.equal(facts.facts.bar, 'Air');
  assert.equal(explainer.facts('As5s', line).inRange, true);
  assert.equal(explainer.facts('Ah5h', line).inRange, false);
  const gaps = ['KhQh', 'QhJd', '7s6s', 'AhAs'].flatMap((hand) => {
    const r = explainer.facts(hand, line);
    return r.audit.gaps.filter((gap, k) => Object.values(r.play)[k] > 0.2);
  });
  assert.ok(gaps.every((gap) => Math.abs(gap) < 3), `gaps of played actions ${gaps}`);
  const why = explainer.why('7s6s', line);
  assert.ok(why.words.every((text) => !text.includes('undefined') && !text.includes('NaN')));
  assert.ok(explainer.sizes(line).play);
  explainer.close();
});

test('a hand left out of compressed ranges is read through its stand-in', () => {
  const config = { board: 'Kd8c5h3s', pot: 10, stack: 30, oop: 'AA,KQ,KJ,KT,88,QJ,JT,T9s,76s,A5s,A4s,99,TT', ip: 'KK,AK,KT,T9,65s,99,QQ,JJ,AQ', betSizes: [[0.5], [0.75]], raiseSizes: [{ times: 2.5 }], maxRaises: 1 };
  const comp = compressRanges(config, { standIns: true });
  const run = createRun(defineSpot({ ...config, oop: comp.oop, ip: comp.ip }), {});
  run.step(200);
  const explainer = createExplainer({ run, options: {}, standIns: comp.standIns });
  const reach = run.snapshot().reachAt(0, 0, 0);
  const full = createExplainer({ ...config, betting: { betSizes: config.betSizes, raiseSizes: config.raiseSizes, maxRaises: 1 } }, { stop: { cap: 50 } });
  const held = [...full.session.solution.reachAt(0, 0, 0)].map((w, h) => (w > 0 ? h : -1)).filter((h) => h >= 0);
  full.close();
  const dropped = held.filter((h) => !(reach[h] > 0));
  for (const h of dropped.slice(0, 3)) {
    const why = explainer.why(h);
    assert.ok(why.readAs && why.readAs !== why.hand);
    assert.ok(why.words[0].includes('in its place'));
  }
  const kept = held.find((h) => reach[h] > 0);
  assert.equal(explainer.why(kept).readAs, null);
  explainer.close();
  run.close();
});

test('every property of the hand gets a tested verdict, and each variation is a real one-card change', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const why = explainer.why('QhJd', [], Object.keys(explainer.facts('QhJd').play)[1]);
  explainer.close();
  const { properties } = why.properties;
  assert.equal(properties.length, 14);
  const verdicts = ['a reason', 'not a reason', 'tied to other properties', 'cannot be changed by changing a card'];
  assert.ok(properties.every((p) => verdicts.includes(p.verdict)));
  const made = properties.find((p) => p.property === 'bar');
  assert.ok(made.variations.length > 0, 'an air hand can be turned into a made hand by one card');
  for (const v of properties.flatMap((p) => p.variations)) {
    const same = [v.hand.slice(0, 2), v.hand.slice(2)].filter((card) => ['Qh', 'Jd'].includes(card)).length;
    const ranks = v.hand[0] + v.hand[2];
    assert.ok(same >= 1 || ranks === 'QJ' || ranks === 'JQ', `${v.hand} is one change from QhJd`);
    assert.ok(Math.abs(Object.values(v.play).reduce((a, b) => a + b, 0) - 1) < 1e-4);
  }
  assert.ok(why.properties.measures.equity < 0.2);
  assert.ok(why.detail.some((line) => line.includes('Its cards block')));
  assert.ok(why.points[0].startsWith('QhJd plays:') && why.points[1].startsWith('Its row, Air'));
  assert.ok(why.prose.includes('Q♥J♦'));
  assert.ok(!/\bbets? \d/.test(why.prose) && !/undefined|NaN/.test(why.prose), 'bets are spoken by their size');
  assert.ok(Object.values(why.labels).every((label) => !/\d\.\d/.test(label)));
  assert.ok(why.neighbours.gaps.every((gap) => Math.abs(gap.hand - gap.row) >= 0.2));
  assert.ok(why.neighbours.gaps.every((gap) => new Set(gap.others).size === gap.others.length && gap.others.every((name) => /^[2-9TJQKA]{2}[so]?$/.test(name))));
});

test('what each card blocks is read card by card, and the prose names real hands', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const why = explainer.why('QhJd', [], Object.keys(explainer.facts('QhJd').play)[1]);
  explainer.close();
  const { cards, variations } = why.properties;
  assert.ok(cards.Qh && cards.Jd, 'both of the hand\'s cards are read');
  for (const [name, card] of Object.entries(cards)) {
    assert.ok(card.share >= 0 && card.share <= 1);
    assert.ok(card.groups.every((g) => g.examples.every((hand) => hand.includes(name))), `${name}'s groups hold ${name}`);
    assert.ok(Object.values(card.removes ?? {}).every((share) => share >= 0 && share <= 1));
  }
  assert.ok(variations.length > 20 && variations.every((v) => v.hand !== 'QhJd'));
  assert.ok(variations.filter((v) => v.swapped).every((v) => v.hand.includes(v.swapped.to) && !v.hand.includes(v.swapped.from)));
  assert.ok(!/undefined|NaN|null/.test(why.prose), why.prose);
  assert.ok(why.words.length >= 2 && why.words.every((line) => line.endsWith('.')));
});

test('the answer starts from the action taken: the verdict, what happens, and the play', () => {
  const explainer = createExplainer(POLAR, { stop: { targetPercent: 0.01, cap: 4000 } });
  const bet = Object.keys(explainer.facts('AhAd').play).find((label) => label !== 'check');
  const checked = explainer.why('AhAd', [], 'check');
  const folded = explainer.why('KhTd', [bet], 'fold');
  const bare = explainer.why('AhAd');
  explainer.close();
  assert.equal(checked.taken.rated, 'clear');
  assert.ok(checked.words[0].includes('never checks') && !checked.prose.includes('real mistake'));
  assert.equal(checked.main.action, bet);
  assert.ok(checked.main.answer.continues.ahead > 0.99, 'the best hand beats everything that calls');
  assert.ok(Math.abs(Object.values(checked.main.answer.shares).reduce((a, b) => a + b, 0) - 1) < 1e-6);
  assert.ok(Math.abs(folded.taken.price - 1 / 3) < 1e-6, 'a pot-sized bet asks a call to win one time in three');
  assert.ok(Math.abs(folded.taken.beats.ahead - 1 / 3) < 0.05, 'and the caller beats the bluffs: about a third of the bets');
  assert.equal(folded.taken.beats.equity, folded.taken.beats.ahead, 'on the river equity is the share beaten');
  assert.equal(checked.taken.draw, null);
  assert.ok(Math.abs(checked.taken.worth - 1) < 0.02, 'checking the best hand wins the pot at showdown');
  assert.ok(Math.abs(checked.main.needs - 0.5) < 1e-6, 'a pot-sized bluff needs a fold half the time');
  assert.ok(Math.abs(folded.taken.worth) < 1e-6, 'a fold is worth nothing more');
  assert.equal(bare.taken, null);
  assert.equal(folded.labels[bet] ?? checked.labels[bet], 'all-in');
  for (const why of [checked, folded, bare]) assert.ok(!/undefined|NaN|null|allin/.test(why.prose), why.prose);
});

test('what a change of hand does is told by the widest of folds, called and showdown', async () => {
  const { effectSentence } = await import('../src/explain/tested.js');
  const measures = (fold, ahead, beats) => ({ facing: { fold }, aheadWhenCalled: ahead, beats, equity: beats, removes: null });
  const why = { hand: 'QcJc', play: { check: 1 }, taken: { action: 'B150', share: 0 }, main: { action: 'check' }, properties: { river: true, measuredOn: 'B150', measures: measures(0.68, 0, 0.25) } };
  const told = effectSentence(why, { hand: 'Qc6c', swapped: null, measures: measures(0.69, 0, 0.18) });
  assert.ok(told.includes('gets the same folds with B150') && told.includes('does no better when called'), told);
  assert.ok(told.includes('beats 18% of their range at showdown where you beat 25%'), told);
  const facing = { ...why, play: { fold: 1 }, taken: { action: 'call' }, properties: { ...why.properties, measuredOn: 'raise' } };
  const price = effectSentence(facing, { hand: 'AhJh', swapped: null, measures: measures(0.5, 0.3, 0.4) });
  assert.ok(!price.includes('folds') && price.includes('of the hands that bet'), price);
  assert.equal(effectSentence(why, null), null);
  const { worthOther } = await import('../src/explain/tested.js');
  const other = { hand: 'Qc6c', measures: { worth: { B150: 0.21, check: 0.18 } } };
  assert.equal(worthOther(why, other), 'So with Q♣6♣, B150 wins about 21% of the pot and checking wins about 18%.');
});
