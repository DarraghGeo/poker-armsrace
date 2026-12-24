# poker-armsrace

Explains why a GTO solution plays a hand the way it does, in terms a player can see at the table.

Status: scaffold. It solves a spot, reads a decision into flat per-combo columns, places every hand in its bar, lists its table-visible facts (kind, kicker, draws, blockers, standing band, place in
the bar), compares it with the rest of its bar, and measures how firmly the solve fixes each hand's play. It does not produce explanations yet.

- `docs/RESEARCH.md`: what an accurate explanation requires, and the plan.
- `docs/ARCHITECTURE.md`: how the code is laid out and the rules it follows.

```js
import { createExplainer, ready } from 'poker-armsrace';

await ready();
const explainer = createExplainer({
  board: 'Ks7d2c3h9s', pot: 10, stack: 40,
  oop: 'AA,KK,77,AK,KQ', ip: 'KK,99,AK,KJ,KT',
  betting: { betSizes: [[0.5, 1]], raiseSizes: [{ times: 2.5 }], maxRaises: 2 }
});
explainer.explain('AhKh');            // at the root
explainer.explain('KhJh', ['check']); // after a check
explainer.close();

// Or hand over a poker-flopsolve run you have already solved; it is read, never stepped or closed.
createExplainer({ run, options }).explain('AhKh');
```

```bash
npm run check
```
