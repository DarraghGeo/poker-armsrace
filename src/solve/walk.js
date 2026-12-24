// Finding a node from a line of play. A line is a list of action labels as the solver names them
// ('check', 'bet 50%', ...), read from the root. Card deals have one edge and are stepped through.
import { NodeKind } from 'poker-flopsolve';

/** The child a node's k-th action leads to. */
export const childOf = (tree, node, k) => tree.edgeChild[tree.firstEdge[node] + k];

/** Steps past card deals to the next decision or terminal node. */
export function pastDeals(tree, node) {
  let at = node;
  while (tree.kind[at] === NodeKind.Chance) at = childOf(tree, at, 0);
  return at;
}

function step(solution, node, label) {
  const k = solution.strategyAt(node, 0).actions.indexOf(label);
  if (k < 0) throw new RangeError(`no action "${label}" at this node`);
  return pastDeals(solution.spot.tree, childOf(solution.spot.tree, node, k));
}

/** The node a line leads to, from the root. */
export function nodeAt(solution, line = []) {
  let node = pastDeals(solution.spot.tree, 0);
  for (const label of line) node = step(solution, node, label);
  return node;
}

export const isDecision = (tree, node) => tree.kind[node] === NodeKind.Decision;
