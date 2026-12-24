// A tested group of the other range's hands, as data and as words: what the hands are, how they
// treat the two compared hands, how they answer the actions, and how the acting row stands against them.
import { BAR_NAMES } from '../constants.js';
import { COMBO_NAMES } from '../cards/combos.js';
import { kindName } from '../features/facts.js';
import { MISSED_NAMES, NO_MISSED_DRAW } from '../features/missed.js';

const SHOWN = 0.05;
const pct = (x) => `${Math.round(x * 100)}%`;
const list = (items) => items.join(', ');
const named = (labels, shares) => (labels && shares ? Object.fromEntries(labels.map((label, i) => [label, shares[i]])) : null);

function whatOf(board, g) {
  const kind = kindName(board, g.ids[0]);
  return g.missed < NO_MISSED_DRAW ? `${kind}, ${MISSED_NAMES[g.missed]}` : kind;
}

/** One tested group as data. `ctx` is { board, detail, actions: { chosen, own } }. */
export function groupData(ctx, g) {
  const { detail } = ctx;
  return {
    what: whatOf(ctx.board, g), row: BAR_NAMES[g.bar], examples: g.ids.slice(0, 4).map((o) => COMBO_NAMES[o]), share: g.share,
    blockedBy: [null, 'hand', 'other'][g.blocks], beats: [null, 'hand only', 'other only'][g.beats], beatsHand: g.beatsHand, beatsOther: g.beatsOther,
    answers: { [ctx.actions.chosen]: named(detail.answers.chosen, g.answer.chosen), ...(detail.answers.own ? { [ctx.actions.own]: named(detail.answers.own, g.answer.own) } : {}) },
    distanceWithout: g.distance, decides: detail.deciding.includes(g), rowSide: g.rowSide ?? null
  };
}

/** On the river hands beat and lose; before it they are ahead and behind for now. */
const VERBS = Object.freeze({ true: ['beat', 'lose to', 'beat them'], false: ['are ahead of', 'are behind', 'are ahead of them'] });

function showdownWords(g, ctx) {
  const [beat, lose, beatThem] = VERBS[ctx.river];
  if (g.beats === 'hand only') return `they ${beat} this hand and ${lose} ${ctx.other}`;
  if (g.beats === 'other only') return `they ${lose} this hand and ${beat} ${ctx.other}`;
  return g.beatsHand >= 0.5 ? `they ${beat} both hands` : `both hands ${beatThem}`;
}

function meetingWords(g, other) {
  if (g.blockedBy === 'hand') return 'this hand holds a card they need, so it meets them less often';
  return g.blockedBy === 'other' ? `${other} holds a card they need, so it meets them less often` : null;
}

function answerWords(g) {
  const parts = [];
  for (const [action, answer] of Object.entries(g.answers)) {
    if (!answer) continue;
    parts.push(`against "${action}" they ${list(Object.entries(answer).filter(([, v]) => v >= SHOWN).map(([label, v]) => `${label} ${pct(v)}`))}`);
  }
  return parts.length ? parts.join('; ') : null;
}

/** How the row's takers and leavers of the action stand against the group, in words. */
function rowSideWords(g, ctx) {
  const side = g.rowSide;
  if (!side?.takers || !side?.others) return null;
  const one = (s) => `block ${pct(s.blocked)} of them and ${VERBS[ctx.river][1]} ${pct(s.losesTo)} of the rest`;
  return `across ${ctx.row}, the hands that play "${ctx.action}" ${one(side.takers)}; the hands that leave it ${one(side.others)}`;
}

/** A deciding group in words. `ctx` is { other, row, action, river }. */
export function groupWords(g, ctx) {
  const head = `their ${g.what} (${g.row}, ${(g.share * 100).toFixed(1)}% of their range, such as ${list(g.examples)})`;
  const parts = [showdownWords(g, ctx), meetingWords(g, ctx.other), answerWords(g), rowSideWords(g, ctx)].filter(Boolean);
  return `${head}: ${parts.join('; ')}`;
}

/** A deciding group in one short sentence: what it is, how it treats the two hands, and its answer. */
export function groupLine(g, ctx) {
  const parts = [showdownWords(g, ctx), meetingWords(g, ctx.other), answerWords(g)].filter(Boolean);
  return `Their ${g.what} (${(g.share * 100).toFixed(1)}% of their range): ${parts.join('; ')}.`;
}

/** The row side of a group as its own sentence, or null. */
export function rowLine(g, ctx) {
  const words = rowSideWords(g, ctx);
  return words ? `${words[0].toUpperCase()}${words.slice(1)}.` : null;
}
