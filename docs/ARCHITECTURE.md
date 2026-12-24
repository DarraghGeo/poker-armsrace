# Architecture

## Boundaries

- The package depends only on `poker-flopsolve` (beta), `poker-extval`, `poker-rangeman` and `poker-bitvaljs`.
  It knows nothing about the applications that use it.
- It runs in the browser and in Node: ES modules, no build step, no Node-only APIs in `src/`.
- Existing libraries do the work wherever they can: hand classes and equity come from `poker-rangeman` (which runs
  on `poker-bitvaljs`), flags and draws from `poker-extval`, solving from `poker-flopsolve`. This package adds only
  the grouping of classes into bars and the analysis itself.
- `poker-rangeman` loads its evaluators asynchronously: `await ready()` once before any analysis.

## Layout

| Folder | Holds | May import |
|---|---|---|
| `src/constants.js` | Bars, places, standings | nothing |
| `src/util/` | Typed-array helpers | constants |
| `src/cards/` | Card and combo tables; the id bridge to `poker-rangeman` | solver (tables only) |
| `src/spot/` | Input validation | cards |
| `src/solve/` | Everything that touches the solver: sessions, tree walking, node reading, locking | cards, spot |
| `src/features/` | What a player can see, as columns: bars, hand kind, kicker, overcards, draws, backdoors, card of the suit, missed draws, equity and standing band, place in bar, blockers; each range's shape by bar | cards |
| `src/verify/` | Solver-side evidence: gaps, noise floor, standing | util |
| `src/explain/` | The fact registry, the comparison of a hand with its bar, and the result in words | features |
| `src/pipeline.js` | Stages over a scene | all of the above |
| `src/index.js` | The public interface | pipeline, solve, spot |

Two rules keep the two vocabularies apart:

- `features/` and `explain/` never import from `solve/` or `verify/`. They describe hands in table terms only.
- `verify/` never produces text. It only decides which reasons hold.

## No history

A decision is settled by the board, the two ranges as they arrive, the pot and the stacks. Facts are therefore
read only from the cards and ranges as they stand. There are no previous-street facts: a missed draw is "holds
two of a suit with two on the board", whatever order the cards fell in.

## Data model

- **Input:** either a `poker-flopsolve` run the caller has already solved (`{ run }`), which is used as it is and
  never stepped or closed, or a spot to solve here. Re-solves for analysis will run on separate runs.
- **Session:** one open solve of one spot. Kept so that many hands and nodes can be read from it and so it can be
  re-solved warm. It caches one scene per node.
- **Scene:** one decision node as flat columns indexed by combo id (1,326 entries, in `poker-flopsolve`'s
  numbering): reach, play, values, gaps, bars, flags. Built once per node.
- **Fact:** one entry in `explain/facts.js`: a key, the names of its values and the column that holds them.
  Adding a fact is adding an entry.
- **Result:** one hand's entries from a scene, in words. `facts`, `compare` and `reasons` are for the reader;
  `audit` is internal evidence. `compare` lists the hands of the bar that play alike and what they all share, and
  the hands most like this one that play differently, with the facts on which they differ.
- **Stage:** a function that adds columns to a scene. The pipeline is a list of stages, so a research run can pass
  a shorter or different list.

## Speed

Measured on the river example in `test/explain.test.js` (Node 22, one thread):

| Step | Time |
|---|---|
| Solve to 0.05% of pot | 18 ms |
| First scene on a board (classifies the board once, then equity) | 30 ms |
| First scene at another node on the same board | 3 ms |
| Each further hand at that node | under 0.1 microseconds |

How this is kept:

- per-combo data lives in typed arrays, never in one object per hand;
- anything that depends only on the board is cached by board (`features/board.js`);
- anything that depends only on the node is cached on the session;
- one tree walk per action gives every hand's value at once.

## Code rules

Enforced by `npm run lint` (`eslint.config.js`):

- functions of at most 20 lines;
- at most two levels of nesting;
- at most four parameters;
- complexity of at most 8;
- no `else` after a `return`.

Also: one job per file, shared logic in one place, and every tunable number a named constant with a comment.

## The swap test

`explainer.swap(hand, line)` asks whether a hand is needed for the action it takes. It runs in the session's
lab: a second run of the same spot with room for locks, so the run being read is never disturbed. The hand is
held to its other action and the rest is solved around it; then the same for all its twins (the hands that
match it on every fact). Each trial reports who took the action over, what those hands share with the hand,
and one of four verdicts: interchangeable, replaceable at a cost, needed, unclear.

The cost is what the acting range loses at the root, spread over the weight that was held. A held hand's own
change in value is kept in the audit only: when hands are held the opponent has many equally good replies,
so one hand's loss can be value moved to other hands of the range, while the range's loss has one right
answer. Its noise is both solves' exploitability on the same scale. One held hand is a small share of a wide
range, so its noise is wide and its verdict often unclear; the twins' trial is much tighter.

`explainer.explain(hand, line, { swap: true })` joins the test to the hand's result as `swap`.

Lab solves stop on `LAB_STOP`, which is far tighter than a solve that is only read: a single hand's value
settles much later than the range's exploitability. On a wide river spot the results were unstable at 300
iterations and steady from about 2000.

## Not built yet

- The value breakdown and matched pairs (`docs/RESEARCH.md`, section 4).
- Turn and flop boards: nodes are read on the first stored board only, which is correct for river spots.
- The swap test is too slow for wide turn and flop spots as it stands (each trial is a full re-solve).
- The reasons chain does not yet use the swap test's verdicts or takers.
- The chain is recomputed per hand; hands of one bar share most of that work and it should be cached.
