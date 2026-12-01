import type { DecisionFallbackReason } from '../../engine/contract/decision.ts';
import {
  gameIdSchema,
  MAX_ACTION_ID_CHARS,
  MAX_SELL_CHOICE_CHARS,
  turnKeySchema,
} from '../../engine/contract/schema.ts';
import type { DecisionEvent, DecisionLog, DecisionRecord } from './decision-log.ts';

/** How many decisions may wait for their other half at once; the oldest is dropped past this. */
export const MAX_OPEN_DECISIONS = 1_024;

/** The decision an answer or an outcome belongs to: the request's own identifiers. */
export interface DecisionIds {
  gameId: string;
  seatIndex: number;
  turnKey: string;
  stateRevision: number;
  decisionPoint: string;
}

/** An answer as the wire carries it: IDs and a source, either the server's or the browser's. */
export type JournalAnswer = ({ choice: string } | { sellUids: string[] }) & {
  source: 'jev' | 'fallback';
  fallbackReason?: DecisionFallbackReason;
};

/**
 * What the log holds of what a browser chose (spec §9, #64): the wire already limits the IDs it
 * sends, and the writer checks them again, so a record built any other way cannot put a newline, a
 * long text or a key into `logs/jev-decisions.jsonl`. Only the client's own strings are checked:
 * the game ID, the turn key, the decision point, the choice (a Sell batch `sell:a+b+…` can be as
 * long as the wire allows) and the action IDs that key the probabilities. `requestId` and `model`
 * come from Jev's reply and are written as they are: `JSON.stringify` escapes whatever they hold,
 * so an unexpected character in a model name cannot cost a record.
 */
const CLIENT_TEXT = /^[\w:.+-]+$/;
const clientText = (text: string, max: number): boolean =>
  text.length <= max && CLIENT_TEXT.test(text);
const loggable = (record: DecisionRecord): boolean =>
  gameIdSchema.safeParse(record.gameId).success &&
  turnKeySchema.safeParse(record.turnKey).success &&
  clientText(record.decisionPoint, MAX_ACTION_ID_CHARS) &&
  clientText(record.choice, MAX_SELL_CHOICE_CHARS) &&
  Object.keys(record.probabilities ?? {}).every((key) => clientText(key, MAX_ACTION_ID_CHARS));

const keyOf = (ids: DecisionIds) =>
  JSON.stringify([ids.gameId, ids.seatIndex, ids.turnKey, ids.stateRevision, ids.decisionPoint]);

const choiceOf = (answer: JournalAnswer) =>
  'choice' in answer ? answer.choice : `sell:${answer.sellUids.join('+')}`;

const same = (a: JournalAnswer, b: JournalAnswer) =>
  choiceOf(a) === choiceOf(b) &&
  a.source === b.source &&
  (a.fallbackReason ?? null) === (b.fallbackReason ?? null);

/** The event for an applied answer that no Jev question produced (a fallback, a timeout). */
const appliedEvent = (ids: DecisionIds, answer: JournalAnswer): DecisionEvent => ({
  requestId: null,
  model: null,
  questionId: ids.decisionPoint,
  choice: choiceOf(answer),
  probabilities: null,
  confidence: null,
  sampled: null,
  fallbackReason: answer.fallbackReason ?? null,
});

interface Open {
  ids: DecisionIds;
  proposal?: { answer: JournalAnswer; events: readonly DecisionEvent[] };
  applied?: JournalAnswer;
}

/**
 * Spec §6.8: the decision events of what the browser actually applied. The server proposes an
 * answer and the browser applies either that or its own fallback (the deadline passed first, the
 * request failed), so a decision is logged only once both are known, in either order, and the
 * events are the server's only when the browser used its answer. Otherwise one event records the
 * outcome the browser used. The fallback prepared in parallel is never a decision: it is not
 * proposed here. Fields come from an explicit list, so no state or key can reach the log. A
 * decision whose other half never arrives is dropped unlogged, oldest first.
 */
export class DecisionJournal {
  readonly #open = new Map<string, Open>();
  readonly #log: DecisionLog | undefined;
  readonly #max: number;
  #warned = false;
  #warnedUnloggable = false;

  constructor(log?: DecisionLog, max: number = MAX_OPEN_DECISIONS) {
    this.#log = log;
    this.#max = max;
  }

  /** What the server answered: the events of that answer, held until the browser reports. */
  propose(ids: DecisionIds, answer: JournalAnswer, events: readonly DecisionEvent[]): void {
    this.#join(ids, (open) => (open.proposal = { answer, events }));
  }

  /** What the browser applied. */
  applied(ids: DecisionIds, answer: JournalAnswer): void {
    this.#join(ids, (open) => (open.applied = answer));
  }

  #join(ids: DecisionIds, set: (open: Open) => unknown): void {
    if (!this.#log) return;
    const key = keyOf(ids);
    const open = this.#open.get(key) ?? { ids };
    set(open);
    this.#open.delete(key);
    if (!open.proposal || !open.applied) {
      this.#open.set(key, open);
      for (const oldest of this.#open.keys()) {
        if (this.#open.size <= this.#max) break;
        this.#open.delete(oldest);
      }
      return;
    }
    const { proposal, applied } = open;
    const events = same(proposal.answer, applied)
      ? proposal.events.length > 0
        ? proposal.events
        : [appliedEvent(ids, applied)]
      : [appliedEvent(ids, applied)];
    this.#write(ids, events);
  }

  #write(ids: DecisionIds, events: readonly DecisionEvent[]): void {
    const time = new Date().toISOString();
    for (const event of events) {
      const line: DecisionRecord = {
        time,
        gameId: ids.gameId,
        seatIndex: ids.seatIndex,
        turnKey: ids.turnKey,
        stateRevision: ids.stateRevision,
        decisionPoint: ids.decisionPoint,
        requestId: event.requestId,
        model: event.model,
        questionId: event.questionId,
        choice: event.choice,
        probabilities: event.probabilities,
        confidence: event.confidence,
        sampled: event.sampled,
        fallbackReason: event.fallbackReason,
      };
      if (!loggable(line)) {
        // Never the text: it is what failed the check.
        if (!this.#warnedUnloggable) console.warn('A decision with an unsafe ID was not logged.');
        this.#warnedUnloggable = true;
        continue;
      }
      try {
        this.#log!(line);
      } catch {
        // Never the error itself: it could carry a path or request material.
        if (!this.#warned) console.warn('Could not write the Jev decision log.');
        this.#warned = true;
      }
    }
  }
}
