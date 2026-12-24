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

export interface Why {
  hand: string;
  /** The hand this one is read through, where the solve holds a stand-in for it; else null. */
  readAs: string | null;
  situation: string; play: Play;
  range: { play: Play; rows: Record<string, number> };
  row: { bar: string; hands: number; play: Play };
  /** Null where the hand takes every action its row uses. */
  conclusion: Conclusion | null;
  /** Each solver label at the node as a player says it ('bet 1.82' -> 'bet 33% pot'). */
  labels: Record<string, string>;
  /** The short explanation, one line per entry, read from the top down. */
  words: string[];
  /** Every comparison in full. */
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
