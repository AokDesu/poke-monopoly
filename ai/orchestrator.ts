import type { DecisionDetail, DecisionPoint } from '../engine/contract/decision.ts';
import type { DealFacts } from '../engine/index.ts';
import type { Personality } from '../content/personality-schema.ts';
import type { LegalActions, Observation } from '../engine/index.ts';
import type { PolicyChoice, PolicyFacts, PolicyRng } from '../sim/policy.ts';
import { decideWithFallback, FallbackPolicy, saleDesire } from './fallback/index.ts';
import { hardOutcomesYielding, type HardRequest } from './hard.ts';
import { pendingPromise } from './promises.ts';
import { openAbilityWindow, pendingPvpResponse, pendingReward, type OwnBattle } from './battle.ts';
import { lastSellChoice, sellChoice } from './last-sell.ts';
import {
  DECISION_DEADLINE_MS,
  jevEnabled,
  resolveJevModel,
  warnJevRejected,
  type FallbackReason as JevFailureReason,
  type JevAnswer,
  type JevClient,
  type JevRequest,
  type JevResult,
  type JevSuccess,
} from './jev/client.ts';
import { warnLedgerFailed, type UsageRecorder } from './jev/spend.ts';
import type { RequestWindow } from './jev/window.ts';
import { billedUsage, UsageMeter } from './jev/usage.ts';
import {
  buildDealQuestion,
  buildEncounterQuestion,
  buildPromiseResponseQuestion,
  buildPvpResponseQuestion,
  buildReactionQuestion,
  buildRewardQuestion,
  buildSellQuestions,
  pendingDeal,
  buildStrategyQuestion,
  decideSales,
  REQUESTS_PER_TURN,
  sellAnswers,
  type EncounterFacts,
  type OptionOutcomes,
  type SellFacts,
} from './questions/index.ts';

/** The Choice decision points; a confidence floor applies only to these (spec §5.6). */
export type ChoiceQuestion =
  | 'strategy'
  | 'encounter'
  | 'deal'
  | 'promise_response'
  | 'pvp_response'
  | 'ability_window'
  | 'reward';

/**
 * A Choice's confidence floor by option count: `few` up to `fewMax` options, falling in a straight
 * line to `many` at `manyFrom` options and beyond. Jev reports confidence as (n·peak − 1)/(n − 1),
 * so the same peak scores higher with more options and a flat floor would reject most 12-option
 * Strategy answers (§5.6). These are starting values; cycle 4 tunes them on the eval set.
 */
export type FloorCurve = Readonly<{ few: number; fewMax: number; many: number; manyFrom: number }>;

/** Orchestrator limits and AI tuning, not gameplay rules (spec §5.6, §9). */
export const ORCHESTRATOR_CONFIG = Object.freeze({
  /** §9: at most 3 Jev requests per AI turn; later decisions in that turn use the fallback. */
  requestsPerTurn: REQUESTS_PER_TURN,
  /** §9: input tokens per game; once reached, every later decision uses the fallback. */
  inputTokensPerGame: 600_000,
  /** §5.6 default curve: 0.6 up to 4 options, falling to 0.5 at 12 (the Strategy shortlist cap). */
  confidenceFloor: Object.freeze({
    strategy: Object.freeze({ few: 0.6, fewMax: 4, many: 0.5, manyFrom: 12 }),
    encounter: Object.freeze({ few: 0.6, fewMax: 4, many: 0.5, manyFrom: 12 }),
    // Accept / reject / counter: at most 3 options, so the few-option floor.
    deal: Object.freeze({ few: 0.6, fewMax: 4, many: 0.5, manyFrom: 12 }),
    // Two options (accept or reject), so always the `few` end of the curve.
    promise_response: Object.freeze({ few: 0.6, fewMax: 4, many: 0.5, manyFrom: 12 }),
    // Accept or decline: two options.
    pvp_response: Object.freeze({ few: 0.6, fewMax: 4, many: 0.5, manyFrom: 12 }),
    // The activations the window lists plus none, and coins plus each evolution: a few options.
    ability_window: Object.freeze({ few: 0.6, fewMax: 4, many: 0.5, manyFrom: 12 }),
    reward: Object.freeze({ few: 0.6, fewMax: 4, many: 0.5, manyFrom: 12 }),
  }) satisfies Readonly<Record<ChoiceQuestion, FloorCurve>>,
});

export type OrchestratorConfig = {
  requestsPerTurn: number;
  inputTokensPerGame: number;
  confidenceFloor: Readonly<Record<ChoiceQuestion, FloorCurve>>;
};

/** The floor a Choice answer's confidence must reach on Normal, by question type and option count. */
export function confidenceFloor(
  question: ChoiceQuestion,
  optionCount: number,
  config: OrchestratorConfig = ORCHESTRATOR_CONFIG,
): number {
  const { few, fewMax, many, manyFrom } = config.confidenceFloor[question];
  if (optionCount <= fewMax) return few;
  if (optionCount >= manyFrom) return many;
  return few + ((many - few) * (optionCount - fewMax)) / (manyFrom - fewMax);
}

/**
 * Why a decision did not apply Jev's own answer (spec §3.1, §5.6, §9), beyond the client's
 * failures: an answer not among the options, a stale revision, low confidence, the per-turn
 * request limit, the per-game token budget, the spend cap or daily budget, or engine facts the
 * question needs but did not get. `over_budget` is only logged, never put on the wire: a Deal Card
 * the AI cannot afford is refused by code with no Jev request (spec §5.3), and the log says why so
 * it does not look like a one-option auto.
 */
export type OrchestratorFallbackReason =
  | JevFailureReason
  | 'invalid_choice'
  | 'revision_mismatch'
  | 'low_confidence'
  | 'request_limit'
  | 'token_budget'
  | 'budget_exceeded'
  | 'missing_facts'
  | 'over_budget';

/** Engine numbers a decision point's question or the fallback policy reads (§5.2). */
export interface DecideFacts {
  /** For the fallback policy: catch chances and sale values. */
  policy?: PolicyFacts;
  /** For the Encounter question: the engine's `oddsForAllBalls`. */
  encounter?: EncounterFacts;
  /** For the Sell Phase Nouls: sale prices, class bonuses and keep values. */
  sell?: SellFacts;
  /** For the Deal response question: the engine's buckets for the pending Deal Card (`dealFacts`, §5.4). */
  deal?: DealFacts;
  /** For the PvP response and Ability window questions: the engine's battle chances (§4.4, §5.3). */
  battle?: OwnBattle;
}

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface DecideRequest {
  /** One AI turn: up to `requestsPerTurn` Jev requests share it. */
  turnKey: string;
  /** The seat's role-scoped observation; its `stateRevision` is the one the answer must match. */
  observation: Observation;
  legalActions: LegalActions;
  facts: DecideFacts;
  difficulty: Difficulty;
  personality: Personality;
  /**
   * The wire's decision point. A responder point (a pending question another seat owes) is routed
   * by it rather than by the observed phase, which is the active seat's, not the responder's.
   */
  decisionPoint?: DecisionPoint;
  /** Seeded choice source for Easy sampling and the fallback policy's tie-breaks. */
  rng: PolicyRng;
  /** The game's revision when the answer arrives; defaults to the observed one. */
  currentRevision?: () => number;
}

/**
 * Spec §6.8: one event per question asked, or one for the decision point when no Jev answer was
 * used. `choice` is the engine action ID applied (`"true"`/`"false"` for a Sell Noul, and
 * `sell:<ids>` for a batch), and `probabilities` are keyed the same way. `sampled` is Easy's
 * seeded draw out of 2^32; `null` when the choice was not sampled.
 */
export interface JevDecisionEvent {
  requestId: string | null;
  model: string | null;
  questionId: string;
  choice: string;
  probabilities: Record<string, number> | null;
  confidence: number | null;
  sampled: number | null;
  fallbackReason: OrchestratorFallbackReason | null;
}

/**
 * `jev`: Jev's answer applied. `fallback`: the fallback policy chose, for `fallbackReason`.
 * `auto`: no question to ask (one legal action, or a phase without a Jev question such as the
 * Shop), so the policy chose without counting as a fallback.
 */
export type DecisionSource = 'jev' | 'fallback' | 'auto';

export interface OrchestratorDecision {
  choice: PolicyChoice;
  source: DecisionSource;
  fallbackReason: OrchestratorFallbackReason | null;
  /** Jev requests this decision made. */
  requests: number;
  /** For the caller to append to the game log; replay reads them and never calls Jev. */
  events: JevDecisionEvent[];
  /** Jev's numbers for the demo panel, copied from its answer; only a Jev decision has them. */
  detail?: DecisionDetail;
}

export interface OrchestratorOptions {
  client: JevClient;
  config?: OrchestratorConfig;
  /** The decision deadline; tests and the offline sim shorten it. Defaults to 1,500 ms (§5.6). */
  decisionMs?: number;
  /** Logs each request and guards the total cap and daily budget (§9); none for fakes. */
  usage?: UsageRecorder;
  /** The game ID on each usage line; defaults to a random UUID. */
  gameId?: string;
  /**
   * The game's token budget and per-turn request counts. Pass the same one to every orchestrator
   * of a game that may be dropped and made again, so the limits survive; defaults to a new one.
   */
  quota?: GameQuota;
  /** The server-wide window every request takes from (spec §9, #64); none for the sim and fakes. */
  window?: RequestWindow;
  /**
   * Hard's rollouts (spec §5.6); defaults to `hardOutcomesYielding`, which lets other requests run
   * between sampled worlds. A test may replace it, and it may return `undefined`, which plays the
   * decision as Normal.
   */
  outcomes?: (
    request: HardRequest,
  ) => OptionOutcomes | undefined | Promise<OptionOutcomes | undefined>;
  /** Stops a Hard decision's rollouts this many ms in, and takes that time off Jev's deadline; none by default. */
  rolloutMs?: number;
}

const SAMPLE_RANGE = 2 ** 32;

/**
 * Questions whose Hard play is Normal: Hard plays every decision outside Strategy and Encounter
 * as Normal, because the engine's rollouts do not cover them (spec §5.6).
 */
const NO_ROLLOUT: ReadonlySet<ChoiceQuestion> = new Set([
  'promise_response',
  'pvp_response',
  'ability_window',
  'reward',
  'deal',
]);

/** How many AI turns of one game a quota tracks; a game has far fewer, so this only bounds abuse. */
export const MAX_TRACKED_TURNS = 2_000;

/**
 * Where a game's quota is kept. A quota made for an ID the book has not seen is not in the book
 * yet: it asks `open()` whether it may be (the ID is still unseen and the book has room) and calls
 * `commit()` the first time a request is counted against it (spec §9, #64).
 */
export interface QuotaSeat {
  open(): boolean;
  commit(): void;
}

/**
 * Spec §5.6, §9: a game's lifetime accounting, apart from the `Orchestrator` that spends it, so a
 * server may drop an idle orchestrator without handing the game a fresh budget or restarting its
 * decision numbers. Small, and meant to be kept for as long as the server runs. Requests are
 * counted per `turnKey` and stay counted: returning to an earlier turn adds to its count. Past
 * `MAX_TRACKED_TURNS` turns a new turn is refused, never given a fresh count.
 *
 * A quota with a `seat` is not kept anywhere until its first request is counted, so a request
 * that is refused (by the spend guard or a window) leaves nothing behind; while the seat is not
 * `open()` every turn is at its limit.
 */
export class GameQuota {
  readonly meter = new UsageMeter();
  readonly #requests = new Map<string, number>();
  #decisions = 0;
  #seat: QuotaSeat | undefined;

  constructor(seat?: QuotaSeat) {
    this.#seat = seat;
  }

  /** Whether the quota is kept (it has a request counted, or no seat to wait for); an unkept one holds nothing. */
  get kept(): boolean {
    return this.#seat === undefined;
  }

  /** Jev requests already made for this AI turn; infinite for a turn this quota may not track. */
  requests(turnKey: string): number {
    if (this.#seat && !this.#seat.open()) return Infinity;
    const count = this.#requests.get(turnKey);
    if (count !== undefined) return count;
    return this.#requests.size >= MAX_TRACKED_TURNS ? Infinity : 0;
  }

  /**
   * Counts one request for this AI turn and keeps the quota. Synchronous, so concurrent decisions
   * cannot overshoot; call it in the same step as the `requests` check and after every other check
   * (spend guard, window) has passed.
   */
  reserve(turnKey: string): void {
    const count = this.requests(turnKey);
    if (count === Infinity) return;
    this.#requests.set(turnKey, count + 1);
    this.#seat?.commit();
    this.#seat = undefined;
  }

  /** The next decision's number in the usage log; it never restarts, whoever asks. */
  nextDecision(): number {
    return this.#decisions++;
  }
}

/** One decision's place in the usage log; `finished` resolves to its time in ms once it returns. */
type DecisionLog = { turnKey: string; decision: number; finished: Promise<number> };

type Answered = { results: JevSuccess[]; requests: number };
type Asked = Answered | { fallbackReason: OrchestratorFallbackReason; requests: number };

/**
 * Spec §5.3, §5.6, §9: turns one AI decision into at most a few bundled Jev requests and applies
 * the answer or the fallback policy. Create one per game: the token budget is per game and the
 * request counter per AI turn. Every unusable answer falls back at once; nothing is retried.
 */
export class Orchestrator {
  readonly usage: UsageMeter;
  /** The game's accounting; a server drops an orchestrator whose quota was never kept once the game's is. */
  readonly quota: GameQuota;
  readonly #quota: GameQuota;
  readonly #client: JevClient;
  readonly #config: OrchestratorConfig;
  readonly #decisionMs: number;
  readonly #usage: UsageRecorder | undefined;
  readonly #gameId: string;
  readonly #outcomes: NonNullable<OrchestratorOptions['outcomes']>;
  readonly #rolloutMs: number | undefined;
  readonly #window: RequestWindow | undefined;

  constructor({
    client,
    config = ORCHESTRATOR_CONFIG,
    decisionMs,
    usage,
    gameId,
    quota = new GameQuota(),
    window,
    outcomes = hardOutcomesYielding,
    rolloutMs,
  }: OrchestratorOptions) {
    this.#window = window;
    this.#outcomes = outcomes;
    this.#rolloutMs = rolloutMs;
    this.#quota = this.quota = quota;
    this.usage = quota.meter;
    this.#client = client;
    this.#config = config;
    this.#decisionMs = decisionMs ?? DECISION_DEADLINE_MS;
    this.#usage = usage;
    this.#gameId = gameId ?? crypto.randomUUID();
  }

  async decide(request: DecideRequest): Promise<OrchestratorDecision> {
    const started = performance.now();
    let finish: (ms: number) => void = () => {};
    const finished = new Promise<number>((resolve) => (finish = resolve));
    const log = { turnKey: request.turnKey, decision: this.#quota.nextDecision(), finished };
    try {
      const { phase } = request.observation.public;
      // A Deal Card and a promise are each one Choice (§5.3).
      if (request.decisionPoint === 'deal_response') {
        return await this.#decideChoice(request, 'deal', log);
      }
      if (request.decisionPoint === 'promise_response') {
        return await this.#decideChoice(request, 'promise_response', log);
      }
      // Battle decisions (§4.4, §5.3), asked of the engine's pending seat whatever the phase.
      if (
        request.decisionPoint === 'pvp_response' ||
        request.decisionPoint === 'ability_window' ||
        request.decisionPoint === 'reward'
      ) {
        return await this.#decideChoice(request, request.decisionPoint, log);
      }
      if (phase.kind === 'strategy' || phase.kind === 'encounter') {
        return await this.#decideChoice(request, phase.kind, log);
      }
      if (phase.kind === 'sell') return await this.#decideSell(request, log);
      return policyDecision(request, 'auto', null);
    } finally {
      finish(Math.round(performance.now() - started));
    }
  }

  async #decideChoice(
    request: DecideRequest,
    question: ChoiceQuestion,
    log: DecisionLog,
  ): Promise<OrchestratorDecision> {
    const { observation, legalActions, personality, facts } = request;
    const enabled = legalActions.enabled;
    // The Deal Card's engine buckets: the seat's own observation first, the request's only when the
    // observation carries none (§5.4). Without them the question cannot be asked.
    let dealFacts: DealFacts | undefined;
    if (question === 'deal') {
      const pending = pendingDeal(observation);
      // Not this seat's proposed Deal Card to answer: nothing to ask.
      if (!pending) return policyDecision(request, 'auto', null);
      dealFacts = pending.facts ?? facts.deal;
      // Without the engine's buckets the question cannot be asked; the policy answers (and rejects).
      if (!dealFacts && enabled.length > 1) {
        return policyDecision(
          request,
          'fallback',
          this.#blocked(request.turnKey) ?? 'missing_facts',
        );
      }
    }
    if (question === 'promise_response' && !pendingPromise(observation)) {
      // Only the pending responder is asked, and only about a promise (§4.8, #143).
      return policyDecision(request, 'auto', null);
    }
    if (question === 'pvp_response' && !pendingPvpResponse(observation)) {
      return policyDecision(request, 'auto', null);
    }
    if (question === 'reward' && !pendingReward(observation)) {
      return policyDecision(request, 'auto', null);
    }
    if (question === 'ability_window' && !openAbilityWindow(observation)) {
      return policyDecision(request, 'auto', null);
    }
    // A battle's chances come from the engine; without them the question is not asked. A private
    // Pickpocket reaction has no battle, so it needs none.
    const needsBattle =
      question === 'pvp_response' ||
      (question === 'ability_window' && !observation.own.pickpocketReaction);
    if (needsBattle && !facts.battle && enabled.length > 1) {
      return policyDecision(request, 'fallback', this.#blocked(request.turnKey) ?? 'missing_facts');
    }
    if (question === 'encounter' && !facts.encounter && enabled.length > 1) {
      return policyDecision(request, 'fallback', this.#blocked(request.turnKey) ?? 'missing_facts');
    }
    const build = (outcomes?: OptionOutcomes) => {
      if (question === 'strategy') {
        return buildStrategyQuestion(observation, enabled, personality, outcomes);
      }
      if (question === 'promise_response') {
        return buildPromiseResponseQuestion(observation, enabled, personality);
      }
      if (question === 'deal') {
        return dealFacts
          ? buildDealQuestion(observation, enabled, dealFacts, personality)
          : { kind: 'skip' as const };
      }
      if (question === 'pvp_response') {
        return buildPvpResponseQuestion(observation, enabled, personality, facts.battle);
      }
      if (question === 'ability_window') {
        return buildReactionQuestion(observation, enabled, personality, facts.battle);
      }
      if (question === 'reward') return buildRewardQuestion(observation, enabled, personality);
      return buildEncounterQuestion(
        observation,
        enabled,
        facts.encounter ?? { odds: [] },
        personality,
        outcomes,
      );
    };
    let decision = build();
    // Over budget (no `accept` listed): code refuses and Jev is never asked (§5.3). The log says why.
    if (question === 'deal' && decision.kind === 'autoApply') {
      return policyDecision(request, 'auto', 'over_budget');
    }
    if (decision.kind !== 'ask') return policyDecision(request, 'auto', null);
    const blocked = this.#blocked(request.turnKey);
    if (blocked) return policyDecision(request, 'fallback', blocked);
    // Spec §5.6 Hard: the engine's rollouts add expected-outcome buckets to each option before the
    // argmax. With a rollout limit set (the server's), their time comes off Jev's deadline, so the
    // whole decision stays inside it; without one (the sim, which has no clock) Jev keeps all of it.
    let rolloutSpent = 0;
    // The promise, the battle decisions and the Deal Card are answered on their own question: no rollouts.
    if (request.difficulty === 'hard' && !NO_ROLLOUT.has(question)) {
      const started = performance.now();
      const outcomes = await this.#outcomes({
        observation,
        legalActions,
        options: Object.values(decision.options),
        personality,
        seed: request.rng.int(SAMPLE_RANGE),
        ...(this.#rolloutMs !== undefined && { deadlineMs: this.#rolloutMs }),
      });
      if (this.#rolloutMs !== undefined) rolloutSpent = performance.now() - started;
      if (outcomes) decision = build(outcomes);
    }
    if (decision.kind !== 'ask') return policyDecision(request, 'auto', null);
    const asked = await this.#askAll(
      request,
      [decision],
      log,
      Math.max(0, this.#decisionMs - rolloutSpent),
    );
    if (!('results' in asked)) return this.#fellBack(request, asked.fallbackReason, asked);
    const [result] = asked.results;
    const answer = result!.answers[question];
    const labels = Object.keys(decision.options);
    if (answer?.type !== 'choice') return this.#fellBack(request, 'schema_mismatch', asked);
    if (
      !labels.includes(answer.choice) ||
      !Object.keys(answer.probabilities).every((label) => labels.includes(label))
    ) {
      return this.#fellBack(request, 'invalid_choice', asked);
    }
    const probabilities = Object.fromEntries(
      labels.map((label) => [decision.options[label]!, answer.probabilities[label] ?? 0]),
    );
    const ids = labels.map((label) => decision.options[label]!);
    if (!ids.every((id) => enabled.some((action) => action.id === id))) {
      return this.#fellBack(request, 'invalid_choice', asked);
    }
    // The log and the demo detail name a Deal Card by its decision point, like every other question.
    const loggedName = question === 'deal' ? 'deal_response' : question;
    const event = (choice: string, extra: Partial<JevDecisionEvent>): JevDecisionEvent => ({
      requestId: result!.requestId ?? null,
      model: result!.model,
      questionId: loggedName,
      choice,
      probabilities,
      confidence: answer.confidence,
      sampled: null,
      fallbackReason: null,
      ...extra,
    });
    const detailOf = (): DecisionDetail => ({
      questionId: loggedName,
      confidence: answer.confidence,
      options: ids.map((id) => ({ id, probability: probabilities[id]! })),
    });
    if (request.difficulty === 'easy') {
      const draw = request.rng.int(SAMPLE_RANGE);
      const choice = sample(ids, probabilities, draw);
      if (choice === undefined) return this.#fellBack(request, 'invalid_choice', asked);
      return jevDecision(choice, asked.requests, [event(choice, { sampled: draw })], detailOf());
    }
    // Normal: the highest-probability option; ties keep the engine's order.
    const top = ids.reduce((best, id) => (probabilities[id]! > probabilities[best]! ? id : best));
    const fallback = decideWithFallback({
      personality,
      observation,
      legalActions,
      rng: request.rng,
      facts: facts.policy,
      jev: { choice: top, probabilities, confidence: answer.confidence },
      confidenceFloor: confidenceFloor(question, labels.length, this.#config),
    });
    const choice = fallback.choice as string;
    if (fallback.fallbackReason === null) {
      return jevDecision(choice, asked.requests, [event(choice, {})], detailOf());
    }
    return {
      choice,
      source: 'fallback',
      fallbackReason: 'low_confidence',
      requests: asked.requests,
      events: [event(choice, { fallbackReason: 'low_confidence' })],
    };
  }

  async #decideSell(request: DecideRequest, log: DecisionLog): Promise<OrchestratorDecision> {
    const { observation, legalActions, personality, facts } = request;
    const sales = legalActions.enabled.filter((action) => action.kind === 'sell');
    if (sales.length === 0) return policyDecision(request, 'auto', null);
    // Spec §5.6: the last Sell Phase sells everything unless a Gym follows; Jev is not asked.
    if (lastSellChoice(observation, legalActions.enabled) !== undefined) {
      return policyDecision(request, 'auto', null);
    }
    if (!facts.sell) {
      return policyDecision(request, 'fallback', this.#blocked(request.turnKey) ?? 'missing_facts');
    }
    const blocked = this.#blocked(request.turnKey);
    if (blocked) return policyDecision(request, 'fallback', blocked);
    const left = this.#config.requestsPerTurn - this.#quota.requests(request.turnKey);
    const { requests, fallbackIds } = buildSellQuestions(
      observation,
      facts.sell,
      personality,
      left,
    );
    if (requests.length === 0) return policyDecision(request, 'auto', null);
    const asked = await this.#askAll(request, requests, log);
    if (!('results' in asked)) return this.#fellBack(request, asked.fallbackReason, asked);
    const answers: Record<string, JevAnswer> = {};
    const events: JevDecisionEvent[] = [];
    const sellOptions: DecisionDetail['options'] = [];
    for (const [index, sellRequest] of requests.entries()) {
      const result = asked.results[index]!;
      for (const label of Object.keys(sellRequest.questions)) {
        const answer = result.answers[label];
        if (answer?.type !== 'noul') return this.#fellBack(request, 'schema_mismatch', asked);
        const sell = decideSales({ [label]: answer }, personality).length > 0;
        sellOptions.push({ id: sellRequest.options[label]!, probability: answer.noul });
        events.push({
          requestId: result.requestId ?? null,
          model: result.model,
          questionId: label,
          choice: String(sell),
          probabilities: { true: answer.noul, false: 1 - answer.noul },
          confidence: null,
          sampled: null,
          fallbackReason: null,
        });
      }
      Object.assign(answers, sellAnswers(sellRequest, result.answers));
    }
    // Pokémon over the request budget follow the fallback policy's sale rule (§5.3).
    const overBudget = fallbackIds.filter(
      (id) => saleDesire(observation, id, facts.policy ?? {}) >= personality.sellThreshold,
    );
    const sellUids = [...decideSales(answers, personality), ...overBudget];
    const choice = sellChoice(legalActions.enabled, sellUids);
    if (choice === undefined) return this.#fellBack(request, 'invalid_choice', asked);
    // A Noul answer has no confidence of its own, so the sale detail carries none (never computed).
    return jevDecision(choice, asked.requests, events, {
      questionId: 'sell',
      confidence: null,
      options: sellOptions,
    });
  }

  /**
   * A reason no request may go out now: the kill switch, the spend cap or daily budget, the game's
   * token budget or the turn limit.
   */
  #blocked(turnKey: string): OrchestratorFallbackReason | undefined {
    if (!jevEnabled()) return 'disabled';
    if (this.#spendGuardTrips()) return 'budget_exceeded';
    if (this.usage.inputTokensCommitted() >= this.#config.inputTokensPerGame) return 'token_budget';
    if (this.#quota.requests(turnKey) >= this.#config.requestsPerTurn) return 'request_limit';
    return undefined;
  }

  /**
   * Whether the spend guard stops a request now. A guard that throws counts as tripped: with the
   * spend unknown no request goes out, and the policy decides (spec §9); the error's class is
   * logged, never its message.
   */
  #spendGuardTrips(): boolean {
    try {
      return this.#usage?.budgetExceeded() ?? false;
    } catch (error) {
      warnLedgerFailed('The spend guard failed; the fallback decides', error);
      return true;
    }
  }

  /**
   * Holds the estimated cost of one request before it goes out (spec §9). `undefined` when there
   * is no recorder or it does not reserve; `null` when the request must not go out, including when
   * the guard throws.
   */
  #reserveSpend(): (() => void) | null | undefined {
    const usage = this.#usage;
    if (!usage?.reserve) return undefined;
    try {
      return usage.reserve();
    } catch (error) {
      warnLedgerFailed('The spend guard failed; the fallback decides', error);
      return null;
    }
  }

  /**
   * Sends each request in turn under one decision deadline. Any unusable result, a late answer or
   * a revision that moved while waiting discards every answer of the decision.
   */
  async #askAll(
    request: DecideRequest,
    asks: readonly JevRequest[],
    log: DecisionLog,
    deadlineMs = this.#decisionMs,
  ): Promise<Asked> {
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), deadlineMs);
    const expired = new Promise<undefined>((resolve) =>
      deadline.signal.addEventListener('abort', () => resolve(undefined), { once: true }),
    );
    const results: JevSuccess[] = [];
    let requests = 0;
    try {
      for (const { state, questions } of asks) {
        if (this.#quota.requests(request.turnKey) >= this.#config.requestsPerTurn) {
          return { fallbackReason: 'request_limit', requests };
        }
        // Each request of a batch is checked again: earlier ones, and other decisions' requests in flight, count.
        if (this.usage.inputTokensCommitted() >= this.#config.inputTokensPerGame) {
          return { fallbackReason: 'token_budget', requests };
        }
        // Reserved before the call and settled after, so decisions that run at once cannot all pass the cap (§9).
        const release = this.#reserveSpend();
        if (release === null) return { fallbackReason: 'budget_exceeded', requests };
        if (this.#window && !this.#window.take()) {
          release?.();
          return { fallbackReason: 'request_limit', requests };
        }
        this.#quota.reserve(request.turnKey);
        const releaseTokens = this.usage.hold();
        requests++;
        let call: Promise<JevResult>;
        try {
          call = this.#client.ask({ state, questions }, { decisionSignal: deadline.signal });
        } catch (error) {
          release?.();
          releaseTokens();
          throw error;
        }
        // A late or unusable answer still counts its tokens against the game's budget. The tokens
        // are recorded and the hold on them given back in one step, so they are never counted twice.
        const settled = call.then(
          (result) => {
            try {
              this.usage.record(result);
            } catch (error) {
              warnJevRejected(error);
            } finally {
              releaseTokens();
            }
          },
          (error: unknown) => {
            warnJevRejected(error);
            releaseTokens();
          },
        );
        this.#logRequest(call, log, release);
        // §5.6: return at the deadline even if the client does not, and never apply an answer
        // that lands after it, even a valid one.
        const result = await Promise.race([call, expired]);
        if (result === undefined || deadline.signal.aborted) {
          return { fallbackReason: 'timeout', requests };
        }
        // An answer in hand is settled before the next request of the batch is checked against
        // the game's token cap; one that lands after the deadline settles on its own.
        await settled;
        if (!result.ok) return { fallbackReason: result.fallbackReason, requests };
        results.push(result);
      }
    } finally {
      clearTimeout(timer);
    }
    const revision = request.observation.public.stateRevision;
    if ((request.currentRevision?.() ?? revision) !== revision) {
      return { fallbackReason: 'revision_mismatch', requests };
    }
    return { results, requests };
  }

  /** Spec §9: one usage line per request that went out, written once its decision returns. */
  #logRequest(call: Promise<JevResult>, log: DecisionLog, release?: () => void): void {
    const usage = this.#usage;
    if (!usage) return;
    const time = new Date().toISOString();
    const sent = performance.now();
    // A rejected call is logged where it is made; it has no usage to write.
    const answered = call.then(
      (result) => ({ result, latencyMs: Math.round(performance.now() - sent) }),
      () => undefined,
    );
    void Promise.all([answered, log.finished])
      .then(([answer, decisionMs]) => {
        if (!answer) return;
        const { result, latencyMs } = answer;
        const billed = billedUsage(result);
        if (!billed) return;
        usage.record({
          time,
          gameId: this.#gameId,
          requestId: result.ok ? (result.requestId ?? null) : null,
          model: result.ok ? result.model : resolveJevModel(),
          inputTokens: billed.inputTokens,
          outputTokens: billed.outputTokens,
          latencyMs,
          status: result.ok ? 'ok' : result.fallbackReason,
          turnKey: log.turnKey,
          decision: log.decision,
          decisionMs,
          ...(billed.estimated && { estimated: true }),
        });
      })
      .catch((error: unknown) => {
        warnLedgerFailed('Could not write the Jev usage log', error);
      })
      // The line, or the lack of one, replaces the estimate held for this request.
      .finally(() => release?.());
  }

  #fellBack(
    request: DecideRequest,
    reason: OrchestratorFallbackReason,
    asked: Asked,
  ): OrchestratorDecision {
    const decision = policyDecision(request, 'fallback', reason);
    const [first] = 'results' in asked ? asked.results : [];
    decision.events[0] = {
      ...decision.events[0]!,
      requestId: first?.requestId ?? null,
      model: first?.model ?? null,
    };
    return { ...decision, requests: asked.requests };
  }
}

/** Easy: the option whose share of the probability mass holds `draw` out of 2^32. */
function sample(
  ids: readonly string[],
  probabilities: Readonly<Record<string, number>>,
  draw: number,
): string | undefined {
  const total = ids.reduce((sum, id) => sum + probabilities[id]!, 0);
  if (!(total > 0)) return undefined;
  let target = (draw / SAMPLE_RANGE) * total;
  for (const id of ids) {
    if (target < probabilities[id]!) return id;
    target -= probabilities[id]!;
  }
  return ids.findLast((id) => probabilities[id]! > 0);
}

function jevDecision(
  choice: PolicyChoice,
  requests: number,
  events: JevDecisionEvent[],
  detail?: DecisionDetail,
): OrchestratorDecision {
  return {
    choice,
    source: 'jev',
    fallbackReason: null,
    requests,
    events,
    ...(detail && { detail }),
  };
}

/** The fallback policy's choice, logged as one event for the decision point. */
function policyDecision(
  request: DecideRequest,
  source: Exclude<DecisionSource, 'jev'>,
  fallbackReason: OrchestratorFallbackReason | null,
): OrchestratorDecision {
  const { observation, legalActions, rng, facts, personality } = request;
  const choice = new FallbackPolicy(personality).decide(
    observation,
    legalActions,
    rng,
    facts.policy,
  );
  return {
    choice,
    source,
    fallbackReason,
    requests: 0,
    events: [
      {
        requestId: null,
        model: null,
        questionId: request.decisionPoint ?? observation.public.phase.kind,
        choice: typeof choice === 'string' ? choice : `sell:${choice.sellUids.join('+')}`,
        probabilities: null,
        confidence: null,
        sampled: null,
        fallbackReason,
      },
    ],
  };
}

/** Invalid outputs are answers Jev returned that could not be used (§5.6 metrics). */
const INVALID_OUTPUTS: ReadonlySet<OrchestratorFallbackReason> = new Set([
  'schema_mismatch',
  'invalid_choice',
]);

/**
 * Counts over decisions for the §5.6 metrics: `decisions` that reached a Jev decision point (not
 * `auto`), `requests` sent, `invalid_outputs`, and `fallback:<reason>` per cause.
 */
export class DecisionStats {
  readonly #counts: Record<string, number> = { decisions: 0, requests: 0, invalid_outputs: 0 };

  record(decision: OrchestratorDecision): void {
    this.#counts.requests! += decision.requests;
    if (decision.source === 'auto') return;
    this.#counts.decisions! += 1;
    const reason = decision.fallbackReason;
    if (reason === null) return;
    this.#counts[`fallback:${reason}`] = (this.#counts[`fallback:${reason}`] ?? 0) + 1;
    if (INVALID_OUTPUTS.has(reason)) this.#counts.invalid_outputs! += 1;
  }

  counts(): Record<string, number> {
    return { ...this.#counts };
  }
}

export interface DecisionRates {
  decisions: number;
  requests: number;
  /** Unusable Jev answers per request sent; apart from `illegalAppliedActionCount` (§5.6). */
  invalidOutputRate: number;
  /** Fallback decisions per decision, overall and by cause. */
  fallbackRate: { total: number; byCause: Record<string, number> };
}

const rate = (count: number, total: number) =>
  total === 0 ? 0 : Math.round((count / total) * 10_000) / 10_000;

/** The §5.6 rates from `DecisionStats` counts, which may be summed over seats and games first. */
export function decisionRates(counts: Readonly<Record<string, number>>): DecisionRates {
  const decisions = counts.decisions ?? 0;
  const requests = counts.requests ?? 0;
  const byCause: Record<string, number> = {};
  let fallbacks = 0;
  for (const [key, count] of Object.entries(counts)) {
    if (!key.startsWith('fallback:')) continue;
    fallbacks += count;
    byCause[key.slice('fallback:'.length)] = rate(count, decisions);
  }
  return {
    decisions,
    requests,
    invalidOutputRate: rate(counts.invalid_outputs ?? 0, requests),
    fallbackRate: { total: rate(fallbacks, decisions), byCause },
  };
}
