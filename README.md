# poker-armsrace

Explains why a GTO solution plays a hand the way it does in one spot, in terms a player can see at the table.

It is handed a solve (or a spot to solve), a hand, and optionally the action a player chose instead. It works
the answer out for that spot: nothing is pre-computed and no poker rules are written into it. It finds where
the action parts from the solve, changes the spot there, solves again by the same recipe, and reports what the
difference rests on, as words and as data.

```js
import { createExplainer, ready } from 'poker-armsrace';
import { createRun, defineSpot } from 'poker-flopsolve';

await ready();

// Hand over the run you solved and the options you made it with. It is read, never stepped or closed.
const run = createRun(defineSpot(config), options);
run.step(300);
const explainer = createExplainer({ run, options });

// hand, line of play from the solve's root, and (optionally) the action chosen instead
const why = explainer.why('7s6s', ['check'], 'bet 1.82');
why.words;       // the short explanation, top down, one line per entry
why.detail;      // every comparison in full
why.conclusion;  // the same as data
why.labels;      // { 'bet 1.82': 'bet 33% pot', ... }

explainer.sizes(['check']);   // which rows of which range the range's sizes rest on
explainer.facts('7s6s', ['check']); // the hand's play and table facts, read without re-solving
explainer.close();
```

- **Lines.** A line lists the solver's action labels from the root. In a solve of more than one street, write each
  card dealt on the way: `['check', 'check', '2d', 'bet 7.5']`.
- **No action named.** `why(hand, line)` picks the action on which the hand falls furthest short of its row.
- **Compressed ranges.** If the run was solved on `compressRanges(config, { standIns: true })`, pass
  `{ run, options, standIns: compressed.standIns }`. A hand left out is read through its stand-in, and the answer
  says so (`why.readAs`).
- **A spot in place of a run** (`{ board, pot, stack, oop, ip, betting }`) is solved here.

## What `why` does

1. Reads the range's play, the hand's row's play and the hand's play from the solve.
2. Places the action asked about: the range never takes it, the hand's row does not, or other hands of the row do.
3. **The range never does**: every row of each range is made half and twice as long and the spot solved again;
   the answer names the changes that bring the action in.
4. **Other hands of the row do**: the hand is set against the three heaviest such hands of different shapes.
   For each pair, every hand of the other range that treats the two differently (one of them blocks it, or it
   beats one and not the other) is grouped by what it is. Each group is removed and the spot solved again;
   groups are combined until the two hands play alike, then pruned to the smallest set. The answer names those
   groups, how they answer the action, and how the rest of the row stands against them. A control removal and,
   where no small set is found, a test of whether the two hands can simply trade plays, bound what is claimed.

## What to know

- Re-solves use the recipe of the solve handed in, so the answer is about that solve, at its precision.
- Before the river, "beats" means "is ahead now": hands are ranked with the board as it stands.
- `why` costs dozens of re-solves of the whole spot per hand: fractions of a second each on a river, seconds
  each on a turn, far longer on a flop.
- Requires poker-flopsolve 0.5.0 or later.
- Checked in headless Chromium inside a web worker with four threads, on both a full-precision Lite solve and
  the phone settings (16-bit storage, WebAssembly storage, compressed ranges).

`docs/ARCHITECTURE.md` describes the layout and each test. `docs/RESEARCH.md` is the original plan, kept for
its reasoning; where the two differ, the architecture document is current.

```bash
npm run check
```
