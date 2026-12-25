// What a play is worth to a hand at a decision, from the solve's own values: what it wins on
// average from here on, over giving up now, as a share of the pot as it stands. Giving up is
// folding where there is a bet to face; elsewhere both players have put in the same, so it is
// losing half the pot. A check that ends the hand is then worth the share of showdowns it wins.

/** What giving up is worth to a hand, in the view's own units (% of the pot, from the middle). */
function givingUp(view, h) {
  const fold = view.actions.indexOf('fold');
  return fold >= 0 ? view.values[h * view.n + fold] : -50;
}

/** What action k is worth to hand h, as a share of the pot; NaN where the solve has no value for it. */
export const worthOf = (view, h, k) => (view.values[h * view.n + k] - givingUp(view, h)) / 100;

/** Every action's worth to a hand, by label. */
export const worthsOf = (view, h) => Object.fromEntries(view.actions.map((label, k) => [label, worthOf(view, h, k)]));
