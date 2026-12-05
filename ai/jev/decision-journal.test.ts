import { describe, expect, test } from 'vitest';
import { DecisionJournal, type DecisionIds, type JournalAnswer } from './decision-journal.ts';
import type { DecisionEvent, DecisionRecord } from './decision-log.ts';

const ids = (turnKey: string, gameId = 'g'): DecisionIds => ({
  gameId,
  seatIndex: 1,
  turnKey,
  stateRevision: 7,
  decisionPoint: 'strategy',
});
const jev: JournalAnswer = { choice: 'use-item:item-0', source: 'jev' };
const timeout: JournalAnswer = { choice: 'skip', source: 'fallback', fallbackReason: 'timeout' };
const event: DecisionEvent = {
  requestId: 'req_1',
  model: 'jev-1.13.0',
  questionId: 'strategy',
  choice: 'use-item:item-0',
  probabilities: { 'use-item:item-0': 1 },
  confidence: 1,
  sampled: null,
  fallbackReason: null,
};

const journal = (max?: number) => {
  const records: DecisionRecord[] = [];
  return { records, journal: new DecisionJournal((line) => records.push(line), max) };
};

describe('DecisionJournal (spec §6.8)', () => {
  test('logs the server’s events when the browser applied its answer, in either order', () => {
    const a = journal();
    a.journal.propose(ids('t1'), jev, [event]);
    a.journal.applied(ids('t1'), jev);
    const b = journal();
    b.journal.applied(ids('t1'), jev);
    b.journal.propose(ids('t1'), jev, [event]);
    for (const { records } of [a, b]) {
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({ requestId: 'req_1', choice: 'use-item:item-0' });
    }
  });

  test('logs the outcome the browser applied when it differs from the proposal', () => {
    const { records, journal: j } = journal();
    j.propose(ids('t1'), jev, [event]);
    j.applied(ids('t1'), timeout);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      choice: 'skip',
      fallbackReason: 'timeout',
      requestId: null,
      probabilities: null,
    });
  });

  test('a Sell outcome logs the sold Pokémon the way the orchestrator does', () => {
    const { records, journal: j } = journal();
    const sold: JournalAnswer = {
      sellUids: ['a', 'b'],
      source: 'fallback',
      fallbackReason: 'timeout',
    };
    j.propose({ ...ids('t1'), decisionPoint: 'sell' }, { sellUids: [], source: 'jev' }, []);
    j.applied({ ...ids('t1'), decisionPoint: 'sell' }, sold);
    expect(records.map((line) => [line.choice, line.questionId])).toEqual([['sell:a+b', 'sell']]);
  });

  test('holds at most `max` open decisions and drops the oldest unlogged', () => {
    const { records, journal: j } = journal(2);
    for (const turn of ['t1', 't2', 't3']) j.propose(ids(turn), jev, [event]);
    j.applied(ids('t1'), jev); // t1 was dropped: its report finds nothing waiting
    j.applied(ids('t3'), jev);
    expect(records.map((line) => line.turnKey)).toEqual(['t3']);
  });

  test('without a log it keeps nothing', () => {
    const j = new DecisionJournal();
    for (let turn = 0; turn < 5000; turn++) j.propose(ids(`t${turn}`), jev, [event]);
    expect(() => j.applied(ids('t0'), jev)).not.toThrow();
  });
});

describe('a decision whose /decide was refused (spec §6.8, §9, #64)', () => {
  const network: JournalAnswer = { choice: 'skip', source: 'fallback', fallbackReason: 'network' };

  test('the backup the browser applied is logged once, however often it is reported', () => {
    const { records, journal: j } = journal();
    j.refused(ids('t1'));
    j.applied(ids('t1'), network);
    j.applied(ids('t1'), network);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      turnKey: 't1',
      choice: 'skip',
      fallbackReason: 'network',
      requestId: null,
      model: null,
      probabilities: null,
    });
  });

  test("a refusal belongs to its own decision: another decision's backup logs nothing", () => {
    const { records, journal: j } = journal();
    j.refused(ids('t1'));
    j.applied(ids('t2'), network);
    expect(records).toHaveLength(0);
    j.applied(ids('t1'), network);
    expect(records.map((line) => line.turnKey)).toEqual(['t1']);
  });

  test('two games: one throttled, one whose request never arrived, reporting in either order', () => {
    for (const order of ['lost first', 'throttled first'] as const) {
      const { records, journal: j } = journal();
      j.refused(ids('t1', 'game-a')); // game A answered 429; game B's request never reached the server
      const reports = [ids('t1', 'game-b'), ids('t1', 'game-a'), ids('t1', 'game-a')];
      if (order === 'throttled first') reports.reverse();
      for (const report of reports) j.applied(report, network);
      expect(
        records.map((line) => line.gameId),
        order,
      ).toEqual(['game-a']);
    }
  });

  test('the same decision refused again is still one row, and a row already written is never reopened', () => {
    const { records, journal: j } = journal();
    j.refused(ids('t1'));
    j.refused(ids('t1'));
    j.applied(ids('t1'), network);
    j.refused(ids('t1'));
    j.applied(ids('t1'), network);
    expect(records).toHaveLength(1);
  });

  test('a report with no refusal and no proposal logs nothing, and never borrows a later refusal', () => {
    const { records, journal: j } = journal();
    j.applied(ids('t1'), network);
    j.refused(ids('t2'));
    expect(records).toHaveLength(0);
    j.applied(ids('t1'), network);
    expect(records).toHaveLength(0);
  });

  test('a proposal is still preferred: the refusal is kept for the decision that needs it', () => {
    const { records, journal: j } = journal();
    j.refused(ids('t2'));
    j.propose(ids('t1'), jev, [event]);
    j.applied(ids('t1'), jev);
    j.applied(ids('t2'), network);
    expect(records.map((line) => [line.turnKey, line.requestId])).toEqual([
      ['t1', 'req_1'],
      ['t2', null],
    ]);
  });

  test('a timeout still waits for its own proposal, so a refusal is not used for it', () => {
    const { records, journal: j } = journal();
    j.refused(ids('t1'));
    j.applied(ids('t1'), timeout);
    expect(records).toHaveLength(0);
    j.propose(ids('t1'), jev, [event]);
    expect(records.map((line) => [line.choice, line.fallbackReason])).toEqual([
      ['skip', 'timeout'],
    ]);
  });

  test('it keeps at most `max` refusals, the newest', () => {
    const { records, journal: j } = journal(3);
    for (let n = 0; n < 5; n++) j.refused(ids(`t${n}`));
    for (let n = 0; n < 5; n++) j.applied(ids(`t${n}`), network);
    expect(records.map((line) => line.turnKey)).toEqual(['t2', 't3', 't4']);
  });

  test('without a log it keeps nothing', () => {
    const j = new DecisionJournal();
    for (let n = 0; n < 5000; n++) j.refused(ids(`t${n}`));
    expect(() => j.applied(ids('t0'), network)).not.toThrow();
  });
});
