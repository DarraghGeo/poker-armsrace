// Node locking: holding some hands at a decision to a fixed play while the rest of the tree is
// solved around them. The only module that calls poker-flopsolve's lock and unlock.

/** Whether a run can hold locks (poker-flopsolve 0.5.0 and later). */
export const canLock = (run) => typeof run?.lock === 'function';

/** Holds `combos` at `node` to `action` (an action index), every other hand left free. */
export function lockHands(run, node, combos, action) {
  const n = run.snapshot().strategyAt(node, 0).actions.length;
  const probs = new Float32Array(combos.length * n);
  for (let i = 0; i < combos.length; i++) probs[i * n + action] = 1;
  run.lock({ node, strategy: { combos, probs } });
}

/** Lifts every lock at `node`. */
export const unlockNode = (run, node) => run.unlock(node);
