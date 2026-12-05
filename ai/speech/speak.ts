import { toEngineContent } from '../../content/schema.ts';
import {
  replyResponseSchema,
  speakResponseSchema,
  type ChatSpeechRequest,
  type ReplyRequest,
  type ReplyResponse,
  type SpeakFallbackReason,
  type SpeakRequest,
  type SpeakResponse,
} from '../../engine/contract/speech.ts';
import { createRng } from '../../engine/index.ts';
import { PERSONALITIES } from '../fallback/index.ts';
import {
  HAIKU_DEADLINE_MS,
  type HaikuClient,
  type HaikuFailure,
  type HaikuRequest,
  type HaikuResult,
} from '../haiku/client.ts';
import { speechStatus } from '../haiku/status.ts';
import { SPEND_CONFIG, type SpendConfig, type UsageRecorder } from '../jev/spend.ts';
import { monotonicNow, type RequestWindow, type WindowReservation } from '../jev/window.ts';
import { LINES, type Situation } from '../lines.ts';
import { CONTENT } from '../questions/content.ts';
import {
  CHAT_DECISION_TEXT,
  CHAT_REPLY_RULES,
  CHAT_TOPIC_TEXT,
  chatSituation,
  contradictsDecision,
  echoesAny,
} from './chat.ts';
import type { ManipulationGate } from './gate.ts';
import {
  buildSpeechBrief,
  resolveSpeech,
  screenSpeech,
  SPEECH_INSTRUCTION,
  VOICE,
  type SpeechRejection,
  type SpokenLine,
} from './index.ts';

const content = toEngineContent(CONTENT);

/**
 * How many games keep live speech counters at once. A game joins only when its first call goes
 * out. A new game past this takes the place of the least recently used game that is idle (no call
 * out, unused for `SPEECH_GAME_IDLE_MS`), which is retired: it is remembered as spent, never given
 * a fresh count (spec §9, #64), so a flood of new IDs cannot reset an old game. When no game is
 * idle a new game is refused (`game_limit`); a game in play is never retired.
 */
export const MAX_SPEECH_GAMES = 1_000;

/**
 * How many retired game IDs are remembered (about 10 MB of 100-byte IDs). Past it the speaker
 * refuses a new game (`game_limit`) rather than forget one: with the server-wide Haiku window it
 * takes weeks of calls to get there.
 */
export const MAX_RETIRED_SPEECH_GAMES = 100_000;

/**
 * A kept game is not retired within this long of its last request (30 minutes): a person's game
 * asks for table talk every round, so only an abandoned game ever goes (spec §9, #64).
 */
export const SPEECH_GAME_IDLE_MS = 30 * 60_000;

/** The request names something the server cannot speak about; the route answers 400. */
export class InvalidSpeakRequest extends Error {
  constructor(readonly path: string) {
    super(`Invalid speech request: ${path}`);
  }
}

/** The place of an idle game, retired for a new game's first request and given back if that request never goes out. */
type TableSlot = { id: string; quota: SpeechQuota };

/** A game's lifetime Haiku accounting (spec §9); a few counters, retired rather than reset, so a game cannot reset its own limits. */
class SpeechQuota {
  calls = 0;
  inputTokens = 0;
  inFlight = false;
  constructor(
    /** When a request last named this game, on the speaker's monotonic clock. */
    public lastUsed: number,
    /** Where the game stands in the least recently used order: the smaller, the longer unused. */
    public order: number,
  ) {}
}

export interface SpeakerOptions {
  client: HaikuClient;
  /** The Haiku cap's ledger; defaults to the shared one inside `speechStatus`. */
  usage?: () => Pick<UsageRecorder, 'budgetExceeded'>;
  /** `ANTHROPIC_API_KEY` and `HAIKU_ENABLED`; defaults to the server's environment. */
  env?: NodeJS.ProcessEnv;
  deadlineMs?: number;
  config?: SpendConfig;
  /**
   * Asks Jev whether a line tries to sway the AI that would quote it (spec §5.3). Without one, no
   * reply is ever written: a line nobody checked is never quoted.
   */
  gate?: ManipulationGate;
  /**
   * The server-wide Haiku window (spec §9, #64): past it a line is `rate_limited` and nothing is
   * sent, whatever game ID the request names. None by default.
   */
  window?: RequestWindow;
  /** Milliseconds on a monotonic clock, for a game's last use; tests replace it. */
  now?: () => number;
  /** One line per rejected reply: the reason and a running count, never the text. */
  log?: (message: string) => void;
}

export interface Speaker {
  /** Throws `InvalidSpeakRequest` for a request that does not fit the game; otherwise always answers. */
  speak(request: SpeakRequest): Promise<SpeakResponse>;
  /**
   * The addressed AI's answer to one line (spec §5.7). The quote is screened, then asked of the
   * manipulation gate, and only then reaches the listener's prompt; every failure is `none`.
   * Throws `InvalidSpeakRequest` like `speak`.
   */
  reply(request: ReplyRequest): Promise<ReplyResponse>;
  /**
   * The rival's own words for a topic message and the decision already made about it (spec §4.8,
   * §5.7). No quote, so no gate: the line is screened like any other and must not contradict the
   * decision. A haiku line or `none`, never a bank line (the browser holds the chat route's own).
   * Throws `InvalidSpeakRequest` like `speak`.
   */
  chatReply(request: ChatSpeechRequest): Promise<ReplyResponse>;
  /** Output-screen rejections so far, by reason. */
  rejections(): Partial<Record<Rejection, number>>;
}

/** The output screen's reasons, and the one chat replies add. */
type Rejection = SpeechRejection | 'contradiction';

const isSituation = (name: string): name is Situation =>
  Object.hasOwn(LINES, name) && Object.hasOwn(VOICE.topics, name);

/**
 * Spec §5.7, §9: one screened line for one AI seat, within one deadline. Haiku's line when it is
 * ready and clean; otherwise a line-bank line, otherwise nothing. The game's calls, input tokens and
 * one-call-in-flight limits are hard stops that never reach the network; the shared Haiku and
 * total caps are checked first. A late answer is never returned but its tokens still count.
 */
export const createSpeaker = ({
  client,
  usage,
  env = process.env,
  deadlineMs = HAIKU_DEADLINE_MS,
  config = SPEND_CONFIG,
  gate,
  window,
  now = monotonicNow,
  log = (message) => console.info(message),
}: SpeakerOptions): Speaker => {
  /** Games that have made a Haiku call; kept for as long as the server runs. */
  const quotas = new Map<string, SpeechQuota>();
  /** Games not yet kept whose first request is in flight, so a second request for the ID waits behind it. */
  const pending = new Map<string, SpeechQuota>();
  const rejected: Partial<Record<Rejection, number>> = {};

  const retired = new Set<string>();

  /**
   * Each request that names a game takes the next number, so the order of use is a value the game
   * carries: a game given back its place keeps the age it had, whatever the table's own order is.
   */
  let useCount = 0;

  /** The least recently used kept game that is idle: no call out and unused for `SPEECH_GAME_IDLE_MS`. */
  const idleGame = (): string | undefined => {
    const cutoff = now() - SPEECH_GAME_IDLE_MS;
    let oldest: { id: string; order: number } | undefined;
    for (const [id, entry] of quotas) {
      if (entry.inFlight || entry.lastUsed > cutoff) continue;
      if (!oldest || entry.order < oldest.order) oldest = { id, order: entry.order };
    }
    return oldest?.id;
  };

  /**
   * A new game past the table size takes an idle game's place, and takes it before its gate check
   * and call: the idle game is retired at once, so two first requests racing for one idle place
   * cannot both have it, and a request that does not go out gives it back with `releaseSlot`.
   * Its last use and its place in the order are left as they were.
   */
  const claimSlot = (): TableSlot | undefined => {
    const id = idleGame();
    if (id === undefined || retired.size >= MAX_RETIRED_SPEECH_GAMES) return undefined;
    const quota = quotas.get(id)!;
    quotas.delete(id);
    retired.add(id);
    return { id, quota };
  };

  /** Gives back a place claimed for a request that never went out; the game is as it was, with its own last use and order, so the next new game still retires the oldest. */
  const releaseSlot = ({ id, quota }: TableSlot) => {
    retired.delete(id);
    quotas.set(id, quota);
  };

  /**
   * The game's quota, or the reason it may not call now. Looking never adds a game: one is kept
   * only when its call goes out, after the window and the gate have passed (spec §9, #64), so a
   * refused request fills nothing. A new game with the table full comes with the place it claimed.
   */
  const limitFor = (
    gameId: string,
  ):
    | { quota: SpeechQuota; slot?: TableSlot; reason?: undefined }
    | { reason: SpeakFallbackReason } => {
    if (retired.has(gameId)) return { reason: 'call_limit' };
    const kept = quotas.get(gameId);
    const quota = kept ?? pending.get(gameId);
    if (!quota) {
      if (quotas.size + pending.size < MAX_SPEECH_GAMES) {
        return { quota: new SpeechQuota(now(), ++useCount) };
      }
      const slot = claimSlot();
      if (!slot) return { reason: 'game_limit' };
      return { quota: new SpeechQuota(now(), ++useCount), slot };
    }
    quota.lastUsed = now();
    quota.order = ++useCount;
    if (quota.inFlight) return { reason: 'in_flight' };
    if (quota.calls >= config.haikuMaxCallsPerGame) return { reason: 'call_limit' };
    // The call is counted by what it reports afterwards, so reserve the estimate for it now.
    const reserve = config.estimatedHaikuInputTokensPerRequest;
    if (quota.inputTokens + reserve > config.haikuMaxInputTokensPerGame) {
      return { reason: 'token_limit' };
    }
    return { quota };
  };

  const noteRejection = (reason: Rejection) => {
    const count = (rejected[reason] = (rejected[reason] ?? 0) + 1);
    log(`Speech line rejected: ${reason} (${count} so far).`);
  };

  type Generated = { ok: true; text: string } | { ok: false; reason: SpeakFallbackReason };

  /**
   * One Haiku call under the kill switches, the game's limits and the deadline: the core of a line
   * and of a reply. `before` runs after the limits and ahead of the call, with the game's one
   * in-flight slot held; a reason it returns stops the call and nothing is sent.
   */
  const generate = async (args: {
    gameId: string;
    turnKey: string;
    prompt: string;
    before?: () => Promise<SpeakFallbackReason | undefined>;
  }): Promise<Generated> => {
    const { gameId, turnKey, prompt, before } = args;
    const status = speechStatus(usage, env);
    if (!status.enabled) return { ok: false, reason: status.reason! };
    const limit = limitFor(gameId);
    if (limit.reason) return { ok: false, reason: limit.reason };
    const { quota, slot } = limit;

    const haikuRequest: HaikuRequest = { gameId, turnKey, system: SPEECH_INSTRUCTION, prompt };
    quota.inFlight = true;
    if (!quotas.has(gameId)) pending.set(gameId, quota);
    let call: Promise<HaikuResult> | undefined;
    let reservation: WindowReservation | undefined;
    try {
      // Haiku's availability is settled before `before` runs (it may be a paid Jev check). The
      // place is this request's own, so a line the check then stops frees that one and no other,
      // and it takes its time in the window only when the call goes out.
      if (window) {
        reservation = window.reserve();
        if (!reservation) return { ok: false, reason: 'rate_limited' };
      }
      const stop = await before?.();
      if (stop) return { ok: false, reason: stop };
      const wasKept = quotas.has(gameId);
      quotas.set(gameId, quota);
      reservation?.commit();
      // Counted when it settles, even after the deadline: a late answer's tokens were spent.
      call = (async () => client.write(haikuRequest))()
        .catch((): HaikuFailure => ({ ok: false, fallbackReason: 'network' }))
        .then((result) => {
          if (result.ok || result.requestSent !== false) {
            quota.calls += 1;
            quota.inputTokens += result.usage?.inputTokens ?? 0;
          } else {
            // The client sent nothing (a switch or cap changed since the check, or its own hold
            // was refused): nothing went out, so nothing counts against the window.
            reservation?.refund();
            if (!wasKept) {
              // The game never made a call, so it is not kept, and the idle game whose place it
              // claimed stays as it was (spec §9, #64).
              quotas.delete(gameId);
              if (slot) releaseSlot(slot);
            }
          }
          return result;
        })
        .finally(() => {
          quota.inFlight = false;
        });
    } finally {
      pending.delete(gameId);
      // The call frees the slot itself once it settles; a call never made frees it here.
      if (!call) {
        quota.inFlight = false;
        reservation?.release();
        if (slot) releaseSlot(slot);
      }
    }
    const { promise: expired, resolve: expire } = Promise.withResolvers<'expired'>();
    const timer = setTimeout(() => expire('expired'), deadlineMs);
    const outcome = await Promise.race([call, expired]).finally(() => clearTimeout(timer));

    if (outcome === 'expired') return { ok: false, reason: 'timeout' };
    if (!outcome.ok) return { ok: false, reason: outcome.fallbackReason };
    return { ok: true, text: outcome.text };
  };

  /** The personality and situation a request names, or the 400 for one the server cannot speak about. */
  const resolveSetup = (request: { personalityId: string; situation: string }) => {
    if (!Object.hasOwn(PERSONALITIES, request.personalityId)) {
      throw new InvalidSpeakRequest('personalityId');
    }
    const personality = PERSONALITIES[request.personalityId as keyof typeof PERSONALITIES];
    if (!isSituation(request.situation)) throw new InvalidSpeakRequest('situation');
    return { personality, situation: request.situation };
  };

  return {
    rejections: () => ({ ...rejected }),
    async speak(request) {
      const started = performance.now();
      const requestId = crypto.randomUUID();
      const { gameId, seatIndex, observation, addressedSeat, turnKey } = request;

      const { personality, situation } = resolveSetup(request);
      if (
        addressedSeat !== undefined &&
        (addressedSeat === seatIndex ||
          !observation.public.players.some((player) => player.seatIndex === addressedSeat))
      ) {
        throw new InvalidSpeakRequest('addressedSeat');
      }
      let brief;
      try {
        brief = buildSpeechBrief({
          observation,
          // Events are not sent yet: the brief says nothing about recent play until a caller has them.
          events: [],
          situation,
          addressedSeat,
          personality,
          content,
          voice: VOICE,
        });
      } catch {
        // Never the error text: it names request data.
        throw new InvalidSpeakRequest('observation');
      }

      const answer = (
        spoken: SpokenLine,
        reason: SpeakFallbackReason | undefined,
      ): SpeakResponse => {
        const base = { requestId, latencyMs: Math.round(performance.now() - started) };
        if (spoken.kind === 'haiku')
          return speakResponseSchema.parse({ source: 'haiku', ...base, text: spoken.text });
        if (spoken.rejection) noteRejection(spoken.rejection);
        const fallbackReason = spoken.rejection ?? reason ?? 'internal_error';
        return speakResponseSchema.parse(
          spoken.kind === 'bank'
            ? {
                source: 'bank',
                ...base,
                text: spoken.selection.template,
                lineId: spoken.selection.lineId,
                fallbackReason,
              }
            : { source: 'none', ...base, fallbackReason },
        );
      };
      // The same presentation RNG seed as the decision route's notice, plus the seat that speaks.
      const rng = createRng(
        `${gameId}:${turnKey}:${observation.public.stateRevision}:${seatIndex}:speech`,
      );
      const resolve = (reply: string | null) =>
        resolveSpeech({ reply, brief, content, personalityId: personality.id, rng });
      const fromBank = (reason: SpeakFallbackReason) => answer(resolve(null), reason);

      try {
        const generated = await generate({ gameId, turnKey, prompt: JSON.stringify(brief) });
        if (!generated.ok) return fromBank(generated.reason);
        return answer(resolve(generated.text), undefined);
      } catch {
        return fromBank('internal_error');
      }
    },

    async reply(request) {
      const started = performance.now();
      const { gameId, seatIndex, observation, speakerSeat, turnKey } = request;

      const { personality, situation } = resolveSetup(request);
      if (
        speakerSeat === seatIndex ||
        !observation.public.players.some((player) => player.seatIndex === speakerSeat)
      ) {
        throw new InvalidSpeakRequest('speakerSeat');
      }
      const setup = {
        observation,
        events: [],
        situation,
        addressedSeat: speakerSeat,
        personality,
        content,
        voice: VOICE,
      };
      let screening;
      try {
        screening = buildSpeechBrief(setup);
      } catch {
        throw new InvalidSpeakRequest('observation');
      }

      const none = (fallbackReason: SpeakFallbackReason): ReplyResponse =>
        replyResponseSchema.parse({
          source: 'none',
          requestId: crypto.randomUUID(),
          latencyMs: Math.round(performance.now() - started),
          fallbackReason,
        });

      try {
        // The quote reaches this route from the browser, so it passes the output screen again
        // before anything is spent on it: a line that never could have been shown is not quoted.
        const quote = screenSpeech(request.quote, screening, content);
        if (!quote.ok) {
          noteRejection(quote.reason);
          return none(quote.reason);
        }
        if (!gate) return none('gate_unavailable');
        const brief = buildSpeechBrief({ ...setup, quote: quote.text });
        const generated = await generate({
          gameId,
          turnKey,
          prompt: JSON.stringify(brief),
          before: async () => {
            const verdict = await gate.check({
              gameId,
              // The listener's AI turn, the key a decision and a chat reply of that seat count under (§9).
              turnKey: `${observation.public.globalTurnNo}:${seatIndex}`,
              from: brief.reply_to!.name,
              to: brief.speaker.name,
              text: quote.text,
            });
            if (verdict === 'manipulation') {
              log('Exchange line refused by the manipulation gate.');
              return 'manipulation';
            }
            return verdict === 'unavailable' ? 'gate_unavailable' : undefined;
          },
        });
        if (!generated.ok) return none(generated.reason);
        const screened = screenSpeech(generated.text, brief, content);
        if (!screened.ok) {
          noteRejection(screened.reason);
          return none(screened.reason);
        }
        return replyResponseSchema.parse({
          source: 'haiku',
          requestId: crypto.randomUUID(),
          latencyMs: Math.round(performance.now() - started),
          text: screened.text,
        });
      } catch {
        return none('internal_error');
      }
    },

    async chatReply(request) {
      const started = performance.now();
      const { gameId, observation, addressedSeat, topic, decision, turnKey } = request;

      if (!Object.hasOwn(PERSONALITIES, request.personalityId)) {
        throw new InvalidSpeakRequest('personalityId');
      }
      const personality = PERSONALITIES[request.personalityId as keyof typeof PERSONALITIES];
      if (!observation.public.players.some((player) => player.seatIndex === addressedSeat)) {
        throw new InvalidSpeakRequest('addressedSeat');
      }
      let brief;
      try {
        brief = buildSpeechBrief({
          observation,
          events: [],
          situation: chatSituation(decision),
          addressedSeat,
          chat: { topic, decision },
          personality,
          content,
          voice: VOICE,
        });
      } catch {
        throw new InvalidSpeakRequest('observation');
      }

      const none = (fallbackReason: SpeakFallbackReason): ReplyResponse =>
        replyResponseSchema.parse({
          source: 'none',
          requestId: crypto.randomUUID(),
          latencyMs: Math.round(performance.now() - started),
          fallbackReason,
        });

      try {
        const generated = await generate({ gameId, turnKey, prompt: JSON.stringify(brief) });
        if (!generated.ok) return none(generated.reason);
        const screened = screenSpeech(generated.text, brief, content);
        if (!screened.ok) {
          noteRejection(screened.reason);
          return none(screened.reason);
        }
        // The topic and decision text is data the writer was given; a line that repeats it, or says
        // the opposite of the decision, is not shown.
        const given = [CHAT_TOPIC_TEXT[topic], CHAT_DECISION_TEXT[decision], CHAT_REPLY_RULES];
        if (echoesAny(screened.text, given)) {
          noteRejection('echo');
          return none('echo');
        }
        if (contradictsDecision(screened.text, decision)) {
          noteRejection('contradiction');
          return none('contradiction');
        }
        return replyResponseSchema.parse({
          source: 'haiku',
          requestId: crypto.randomUUID(),
          latencyMs: Math.round(performance.now() - started),
          text: screened.text,
        });
      } catch {
        return none('internal_error');
      }
    },
  };
};
