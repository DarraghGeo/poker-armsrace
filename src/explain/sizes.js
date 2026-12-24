// The row-resizing test in words: how the acting range plays, and which rows of which range, made
// shorter or longer, move that play.
import { BAR_NAMES } from '../constants.js';

/** A resize is listed only if it moves the range's play by at least this much (0 to 1). */
const MOVES = 0.05;

const named = (actions, play) => Object.fromEntries(actions.map((label, k) => [label, play[k]]));

/** One resize in words: whose row, which way, the play after it, and each action's change in share. */
function moveWords(drivers, move) {
  const change = Object.fromEntries(drivers.actions.map((label, k) => [label, move.play[k] - drivers.play[k]]));
  return { range: move.player === drivers.player ? 'acting' : 'other', row: BAR_NAMES[move.bar], made: move.change, moved: move.moved, play: named(drivers.actions, move.play), change };
}

/** { play, moves, still }: the solved play, the resizes that move it (largest first), and how many did not. */
export function sizesWords(drivers) {
  const moving = drivers.moves.filter((move) => move.moved >= MOVES);
  return { play: named(drivers.actions, drivers.play), moves: moving.map((move) => moveWords(drivers, move)), still: drivers.moves.length - moving.length };
}
