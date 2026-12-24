// The answer as a short paragraph, addressed to the player. Every sentence is filled from a
// finding: what the hand does beside its row, how the neighbours that do the other thing differ
// from it, which of the other range's hands that difference runs through, and the one-card
// change after which it would do it too. A sentence with no finding behind it is left out.

const SHOWN = 0.05;
const ALWAYS = 0.95;
const WOULD = 0.5;
const GROUPS_SAID = 2;
const APART_SAID = 3;
const SAID = Object.freeze({
  bar: 'row', kind: 'made hand', highCard: 'high card', kicker: 'kicker', overcards: 'overcards', draw: 'draw', backdoors: 'backdoor draws',
  suitCard: 'suits', missedDraw: 'missed draw', place: 'place in the row', standing: 'equity',
  blocksTheirStrong: 'blocking of their strong hands', blocksTheirWeak: 'blocking of their weak hands', blocksTheirMissedDraws: 'blocking of their missed draws'
});
const pct = (x) => `${Math.round(x * 100)}%`;
const list = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] ?? '');
const shares = (play) => Object.entries(play).filter(([, v]) => v >= SHOWN).sort((a, b) => b[1] - a[1]);

/** How the hand plays, in a clause: "only checks", or its shares. */
function doesWords(play) {
  const [[label, share], ...rest] = shares(play);
  if (share >= ALWAYS) return label === 'check' || label === 'fold' || label === 'call' ? `only ${label}s` : `always plays "${label}"`;
  return `plays ${list([[label, share], ...rest].map(([l, v]) => `"${l}" ${pct(v)}`))}`;
}

const LITTLE = 0.05;

/** Sentence 1: the hand's play beside its row's use of the action it falls short on. */
function opening(why, c) {
  const row = why.row.bar.toLowerCase();
  if (!c) return `${why.hand} ${doesWords(why.play)} here, about as its row, ${row}, does.`;
  if (c.shares.row < LITTLE) return `${why.hand} ${doesWords(why.play)} here, and so does its whole row: ${row} hardly ever plays "${c.action}", though other rows do.`;
  return `${why.hand} ${doesWords(why.play)} here, while ${row} as a whole plays "${c.action}" ${pct(c.shares.row)} of the time.`;
}

/** Sentence 2: the neighbours that take the action, and the tested properties on which they differ from this hand. */
function neighbours(why, c) {
  const gap = why.neighbours.gaps.find((g) => g.action === c.action && g.less);
  if (!gap || !gap.others.length) return null;
  const who = `The ${why.row.bar.toLowerCase()} hands that do, such as ${list(gap.others)},`;
  if (!gap.apart.length) return `${who} do not differ from yours in anything that changes how it plays.`;
  return `${who} differ from yours in ${list(gap.apart.slice(0, APART_SAID).map((d) => `${SAID[d.property]} (${d.there} where yours is ${d.here})`))}.`;
}

const REPLIES = Object.freeze({ fold: 'fold to', call: 'call', raise: 'raise' });

/** How a group answers the action, as a clause starting " they …"; empty where it has no answer. */
function answerWords(g, action) {
  const answer = g.answers?.[action];
  if (!answer) return '';
  const [[label, share]] = shares(answer);
  const reply = REPLIES[label.split(' ')[0]];
  const verb = reply ? `${reply} "${action}"` : `answer "${action}" with "${label}"`;
  return `, and they ${verb} ${pct(share)} of the time`;
}

/** One deciding group of their hands, told to the player. */
function groupSentence(g, c, other) {
  const answer = answerWords(g, c.action);
  if (g.beats === 'hand only') return `Their ${g.what} hands beat you but lose to ${other}${answer}.`;
  if (g.beats === 'other only') return `Their ${g.what} hands lose to you but beat ${other}${answer}.`;
  if (g.blockedBy === 'hand') return `You hold a card their ${g.what} hands need, so you meet them less often than ${other} does${answer}.`;
  return `${other} holds a card their ${g.what} hands need and you do not, so you meet them more often${answer}.`;
}

/** The deciding groups of a comparison, one per description. */
function deciding(lead) {
  const seen = new Set();
  return lead.groups.filter((g) => g.decides && !seen.has(g.what) && seen.add(g.what)).slice(0, GROUPS_SAID);
}

/** Sentences 3: which of their hands the difference runs through, from the first clean comparison; or that the two could trade. */
function through(c) {
  const lead = c.compared.find((x) => x.clean) ?? c.compared[0];
  if (!lead) return [];
  if (lead.clean) return deciding(lead).map((g) => groupSentence(g, c, lead.hand));
  if (lead.exchange?.verdict === 'can trade plays') return [`Nothing about your hand decides it: the solve needs some of these hands on each side, and yours could trade places with ${lead.hand}.`];
  return [];
}

/** Sentence 4: the one-card change after which the hand would mostly take the action. */
function wouldTake(why, c) {
  const all = why.properties.properties.flatMap((p) => p.variations.map((v) => ({ p, v })));
  const best = all.filter(({ v }) => (v.play[c.action] ?? 0) >= WOULD).sort((a, b) => b.v.play[c.action] - a.v.play[c.action])[0];
  if (!best) return null;
  const there = best.v.changed.find((x) => x.property === best.p.property).there;
  return `As ${best.v.hand} (${SAID[best.p.property]}: ${there}) it would play "${c.action}" ${pct(best.v.play[c.action])} of the time.`;
}

/** The range-never case: the action is not in the range's play at all. */
function rangeNever(c) {
  const b = c.bringers[0];
  const would = b ? ` It would with the ${b.range} range's ${b.row} ${b.made === 'halved' ? 'half' : 'twice'} as long.` : '';
  return [`No hand plays "${c.action}" here: the range never does.${would}`];
}

/** The answer's sentences, in order. `why` holds { hand, play, row, neighbours, properties, conclusion }. */
export function proseOf(why) {
  const c = why.conclusion;
  if (!c) return [opening(why, null)];
  if (c.where === 'the range never does this here') return [`${why.hand} ${doesWords(why.play)} here.`, ...rangeNever(c)];
  return [opening(why, c), neighbours(why, c), ...through(c), wouldTake(why, c)].filter(Boolean);
}
