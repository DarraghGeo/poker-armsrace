// Types for poker-armsrace's public API.
import type { Run } from 'poker-flopsolve';

/** A hand as text ('AhKh') or as a combo id (0 to 1325). */
export type Hand = string | number;
/** A line of play from the root of the solve, as the solver labels actions, with each card dealt on the way: ['check', 'bet 4.13', 'call', 'Td']. */
export type Line = readonly string[];
/** Shares of play (0 to 1) by action label. */
export type Play = Record<string, number>;

export interface SpotSource {
  board: string; pot: number; stack: number;
  oop: string | Float64Array; ip: string | Float64Array;
  betting?: Record<string, unknown>;
}
/** A run the caller has solved, with the options it was created with. It is read, never stepped or closed. */
export interface RunSource {
  run: Run; options?: Record<string, unknown>;
  /** `compressRanges(config, { standIns: true }).standIns`, where the run was solved on compressed ranges. */
  standIns?: readonly [Int16Array, Int16Array];
}

export interface ExplainerOptions {
  stop?: { chunk?: number; cap?: number; targetPercent?: number };
  labIterations?: number;
  solve?: Record<string, unknown>;
}

/** A group of the other range's hands that treats the two compared hands differently. */
export interface Group {
  what: string; row: string; examples: string[]; share: number;
  blockedBy: 'hand' | 'other' | null; beats: 'hand only' | 'other only' | null;
  beatsHand: number | null; beatsOther: number | null;
  /** The group's answer to the action asked about and to the hand's own main action; null where there is none. */
  answers: Record<string, Play | null>;
  distanceWithout: number; decides: boolean;
  rowSide: null | Record<'takers' | 'others', null | { hands: number; blocked: number; losesTo: number | null }>;
}

export interface Compared {
  hand: string; clean: boolean; controlAlsoCloses: boolean;
  exchange: null | { verdict: string; lossHand: number; lossOther: number; slack: number; solved: null | { cost: number; noise: number } };
  verdicts: Record<'strength' | 'cards', string>;
  differs: { fact: string; through: 'strength' | 'cards'; here: string | null; there: string | null; tested: string }[];
  groups: Group[]; audit: unknown;
}

export interface Conclusion {
  hand: string; action: string; row: string;
  shares: { hand: number; row: number; range: number };
  where: 'the hand plays it' | 'the range never does this here' | 'its row does not do this' | 'other hands of its row do this';
  rowsUsing: { row: string; share: number }[];
  bringers: { range: 'acting' | 'other'; row: string; made: 'halved' | 'doubled'; share: number }[];
  doers: string[]; compared: Compared[];
  common: { what: string; blockedBy: string | null; beats: string | null; count: number }[];
}

/** A hand's measures against the other range, each a property of the hand. */
export interface Measures {
  equity: number | null;
  /** The share of their range it beats (before the river: is ahead of). */
  beats: number | null;
  /** What each action wins it on average, over giving up now, as a share of the pot; by label. */
  worth: Play;
  /** How they answer the measured action against this hand, by answer. */
  facing: Play | null;
  /** What it blocks: the share of the hands giving each answer that its cards rule out. */
  removes: Play | null;
  aheadWhenCalled: number | null;
}

/** The hand with one card changed, as the solve plays it. */
export interface Variation {
  hand: string; play: Play; away: number; measures: Measures;
  /** The one card that changed; null where the same cards changed suits. */
  swapped: { from: string; to: string } | null;
  changed: { property: string; here: string; there: string }[];
}

export interface Property {
  property: string; value: string;
  verdict: 'a reason' | 'not a reason' | 'tied to other properties' | 'cannot be changed by changing a card';
  /** The properties that only change together with this one here. */
  tiedTo: string[];
  /** The tightest changes of this property that change the play (for 'not a reason': the tightest that do not). */
  variations: Variation[];
  /** Smaller changes of it that left the play as it was. */
  spared: Variation[];
}

export interface Properties {
  hand: string; river: boolean; play: Play;
  /** The action the measures are taken against, or null. */
  measuredOn: string | null;
  measures: Measures; properties: Property[];
  /** Every hand one change of a card away, as the solve plays it. */
  variations: Variation[];
  /** What each card of the hand and of its variations blocks, by card name ('Ad'). */
  cards: Record<string, CardBlocks>;
}

/** What one card takes out of the other range. */
export interface CardBlocks {
  card: string;
  /** The share of their range that holds the card. */
  share: number;
  /** The share of each of their answers that the card rules out; null where there is no answer to read. */
  removes: Play | null;
  /** Their hands that hold it, by what they are, heaviest first. */
  groups: { what: string; examples: string[]; share: number; answer: Play | null }[];
}

/** One action beside the hand's row. */
export interface Gap {
  action: string; hand: number; row: number;
  /** True where the neighbours named are those that take the action; false where they leave it. */
  less: boolean;
  /** Those neighbours as distinct hands ('KQo'): the heaviest few, and all of them. */
  others: string[]; shapes: string[];
  /** The heaviest of them with its measures, taken on the same action as the hand's; null where there are none. */
  example: { hand: string; measures: Measures } | null;
  /** The properties on which most of them differ from the hand. `matters`: the one-card test found it to change the hand's play. */
  apart: { property: string; here: string; there: string; examples: string[]; matters: boolean }[];
}

/** Their hands on one side of the hand: the share it beats, and the heaviest groups that beat it and that it beats. */
export interface Side {
  /** The share the hand beats as the board stands. */
  ahead: number | null;
  /** Its equity against them with the cards still to come (on the river, the same as `ahead`). */
  equity: number | null;
  better: { what: string; examples: string[]; share: number }[];
  worse: { what: string; examples: string[]; share: number }[];
}

/** What taking one action does for the hand. */
export interface Outcome {
  action: string; kind: 'fold' | 'call' | 'check' | 'bet';
  /** How often the hand takes it. */
  share: number;
  /** How the solve rates it for the hand: played, a close call, a clear loss, or not told apart. */
  rated: 'played' | 'close' | 'clear' | 'unsure';
  river: boolean;
  /** The hand's draw, while cards are still to come; null on the river or with none. */
  draw: string | null;
  /** What the action wins the hand on average, over giving up now, as a share of the pot as it stands; null where the solve has no value. */
  worth: number | null;
  /** How the hand stands against their whole range here. */
  beats: Side;
  /** Facing a bet: the share of the time a call has to win. Null otherwise. */
  price: number | null;
  /** For a bet or raise: the share of folds it needs if it never wins when called. Null otherwise. */
  needs: number | null;
  /** After a bet or raise: their answer by label, and how the hand stands against what folds and what continues. */
  answer: { shares: Play; folds: Side; continues: Side } | null;
}

export interface Why {
  hand: string;
  /** The hand this one is read through, where the solve holds a stand-in for it; else null. */
  readAs: string | null;
  situation: string; play: Play;
  range: { play: Play; rows: Record<string, number> };
  row: { bar: string; hands: number; play: Play };
  /** What the action asked about does for the hand; null where none was named. */
  taken: Outcome | null;
  /** The same for the action the hand plays most. */
  main: Outcome;
  /** The hand beside its row: the actions it plays more or less (`gaps`), and the action the answer is about (`focus`). */
  neighbours: { row: string; neighbours: number; gaps: Gap[]; focus: Gap | null };
  /** Every property of the hand, tested: whether it is a reason for the play, and how the hand plays with it changed. */
  properties: Properties;
  /** The comparison with the hands that take the action. Null where the hand takes every action its row uses. */
  conclusion: Conclusion | null;
  /** Each solver label at the node as a player says it ('bet 1.82' -> 'B33': the bet's size in percent of the pot). */
  labels: Record<string, string>;
  /** The answer as one paragraph, addressed to the player. */
  prose: string;
  /** The paragraph's sentences. */
  words: string[];
  /** The same ground as lines: the hand's play, its row's play, and what it does more or less than its neighbours. */
  points: string[];
  /** The tests behind it: the hand's measures, each property's verdict and variations, and the comparison with the hands that take the action. */
  detail: string[];
}

export interface Sizes {
  play: Play; still: number;
  moves: { range: 'acting' | 'other'; row: string; made: 'halved' | 'doubled'; moved: number; play: Play; change: Play }[];
}

export interface Explainer {
  /** Why `hand` does not take `chosen` (left out: the action of its row it does not take). Re-solves; may take seconds or more. */
  why(hand: Hand, line?: Line, chosen?: string): Why;
  /** Which rows of which range, resized, move the acting range's play at a node. */
  sizes(line?: Line): Sizes;
  /** The hand's play, facts, levels and comparisons read from the solve as given (no re-solves). */
  facts(hand: Hand, line?: Line): Record<string, unknown>;
  swap(hand: Hand, line?: Line): Record<string, unknown>;
  session: unknown;
  close(): void;
}

/** Loads the hand-class tables; await once before anything else. */
export function ready(): Promise<void>;
export function createExplainer(source: SpotSource | RunSource, options?: ExplainerOptions): Explainer;
export function why(source: SpotSource | RunSource, hand: Hand, line?: Line, chosen?: string): Why;
export function comboOf(name: string): number;
export const COMBO_NAMES: readonly string[];
export const BAR_NAMES: readonly string[];
export function canLock(run: unknown): boolean;
