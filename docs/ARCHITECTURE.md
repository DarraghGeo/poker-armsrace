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

## The goal, and the top-down order

The engine has one job: explain why a hand takes its action in the spot and solve it is given, so that someone
who played it differently can see where they went wrong. A hand's play is not explained by the hand alone: the
range sets which actions and sizes are in use and how often, each row takes its share, and the hands of a row
are picked by their properties to fill it. So a result reads top down. `result.levels` gives the situation,
the range's play and its shape against the other range, the row's play, and how far the hand plays from its
row. The chain below then explains the hand inside its row.

`explain(hand, line, { chosen })` sets an action someone chose beside the solve as `result.versus`: how much
the hand, its row and the range use that action; where the choice parts from the solve (the range never does
it, the row does not, or other hands of the row do); which rows use it; which hands of the row take it; and the
facts on which those hands differ from this one.

## Tests by re-solving with a changed range

A variant is the session's spot defined again with a changed range and solved from the start by the session's
recipe. It is its own spot: a run made on the session's spot shares that spot's ranges, so changing them there
would change the solve being read (a test guards this).

- **Why the range uses its sizes** (`explainer.sizes(line)`): every row of each range is made half as long, and
  twice as long, and the acting range's play is read again. The result lists the resizes that move the play,
  largest first, with each action's change in share.
- **Why two hands play apart** (`explain(hand, line, { chosen, test: true })`): on the river two hands can
  differ only in which of the other range's hands each beats (strength) and which each makes less likely (cards).
  The hand is compared with the heaviest hand of its row that takes the chosen action. The other range's hands
  that tell the two apart by strength only, by cards only, and by both, are removed in turn, plus a control
  removal of the same size that tells them apart in no way. A separating fact is confirmed when removing its
  way alone brings the two plays together and the control does not. The verdict is per way, not per fact: every
  fact that works through a confirmed way is marked confirmed. River only.

## The reasons chain and what its rule claims

From the hand's bar, the chain picks the fact that best sorts the bar's hands by how they play (every action's
share), then the best within the hands sharing that value, and so on. It ends on a group of hands. The rule's
claim is that group's play, as shares ("these hands check 60%, bet small 30%"), not a single action: where play
is spread over several actions, "the most played action" flips between hands that play almost alike.

Each result carries two distances (0 to 1, half the summed difference in action shares):

- `rule.away`: how far the hand's own play is from its rule group's play.
- `rule.twinsAway`: how far it is from the hands that match it on every fact. No rule made of these facts can
  come closer, so this is what the facts leave unexplained for this hand in this solve.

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

## The same solve as the one being explained

The tool explains the solution it is handed, at that solution's precision, not a finer one. A session keeps a
recipe: the `createRun` options the run was made with and how many iterations it ran. The caller passes them as
`createExplainer({ run, options })`; for a spot solved here they are the solve's own. The lab is created with
those options and solved for that many iterations, and so is every locked re-solve.

Each trial makes two re-solves: a control, with the held hands locked to the play they already have, and the
lock itself. The cost is the range's loss between the two, so both carry the same solve error. The noise is
twice what the control moved from the unlocked solve, which measures how far this recipe moves when nothing is
changed. A fast, coarse recipe therefore gives wide noise and more "unclear" verdicts, not false ones.

## Not built yet

- The value breakdown and matched pairs (`docs/RESEARCH.md`, section 4).
- Turn and flop boards: nodes are read on the first stored board only, which is correct for river spots.
- The swap test makes four re-solves of the caller's recipe per hand. Under the copilot's Lite recipe that is
  about 0.3 s on a wide river and 15 to 25 s on a wide turn. A locked run could be picked up in far fewer
  iterations than a new solve (the solver's docs measure about half), which is not used yet.
- The reasons chain does not yet use the swap test's verdicts or takers.
- The chain is recomputed per hand; hands of one bar share most of that work and it should be cached.

## The conclusion loop

`explainer.conclude(hand, line, chosen)` returns `{ data, words }` for a hand and an action it does not take
(left out, the action its row uses most that it does not). Nothing about which rows or facts matter is written
into the engine: it finds where the action parts from the solve, changes the spot there, and solves again.

1. Place the action: the hand plays it, the range never does, the hand's row does not, or other hands of the
   row do.
2. Range never does: every row of each range is resized and the spot solved again; the result names the
   resizes that bring the action in.
3. Other hands of the row do: the hand is set against the heaviest few of them, and for each pair the two
   ways of differing are taken out in turn (see above). A way is concluded only when it is confirmed against
   every compared hand; otherwise the words say that no single way accounted for the gap.

The lean readings taken from the guide (top, pairs, air) were removed; the range level now reports each row's
share difference only.

### Group by group

For each compared pair, every hand of the other range that treats the two differently is grouped by how (which
of the two blocks it; which of the two it beats) and by what it is (kind, or high card for no pair, and missed
draw), with the group's answer to the action read from the solve. Each group is removed and the spot solved
again. Where no single group brings the two hands together, groups are added, most telling first, until they
do, and the set is then pruned of every group it closes the gap without. The words name the deciding set.

### The single answer, and what bounds it

`explainer.why(hand, line, chosen)` is what a product calls. It returns the range's, the row's and the hand's
play, then the conclusion, as `words` (top down) and as data.

- Compared hands are the heaviest takers of the action, one per shape (ranks and suitedness) first. Where the
  hand's own row never takes the action, they come from the nearest rows that do.
- Each tested group carries its answer to the action asked about and to the hand's own main action, the share
  of it that beats each of the two hands, and the row side: how the row's takers and leavers of the action
  stand against the group (how much of it they block and lose to).
- Hands are ranked with the board as it stands, so before the river "beats" reads "is ahead now".
- A control removes as much of the hands that treat the two alike. Where it also closes the gap, or the
  deciding set is longer than three groups, or none is found, the comparison is not called clean and the
  exchange test runs: both hands are locked to each other's play in the lab (with a control lock) to see
  whether the range loses anything. The words then say the two can trade plays, cannot, or that it is unclear.
- `chain`, `versus` and `swap` remain under `explain()` as readings of the solve as given; `why` does not use
  the chain or versus.

Checked in a browser: the bundled package solved a river spot and returned `why` and `sizes` in headless
Chromium without errors.

### Later streets, stand-ins, and the exchange test

- **Later streets.** `placeOf(solution, line)` walks a line that may hold dealt cards and returns the node and
  the cards dealt. `onBoard(session, dealt)` gives the session as read on that board: the stored board's index
  and round, the real-to-stored combo map (where the solver stores mirrored hands once), its own scenes, and
  its own lab, whose locks name the board. Variants still change the ranges at the root and solve the whole spot.
- **Stand-ins.** A run solved on compressed ranges is adopted with its stand-ins; a hand left out is read as the
  nearest stand-in that reaches the node.
- **The exchange test** has two checks and always reaches a verdict. In the solve as given, what each hand loses
  by taking the other's play is read from its action values; a loss above the solve's slack (the node's noise
  floor) means the two cannot trade. Otherwise both are locked to each other's play in the lab, beside a
  control lock, to see whether the range loses once the spot is solved around the trade.
- **The contrast action**, where the caller names none, is the action on which the hand's share falls furthest
  short of its row's (by at least 0.2).
- **Removed:** the reasons chain and the plain chosen-action comparison. `facts()` keeps the readings that need
  no test (play, table facts, levels, comparisons within the row); `swap()` keeps the twins test.
- **Words.** `words` is the short answer told from the first clean comparison; `detail` holds every comparison.
  Solver labels are spoken as pot shares in both, and `labels` maps one to the other.

### Properties of the hand, tested

`why` now leads with the hand's own properties (`why.properties`, and the first lines of `why.words`).

- **Probes** (`verify/probes.js`). Every hand one change of a card away from the hand: the same ranks in other
  suits, and each card at every other rank. Those the acting range does not hold are added at 1% of the
  heaviest hand's weight and the spot is solved again by the same recipe, so each is read as the solve plays it.
- **Measures** (`verify/meters.js`), each a property of the hand: its equity; the share of their range it beats;
  how they answer the action when this hand takes it; what its cards block (the share of the hands giving each
  answer that they rule out); and how often it is ahead of the hands that call.
- **Verdicts** (`verify/properties.js`). For every fact in the registry: of the variations that change it, the
  tightest one that changes the play (distance 0.25 or more) decides. If it changes that fact alone, the fact
  is a reason on its own; if other facts change with it, it is tied to them and told as one bundle; if no
  variation that changes it changes the play, it is not a reason. Smaller changes that left the play alone are
  kept as `spared`.
- **Words** (`explain/properties.js`): the hand's measures, each reason with how the hand would play with it
  changed and which measures moved, each tied bundle once, the properties that are not reasons, and the
  one-card changes after which the hand would mostly take the action asked about.

The comparison with the hands that take the action (groups of their hands) is kept in `why.detail` and
`why.conclusion`.

### The short answer: the hand beside its neighbours

`why.words` is now the hand's play, its row's play, and one line per action the hand plays more or less than
its row (a gap of 0.2 or more, at most three). A neighbour is a hand of the same row. For an action it plays
less, it is set beside the neighbours that mostly take it; for one it plays more, beside those that leave it.
The why is the properties on which it differs from most of them (70% by weight), kept only where the probe
test found that property to change the hand's play. No measures are quoted. The property tests and the
comparison by groups of the other range's hands are in `why.detail` and in the data.

### The answer as prose

`why.prose` (and `why.words`, its sentences) is a short paragraph to the player, written by `explain/prose.js`.
Each sentence is filled from one finding and dropped when there is none: the hand's play beside its row's use of
the action; the neighbours that take it and the tested properties on which they differ; the groups of the other
range's hands the difference runs through, with how they answer; and the one-card change after which the hand
would take the action too. `why.points` keeps the line-by-line form.

The paragraph is worded the way hand-review coaches speak (second person; "showdown value", "blocks",
"unblocks", "top/bottom of your hands"; their hands named as shapes such as K4s). The equity bands are spoken
as showdown value on the river. Only the wording is fixed: which sentences appear and every hand, share and
property in them come from the spot's own findings.

### How the paragraph finds the reason

1. **The gap.** The action the answer is about (the one asked, else the widest gap between the hand and its
   row), and the neighbours on the other side of it (`neighbours.focus`, `neighbours.gaps`).
2. **The test** (`explain/tested.js`). If one change of a card turns the hand into one of those neighbours and
   moves its play to their side, that variation shows the reason, and the differences it carries are named.
   Otherwise each property on which most neighbours differ is looked up among the one-card variations: the one
   whose change moves the play furthest is the reason. A difference whose change leaves the play alone is said
   not to be it.
3. **Blockers, card by card** (`verify/cardblocks.js`). For every card of the hand and its variations: their
   hands that hold it, grouped by what they are, with how each group answers. Where a variation has the hand's
   showdown value and the share of one of their answers that it blocks moves, the paragraph says so and names,
   for the card given up and the card gained, the hands each takes out of that answer.
4. **Their hands.** From the group test: the groups of their hands that beat one of the two compared hands and
   not the other, with how they answer.

Bets are written by their size in percent of the pot (B33, B75, B150) wherever the answer is in words, and
`why.labels` maps each solver label to that form.

### The paragraph starts from the action taken

`why(hand, line, chosen)` reads `chosen` as the action the player took. `verify/outcome.js` reads, for that
action and for the action the hand plays most (`why.taken`, `why.main`):

- how the solve rates it for the hand: played, a close call, or a clear loss (the action's value against the
  hand's best, measured against the node's noise floor; the cost itself is never quoted);
- after a bet or raise: how often they fold, how much of what folds was ahead of the hand, and how much of what
  continues the hand beats, each with the heaviest groups of their hands on either side;
- facing a bet: the share of their betting range the hand beats, and the share of the time a call has to win at
  the price;
- after a check: the share of their range the hand beats.

Before the river each of these is told by the hand's equity against those hands with the cards still to come
(one matchup from poker-rangeman per side), and the hand's draw is named beside it; on the river equity is the
share the hand beats.

The paragraph is then: the verdict on the action taken; what happens when you take it; the play and what
happens then; and the hand beside its row (who of its neighbours takes the action, and which difference from
them, tested by one card, is the reason). The group test by re-solve stays in `why.detail` and `why.conclusion`.

### What a change of hand does

After the one-card test, `effectSentence` (explain/tested.js) sets the hand's measures beside the other hand's
(the variation the test used, or, where one card cannot make the difference, the heaviest neighbour on the
other side: `gap.example`). Three things are compared: the folds a bet gets, how the hand does when called, and
what it wins at showdown (equity before the river). What stays the same is said, and the widest change is told;
where nothing moves and the blocked shares do, the blockers follow card by card. This is what answers "why do
those hands do it": a fact such as a missed draw names the hands, the measures say what the difference is worth.
The verdict no longer says "a real mistake": that the hand never takes the action already says it.

### What each play wins

A bluff that gets folds reads as a good play unless it is set against what the hand wins without it. So
`verify/worth.js` reads from the solve's values what each action wins the hand on average over giving up now,
as a share of the pot as it stands (giving up is the fold where there is a bet to face; elsewhere it is losing
half the pot, both players having put in the same). A check that ends the hand is then worth the share of
showdowns it wins. The paragraph uses it three ways:

- a bet that wins almost never when it is not folded to is told as a bluff: what calls it, the share of folds
  it needs at its size (`outcome.needs`), and the share it gets;
- after the action taken and the play, one sentence sets what the two win side by side ("B150 wins about 21% of
  the pot on average, but checking wins about 25%");
- after the neighbour comparison, the same two figures for the other hand show which way it goes ("So with
  Q♣6♣, B150 wins about 21% of the pot and checking wins about 18%").

The figures explain the choice through what makes them up (folds, what calls, showdown share); they are never
given alone as the reason.
