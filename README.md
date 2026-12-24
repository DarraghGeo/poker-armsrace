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

const why = explainer.why('7s6s', ['check'], 'bet 1.82'); // hand, line of play, the action chosen instead
why.words;       // the explanation, top down, one line per entry
why.conclusion;  // the same as data
explainer.sizes(['check']); // which rows of which range the range's sizes rest on
explainer.close();
```

A spot can be passed in place of a run (`{ board, pot, stack, oop, ip, betting }`); it is then solved here.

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

## Limits

- Re-solves use the recipe of the solve handed in, so the answer is about that solve, at its precision.
- Which hands beat which is only known on the river. Before it, groups are formed by blocked cards alone.
- Only decisions on the solve's first street are read.
- `why` costs dozens of re-solves per hand.
- Requires poker-flopsolve 0.5.0 or later.

`docs/ARCHITECTURE.md` describes the layout and each test. `docs/RESEARCH.md` is the original plan, kept for
its reasoning; where the two differ, the architecture document is current.

```bash
npm run check
```
