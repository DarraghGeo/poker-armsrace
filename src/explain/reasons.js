// The explanation vocabulary: reasons a player can see at the table. Each reason is one entry here,
// so adding a reason never touches the pipeline. Nothing in this folder may mention a solver
// quantity; the verify folder decides which reasons hold, and this folder only words them.

/** @typedef {{ id: string, applies: (scene: object) => boolean, read: (scene: object) => object }} Reason */

/** @type {Reason[]} */
const registry = [];

/** Adds a reason. `applies` says whether it can be asked of a scene; `read` gives its value for the hand. */
export function defineReason(reason) {
  registry.push(Object.freeze(reason));
}

/** The reasons that can be asked of a scene, in the order they were defined. */
export const reasonsFor = (scene) => registry.filter((reason) => reason.applies(scene));
