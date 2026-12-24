> This is the original plan, kept for its reasoning. The engine has since changed: `docs/ARCHITECTURE.md` and the README describe what is built.

# Explaining why a solver plays a hand the way it does: research and plan

Status: research only. Nothing is built yet. This document sets out what "why" can rigorously mean for one hand
in one solved spot, which analyses answer it, what the available libraries and stored solves allow, and a build
plan.

## Revision: the explanation must be in terms a player can see at the table

Added after the first draft, on the owner's direction. It takes precedence over anything below that conflicts.

**The goal is teaching hand selection.** An explanation is a chain of reasons a player could work out at the
table: "this hand is Air, it is in the weakest part of Air, it has a backdoor flush draw, it wins almost no
showdowns against their range, so it is picked to bet". "It has more EV" is not an explanation, and neither is
anything that can only be known by reading the solution.

So the tool has two vocabularies, kept strictly apart.

| | Explanation vocabulary (what the user reads) | Verification vocabulary (internal only) |
|---|---|---|
| Contents | Table-visible properties and rough judgements | Everything in section 4: value gaps, breakdowns, footprints, locks, re-solves |
| Role | Says why | Decides which table-visible reasons are true for this hand, in what order, and how firmly |
| Appears in output | Yes | Only in a separate audit record, never in the explanation |

### The explanation vocabulary

| Group | Terms |
|---|---|
| The spot | Street, seat (OOP or IP), first to act / checked to / facing a bet or raise, the size faced, pot odds, stack-to-pot ratio, what happened on earlier streets |
| The board | High card, paired, suits, connectedness, what the newest card changed |
| The two ranges, as the butterfly chart | Each player's six bars (Two pair+, Overpair, Top pair, Mid pair, Low pair, Air) and their sizes; which side has more of the top bars; how much of your range sits above your bar |
| The hand's bar | Which of the six |
| Place in the bar | Strongest, middle or weakest part |
| Label | Kind of strong hand, which overpair, kicker, which pair, high card, overcards |
| Draws | Flush draw, straight draw, gutshot, backdoors, number of outs, **draw equity by the 2-and-4 rule**, whether the outs are to the best hand |
| Cards held | A card of the flush suit, a card that pairs the top card, cards their strong hands need, cards their weak hands need |
| Rough standing | Against their whole range: way ahead, ahead, about even, behind, way behind. Derived the way a player would: which of their bars the hand beats and how big those bars are |
| Showdown value | Whether it wins if the hand is checked down |
| Missed draws | Whether the hand holds a draw that missed, and whether it blocks their missed draws. Read from the cards as they lie now; no previous-street facts are used, because the board, ranges, pot and stacks already carry everything the solution depends on (decided by the owner) |

Numbers appear only where a player can compute them: outs, 2-and-4 equity, pot odds, bar sizes. Everything else
is a band or a direction.

### How the two fit together

For the hand in question, the tool builds the candidate reasons from the explanation vocabulary, then uses the
solver to test each one. A reason is kept only if it passes:

1. **It sorts the bar in this spot.** Hands that share the property act alike, and hands that lack it act
   differently (section 4.5, fitted on value gaps so that arbitrary mixes do not create false patterns).
2. **It matters for this hand.** A matched pair shows it: the same hand without the backdoor draw, with the next
   kicker down, without the card of the suit. If the action or its margin does not move, the property is true of
   the hand but is not a reason.
3. **Its mechanism is the one stated.** "Bets because it wins no showdown" is accepted only if the internal
   breakdown shows the gain over checking comes from folds, not from calls by worse.

The chain is ordered as a player would reason: bar first, then place in the bar, then the label that leads for
that bar in that kind of decision, then tie-breakers. The prior research supplies the expected order per bar and
decision; the per-spot tests confirm or override it.

### Three levels, all in bar terms

1. **The range.** How much of each bar acts, read from the two charts (who has more of the top bars, how wide the
   bar is, what is above it). This sets how many hands the bar needs to supply.
2. **Inside the bar.** Which property sorts it here and where the cut falls: "Top pair bets its top kickers and
   checks the rest", "Air bets its draws and its weakest hands with a backdoor".
3. **The hand.** Which side of the cut it is on, and why. If it sits on the cut, the explanation says so.

### What changes for mixed and interchangeable hands

The finding from section 4.3 is still needed, but it is said in table terms: "the bar needs about a third of
these hands to bet; any hand with these properties does the job equally well; the solver's choice among them is
not a pattern to learn". The group is described by the properties its members share, never by the method that
found it.

### Rules of thumb must be checked, and their misses reported

Each table-level estimate is compared with the true figure inside the tool:

- 2-and-4 draw equity against real draw equity (it overstates when outs are not clean);
- the rough standing band against real equity against their range;
- "has showdown value" against how often the hand actually wins when checked down.

Where the estimate is close, it is used. Where it is wrong in a way that changes the answer, the explanation
names the correction in table terms ("two of the flush outs pair the board, so count seven, not nine").

### The explanation as a prediction

Because every reason is a table-visible property, the chain is also a rule: bar + place + label + tie-breakers →
action. That makes accuracy measurable:

- **In the spot:** apply the rule to every hand in the bar and count how often it gives the solver's action, and
  what a player would lose by following it. A chain that does not reproduce the bar is not shown as an
  explanation.
- **Across spots (later):** the same rule applied to other boards of the same kind. This is where the tool
  becomes predictive, which is a later goal.

### The opponent's reaction (decided)

The opponent's reaction ("what folds to this bet") is strictly solver knowledge. A player estimates it. Decided
by the owner: the explanation may describe their reaction by bar and in plain rules ("against a big bet they
continue with Top pair or better and their draws"), and only where the solve confirms the rule. It never names
their exact continuing range.

This means the tool also has to produce, for each node, a bar-level summary of how the other player responds to
each action, and check that the summary reproduces their actual play well enough to be quoted.

---

## 0. How to read the evidence in this document

| Tag | Meaning |
|---|---|
| **[ran]** | Run in this session against the cloned libraries (Node 22, 4 cores). |
| **[code]** | Read from source in the cloned repositories. |
| **[prior]** | From the attached hand-selection research package. |
| **[search]** | From web search summaries. No primary source could be opened: `arxiv.org` and `blog.gtowizard.com` are outside this session's network allowlist. Treat these as leads, not as verified citations. |
| **[theory]** | Standard game theory, stated from knowledge, not checked against a source in this session. |

Nothing here has been validated on a real explanation yet. Section 9 says how it will be.

---

## 1. What "why" means

### 1.1 The starting fact

In an equilibrium of a two-player zero-sum game, each hand plays a best response to the other player's
strategy [theory]. For one hand at one decision this gives:

- every action the hand plays has the same value;
- every action it does not play has an equal or lower value.

So the immediate answer to "why does this hand bet" is always "betting is worth at least as much as anything
else". That is true and nearly useless. A useful explanation has to answer four deeper questions, and they are
different kinds of question:

| Question | Kind of answer | How it is obtained |
|---|---|---|
| **Q1. Where does each action's value come from, and where do the actions differ?** | An accounting identity | Exact breakdown of the hand's value over the tree. No re-solve. |
| **Q2. Is this hand's play forced, or is the hand indifferent?** | A classification with a noise floor | Value gaps between actions, compared with the solve's measured error. |
| **Q3. If indifferent: why this frequency, and could another hand do the job?** | A range-level constraint | Which of the opponent's hands the action keeps indifferent; substitution tests. |
| **Q4. What about the spot makes it so?** | A tested hypothesis | Change one thing (range, sizes, stack, a card), re-solve, compare. |

A fifth layer, **Q5**, places the hand among its neighbours: which property separates hands like it from hands
that act differently in this same spot.

### 1.2 The central point about mixed hands

A mixed hand does not care which action it takes. Its frequency is therefore **not** set by its own incentive.
It is set by the other player's best-response condition: the acting range, taken together, must leave certain
opposing hands indifferent between their options [theory; GTO Wizard's "Three Laws of Indifference" and "Do
Solvers Have Targets?" say the same, search].

That constraint usually fixes only a total (for example, how much bluffing weight is in a betting range, measured
by its effect on the opponent's marginal hands). It does not fix which hands supply it. So for a mixed hand there
are two possibilities, and the tool must tell them apart:

- **Interchangeable.** Other hands could take over its share with no loss. Its exact frequency is the solver's
  pick. The honest explanation names the job, the group of hands that can do it, and what they share.
- **Irreplaceable.** No other hand has the same effect on the opponent's marginal hands, so the frequency is
  pinned on this hand specifically.

This is the user's approach 3, and it has a precise form (section 4).

### 1.3 Where the attached research stops

The attached package [prior] is observational and pooled: 1,000 flops, hands grouped by property, with the share
of the spread in action frequency each property accounts for. It establishes which properties go with which
actions and how steadily. Two of its results carry straight over:

- measuring a grouping by **value lost** when the group shares one strategy (`HAND-SELECTION-MODEL.md`) is better
  than measuring by frequency;
- facing a bet, strength inside the row decides and the board only moves the cut; betting first, labels decide
  and the direction depends on role.

What it cannot do is say why one hand in one spot acts as it does. Its own text flags this: "This one is
measured; the reason is not obvious" (facing a raise, hands that block the opponent's weak hands continue more).
The tool described here exists to answer that kind of sentence.

### 1.4 What already exists in the site repository

`darragh-fyi/site` already contains an early version of several ideas below, under `src/backseat/` [code]:

- `patterns/explain.js`: classifies hands as required, free or never by value edge, with a fixed tolerance of
  0.5% of the pot, and accepts a frequency pattern as genuine only if the property also moves the edge.
- `patterns/perturb.js`: a substitution test (remove hands with a property, re-solve warm, see who takes over) and
  a stability test (nudge every weight by up to 3%, re-solve). Its header notes "There is no node lock, so the
  lever is the range".
- `patterns/mine.js` and `patterns/catalog.js`: a weighted regression tree over a property catalogue.
- `coach/`: prose built from facts and reasons.

The plan extends this, it does not replace it. The main additions are the exact value breakdown (Q1), a measured
noise floor in place of a fixed 0.5%, the opponent-side view of indifference (Q3), node locking, and a hypothesis
library (Q4).

---

## 2. What the libraries allow

Full audit results are summarised here. Items marked [ran] were executed.

### 2.1 Packages

| Package | Version | Notes |
|---|---|---|
| `poker-flopsolve` | `latest` 0.4.1, `beta` 0.5.0-beta.6 | **The beta is required.** 0.4.1 has no Lite solving, subgame re-solve, per-hand values, `setRange` or `edit` [ran]. ESM, browser build 345 KB with WebAssembly embedded. |
| `poker-extval` | 6.1.0 | Hand properties, draws, outs. |
| `poker-rangeman` | 4.1.0 | Ranges, equity, hand classes, board texture, blocked share. |
| `poker-bitvaljs` | 1.13.0 | Evaluator and equity. **`poker-bitval` does not exist on npm**; the package is `poker-bitvaljs` [ran]. |

Combo numbering differs between `poker-flopsolve` and `poker-rangeman` (1,318 of 1,326 ids differ [ran]); the
copilot engine already carries a translation table [code].

### 2.2 Capabilities that matter for explaining

| Need | Available | How | Caveat |
|---|---|---|---|
| Per-hand strategy and range weight at any node | Yes | `solution.strategyAt`, `reachAt` | Average strategy. |
| Per-hand value of each action at any node | Yes [ran] | `solver.valuesAt` on each child node | Needs normalising by unblocked opposing weight; verified at the root only. |
| Value of a hand against each opposing hand separately | Yes [code] | `solver.pairValuesAt` | Gives an exact breakdown by opposing hand, which is what blocker analysis needs. Not exercised yet. |
| Best response and exploitability | Partly [ran] | `exploitability()`, `traverseRoot(1, …)` | Node-level best response exists but is not exported. |
| Value of an arbitrary strategy | Yes [ran] | `createRun(spot, {analysisOnly: true})`, fill the strategy array | Round trip matched to 0.025%. JavaScript engine only. |
| Warm re-solve after a range change | Yes [ran] | `run.setRange` | Turn: one combo removed, back to 0.3% in 0.76 s. |
| Warm re-solve after a betting change | Yes [ran] | `run.edit`, `run.preview` | Turn: bet size changed, 1.2 s. |
| Warm start from another solve | Yes [code] | `warmStart` options | Matches nodes by action path. |
| Node locking | **No interface.** A workaround ran [ran] | Overwrite the node's regret and strategy blocks after every step | Relies on internal layout. Tested only for one whole node, one player, 32-bit storage, one thread. Per-hand locking is expected to work the same way but was not run. |
| Saving and loading a solve | **No format** | Persist the spot config and the strategy array | Layout depends on the spot definition and precision. |
| Rake | No | — | Without rake the game is zero-sum, which the theory in section 4 relies on. |
| Preflop | No | — | Out of scope. |
| Determinism | Yes [ran] | No random numbers; same thread count gives identical output | One thread against several, and WebAssembly against JavaScript, differ at near-indifferent hands by about 0.01 in frequency after 300 iterations. This is free evidence of which hands are arbitrary. |

### 2.3 Timings [ran]

| Spot | Time |
|---|---|
| River, 94 by 150 combos, two sizes plus all-in, two raises, 300 iterations | 47 ms |
| Turn, 98 by 154, two sizes, two raises, to 0.3% of pot | 1.0 s on one thread, 0.59 s on four |
| Flop, one size, one raise, to 0.5% | 21.8 s on one thread, 5.7 s on four; 169 MB |
| Lite flop, two sizes, two raises, four threads | 11.5 s |

The consequence for design: on the river an analysis of hundreds of re-solves is cheap; on the turn dozens are
practical; on the flop every re-solve is expensive and must be chosen carefully or run in Lite.

### 2.4 Lite solving, and what it means for accuracy

Lite is **not** depth-limited [code]. It solves the whole tree to showdown, but with later streets cut to one bet
size, no raise and no shove, with river storage shared between lines and runouts bucketed. The copilot then
chains streets: each street gets a fresh Lite run with that street's full menu, started from the ranges the
previous street produced [code]. The copilot stops when the six-row chart stops moving, not at an exploitability
target [code].

Stated accuracy of Lite in the library's own documentation [code, not re-measured]: root play within 0.02 to
0.12% of pot; per-hand root values 2.9 to 3.9% of pot away from the full game.

This matters a great deal. Explanations rest on differences in value between actions. If per-hand values can be
several percent of the pot off the full game, then:

- an explanation of a flop decision from a Lite solve is an explanation of **the Lite model's** decision, and any
  reason that depends on later-street play (implied odds, how a draw gets paid) depends on a simplified later
  street;
- turn and river explanations are much safer, because those streets can be solved exactly in the browser.

The tool must carry this through to its output (section 8), not hide it.

---

## 3. What the stored solves contain

`poker-solves` has two branches [ran].

| Store | Solver | What is stored | Enough to explain a hand? |
|---|---|---|---|
| `main`, `solves/` (2,646 flops, 49 spots) | Exact solver (postflop-solver through `pfrs`), 0.5% target | **The flop root only**: the first player's per-hand strategy and per-action value, both players' equity, value and reach. Ranges, pot, stack, bet tree, exploitability. No hand labels. | Only Q2 and Q5 for the first player's first decision. The opponent's strategy is missing, so Q1, Q3 and Q4 need a re-solve. |
| `lab-solves`, `lab/data/` (2,317 files, 1.68 GB) | `poker-flopsolve` Lite, chained by street | Per decision node on flop, sampled turns and sampled rivers: the acting player's per-hand weight, strategy, equity and two blocker shares. | Q5, partly Q2. No values in 90% of files; opponent's per-hand data at the node is absent. |
| `lab-solves`, `lab/data-ev/` (204 files) | Same | Adds per-hand value of each action. | Q2 and Q5. |

Two conclusions:

1. **No stored format today holds what a full explanation needs**, which is both players' strategies over the
   whole tree. The tool should therefore accept a spot config and re-solve, using any stored strategy only as a
   warm start or as a cross-check.
2. **The `main` solves and `poker-flopsolve` are different solvers with different later-street trees.** A
   re-solve in the browser will not reproduce a `main` solve exactly. Where the two disagree about the hand in
   question, the tool has to say so.

A portable solve format (config, strategy array, tree layout version) would be worth defining as part of the
build so future solves can be loaded without re-solving.

---

## 4. The analyses, by question

Notation: hero is the player holding the hand; the node is the decision being explained; values are in % of the
pot at that node.

### 4.1 Q1: where each action's value comes from (exact)

For the hand `h` and each action `a`, the value is a sum over every way the hand can end, weighted by
probability. Grouping the endings gives a breakdown that always adds back to the total:

| Term | Content |
|---|---|
| They fold now | Pot won at once. |
| They fold later | Pot won on a later street after more betting. |
| Showdown won / lost | Split further by how much went in. |
| Hero folds later | What was put in and given up. |

Each term can be cut further:

- **by the opponent's hand group** (which hands fold, which call, which raise), using the per-opposing-hand
  values;
- **by next card**, grouped as: improves hero, improves them, pairs the board, completes a draw, blank.

The explanation for "why bet and not check" is then the difference of the two breakdowns, term by term. Roles
fall out of the numbers instead of being asserted:

| Role | Signature in the breakdown |
|---|---|
| Value | Most of the gain over checking comes from showdowns won after a call. |
| Bluff | Most of it comes from folds by hands that were ahead. |
| Denial | A material part comes from folds by hands that were behind but had real value if checked to. |
| Draw | Value is concentrated in the improving cards. |
| Thin value or merge | Small gains from both calls by worse and folds by better. |

**Blockers, measured exactly.** The opponent's response to a bet, as seen by hand `h`, is their response weighted
over only the hands they can still hold. Two exact quantities follow:

- the shift in their fold, call and raise shares caused by `h`'s two cards, with each card's contribution
  separated;
- the **ghost hand**: recompute `h`'s value as if it had the same showdown strength but removed nothing from their
  range. The difference from the true value is what the blockers are worth, in % of the pot, per action.

Before the river, blockers also change which later cards and holdings are possible, so the ghost-hand figure there
covers more than the immediate response; this needs care in wording.

**Derived quantities** that are worth reporting because players already think in them: equity against the hands
that continue (per size), and realised value as a share of raw equity. The second is a ratio that becomes
unstable for weak hands and should be shown only with that warning.

### 4.2 Q2: forced or indifferent

For each action, the gap is the best action's value minus that action's value. The gap is compared with a noise
floor.

**The noise floor has to be measured per solve, not assumed.** Candidates, all computable:

- the hand's own regret in the solve (best action's value minus the value of what it actually plays);
- the spread of that regret over hands in the node;
- the solve's exploitability, scaled to the node by how often it is reached;
- the spread between two re-solves that differ only in thread count or a tiny weight nudge.

The site's current fixed tolerance is 0.5% of the pot [code]. A measured floor will be tighter on rivers and
looser on Lite flops.

Resulting classes for each action of the hand:

| Class | Condition | What may be said |
|---|---|---|
| Forced | Every alternative's gap is well above the floor | "This hand loses X by doing anything else", with Q1 giving the reason. |
| Indifferent | Two or more actions within the floor | The hand does not care. Go to Q3. |
| Noise | Played rarely, with a gap above the floor | Probably unconverged. Say so; do not explain it. |
| Unresolved | Gap near the floor | Tighten the solve first, or report as uncertain. |

### 4.3 Q3: why this frequency, and is the hand replaceable

**Step 1: find the hands the action is aimed at.** These are the opponent's hands that are themselves
indifferent at the next node (for example between calling and folding). Report how `h` relates to them: does it
beat them, lose to them, and how many of them does it remove.

**Step 2: the footprint.** Moving a little of `h`'s weight from one action to another changes the value of each of
the opponent's options for each of their marginal hands. That vector of changes is the hand's footprint. Because
values are linear in the hero's reach, it is computable from the per-opposing-hand values.

- Two hero hands with the same footprint (within the floor) are **interchangeable**: weight can be moved between
  them and no opposing hand's incentives change.
- The equilibrium fixes only the weighted sum of footprints. Counting the mixing hands against the independent
  constraints gives the number of free choices the solver had.
- **What interchangeable hands share is then a result, not a guess**: it is whatever makes their footprints equal,
  typically the same showdown result against the marginal hands and the same number of them blocked. The tool
  reads the shared properties off the group.

This formulation follows from the linear-program view of zero-sum games [theory]. The search found no published
work that applies it to name substitutable poker hands [search], so it should be treated as a new method that
needs validating (section 9), not as an established one.

**Step 3: three numbers from locking the hand to its other action.**

| Intervention | What it measures |
|---|---|
| Opponent fixed | The hand's own loss. Zero for an indifferent hand. |
| Opponent best-responds, hero otherwise unchanged | What the range loses when the opponent exploits the change. This is the job the hand was doing. |
| Full re-solve with the lock | What is lost after everyone readjusts. Near zero means others took over, and the re-solve shows which. Above the floor means the hand was irreplaceable. |

One combo is usually too small to register, so the lock is applied to the hand's whole interchangeable group as
well as to the hand alone.

**Step 4: independent checks.**

- Stability: re-solve from a nudged start or a different thread count. Hands whose frequency moves while the
  group total and all values hold still are arbitrary. This is cheap and already partly built in the site.
- Substitution by removal (already in the site): take the group out of the range and see who takes over.

Agreement between the footprint grouping, the lock results and the stability test is the standard for calling a
hand interchangeable.

### 4.4 Q4: hypothesis tests by re-solving

Each hypothesis is a named intervention with a prediction and a measurement. The tool runs those that the Q1 to
Q3 results make plausible, within a time budget, most informative first.

| Hypothesis | Intervention | Read-out |
|---|---|---|
| The size is a real preference | Remove the size, or add one between two offered | Range value change; where the hand's weight goes. Below the floor means the size choice is close to arbitrary. |
| The menu is forcing a stand-in | Add finer sizes around the chosen one | Whether the hand moves to a size that was not offered. |
| Fear of a raise shapes the action | Remove the opponent's raise | Change in the hand's action and value. |
| The action is about later streets | Re-solve with later streets checked down | How much of the preference survives when only equity remains. |
| Their strong hands deter betting | Remove or thin their strongest hands | Change in the hand's and the range's betting. |
| The hand protects the checking range | Lock it and its group to bet, opponent best-responds | What the opponent gains against the checks. |
| A specific card is doing the work | Swap one of the hand's suits or ranks for a neighbour with the same strength | Change in value, attributed to the card. |
| Stack depth drives it | Change the stack-to-pot ratio | Direction of the change. |
| Position drives it | Not a clean intervention | Report only as context. |

Warm starts make these affordable, but a warm re-solve can stay near the old solution and understate change.
Important results should be confirmed from a cold or nudged start.

### 4.5 Q5: the hand among its neighbours

- **Property grouping on value gaps, not frequencies.** For every hand in the range at the node, compute
  properties and fit a shallow tree to the value gap between the action and its alternative. The gap is
  continuous and converges well; frequency is arbitrary for exactly the hands that are hardest to explain. The
  site's miner currently fits frequency and checks against the edge afterwards [code]; fitting the gap directly is
  the cleaner version.
- **Merge cost** as the test of a group: what the hands lose if the group shares one strategy [prior].
- **Matched pairs.** Find hands that differ from `h` in one property (same ranks, other suits; same pair, next
  kicker) and act differently. Apply Q1 to both and attribute the difference. This removes most of the confounding
  between kicker, strength and blockers.
- **Position against the cut.** Order the row by the property that leads, show where the action changes, and how
  far `h` is from it.
- **Property catalogue.** Start from the site's catalogue and the attached `hand-properties.md` so that labels
  match the copilot (six rows, strength thirds, kicker, pair type, draws, backdoors, card of the suit, blocker
  shares, previous-street properties). Add the properties that Q1 makes available: equity against the continuing
  range, outs by quality, vulnerability to the next card.

Feature importances on collinear poker properties are not causal and must not be worded as if they were.

---

## 5. Statements the tool must not make

These are common in coaching and are either false at equilibrium or unsupported without a specific measurement.

| Statement | Why it fails | What is required instead |
|---|---|---|
| "It mixes to stay balanced" as the hand's motive | The hand is indifferent | Name the opposing hands kept indifferent, or say the share is arbitrary. |
| "It bets because betting has higher value", for a mixed hand | The values are equal; any shown gap is noise | Q2 classification. |
| "37% is the right frequency for this hand" | Usually only the group total is fixed | Q3. |
| "It bets for protection" | Often folds are from hands with no real value | The denial term in Q1 must exceed the value lost. |
| "It has good blockers" | The effect is often below the floor | The ghost-hand figure. |
| "Minimum defence says…" before the river | The toy model assumes bluffs with no equity and no raises | Report the toy figure only as a comparison, with the deviation. |
| "Range advantage, so this hand bets" | That is a property of ranges across boards | Context only. |
| "It prefers a third pot" | It may prefer a size not offered | The finer-menu test. |
| Any reason about later streets from a Lite flop solve, stated flatly | Later streets are simplified | Flag, or confirm with a fuller solve. |

---

## 6. Proposed pipeline

```
input: spot config (+ optional stored strategy) + hand + node
  1. Normalise      one tree and combo numbering for every source
  2. Solve/verify   solve or warm-start; measure exploitability and the noise floor; tighten if needed
  3. Properties     every hand in both ranges at the node
  4. Breakdown      Q1 for the hand, each action, and its matched pairs
  5. Classify       Q2
  6. Indifference   Q3: marginal opposing hands, footprints, groups, locks, stability
  7. Hypotheses     Q4: chosen from 4 to 6, run within a budget
  8. Neighbours     Q5
  9. Synthesis      ranked reasons, each tied to a number, a method and a confidence
output: structured result (JSON) + plain text built from it
```

Design points:

- **Runs in a Web Worker**, in chunks, reporting progress. Results arrive in order of cost: breakdown and
  classification in under a second, hypothesis tests afterwards.
- **A budget** (time or number of re-solves) decides how far steps 6 and 7 go. "Massive analysis" is the setting
  with no budget.
- **Every statement in the output carries its evidence type**: exact identity, intervention, or observation. Only
  the first two may be worded as causes.
- **Text is generated from the structured result**, so it cannot say something the numbers do not show. A language
  model could later rewrite that text, but should be given only the structured result.
- **Scope of the first version:** river, then turn, where exact solving is fast. Flop explanations come last and
  carry the Lite caveats.

---

## 7. Risks

| Risk | Consequence | Mitigation |
|---|---|---|
| Node locking depends on the solver's internal arrays | Breaks silently on a library update | Add an official lock to `poker-flopsolve`, which is the user's own library. Until then, pin the version and test the lock against a known case. |
| Lite's later streets are simplified | Flop reasons about later streets may be wrong for the real game | Start with river and turn; on the flop, re-solve the relevant line more fully and compare. |
| Stored `main` solves come from another solver | The re-solve may disagree with the stored answer | Compare the hand's stored and re-solved strategy and value; report disagreement. |
| The footprint method is new | It may mislabel hands | Validate on toy games with known answers before trusting it (section 9). |
| Single-hand effects are below the noise floor | Tests return nothing | Work with the hand's group; tighten the solve; report "cannot tell" when that is the truth. |
| Flop re-solves are slow | A full analysis could take minutes | Budget, ordering, warm starts, threads where the page allows them. |
| Memory in the browser (512 MB default cap) | Large flops will not fit | Lite, compression, or turn and river only. |

---

## 8. Output

For one hand at one node, the result would contain:

- the solve's quality: exploitability, noise floor, which solver and settings, Lite or exact;
- the hand's actions with values, gaps and class (forced, indifferent, noise, unresolved);
- the breakdown per action and the difference between actions;
- the hand's role, read from the breakdown;
- blocker effects per card, in frequency and in value;
- if indifferent: the opposing hands the action keeps indifferent, the hand's interchangeable group, what the
  group shares, and whether the hand is replaceable;
- the hypotheses tested, each with the change made and the measured result, including those that failed;
- the hand's place among its neighbours and its matched pairs;
- a ranked list of reasons in plain words, each with its number, method and confidence;
- a list of what could not be determined.

---

## 9. Validation

An explainer is only as good as the evidence that its explanations are right. Planned checks:

1. **Identities.** Every breakdown must add back to the solver's value for the hand, to rounding.
2. **Toy games with known answers.** Build river spots that reproduce textbook cases (a polarised range against
   bluff-catchers; three-card games) and confirm the tool recovers the known thresholds, bluff shares and the
   known set of interchangeable hands.
3. **Symmetric hands.** With isomorphism switched off, suit-equivalent hands must be reported as interchangeable.
4. **Predictions.** Each explanation implies what an intervention will do (for example "this group is
   replaceable" predicts no loss under a lock and re-solve). Score explanations by whether the prediction holds.
5. **Agreement across solvers.** Where a `main` solve exists, the hand's class and leading reason should match a
   fuller `poker-flopsolve` solve of the same spot.
6. **Agreement with the prior research.** Aggregated over the lab's flops, the per-spot leading properties should
   reproduce the attached findings (strength facing a bet, labels betting first, role reversals).
7. **Stability of the explanation itself.** Re-solving from a nudged start must not change the leading reason.

---

## 10. Build plan

| Phase | Content | Depends on |
|---|---|---|
| 0 | Package skeleton; adapters for a spot config and for the lab and `main` formats; combo-id translation; a portable solve format | — |
| 1 | River: values per action, breakdown, blockers and ghost hand, noise floor, classification | 0 |
| 2 | River: marginal opposing hands, footprints, groups, stability and removal tests; toy-game validation | 1 |
| 3 | Node locking (ideally as an official `poker-flopsolve` feature) and the three-number lock test | 2 |
| 4 | Turn: the same, plus breakdown by river card | 1 to 3 |
| 5 | Hypothesis library and budgeted scheduler | 3, 4 |
| 6 | Neighbours: properties, gap-fitted tree, matched pairs, cut position | 1 |
| 7 | Synthesis: structured result and generated text | 1 to 6 |
| 8 | Flop: Lite chaining as the copilot does it, with fuller re-solves of the line in question and explicit caveats | all |

---

## 11. Decisions needed

1. **Input.** The tool has to re-solve in any case, because no stored format holds both players' full strategies.
   Should the primary input be a spot config, with stored solves as an optional warm start or cross-check? This
   is the recommendation.
2. **Node locking.** Add it to `poker-flopsolve` officially, or accept the workaround through internal arrays?
   The first is recommended.
3. **Relationship to the site's `patterns/` and `coach/` code.** Extract and extend it in the new package, with
   the site then depending on the package, or build separately and keep the same thresholds?
4. **Street order.** River, then turn, then flop is recommended, because accuracy is highest where solving is
   exact.
5. **Betting tree for explanations.** The stores disagree: `main` uses one later-street size and one raise; the
   lab uses three sizes and two raises on every street; the copilot default is one raise. The explanation is
   always relative to a tree, so one has to be the reference.
6. **`main` solves.** Hand order is not stored and only the root is kept. Is `pfrs` available to export more, or
   should `main` be treated as a cross-check only?

---

## 12. Sources

Leads from search, not opened in this session:

- von Stengel, sequence form and linear programming for extensive games.
- Chen and Ankenman, *The Mathematics of Poker* (toy games, indifference thresholds).
- Brown and Sandholm: strategy-based warm starting for regret minimisation (AAAI 2016); safe and nested subgame
  solving (arXiv 1705.02955); discounted regret minimisation (arXiv 1809.04040).
- Moravčík et al., DeepStack (arXiv 1701.01724).
- Lisý and Bowling, local best response (arXiv 1612.07547).
- Bertsimas and Paskov, "World-class interpretable poker", *Machine Learning*, 2022.
- Ganzfried and Yusuf, "Computing human-understandable strategies" (arXiv 1612.06340).
- Johanson et al., abstraction evaluation (AAMAS 2013); Ganzfried and Sandholm, potential-aware abstraction
  (AAAI 2014).
- Chen et al., "True to the model or true to the data?" (arXiv 2006.16234).
- GTO Wizard blog: "The Three Laws of Indifference", "Do Solvers Have Targets?", "Understanding Nash Distance",
  "The Limits of Nodelocking", "Overchoice: Making Sense of Multiple Sizings", "Do Multiple Sizes Matter?",
  "MDF and Alpha", "Equity Realization".
- PioSOLVER FAQ on equilibrium concepts.

Local material read directly: the attached research package (`README.md`, `LEGEND.md`,
`HAND-SELECTION-MODEL.md`, `FINDINGS.md`, `hand-properties.md`, `labels-feature-request.md`, the method notes and
the start of `HAND-SELECTION-PRINCIPLES.md`), the four library repositories, `poker-solves` (both branches) and
`darragh-fyi/site` under `src/backseat/`.
