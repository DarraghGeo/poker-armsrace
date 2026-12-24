// Draws as a player counts them at the table: outs by the usual rule of thumb, and draw equity by
// the 2-and-4 rule. These are deliberately the table estimates, not exact figures; the verify layer
// compares them with the truth.
import { FLAGS, has } from './flags.js';

const FLUSH_OUTS = 9;
const OPEN_ENDED_OUTS = 8;
const GUTSHOT_OUTS = 4;
/** Outs a flush draw and a straight draw share. */
const SHARED_OUTS = 2;

function straightOuts(flags, h) {
  if (has(flags, h, FLAGS.isOpenEndedStraightDraw) || has(flags, h, FLAGS.isDoubleGutshot)) return OPEN_ENDED_OUTS;
  return has(flags, h, FLAGS.isInsideStraightDraw) ? GUTSHOT_OUTS : 0;
}

/** The outs a player would count for combo `h`'s draws. */
export function tableOuts(flags, h) {
  const straight = straightOuts(flags, h);
  if (!has(flags, h, FLAGS.isFlushDraw)) return straight;
  return FLUSH_OUTS + Math.max(0, straight - SHARED_OUTS);
}

/** Draw equity in % by the 2-and-4 rule: outs × 4 with two cards to come, × 2 with one. */
export function ruleOfTwoAndFour(outs, cardsToCome) {
  if (cardsToCome <= 0) return 0;
  return outs * (cardsToCome >= 2 ? 4 : 2);
}
