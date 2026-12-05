import { GameQuota, ORCHESTRATOR_CONFIG, type OrchestratorConfig } from './orchestrator.ts';
import { warnLedgerFailed, type UsageRecorder } from './jev/spend.ts';
import type { RequestWindow } from './jev/window.ts';

/**
 * How many games the book tracks. A game past it is refused (never shared with another game, never
 * given a fresh budget) until the server restarts. A tracked game costs a few hundred bytes, and
 * only a request that passes every check (the spend guard and the server-wide window included)
 * adds one, so the book reaches this only after thousands of admitted requests under invented IDs;
 * no honest session comes near it (spec §9, #64).
 */
export const MAX_TRACKED_GAMES = 10_000;

/**
 * The games' lifetime accounting (§9): one `GameQuota` per game ID, kept for as long as the server
 * runs and never evicted, so a game cannot reset its own limits, and no game shares another's
 * (turn keys such as `5:1` are the same in every game). The IDs are the browser's to choose, so a
 * lookup never adds a game: an unseen ID gets a quota that joins the book only when its first
 * request is counted, in the same synchronous step that checks the book's room, the turn and token
 * limits, the spend guard and the window. A request any of those refuses leaves nothing behind, so
 * refused requests cannot fill the book or use a slot an honest game needs; past `max` games a new
 * ID is refused until the server restarts. Until then the ID's one quota is shared by every route
 * that asks, so the first of them to be counted is not the only one that may be (a Hard decision
 * rolling out while a chat reply or gate check for the same new game is admitted).
 */
export class QuotaBook {
  readonly #games = new Map<string, GameQuota>();
  /**
   * Quotas handed out for IDs not yet in the book, one per ID, so a decision, a chat reply and a
   * gate check for the same new game count against one quota whichever of them is counted first.
   * Bounded by `max`, least recently asked first: a quota that falls out only stops being shared.
   */
  readonly #waiting = new Map<string, GameQuota>();
  readonly #max: number;

  constructor(max: number = MAX_TRACKED_GAMES) {
    this.#max = max;
  }

  /** The game's quota; for an ID the book has not seen, a quota that is not in the book until it counts a request. */
  for(gameId: string): GameQuota {
    const found = this.#games.get(gameId);
    if (found) return found;
    const waiting = this.#waiting.get(gameId);
    if (waiting) {
      this.#waiting.delete(gameId);
      this.#waiting.set(gameId, waiting);
      return waiting;
    }
    const quota: GameQuota = new GameQuota({
      // Still unseen (another quota for the ID may have joined meanwhile) and room for one more.
      open: () => !this.#games.has(gameId) && this.#games.size < this.#max,
      commit: () => {
        this.#waiting.delete(gameId);
        this.#games.set(gameId, quota);
      },
    });
    this.#waiting.set(gameId, quota);
    for (const oldest of this.#waiting.keys()) {
      if (this.#waiting.size <= this.#max) break;
      this.#waiting.delete(oldest);
    }
    return quota;
  }

  /** Whether the book holds this game. */
  has(gameId: string): boolean {
    return this.#games.has(gameId);
  }

  /** How many games are in the book. */
  get size(): number {
    return this.#games.size;
  }
}

/** Why a Jev request may not go out, in the orchestrator's own words. */
export type AdmissionRefusal = 'budget_exceeded' | 'request_limit' | 'token_budget';

/** `release` gives back the spend estimate and the token hold; call it once the usage line is written and the usage recorded. */
export type Admitted = { quota: GameQuota; release: () => void };

export interface AdmissionOptions {
  usage: () => UsageRecorder | undefined;
  quotas?: QuotaBook;
  /** The server-wide Jev window; none means no window (the sim, fakes). */
  window?: RequestWindow;
  config?: OrchestratorConfig;
}

/**
 * Spec §9: the caps a Jev decision has, for the requests the orchestrator does not make (a chat
 * reply, a table-talk gate check): the turn's request limit, the game's token budget, the spend
 * guard with its estimate held until the usage line is written, and the server-wide window. A
 * spend guard that throws refuses the request (class logged, never the message).
 */
export class JevAdmission {
  readonly #usage: () => UsageRecorder | undefined;
  readonly #quotas: QuotaBook;
  readonly #window: RequestWindow | undefined;
  readonly #config: OrchestratorConfig;

  constructor({
    usage,
    quotas = new QuotaBook(),
    window,
    config = ORCHESTRATOR_CONFIG,
  }: AdmissionOptions) {
    this.#usage = usage;
    this.#quotas = quotas;
    this.#window = window;
    this.#config = config;
  }

  /** Reserves one request for this game's turn, or says why not; call `release` once its usage line is written. */
  admit(gameId: string, turnKey: string): Admitted | { reason: AdmissionRefusal } {
    const quota = this.#quotas.for(gameId);
    if (quota.requests(turnKey) >= this.#config.requestsPerTurn) return { reason: 'request_limit' };
    if (quota.meter.inputTokensCommitted() >= this.#config.inputTokensPerGame) {
      return { reason: 'token_budget' };
    }
    let release: (() => void) | null | undefined;
    try {
      const usage = this.#usage();
      release = usage?.reserve ? usage.reserve() : usage?.budgetExceeded() ? null : undefined;
    } catch (error) {
      warnLedgerFailed('The spend guard failed; the fallback decides', error);
      release = null;
    }
    if (release === null) return { reason: 'budget_exceeded' };
    if (this.#window && !this.#window.take()) {
      release?.();
      return { reason: 'request_limit' };
    }
    quota.reserve(turnKey);
    const releaseTokens = quota.meter.hold();
    return {
      quota,
      release: () => {
        releaseTokens();
        release?.();
      },
    };
  }
}
