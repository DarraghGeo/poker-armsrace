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
why.prose;       // the answer as one short paragraph (why.words: its sentences; why.points: as lines)
why.detail;      // the tests behind it
why.neighbours;  // the short answer as data; why.properties and why.conclusion hold the tests
why.labels;      // { 'bet 1.82': 'B33', ... }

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

`why(hand, line, chosen)` takes `chosen` as the action the player took. `why.prose` is a short paragraph to the
player:

1. **The verdict.** Whether the hand takes that action; where it never does but the solve rates it almost as
   good, that it is close (`why.taken.rated`).
2. **What happens when you take it** (`why.taken`). After a bet: how often they fold, whether what folds was
   ahead of you, and how much of what continues you beat, with their hands named. Facing a bet: what you beat
   of the hands that bet, against what the price asks. After a check: what you beat.
3. **The play, and what happens then** (`why.main`).
   A bet that wins almost never when called is told as a bluff, with the folds it needs at its size and the
   folds it gets. Then what the action taken and the play each win the hand on average (`worth`), so a bluff
   that shows a profit is not left looking right when the check wins more.
4. **The hand beside its row.** Which of its neighbours (hands of the same row) take the action, and which
   difference from them is the reason. Every hand one change of a card away is put into the range at a tiny
   weight where it is missing and the spot is solved again; the difference that moves the hand's play when it
   is made on the hand is the reason, and one that leaves the play alone is said not to be.
   Then what that change does: whether the other hand gets different folds, does differently when called, or
   wins a different share at showdown (only the widest of the three is told).
5. **Blockers, card by card**, where the hand it would need to be has the same showdown value: which of their
   hands each card takes out, with examples, and how those hands answer.
6. Where the range never takes the action at all, it resizes every row of each range and names what brings it in.

Without `chosen` it explains the hand's own play the same way.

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
