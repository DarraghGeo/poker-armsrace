// Finding a decision from a line of play. A line is a list of action labels as the solver names
// them ('check', 'bet 50%', ...), read from the root, with each card dealt on the way written as a
// card ('Td'). A solve of one street has no deals in its lines.
import { NodeKind } from 'poker-flopsolve';
import { cardsOf } from '../cards/combos.js';

/** The child a node's k-th action leads to. */
export const childOf = (tree, node, k) => tree.edgeChild[tree.firstEdge[node] + k];

export const isDecision = (tree, node) => tree.kind[node] === NodeKind.Decision;
const isDeal = (tree, node) => tree.kind[node] === NodeKind.Chance;

function afterAction(solution, at, label) {
  const k = solution.strategyAt(at.node, 0).actions.indexOf(label);
  if (k < 0) throw new RangeError(`no action "${label}" at this node`);
  return { node: childOf(solution.spot.tree, at.node, k), dealt: at.dealt };
}

function afterDeal(solution, at, label) {
  const [card] = cardsOf(label);
  return { node: childOf(solution.spot.tree, at.node, 0), dealt: [...at.dealt, card] };
}

/** { node, dealt }: the node a line leads to from the root, and the cards dealt on the way. */
export function placeOf(solution, line = []) {
  let at = { node: 0, dealt: [] };
  for (const label of line) at = isDeal(solution.spot.tree, at.node) ? afterDeal(solution, at, label) : afterAction(solution, at, label);
  if (isDeal(solution.spot.tree, at.node)) throw new RangeError('the line stops at a deal: add the card dealt');
  return at;
}

/** The node a line leads to, for lines without deals. */
export const nodeAt = (solution, line = []) => placeOf(solution, line).node;
