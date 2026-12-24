// Node locking: fixing a player's play at a node and solving the rest. poker-flopsolve does not
// expose this yet; it is being added there. Everything that needs a lock goes through this module,
// so only this file changes when it lands.

/** Whether the installed solver can lock a node. */
export const canLock = () => false;

/**
 * Fixes `player`'s play at `node` to `probs` (COMBOS × actions) and re-solves.
 * Not available until poker-flopsolve exposes node locking.
 */
export function lockNode() {
  throw new Error('node locking is not available in the installed poker-flopsolve');
}
