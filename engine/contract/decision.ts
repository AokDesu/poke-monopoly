import { z } from 'zod';
import {
  actionIdSchema,
  dealFactsSchema,
  gameIdSchema,
  instanceIdSchema,
  legalActionSchema,
  MAX_SELL_UIDS,
  observationSchema,
  turnKeySchema,
} from './schema.ts';

// The AI decision endpoint's wire contract (spec §5.2, §6 item 2, §9): types and schemas only,
// so web/ and ai/ share it without importing each other.

const id = z.string().min(1);
const count = z.int().nonnegative();
const chance = z.number().min(0).max(1);

export const decisionPointSchema = z.enum([
  'strategy',
  'encounter',
  'sell',
  // Responder decisions (§4.8, §6 item 2): asked of the engine's pending-decision seat, which is not
  // always the active one.
  'promise_response',
  'deal_response',
  // Battle decisions (§4.4, §5.3, #56 C3): also asked of the engine's pending-decision seat. The
  // PvP defender answers `pvp_response`, a seat with an open Ability window (a battle window or a
  // Pickpocket reaction) answers `ability_window`, and the winner answers `reward`.
  'pvp_response',
  'ability_window',
  'reward',
]);
/** The decision points a pending responder answers, rather than the active seat's own phase. */
export const responderDecisionPointSchema = z.enum(['promise_response', 'deal_response']);
/** The decision points a battle's pending seat answers (§4.4, §5.3), told apart by the observed phase. */
export const battleDecisionPointSchema = z.enum(['pvp_response', 'ability_window', 'reward']);
/** The action kinds each battle decision offers, and nothing else. */
const battleActionKinds: Readonly<
  Record<'pvp_response' | 'ability_window' | 'reward', readonly string[]>
> = {
  pvp_response: ['respond_pvp'],
  ability_window: ['activate_ability', 'skip'],
  reward: ['choose_reward'],
};
/** The decision point a pending question (`own.pendingResponse.kind`) is answered at. */
const responderPointOfPending: Readonly<Record<string, DecisionPoint | undefined>> = {
  promise_offer: 'promise_response',
  deal: 'deal_response',
};
/** The action kinds each responder point offers: a promise answers `respond`; a Deal Card (§4.8) answers or counters. */
const responderActionKinds: Readonly<
  Record<z.infer<typeof responderDecisionPointSchema>, readonly string[]>
> = { promise_response: ['respond'], deal_response: ['respond_deal', 'counter_deal'] };
/**
 * An outcome may also name the Shop, which has no Jev question (spec §5.3) but whose decision the
 * log still records, as a non-Jev decision (§6 item 8). A request names it through the Shop's own
 * additive schema.
 */
export const outcomeDecisionPointSchema = z.enum([...decisionPointSchema.options, 'shop']);
export const difficultySchema = z.enum(['easy', 'normal', 'hard']);

// `legalActionSchema` strips unknown top-level keys; the strict outer shape rejects them instead.
const enabledActionSchema = z
  .strictObject({ id, kind: id, payload: z.unknown() })
  .pipe(legalActionSchema);

/** Engine-computed numbers; ai/ turns them into buckets and never computes its own. */
export const decisionFactsSchema = z.strictObject({
  catchOdds: z
    .array(
      z.strictObject({
        ballType: z.enum(['poke', 'great', 'ultra']),
        needed: z.int(),
        successFaces: z.int().min(0).max(6),
        probability: z.number().min(0).max(1),
        percent: z.int().min(0).max(100),
      }),
    )
    .optional(),
  /**
   * The Sell Phase's engine prices, one row per Pokémon on the team (spec §4.7, §5.4): `saleFacts`
   * from the engine, never client arithmetic. ai/ turns them into named buckets for Jev's Sell
   * Nouls and into the fallback policy's sale values; missing or partial rows are not used.
   */
  sell: z
    .array(
      z.strictObject({
        instanceId: id,
        salePrice: count,
        classBonusAlone: count,
        classBonusTogether: count,
        saleValue: count,
        keepValue: count,
      }),
    )
    .max(64)
    .optional(),
  /**
   * The engine's buckets for a pending deal, for the AI answering it (spec §4.8, §5.4): the value it gives and
   * receives, the concession it would make and the budget it has left, as named buckets and never numbers.
   * `dealFacts` from the engine; ai/ passes them on and computes nothing.
   */
  deal: dealFactsSchema.optional(),
  /**
   * A pending PvP or Gym battle's chances (spec §4.4, §5.3), from the engine's `battlePreview` or
   * `challengeOdds` for the asked seat, and never computed by ai/. They are the challenger's (the
   * PvP attacker's, the Gym challenger's) as the engine gives them; ai/ reads the asked seat's own
   * side from its observation, and turns them into named buckets for Jev. `choices` is the same
   * for each open Ability activation, by its action ID. A viewer's own window only.
   */
  battle: z
    .strictObject({
      kind: z.enum(['pvp', 'gym']),
      win: chance,
      tie: chance,
      loss: chance,
      choices: z
        .array(z.strictObject({ id, win: chance, tie: chance, loss: chance }))
        .max(64)
        .optional(),
    })
    .optional(),
});

/**
 * Why a battle decision point does not match what its seat observes, or undefined when it does:
 * the PvP defender answers a response, the seat whose window is open answers an Ability window
 * (including a private Pickpocket reaction), and the winner answers the reward (§4.4, Appendix C.3).
 */
function battleDecisionIssue(request: {
  seatIndex: number;
  decisionPoint: string;
  observation: z.infer<typeof observationSchema>;
}): string | undefined {
  const { observation, seatIndex } = request;
  const { phase } = observation.public;
  const battle = phase.kind === 'pvp' || phase.kind === 'gym' ? phase.battle : undefined;
  if (request.decisionPoint === 'pvp_response') {
    return phase.kind === 'pvp' &&
      phase.battle.step === 'response' &&
      phase.battle.defenderSeatIndex === seatIndex
      ? undefined
      : 'Must be the challenged seat answering a pending PvP challenge';
  }
  if (request.decisionPoint === 'reward') {
    const winner = observation.public.players.find(
      (player) => battle?.step === 'reward' && player.actorId === battle.request.winnerId,
    );
    return winner?.seatIndex === seatIndex
      ? undefined
      : 'Must be the winner choosing a pending battle reward';
  }
  const open =
    observation.own.pickpocketReaction === true ||
    (phase.kind === 'pvp' &&
      ((phase.battle.step === 'attacker_window' && phase.battle.attackerSeatIndex === seatIndex) ||
        (phase.battle.step === 'defender_window' &&
          phase.battle.defenderSeatIndex === seatIndex))) ||
    (phase.kind === 'gym' &&
      phase.battle.step === 'window' &&
      observation.public.activeSeatIndex === seatIndex);
  return open ? undefined : 'Must be the seat whose Ability window is open';
}

export const decisionRequestSchema = z
  .strictObject({
    gameId: gameIdSchema,
    seatIndex: count,
    decisionPoint: decisionPointSchema,
    stateRevision: count,
    /** The AI seat's role-scoped observation from `observe()`, never the full game state. */
    observation: observationSchema,
    enabledActions: z.array(enabledActionSchema).min(1),
    facts: decisionFactsSchema,
    difficulty: difficultySchema,
    personalityId: id,
    turnKey: turnKeySchema,
  })
  .superRefine((request, ctx) => {
    const { observation } = request;
    if (observation.own.seatIndex !== request.seatIndex) {
      ctx.addIssue({ code: 'custom', path: ['seatIndex'], message: 'Must match the observation' });
    }
    if (observation.public.stateRevision !== request.stateRevision) {
      ctx.addIssue({
        code: 'custom',
        path: ['stateRevision'],
        message: 'Must match the observation',
      });
    }
    if (responderDecisionPointSchema.safeParse(request.decisionPoint).success) {
      // Only the pending-decision seat may be asked: the responder of the question it is part of.
      const pending = observation.own.pendingResponse;
      if (
        !pending ||
        pending.responderSeatIndex !== request.seatIndex ||
        responderPointOfPending[pending.kind] !== request.decisionPoint
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['decisionPoint'],
          message: 'Must be the pending responder answering its own question',
        });
      }
      const kinds =
        responderActionKinds[request.decisionPoint as keyof typeof responderActionKinds];
      if (request.enabledActions.some((action) => !kinds.includes(action.kind))) {
        ctx.addIssue({
          code: 'custom',
          path: ['enabledActions'],
          message: 'A responder decision offers only its own answer actions',
        });
      }
      // The proposer's confirm or cancel (stage accepted or countered) is the human's, never asked of an AI.
      if (pending?.kind === 'deal' && pending.stage !== 'proposed') {
        ctx.addIssue({
          code: 'custom',
          path: ['decisionPoint'],
          message: 'Only a proposed Deal Card is answered by the AI',
        });
      }
    } else if (battleDecisionPointSchema.safeParse(request.decisionPoint).success) {
      const issue = battleDecisionIssue(request);
      if (issue) ctx.addIssue({ code: 'custom', path: ['decisionPoint'], message: issue });
      const allowed = battleActionKinds[request.decisionPoint as keyof typeof battleActionKinds];
      if (request.enabledActions.some((action) => !allowed.includes(action.kind))) {
        ctx.addIssue({
          code: 'custom',
          path: ['enabledActions'],
          message: `A ${request.decisionPoint} decision offers only ${allowed.join(' and ')} actions`,
        });
      }
    } else if (observation.public.phase.kind !== request.decisionPoint) {
      ctx.addIssue({
        code: 'custom',
        path: ['decisionPoint'],
        message: 'Must match the observed phase',
      });
    }
    const ids = request.enabledActions.map((action) => action.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['enabledActions'], message: 'IDs must be unique' });
    }
  });

/** Why the answer came from the fallback policy rather than Jev (spec §3.1, §5.6). */
export const decisionFallbackReasonSchema = z.enum([
  'timeout',
  'rate_limited',
  'server_error',
  'auth',
  'network',
  'schema_mismatch',
  'disabled',
  'budget_exceeded',
  'missing_key',
  'not_an_option',
  'decider_error',
  'stub',
  // The orchestrator's own reasons (spec §5.6, §9), beyond the client's failures above.
  'invalid_choice',
  'revision_mismatch',
  'low_confidence',
  'request_limit',
  'token_budget',
  'missing_facts',
  // No Jev question was asked (one legal action, or a phase with none such as the Shop), so the
  // fallback policy chose. It is not a fallback in the §5.6 metrics.
  'auto',
]);

/**
 * The detail of a Jev decision for the demo's "What Jev chose" panel (spec §11 step 3, issue #220):
 * Jev's probability for each option, its confidence and the question it answered. Option IDs are
 * the request's own action IDs; at the Sell Phase, where Jev answers one yes/no question per
 * Pokémon, they are the Pokémon's instance IDs and each probability is that Pokémon's chance of
 * being sold. The numbers are copied from Jev's answer, never computed.
 */
export const decisionDetailSchema = z.strictObject({
  questionId: id,
  /** Null at the Sell Phase: Jev's yes/no answers carry no confidence, and none is computed. */
  confidence: z.number().min(0).max(1).nullable(),
  options: z
    .array(z.strictObject({ id, probability: z.number().min(0).max(1) }))
    .min(1)
    .max(255),
});

const telemetry = {
  source: z.enum(['jev', 'fallback']),
  fallbackReason: decisionFallbackReasonSchema.optional(),
  requestId: id,
  latencyMs: count,
  /** Only a Jev answer from a server in demo mode carries it (spec §1: it shows private options). */
  detail: decisionDetailSchema.optional(),
};

/**
 * Only IDs, telemetry and, in demo mode, the optional `detail` numbers: never Jev's response body
 * or any part of the key (spec §9).
 */
export const decisionResponseSchema = z
  .union([
    z.strictObject({ choice: id, ...telemetry }),
    z.strictObject({ sellUids: z.array(id), ...telemetry }),
  ])
  .refine(
    (response) => (response.source === 'fallback') === (response.fallbackReason !== undefined),
    {
      message: 'A fallback names its reason; a Jev answer has none',
    },
  )
  .refine((response) => response.source === 'jev' || response.detail === undefined, {
    message: 'Only a Jev answer carries a detail',
  });

/**
 * `POST /api/ai/outcome` (spec §6.8): what the browser actually applied for one decision, which is
 * the server's answer only when that arrived in time. IDs only; it names the decision by the
 * request's own identifiers and carries the answer and the reason the browser used.
 */
const outcomeBase = {
  gameId: gameIdSchema,
  seatIndex: count,
  turnKey: turnKeySchema,
  stateRevision: count,
  decisionPoint: outcomeDecisionPointSchema,
  source: z.enum(['jev', 'fallback']),
  fallbackReason: decisionFallbackReasonSchema.optional(),
};
/**
 * One object that holds either answer, not a union of two shapes: a union whose branches both fail
 * reports one root-level `invalid_union` issue (zod 4.6.7), so an over-long `sellUids` would be
 * refused with an empty path. Here each limit is its own field's check and names its field; the
 * parsed outcome is still the one shape or the other.
 */
export const decisionOutcomeSchema = z
  .strictObject({
    choice: actionIdSchema.optional(),
    sellUids: z.array(instanceIdSchema).max(MAX_SELL_UIDS).optional(),
    ...outcomeBase,
  })
  .refine((outcome) => (outcome.choice === undefined) !== (outcome.sellUids === undefined), {
    message: 'Exactly one of choice and sellUids',
    path: ['choice'],
  })
  .refine((outcome) => (outcome.source === 'fallback') === (outcome.fallbackReason !== undefined), {
    message: 'A fallback names its reason; a Jev answer has none',
  })
  .transform(({ choice, sellUids, ...base }) =>
    choice !== undefined ? { choice, ...base } : { sellUids: sellUids!, ...base },
  );

/**
 * The identifiers of a `/decide` request the server refused (429), read from its body so the
 * refusal is kept for that game's decision and no other (spec §6.8). Only these fields are read,
 * with the same limits as an outcome's; anything else the body holds is dropped, never kept.
 */
export const refusedDecisionSchema = z.object({
  gameId: outcomeBase.gameId,
  seatIndex: outcomeBase.seatIndex,
  turnKey: outcomeBase.turnKey,
  stateRevision: outcomeBase.stateRevision,
  decisionPoint: outcomeBase.decisionPoint,
});

const statusReason = z.enum(['disabled', 'budget_exceeded', 'missing_key']);

/** The speech writer's state for the "Voice off" badge (spec §9 Haiku kill switch and caps). */
export const speechStatusSchema = z.strictObject({
  enabled: z.boolean(),
  reason: statusReason.nullable(),
});

/**
 * `GET /api/ai/status`, for the "Backup bot mode" and "Voice off" badges (spec §9 kill switches
 * and spend caps).
 */
export const aiStatusSchema = z.strictObject({
  jevEnabled: z.boolean(),
  backupOnly: z.boolean(),
  reason: statusReason.nullable(),
  speech: speechStatusSchema,
  /** The server's demo switch (spec §3); the browser never sets or derives it. */
  demo: z.boolean(),
});

export type DecisionPoint = z.infer<typeof decisionPointSchema>;
export type Difficulty = z.infer<typeof difficultySchema>;
export type DecisionFacts = z.infer<typeof decisionFactsSchema>;
export type DecisionRequest = z.infer<typeof decisionRequestSchema>;
export type DecisionFallbackReason = z.infer<typeof decisionFallbackReasonSchema>;
export type DecisionResponse = z.infer<typeof decisionResponseSchema>;
export type DecisionDetail = z.infer<typeof decisionDetailSchema>;
export type DecisionOutcome = z.infer<typeof decisionOutcomeSchema>;
export type AiStatus = z.infer<typeof aiStatusSchema>;
/** The Jev half of the status, which the decider needs; the speech half is the Haiku client's. */
export type JevStatus = Omit<AiStatus, 'speech' | 'demo'>;
export type SpeechStatus = z.infer<typeof speechStatusSchema>;
