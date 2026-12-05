import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { chatReplySchema } from '../engine/contract/chat-reply.ts';
import { decisionResponseSchema, type DecisionRequest } from '../engine/contract/decision.ts';
import { replyResponseSchema, speakResponseSchema } from '../engine/contract/speech.ts';
import { toEngineContent } from '../content/schema.ts';
import startFixture from '../engine/fixtures/start-of-game-2p.json';
import strategyFixture from '../engine/fixtures/strategy-with-items.json';
import {
  applyAction,
  createGame,
  createGameConfig,
  fixtureSchema,
  observe,
  type GameState,
} from '../engine/index.ts';
import { JevAdmission, MAX_TRACKED_GAMES, QuotaBook } from './admission.ts';
import { createApp } from './app.ts';
import { createOrchestratorDecider } from './decider.ts';
import { createFakeHaikuClient } from './haiku/fake.ts';
import { PINNED_HAIKU_MODEL } from './haiku/client.ts';
import {
  PINNED_JEV_MODEL,
  type JevAnswer,
  type JevRequest,
  type JevResult,
  type JevSuccess,
} from './jev/client.ts';
import { createFakeJevClient } from './jev/fake.ts';
import { SpendLedger } from './jev/spend.ts';
import { RequestWindow } from './jev/window.ts';
import { PERSONALITIES } from './fallback/index.ts';
import { Orchestrator } from './orchestrator.ts';
import { createPolicyRng } from '../sim/policy.ts';
import { createManipulationGate } from './speech/gate.ts';
import { MAX_SPEECH_GAMES } from './speech/speak.ts';
import { CONTENT } from './questions/content.ts';

// Server audit follow-up (#64), finding 3 (spec §9): a client that invents a fresh game ID or turn
// key on every request gets no fresh budget, and chat and the speech gate have the caps a Jev
// decision has. Offline only: Hono's in-memory `app.request()`, fake clients and no network.
const SAME_ORIGIN = {
  host: 'localhost:5173',
  origin: 'http://localhost:5173',
  'content-type': 'application/json',
};

beforeEach(() => {
  vi.stubEnv('JEV_ENABLED', 'true');
  vi.stubEnv('TYPESAFE_API_KEY', 'placeholder-key-not-real-4b1e8d');
  vi.stubEnv('HAIKU_ENABLED', 'false');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const content = toEngineContent(CONTENT);
const speechState = createGame(
  createGameConfig({
    seats: ['main-character', 'rival', 'nurse-joy'].map((classId, seatIndex) => ({
      actorId: `player-${seatIndex}`,
      seatIndex,
      classId,
      starterSpeciesId: content.classes.find((entry) => entry.id === classId)!
        .starterSpeciesIds[0]!,
      controller: 'ai' as const,
    })),
    seed: 'LIMITS-SEED',
    lapTarget: 3,
  }),
  content,
);
const speechView = observe(speechState, 0);
// Seat 1 listens to seat 0.
const listenerView = observe(speechState, 1);

const scenario = fixtureSchema.parse(startFixture).state;
const state: GameState = createGame(
  createGameConfig({
    seats: scenario.config.seats,
    seed: 4,
    lapTarget: 3,
    socialWindow: true,
  }),
  structuredClone(scenario.content),
);
state.phase = { kind: 'social' };
state.globalTurnNo = 1;
state.players[0]!.ownTurnNo = 1;
state.turnBudgets = {
  tacticalAction: 1,
  catchAttempt: 1,
  pokemonAbility: 1,
  socialInteraction: 1,
};
const revision = observe(state, 0).public.stateRevision;
const chatted = applyAction(state, {
  actorId: state.players[0]!.actorId,
  actionSeq: revision + 1,
  stateRevisionBefore: revision,
  kind: 'chat',
  payload: { targetSeatIndex: 1, topic: 'truce' },
});
if ('rejected' in chatted) throw new Error(chatted.reason);
const aiView = observe(chatted.state, 1);
const chatBody = (over: Record<string, unknown> = {}) => ({
  gameId: 'game-chat-1',
  seatIndex: 1,
  stateRevision: aiView.public.stateRevision,
  observation: aiView,
  personalityId: 'cautious',
  turnKey: 'chat:1:1',
  ...over,
});

type App = ReturnType<typeof createApp>;
const post = (app: App, path: string, body: unknown) =>
  app.request(path, { method: 'POST', headers: SAME_ORIGIN, body: JSON.stringify(body) });

const reply = async (app: App, over?: Record<string, unknown>) =>
  chatReplySchema.parse(await (await post(app, '/api/ai/chat', chatBody(over))).json());

const haikuLine = () => ({
  ok: true as const,
  text: 'Thank you, the grass has been kind to me today.',
  model: PINNED_HAIKU_MODEL,
  latencyMs: 5,
  usage: { inputTokens: 100, outputTokens: 10 },
});
const speakBody = (over: Record<string, unknown> = {}) => ({
  gameId: 'game-speak-1',
  seatIndex: 0,
  stateRevision: speechView.public.stateRevision,
  observation: speechView,
  situation: 'catch_success',
  personalityId: 'greedy',
  turnKey: 'talk:1',
  addressedSeat: 1,
  ...over,
});
const replyBody = (over: Record<string, unknown> = {}) => ({
  kind: 'reply',
  gameId: 'game-reply-1',
  seatIndex: 1,
  stateRevision: listenerView.public.stateRevision,
  observation: listenerView,
  speakerSeat: 0,
  quote: 'That was a lucky catch, and I am glad to see it.',
  situation: 'catch_success',
  personalityId: 'greedy',
  turnKey: 'talk:1:reply',
  ...over,
});

const fixture = fixtureSchema.parse(strategyFixture);
const seat = fixture.state.activeSeatIndex;
const observation = fixture.observation[String(seat)]!;
const strategy: DecisionRequest = {
  gameId: 'game-limits-1',
  seatIndex: seat,
  decisionPoint: 'strategy',
  stateRevision: observation.public.stateRevision,
  observation,
  enabledActions: fixture.legalActions[String(seat)]!.enabled,
  facts: {},
  difficulty: 'normal',
  personalityId: 'greedy',
  turnKey: 'turn-1',
};

/** Jev answers every question with full confidence in its first label. */
const confident = (request: JevRequest, inputTokens = 100): JevResult => {
  const answers: Record<string, JevAnswer> = {};
  for (const [name, question] of Object.entries(request.questions)) {
    if (question.type === 'noul') {
      answers[name] = { type: 'noul', noul: 0.01 };
      continue;
    }
    const labels = Object.keys(question.criteria);
    answers[name] = {
      type: 'choice',
      choice: labels[0]!,
      confidence: 1,
      probabilities: Object.fromEntries(labels.map((label, i) => [label, i === 0 ? 1 : 0])),
    };
  }
  return {
    ok: true,
    answers,
    requestId: 'req_fake_1',
    model: PINNED_JEV_MODEL,
    latencyMs: 5,
    usage: { inputTokens, outputTokens: 0 },
  };
};

const decide = async (app: App, over: Partial<DecisionRequest>) =>
  decisionResponseSchema.parse(
    await (await post(app, '/api/ai/decide', { ...strategy, ...over })).json(),
  );

describe('a fresh ID on every request gets no fresh budget', () => {
  test('fresh game IDs and turn keys cannot send more Jev requests than the server-wide window', async () => {
    const client = createFakeJevClient((request) => confident(request));
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      limits: { jevWindow: new RequestWindow(5) },
    });
    const bodies = [];
    for (let i = 0; i < 12; i++)
      bodies.push(await decide(app, { gameId: `g-${i}`, turnKey: `t-${i}` }));
    expect(client.requests).toHaveLength(5);
    expect(bodies.filter((body) => body.source === 'jev')).toHaveLength(5);
    const refused = bodies.filter((body) => body.source === 'fallback');
    expect(refused).toHaveLength(7);
    expect(refused.every((body) => body.fallbackReason === 'request_limit')).toBe(true);
  });

  test('every game has its own quota: with 64 earlier IDs used, the 65th and 66th get a full 3 requests for turn 5:1', async () => {
    const client = createFakeJevClient((request) => confident(request));
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
    });
    // Turn keys such as `5:1` are the same string in every game.
    for (let game = 0; game < 66; game++) {
      for (let call = 0; call < 3; call++) {
        const body = await decide(app, { gameId: `game-${game}`, turnKey: '5:1' });
        expect(body.source).toBe('jev');
      }
    }
    expect(client.requests).toHaveLength(66 * 3);
    // A game's own fourth request for the turn is still refused.
    const fourth = await decide(app, { gameId: 'game-65', turnKey: '5:1' });
    expect(fourth).toMatchObject({ source: 'fallback', fallbackReason: 'request_limit' });
  });

  test('the book gives each game its own turn counts and token budget, and keeps them', () => {
    const book = new QuotaBook();
    const first = book.for('a');
    const second = book.for('b');
    expect(second).not.toBe(first);
    first.reserve('5:1');
    first.reserve('5:1');
    first.reserve('5:1');
    expect(first.requests('5:1')).toBe(3);
    expect(second.requests('5:1')).toBe(0);
    expect(second.meter).not.toBe(first.meter);
    // The same quota whatever came after: nothing is evicted, so nothing restarts.
    for (let i = 0; i < 200; i++) book.for(`later-${i}`);
    expect(book.for('a')).toBe(first);
    expect(book.for('a').requests('5:1')).toBe(3);
  });

  test('past the tracked games a new ID is refused, never given a fresh or a shared quota', async () => {
    const book = new QuotaBook(2);
    const first = book.for('a');
    first.reserve('any-turn');
    book.for('b').reserve('any-turn');
    const closed = book.for('c');
    expect(closed).not.toBe(first);
    expect(closed.requests('any-turn')).toBe(Infinity);
    closed.reserve('any-turn');
    expect(closed.requests('any-turn')).toBe(Infinity);
    expect(book.has('c')).toBe(false);
    expect(book.for('a')).toBe(first);
    expect(MAX_TRACKED_GAMES).toBe(10_000);

    const client = createFakeJevClient((request) => confident(request));
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      limits: { quotas: new QuotaBook(1), jevWindow: new RequestWindow(Infinity) },
    });
    await decide(app, { gameId: 'tracked', turnKey: 'turn-x' });
    for (let i = 0; i < 4; i++) {
      const body = await decide(app, { gameId: `invented-${i}`, turnKey: 'turn-y' });
      expect(body).toMatchObject({ source: 'fallback', fallbackReason: 'request_limit' });
    }
    expect(client.requests).toHaveLength(1);
  });

  test("dropping a game's orchestrator never resets its turn count (spec §9, #295)", async () => {
    const client = createFakeJevClient((request) => confident(request));
    const quotas = new QuotaBook();
    const app = createApp({
      usage: () => new SpendLedger(),
      decisionLog: () => {},
      decider: createOrchestratorDecider({
        client: () => client,
        usage: () => new SpendLedger(),
        maxGames: 1,
        quotas,
      }),
    });
    await decide(app, { gameId: 'a', turnKey: 'turn-1' });
    await decide(app, { gameId: 'a', turnKey: 'turn-1' });
    await decide(app, { gameId: 'b', turnKey: 'turn-1' }); // evicts a's orchestrator
    const third = await decide(app, { gameId: 'a', turnKey: 'turn-1' });
    const fourth = await decide(app, { gameId: 'a', turnKey: 'turn-1' });
    expect(third.source).toBe('jev');
    expect(fourth).toMatchObject({ source: 'fallback', fallbackReason: 'request_limit' });
    expect(client.requests).toHaveLength(4); // a: 3, b: 1
  });

  test('normal play is unaffected: one game, many turns, every decision asks Jev', async () => {
    const client = createFakeJevClient((request) => confident(request));
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
    });
    for (let turn = 0; turn < 40; turn++) {
      const body = await decide(app, { turnKey: `turn-${turn}` });
      expect(body.source).toBe('jev');
    }
    expect(client.requests).toHaveLength(40);
  });
});

describe('chat has the caps a Jev decision has', () => {
  test('a refused chat reply never makes the client, and a client that cannot be made releases its reservation', async () => {
    let made = 0;
    const refusing = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => {
        made++;
        return createFakeJevClient((request) => confident(request));
      },
      decisionLog: () => {},
      limits: { jevWindow: new RequestWindow(0) },
    });
    const refused = await reply(refusing);
    expect(refused).toMatchObject({ source: 'fallback', fallbackReason: 'rate_limited' });
    expect(made).toBe(0);

    const ledger = new SpendLedger();
    const broken = createApp({
      usage: () => ledger,
      jevClient: () => {
        throw new Error('pin missing');
      },
      decisionLog: () => {},
    });
    const failed = await reply(broken);
    expect(failed).toMatchObject({ source: 'fallback', fallbackReason: 'decider_error' });
    expect(ledger.reservedThb('jev')).toBe(0);
  });

  test('fresh game IDs cannot send more chat requests than the server-wide window', async () => {
    const client = createFakeJevClient((request) => confident(request));
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      limits: { jevWindow: new RequestWindow(2) },
    });
    const replies = [];
    for (let i = 0; i < 6; i++) replies.push(await reply(app, { gameId: `chat-${i}` }));
    expect(client.requests).toHaveLength(2);
    expect(replies.filter((r) => r.source === 'jev')).toHaveLength(2);
    expect(replies.filter((r) => r.fallbackReason === 'rate_limited')).toHaveLength(4);
  });

  test('a spent turn limit or game token budget is a fallback line and sends nothing', async () => {
    const client = createFakeJevClient((request) => confident(request));
    const quotas = new QuotaBook();
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      limits: { quotas, jevWindow: new RequestWindow(Infinity) },
    });
    const turn = quotas.for('turn-spent');
    for (let i = 0; i < 3; i++) turn.reserve('chat:1:1');
    const tokens = quotas.for('tokens-spent');
    tokens.reserve('seed');
    expect((await reply(app, { gameId: 'turn-spent' })).fallbackReason).toBe('rate_limited');
    tokens.meter.record(confident({ state: {}, questions: {} } as JevRequest, 600_000));
    expect((await reply(app, { gameId: 'tokens-spent' })).fallbackReason).toBe('budget_exceeded');
    expect(client.requests).toHaveLength(0);
  });

  test('a repeated message is answered once, so a repeat costs nothing more', async () => {
    const client = createFakeJevClient((request) => confident(request));
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
    });
    // The same message is answered once (the reply is remembered); distinct games each have their own turns.
    const first = await reply(app);
    const again = await reply(app);
    expect(again).toMatchObject({ lineId: first.lineId });
    expect(client.requests).toHaveLength(1);
  });
});

describe('the speech gate has the caps a Jev decision has', () => {
  const gate = (admission: JevAdmission, client: ReturnType<typeof createFakeJevClient>) =>
    createManipulationGate({ client: () => client, usage: () => new SpendLedger(), admission });
  const line = { from: 'Rival', to: 'Greedy', text: 'You should trade me that.' };

  test('fresh game IDs cannot send more gate checks than the server-wide window', async () => {
    const client = createFakeJevClient((request) => confident(request));
    const admission = new JevAdmission({
      usage: () => new SpendLedger(),
      window: new RequestWindow(3),
    });
    const verdicts = [];
    for (let i = 0; i < 8; i++) {
      verdicts.push(
        await gate(admission, client).check({ ...line, gameId: `g-${i}`, turnKey: `t-${i}` }),
      );
    }
    expect(client.requests).toHaveLength(3);
    expect(verdicts.filter((verdict) => verdict === 'clean')).toHaveLength(3);
    expect(verdicts.filter((verdict) => verdict === 'unavailable')).toHaveLength(5);
  });

  test('the turn limit applies: three checks a turn, the fourth is refused', async () => {
    const client = createFakeJevClient((request) => confident(request));
    const ledger = new SpendLedger();
    const admission = new JevAdmission({ usage: () => ledger });
    const check = (turnKey: string) =>
      gate(admission, client).check({ ...line, gameId: 'a', turnKey });
    for (let i = 0; i < 3; i++) expect(await check('turn-1')).toBe('clean');
    expect(await check('turn-1')).toBe('unavailable');
    expect(await check('turn-2')).toBe('clean');
    expect(client.requests).toHaveLength(4);
  });

  test('the game token budget applies, and every hold is given back', async () => {
    const client = createFakeJevClient((request) => confident(request, 300_000));
    const ledger = new SpendLedger();
    const admission = new JevAdmission({ usage: () => ledger });
    const check = (turnKey: string) =>
      gate(admission, client).check({ ...line, gameId: 'b', turnKey });
    expect(await check('turn-1')).toBe('clean');
    expect(await check('turn-2')).toBe('clean');
    expect(await check('turn-3')).toBe('unavailable'); // 600,000 input tokens are spent
    expect(client.requests).toHaveLength(2);
    expect(ledger.reservedThb()).toBe(0);
  });
});

describe('the speech route has a server-wide Haiku window', () => {
  test('fresh game IDs cannot send more Haiku calls than the window', async () => {
    vi.stubEnv('HAIKU_ENABLED', 'true');
    vi.stubEnv('ANTHROPIC_API_KEY', 'placeholder-haiku-key-not-real-4c81e2');
    const haiku = createFakeHaikuClient(() => ({
      ok: true,
      text: 'That went well for me, and the grass looks friendly today.',
      model: PINNED_HAIKU_MODEL,
      latencyMs: 5,
      usage: { inputTokens: 100, outputTokens: 10 },
    }));
    const app = createApp({
      usage: () => new SpendLedger(),
      decisionLog: () => {},
      speech: { client: haiku, log: () => {} },
      limits: { haikuWindow: new RequestWindow(3) },
    });
    const bodies = [];
    for (let i = 0; i < 8; i++) {
      const response = await post(app, '/api/ai/speak', {
        gameId: `speak-${i}`,
        seatIndex: 0,
        stateRevision: speechView.public.stateRevision,
        observation: speechView,
        situation: 'catch_success',
        personalityId: 'greedy',
        turnKey: `0:${i}`,
      });
      bodies.push(speakResponseSchema.parse(await response.json()));
    }
    expect(haiku.requests).toHaveLength(3);
    expect(bodies.filter((body) => body.source === 'haiku')).toHaveLength(3);
    expect(
      bodies.filter((body) => 'fallbackReason' in body && body.fallbackReason === 'rate_limited'),
    ).toHaveLength(5);
  });
});

describe('the request window', () => {
  test('counts the last window only, and a refusal counts nothing', () => {
    let now = 0;
    const window = new RequestWindow(2, 1_000, () => now);
    expect([window.take(), window.take(), window.take()]).toEqual([true, true, false]);
    now = 999;
    expect(window.take()).toBe(false);
    now = 1_000;
    expect([window.take(), window.take(), window.take()]).toEqual([true, true, false]);
  });

  test('a reservation counts while pending, takes its time at commit, and frees only its own place', () => {
    let now = 0;
    const window = new RequestWindow(3, 1_000, () => now);
    const first = window.reserve()!;
    now = 100;
    const second = window.reserve()!;
    now = 500;
    const third = window.reserve()!;
    // Three places are held, so a fourth is refused although nothing was sent.
    expect(window.reserve()).toBeUndefined();
    // The middle one is refused downstream: its place goes back and the others stay held.
    second.release();
    second.release();
    const fourth = window.reserve()!;
    expect(window.reserve()).toBeUndefined();
    first.commit();
    third.commit();
    fourth.release();
    // Two sent, one place free; a settled reservation cannot be settled again.
    first.release();
    third.release();
    expect([window.take(), window.take()]).toEqual([true, false]);
  });

  test('a reservation committed near expiry counts from its commit, not its reserve', () => {
    let now = 0;
    const window = new RequestWindow(1, 1_000, () => now);
    const reservation = window.reserve()!;
    now = 999;
    reservation.commit();
    now = 1_500; // a stamp taken at 0 would have expired by now
    expect(window.take()).toBe(false);
    now = 1_999;
    expect(window.take()).toBe(true);
  });

  test("a refund takes back its own committed time and no other request's, once", () => {
    let now = 0;
    const window = new RequestWindow(2, 1_000, () => now);
    const sent = window.reserve()!;
    const unsent = window.reserve()!;
    sent.commit();
    now = 100;
    unsent.commit();
    // The second client reported it sent nothing: only its place returns, however often it is told.
    unsent.refund();
    unsent.refund();
    expect([window.take(), window.take()]).toEqual([true, false]);
    // The first is still counted from its own time (0), the take above from 100.
    now = 1_000;
    expect([window.take(), window.take()]).toEqual([true, false]);
    // A refund before a commit changes nothing: the place is still held until it is released.
    const solo = new RequestWindow(1, 1_000, () => now);
    const held = solo.reserve()!;
    held.refund();
    expect(solo.reserve()).toBeUndefined();
    held.release();
    expect(solo.reserve()).toBeDefined();
  });

  test('logs once when it first refuses after a quiet period, by class only', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let now = 0;
    const window = new RequestWindow(1, 1_000, () => now, 'Jev');
    window.take();
    for (let i = 0; i < 5; i++) window.take();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]!.join(' ')).toBe(
      'The Jev request window is full; requests fall back until it clears.',
    );
    now = 2_000; // quiet: the window clears and a request goes through
    expect(window.take()).toBe(true);
    window.take();
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

// Review of #299 (#64): a refused request keeps nothing, so refused IDs cannot fill the book, and
// a game keeps its place only once a request went out.
const jev = () => createFakeJevClient((request) => confident(request));

describe('a refused request leaves no game in the book', () => {
  const oneAWindow = (now: () => number) => new RequestWindow(1, 60_000, now);

  test('decisions: a game the window refused takes no slot, and the next game is answered', async () => {
    let now = 0;
    const book = new QuotaBook(2);
    const client = jev();
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      limits: { quotas: book, jevWindow: oneAWindow(() => now) },
    });
    expect((await decide(app, { gameId: 'game-a' })).source).toBe('jev');
    expect(await decide(app, { gameId: 'game-b' })).toMatchObject({
      source: 'fallback',
      fallbackReason: 'request_limit',
    });
    expect(book.has('game-b')).toBe(false);
    now = 60_001;
    expect((await decide(app, { gameId: 'game-c' })).source).toBe('jev');
    expect([book.has('game-a'), book.has('game-b'), book.has('game-c')]).toEqual([
      true,
      false,
      true,
    ]);
    expect(client.requests).toHaveLength(2);
  });

  test('chat replies: the same', async () => {
    let now = 0;
    const book = new QuotaBook(2);
    const client = jev();
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      limits: { quotas: book, jevWindow: oneAWindow(() => now) },
    });
    expect((await reply(app, { gameId: 'chat-a' })).source).toBe('jev');
    expect(await reply(app, { gameId: 'chat-b' })).toMatchObject({
      fallbackReason: 'rate_limited',
    });
    expect(book.has('chat-b')).toBe(false);
    now = 60_001;
    expect((await reply(app, { gameId: 'chat-c' })).source).toBe('jev');
    expect(book.size).toBe(2);
  });

  test('gate checks: the same', async () => {
    let now = 0;
    const book = new QuotaBook(2);
    const client = jev();
    const admission = new JevAdmission({
      usage: () => new SpendLedger(),
      quotas: book,
      window: oneAWindow(() => now),
    });
    const check = (gameId: string) =>
      createManipulationGate({
        client: () => client,
        usage: () => new SpendLedger(),
        admission,
      }).check({ from: 'Rival', to: 'Greedy', text: 'Trade me that.', gameId, turnKey: '0:1' });
    expect(await check('gate-a')).toBe('clean');
    expect(await check('gate-b')).toBe('unavailable');
    expect(book.has('gate-b')).toBe(false);
    now = 60_001;
    expect(await check('gate-c')).toBe('clean');
    expect(book.size).toBe(2);
  });

  test('a request the spend guard refuses takes no slot either', () => {
    const book = new QuotaBook(1);
    const admission = new JevAdmission({
      usage: () => ({ record: () => {}, budgetExceeded: () => true }),
      quotas: book,
    });
    expect(admission.admit('spent', '0:1')).toEqual({ reason: 'budget_exceeded' });
    expect(book.size).toBe(0);
  });

  test('a book that is full refuses a new game and still answers a kept one', () => {
    const book = new QuotaBook(1);
    const admission = new JevAdmission({ usage: () => undefined, quotas: book });
    expect('quota' in admission.admit('kept', '0:1')).toBe(true);
    expect(admission.admit('late', '0:1')).toEqual({ reason: 'request_limit' });
    expect('quota' in admission.admit('kept', '0:2')).toBe(true);
    expect(book.size).toBe(1);
  });

  test('a decision keeps working when another route kept the game first', async () => {
    let now = 0;
    const book = new QuotaBook();
    const client = jev();
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      limits: { quotas: book, jevWindow: oneAWindow(() => now) },
    });
    // The decider makes its orchestrator for the game, but the window refuses the request.
    expect((await decide(app, { gameId: 'both', turnKey: '1:1' })).source).toBe('jev');
    expect((await decide(app, { gameId: 'both', turnKey: '1:2' })).source).toBe('fallback');
    now = 60_001;
    expect((await reply(app, { gameId: 'both', turnKey: '9:1' })).source).toBe('jev');
    now = 120_002;
    expect((await decide(app, { gameId: 'both', turnKey: '1:3' })).source).toBe('jev');
    expect(book.size).toBe(1);
  });
});

describe('the game ID and turn key are bounded before any state is read', () => {
  test.each([
    ['a game ID of 16,392 characters', { gameId: 'g'.repeat(16_392) }],
    ['a game ID of 65 characters', { gameId: 'g'.repeat(65) }],
    ['a game ID with a space', { gameId: 'game 1' }],
    ['a turn key of 129 characters', { turnKey: 't'.repeat(129) }],
    ['a turn key with a slash', { turnKey: '1/1' }],
  ])(
    '%s is a 400 for a decision, a chat reply and a speech line, and adds no game',
    async (_, over) => {
      const book = new QuotaBook();
      const client = jev();
      const app = createApp({
        usage: () => new SpendLedger(),
        jevClient: () => client,
        decisionLog: () => {},
        speech: { client: createFakeHaikuClient(() => haikuLine()), log: () => {} },
        limits: { quotas: book },
      });
      expect((await post(app, '/api/ai/decide', { ...strategy, ...over })).status).toBe(400);
      expect((await post(app, '/api/ai/chat', chatBody(over))).status).toBe(400);
      expect((await post(app, '/api/ai/speak', speakBody(over))).status).toBe(400);
      expect((await post(app, '/api/ai/speak', replyBody(over))).status).toBe(400);
      expect(book.size).toBe(0);
      expect(client.requests).toHaveLength(0);
    },
  );

  test('a game ID of 64 and a turn key of 128 are answered', async () => {
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => jev(),
      decisionLog: () => {},
    });
    const body = await decide(app, { gameId: 'g'.repeat(64), turnKey: 't'.repeat(128) });
    expect(body.source).toBe('jev');
  });
});

describe('a Jev request counts once per AI turn across a decision, a chat reply and a gate check', () => {
  test('the fourth Jev request of a seat and turn is refused, whichever route asks', async () => {
    vi.stubEnv('HAIKU_ENABLED', 'true');
    vi.stubEnv('ANTHROPIC_API_KEY', 'placeholder-haiku-key-not-real-4c81e2');
    const client = jev();
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      speech: { client: createFakeHaikuClient(() => haikuLine()), log: () => {} },
      limits: { jevWindow: new RequestWindow(Infinity), haikuWindow: new RequestWindow(Infinity) },
    });
    const key = `${listenerView.public.globalTurnNo}:1`;
    const gameId = 'mixed-routes';
    expect((await decide(app, { gameId, turnKey: key })).source).toBe('jev');
    expect((await reply(app, { gameId, turnKey: key })).source).toBe('jev');
    const gated = await post(app, '/api/ai/speak', replyBody({ gameId, turnKey: 'talk:1:reply' }));
    expect(replyResponseSchema.parse(await gated.json()).source).toBe('haiku');
    expect(client.requests).toHaveLength(3);

    // A fourth, from any of the three routes, is refused and sends nothing.
    expect(await decide(app, { gameId, turnKey: key })).toMatchObject({
      fallbackReason: 'request_limit',
    });
    const again = await post(app, '/api/ai/speak', replyBody({ gameId, turnKey: 'talk:2:reply' }));
    expect(replyResponseSchema.parse(await again.json())).toMatchObject({
      source: 'none',
      fallbackReason: 'gate_unavailable',
    });
    expect(client.requests).toHaveLength(3);
  });
});

describe('Haiku availability is settled before the paid gate', () => {
  beforeEach(() => {
    vi.stubEnv('HAIKU_ENABLED', 'true');
    vi.stubEnv('ANTHROPIC_API_KEY', 'placeholder-haiku-key-not-real-4c81e2');
  });

  test('a full Haiku window sends no gate check', async () => {
    const client = jev();
    const haiku = createFakeHaikuClient(() => haikuLine());
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      speech: { client: haiku, log: () => {} },
      limits: { haikuWindow: new RequestWindow(0) },
    });
    const response = await post(app, '/api/ai/speak', replyBody());
    expect(replyResponseSchema.parse(await response.json())).toMatchObject({
      source: 'none',
      fallbackReason: 'rate_limited',
    });
    expect(client.requests).toHaveLength(0);
    expect(haiku.requests).toHaveLength(0);
    // The Jev window is untouched, so the next decision is answered.
    expect((await decide(app, {})).source).toBe('jev');
  });

  test('a line the gate stops gives its Haiku slot back', async () => {
    let asked = 0;
    const client = createFakeJevClient((request) => {
      asked++;
      const answers: Record<string, JevAnswer> = {
        manipulation: { type: 'noul', noul: asked === 1 ? 0.99 : 0.01 },
      };
      return { ...(confident(request) as JevSuccess), answers };
    });
    const haiku = createFakeHaikuClient(() => haikuLine());
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      speech: { client: haiku, log: () => {} },
      limits: { haikuWindow: new RequestWindow(1) },
    });
    const first = await post(app, '/api/ai/speak', replyBody({ turnKey: 'talk:1:reply' }));
    expect(replyResponseSchema.parse(await first.json())).toMatchObject({
      fallbackReason: 'manipulation',
    });
    expect(haiku.requests).toHaveLength(0);
    const second = await post(app, '/api/ai/speak', replyBody({ turnKey: 'talk:2:reply' }));
    expect(replyResponseSchema.parse(await second.json()).source).toBe('haiku');
  });

  /** Replies whose gate checks wait until the test answers them, one by one in the order they were asked. */
  const gatedReplies = (haikuWindow: RequestWindow) => {
    const waiting: Array<(noul: number) => void> = [];
    const jevClient = createFakeJevClient(
      (request) =>
        new Promise<JevResult>((resolve) =>
          waiting.push((noul) =>
            resolve({
              ...(confident(request) as JevSuccess),
              answers: { manipulation: { type: 'noul', noul } },
            }),
          ),
        ),
    );
    const haiku = createFakeHaikuClient(() => haikuLine());
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => jevClient,
      decisionLog: () => {},
      speech: { client: haiku, log: () => {} },
      limits: { jevWindow: new RequestWindow(Infinity), haikuWindow },
    });
    const reply = async (gameId: string) =>
      replyResponseSchema.parse(
        await (await post(app, '/api/ai/speak', replyBody({ gameId }))).json(),
      );
    return { app, haiku, waiting, jevClient, reply };
  };

  test('a gate that stops one line never frees the place of another game in flight', async () => {
    let now = 0;
    const { haiku, waiting, jevClient, reply } = gatedReplies(
      new RequestWindow(3, 60_000, () => now),
    );
    const a = reply('game-a');
    await vi.waitFor(() => expect(jevClient.requests).toHaveLength(1));
    now = 1_000;
    const b = reply('game-b');
    await vi.waitFor(() => expect(jevClient.requests).toHaveLength(2));
    now = 50_000;
    const c = reply('game-c');
    await vi.waitFor(() => expect(jevClient.requests).toHaveLength(3));
    // The middle game's gate stops it; the game after it keeps its place.
    waiting[1]!(0.99);
    expect(await b).toMatchObject({ source: 'none', fallbackReason: 'manipulation' });
    waiting[0]!(0.01);
    waiting[2]!(0.01);
    expect((await a).source).toBe('haiku');
    expect((await c).source).toBe('haiku');
    expect(haiku.requests).toHaveLength(2);
    // Both sent at 50 s, one place free: one more line goes, then the window is full again.
    now = 61_000;
    const d = reply('game-d');
    await vi.waitFor(() => expect(jevClient.requests).toHaveLength(4));
    waiting[3]!(0.01);
    expect((await d).source).toBe('haiku');
    expect(await reply('game-e')).toMatchObject({ source: 'none', fallbackReason: 'rate_limited' });
  });

  test('a gated reply sent near expiry counts from when the Haiku call starts', async () => {
    let now = 0;
    const { haiku, waiting, jevClient, reply } = gatedReplies(
      new RequestWindow(1, 60_000, () => now),
    );
    const slow = reply('game-slow');
    await vi.waitFor(() => expect(jevClient.requests).toHaveLength(1));
    // The place is held while the gate is out, so a second game is refused at once.
    expect(await reply('game-other')).toMatchObject({ fallbackReason: 'rate_limited' });
    now = 59_000;
    waiting[0]!(0.01);
    expect((await slow).source).toBe('haiku');
    expect(haiku.requests).toHaveLength(1);
    // Past the reserve time's window, but the call went out at 59 s: still counted.
    now = 61_000;
    expect(await reply('game-late')).toMatchObject({ fallbackReason: 'rate_limited' });
    now = 119_001;
    const later = reply('game-later');
    await vi.waitFor(() => expect(jevClient.requests).toHaveLength(2));
    waiting[1]!(0.01);
    expect((await later).source).toBe('haiku');
  });

  test('speech lines the window refused leave no game behind, so a thousand invented IDs lock nobody out', async () => {
    let now = 0;
    const haiku = createFakeHaikuClient(() => haikuLine());
    const app = createApp({
      usage: () => new SpendLedger(),
      decisionLog: () => {},
      speech: { client: haiku, log: () => {} },
      limits: { haikuWindow: new RequestWindow(1, 60_000, () => now) },
    });
    const line = async (gameId: string) =>
      speakResponseSchema.parse(
        await (await post(app, '/api/ai/speak', speakBody({ gameId }))).json(),
      );
    expect((await line('first')).source).toBe('haiku');
    for (let i = 0; i < MAX_SPEECH_GAMES + 50; i++) {
      expect(await line(`invented-${i}`)).toMatchObject({ fallbackReason: 'rate_limited' });
    }
    now = 60_001;
    expect((await line('honest')).source).toBe('haiku');
  });
});

describe('every route asking for a new game has the same quota (spec §9, #64)', () => {
  test('one quota per unseen ID: whichever route is counted first, the others count against it', () => {
    const book = new QuotaBook();
    const decision = book.for('new-game');
    const chat = book.for('new-game');
    expect(chat).toBe(decision);
    chat.reserve('chat:1:1');
    expect(book.has('new-game')).toBe(true);
    expect(book.for('new-game')).toBe(decision);
    expect(decision.requests('chat:1:1')).toBe(1);
  });

  test('a book keeps no more waiting quotas than it has places, so invented IDs cost bounded memory', () => {
    const book = new QuotaBook(3);
    const first = book.for('a');
    for (const id of ['b', 'c', 'd']) book.for(id);
    // 'a' is the least recently asked and is no longer shared; it is the same as a new ID again.
    expect(book.for('a')).not.toBe(first);
    expect(book.size).toBe(0);
  });

  test('a first Hard decision whose rollouts overlap an admitted gate check still goes out', async () => {
    const book = new QuotaBook();
    const client = jev();
    let finishRollout!: () => void;
    const rollout = new Promise<undefined>((done) => (finishRollout = () => done(undefined)));
    const orchestrator = new Orchestrator({
      client,
      gameId: 'new-game',
      quota: book.for('new-game'),
      // Gated, and `undefined` plays the decision as Normal once released.
      outcomes: () => rollout,
    });
    const decision = orchestrator.decide({
      turnKey: '5:1',
      observation: strategy.observation,
      legalActions: { enabled: strategy.enabledActions, disabled: [] },
      facts: {},
      difficulty: 'hard',
      personality: PERSONALITIES.greedy,
      rng: createPolicyRng(1),
      decisionPoint: 'strategy',
    });
    // While the rollouts run, a gate check for the same game is admitted and counted.
    const admission = new JevAdmission({ usage: () => new SpendLedger(), quotas: book });
    const admitted = admission.admit('new-game', '5:1');
    expect('release' in admitted).toBe(true);
    if ('release' in admitted) admitted.release();
    finishRollout();
    const answer = await decision;
    expect(answer.source).toBe('jev');
    expect(client.requests).toHaveLength(1);
  });
});

describe('requests in flight count against the game token budget (spec §9, #64)', () => {
  test('two decisions at once near the cap send one request, and the hold is given back', async () => {
    const book = new QuotaBook();
    const quota = book.for('near-cap');
    quota.reserve('seed');
    quota.meter.record(confident({ state: {}, questions: {} } as JevRequest, 599_950));
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const client = createFakeJevClient(async (request) => {
      await gate;
      return confident(request, 10);
    });
    const app = createApp({
      usage: () => new SpendLedger(),
      jevClient: () => client,
      decisionLog: () => {},
      limits: { quotas: book },
    });
    const first = decide(app, { gameId: 'near-cap', turnKey: '1:1' });
    const second = await decide(app, { gameId: 'near-cap', turnKey: '1:2' });
    expect(second).toMatchObject({ source: 'fallback', fallbackReason: 'token_budget' });
    release();
    await first;
    expect(client.requests).toHaveLength(1);
    expect(quota.meter.inputTokensCommitted()).toBe(599_960);
  });
});
