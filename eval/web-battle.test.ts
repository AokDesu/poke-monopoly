import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../ai/app.ts';
import type { Decider } from '../ai/decider.ts';
import { SpendLedger } from '../ai/jev/spend.ts';
import { createGameLog, decisionPoint, pendingDecision } from '../engine/index.ts';
import { humanStrategy } from './jev/battle-kit.ts';
import { BATTLE_SCENARIOS, underdog } from './jev/battle-scenarios.ts';
import { wireBattleFacts as serverBattleFacts } from '../ai/battle.ts';
import { battlePreview } from '../engine/index.ts';
import { wireBattleFacts } from '../web/src/game/battleFacts.ts';
import { createGameStore, type GameStore } from '../web/src/game/store.ts';

// Spec §3.1, §5.3, §4.4 (#308): the browser's request path (web/) into the server (ai/) for the cautious
// underdog's PvP response, where the engine lists Accept first and the fallback policy declines. Neither
// folder may import the other, so like `web-sell.test.ts` this lives with the Jev evaluation. No key, no
// network; Hono's in-memory `app.request()` stands in for the server.

beforeEach(() => {
  vi.stubEnv('JEV_ENABLED', 'true');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/**
 * The cautious AI is seat 0 and the human attacker seat 1, the table the underdog scenario is built on
 * (§4.4); the human declares the battle through the store, so seat 0 owes the answer, Accept listed first.
 */
function underdogStore(): GameStore {
  const state = humanStrategy(underdog);
  const store = createGameStore();
  store.restore({ state, log: createGameLog(state) }, [
    { seatIndex: 0, personality: 'cautious', difficulty: 'normal' },
  ]);
  expect(store.choose('declare-pvp:0')).toHaveProperty('accepted');
  const { state: asked } = store.getSession()!;
  expect(decisionPoint(asked)).toBe('pvp_response');
  expect(pendingDecision(asked)?.seatIndex).toBe(0);
  // The attacker's turn, not the AI's: the answer is the defender's own (§4.4).
  expect(asked.activeSeatIndex).toBe(1);
  return store;
}

/**
 * Wires the browser's `fetch` into the real routes over `decider`. `down` makes `/api/ai/decide` itself
 * unreachable (the browser's own fallback route then answers); an assertion thrown inside `fetch` would
 * only make the browser fall back, so what was asked is kept for the test to check afterwards.
 */
function serve(decider: Decider, { down = false }: { down?: boolean } = {}) {
  const app = createApp({ usage: () => new SpendLedger(), decider });
  const asked: {
    path: string;
    request: { decisionPoint: string; enabledActions: { id: string }[] };
  }[] = [];
  vi.stubGlobal('fetch', async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url);
    if (path === '/api/ai/decide' && down) throw new TypeError('network down');
    if (path !== '/api/ai/outcome') asked.push({ path, request: JSON.parse(String(init?.body)) });
    return app.request(path, {
      ...init,
      headers: {
        host: 'localhost:5173',
        origin: 'http://localhost:5173',
        ...Object.fromEntries(new Headers(init?.headers)),
      },
      keepalive: undefined,
    });
  });
  return asked;
}

const answered = (store: GameStore) => store.getView()!.feed.findLast((entry) => entry.decision)!;

test.each([
  ['the decision route throws', 'decider_error', () => Promise.reject(new Error('boom')), false],
  [
    'the server answers with an action the engine does not list',
    'not_an_option',
    () => Promise.resolve({ choice: 'buy:everything', source: 'jev' as const }),
    false,
  ],
  [
    'the decision service is unreachable',
    'network',
    () => Promise.reject(new Error('unused')),
    true,
  ],
])(
  '%s: the fallback policy declines for the cautious underdog (§3.1)',
  async (_name, reason, decider, down) => {
    const store = underdogStore();
    const asked = serve(decider, { down });
    expect(await store.playOpponent(new AbortController().signal)).toBe(true);
    const [first] = asked;
    expect(first!.request).toMatchObject({ decisionPoint: 'pvp_response' });
    // The engine's first listed answer is Accept; the policy's is Decline, and that is what is applied.
    expect(first!.request.enabledActions[0]!.id).toBe('accept-pvp');
    const { record, decision, decidedBy } = answered(store);
    expect(record.action).toMatchObject({ kind: 'respond_pvp', payload: { accept: false } });
    expect(decision).toMatchObject({ source: 'fallback', fallbackReason: reason });
    // Credited to the defender that answered, not to the attacker whose turn it is.
    expect(decidedBy).toBe(0);
  },
);

test('the browser and the server shape the engine battle chances alike for every battle scenario (§4.4, §5.3)', () => {
  let compared = 0;
  for (const scenario of BATTLE_SCENARIOS) {
    const { state } = scenario.build();
    const preview = battlePreview(state, 0);
    if (!preview) continue;
    expect(wireBattleFacts(preview), scenario.id).toEqual(serverBattleFacts(preview));
    compared++;
  }
  expect(compared).toBeGreaterThan(0);
});
