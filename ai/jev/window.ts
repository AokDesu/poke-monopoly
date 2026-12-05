/**
 * Spec §9, #64: server-wide operational limits on paid requests, one window per provider. They are
 * not game limits and change no §9 number (3 requests per AI turn, 600k input tokens per game,
 * Haiku's 150 calls and 200,000 tokens per game, the THB caps). Per-game and per-turn counts are
 * keyed on IDs the browser chooses, so a client that invents a new ID gets a fresh count there;
 * this window is the bound it cannot dodge. A normal game sends far fewer: about 140 Jev requests
 * over several minutes, and at most 20 Haiku calls a minute (one in flight, a 3 s deadline).
 */
export const SERVER_LIMITS = Object.freeze({
  windowMs: 60_000,
  /** Jev requests (decisions, chat replies and manipulation-gate checks) per window, all games. */
  jevRequestsPerWindow: 300,
  /** Haiku calls per window, all games. */
  haikuCallsPerWindow: 60,
  /** Every `/api/ai/*` request that passes the same-origin check, per window, all routes (#64). */
  apiRequestsPerWindow: 1_200,
});

/** Milliseconds on a clock that a wall-clock correction (NTP, a manual change) cannot move, so a window is never shortened or stretched. */
export const monotonicNow = (): number => performance.now();

/**
 * A place held in a `RequestWindow` for one request. It counts against the window from `reserve`,
 * but takes its timestamp only at `commit`, the moment the request actually goes out; `release`
 * gives it back if the request never does. Each is settled once: a second call does nothing, and
 * one reservation never frees or commits another's. A request whose client then reports that it
 * sent nothing is `refund`ed: its own committed time leaves the window, and no other request's.
 */
export interface WindowReservation {
  commit(): void;
  release(): void;
  refund(): void;
}

/** One request counted at its send time; the object is the reservation's own handle on it. */
interface Sent {
  at: number;
}

/** At most `max` requests in any `windowMs`: those sent, counted at their send time, plus those reserved and not yet settled. */
export class RequestWindow {
  readonly #times: Sent[] = [];
  readonly #max: number;
  readonly #windowMs: number;
  readonly #now: () => number;
  readonly #label: string;
  #pending = 0;
  #refusing = false;

  constructor(
    max: number,
    windowMs: number = SERVER_LIMITS.windowMs,
    now = monotonicNow,
    label = 'server',
  ) {
    this.#max = max;
    this.#windowMs = windowMs;
    this.#now = now;
    this.#label = label;
  }

  /**
   * Holds a place for a request that is about to be prepared; `undefined` (and nothing held) when
   * the window already holds `max` sent and reserved requests. Commit it as the request goes out.
   */
  reserve(): WindowReservation | undefined {
    this.#prune(this.#now());
    if (this.#times.length + this.#pending >= this.#max) {
      // Once per episode, so an operator can tell a window that filled from a stream of refusals;
      // no ID, state or request text, and never counted.
      if (!this.#refusing) {
        this.#refusing = true;
        console.warn(
          `The ${this.#label} request window is full; requests fall back until it clears.`,
        );
      }
      return undefined;
    }
    this.#refusing = false;
    this.#pending += 1;
    let settled = false;
    let sent: Sent | undefined;
    return {
      commit: () => {
        if (settled) return;
        settled = true;
        this.#pending -= 1;
        const now = this.#now();
        this.#prune(now);
        sent = { at: now };
        this.#times.push(sent);
      },
      release: () => {
        if (settled) return;
        settled = true;
        this.#pending -= 1;
      },
      refund: () => {
        if (!sent) return;
        const index = this.#times.indexOf(sent);
        if (index >= 0) this.#times.splice(index, 1);
        sent = undefined;
      },
    };
  }

  /** Counts one request now, for one that goes out at once; `false` (and nothing counted) when the window is full. */
  take(): boolean {
    const reservation = this.reserve();
    reservation?.commit();
    return reservation !== undefined;
  }

  #prune(now: number): void {
    while (this.#times.length > 0 && this.#times[0]!.at <= now - this.#windowMs)
      this.#times.shift();
  }
}
