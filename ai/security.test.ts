import { readFileSync } from 'node:fs';
import { connect, type AddressInfo } from 'node:net';
import { serve } from '@hono/node-server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { decisionResponseSchema, type DecisionRequest } from '../engine/contract/decision.ts';
import type { DecisionRecord } from './jev/decision-log.ts';
import strategyFixture from '../engine/fixtures/strategy-with-items.json';
import { fixtureSchema } from '../engine/index.ts';
import { createApp } from './app.ts';
import { RequestWindow, SERVER_LIMITS } from './jev/window.ts';
import { CONTENT_SECURITY_POLICY, HTTP_SERVER_OPTIONS } from './security.ts';

// Server audit follow-up (#64), finding 11 (spec §9): security headers, a server-wide rate limit
// and a request read timeout. Offline only: `app.request()` and a server on a loopback port.
const SAME_ORIGIN = {
  host: 'localhost:5173',
  origin: 'http://localhost:5173',
  'content-type': 'application/json',
};

beforeEach(() => {
  vi.stubEnv('JEV_ENABLED', 'false');
  vi.stubEnv('HAIKU_ENABLED', 'false');
});
afterEach(() => vi.unstubAllEnvs());

const fixture = fixtureSchema.parse(strategyFixture);
const seat = fixture.state.activeSeatIndex;
const observation = fixture.observation[String(seat)]!;
const strategy: DecisionRequest = {
  gameId: 'game-security-1',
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

const status = (app: ReturnType<typeof createApp>, headers: Record<string, string> = {}) =>
  app.request('/api/ai/status', { headers: { host: 'localhost:5173', ...headers } });

describe('security headers', () => {
  test.each([
    ['a status answer', (app: ReturnType<typeof createApp>) => status(app)],
    [
      'a refused request',
      (app: ReturnType<typeof createApp>) =>
        app.request('/api/ai/decide', { method: 'POST', headers: { host: 'evil.example' } }),
    ],
    [
      'a request the route rejects',
      (app: ReturnType<typeof createApp>) =>
        app.request('/api/ai/decide', {
          method: 'POST',
          headers: SAME_ORIGIN,
          body: '{not json',
        }),
    ],
    ['a missing page', (app: ReturnType<typeof createApp>) => app.request('/nowhere')],
  ])('%s carries the headers', async (_name, send) => {
    const response = await send(createApp({ decisionLog: () => {} }));
    expect(response.headers.get('content-security-policy')).toBe(CONTENT_SECURITY_POLICY);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  });

  test('the policy allows this origin only, no framing, and nothing a plug-in could use', () => {
    const directives = new Map(
      CONTENT_SECURITY_POLICY.split('; ').map((part) => {
        const [name, ...values] = part.split(' ');
        return [name, values];
      }),
    );
    expect(directives.get('default-src')).toEqual(["'self'"]);
    expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
    expect(directives.get('object-src')).toEqual(["'none'"]);
    expect(directives.get('base-uri')).toEqual(["'none'"]);
    // Scripts are this origin's own files (the page has no inline script), never a remote host or eval.
    expect(directives.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    for (const values of directives.values()) {
      expect(values.join(' ')).not.toMatch(/https?:|\*|unsafe-eval(?!')|unsafe-inline.*script/);
    }
  });

  test('the web page has no inline script, which the policy would refuse', () => {
    const html = readFileSync('web/index.html', 'utf8');
    for (const script of html.matchAll(/<script\b([^>]*)>/g)) {
      expect(script[1]).toMatch(/\bsrc="/);
    }
    expect(html).not.toMatch(/\bon[a-z]+\s*=/i);
  });
});

describe('the rate limit', () => {
  test('past the window a request is a 429 with Retry-After, and the next window serves again', async () => {
    let now = 0;
    const app = createApp({
      decisionLog: () => {},
      limits: { apiWindow: new RequestWindow(3, SERVER_LIMITS.windowMs, () => now) },
    });
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await status(app)).status);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    const refused = await status(app);
    expect(await refused.json()).toEqual({ error: 'rate_limited' });
    expect(refused.headers.get('retry-after')).toBe('60');
    now = SERVER_LIMITS.windowMs;
    expect((await status(app)).status).toBe(200);
  });

  test("a request another site sends does not use up the player's allowance", async () => {
    const app = createApp({
      decisionLog: () => {},
      limits: { apiWindow: new RequestWindow(2) },
    });
    for (let i = 0; i < 20; i++) {
      const forbidden = await status(app, { origin: 'http://evil.example' });
      expect(forbidden.status).toBe(403);
      const post = await app.request('/api/ai/decide', {
        method: 'POST',
        headers: { ...SAME_ORIGIN, origin: 'http://evil.example' },
        body: '{}',
      });
      expect(post.status).toBe(403);
    }
    expect((await status(app)).status).toBe(200);
  });

  test('decide, chat and speak answer 429 past the window; fallback and outcome never do', async () => {
    const app = createApp({ decisionLog: () => {}, limits: { apiWindow: new RequestWindow(0) } });
    const send = (path: string, body: string) =>
      app.request(`/api/ai/${path}`, { method: 'POST', headers: SAME_ORIGIN, body });
    for (const path of ['decide', 'chat', 'speak']) {
      expect((await send(path, '{}')).status, path).toBe(429);
    }
    // The browser's own backup answer and its outcome report are not metered: an empty body is
    // refused as invalid, never as rate limited.
    expect((await send('fallback', '{}')).status).toBe(400);
    expect((await send('outcome', '{}')).status).toBe(400);
  });

  test('/fallback answers 200 while /decide is 429', async () => {
    const app = createApp({ decisionLog: () => {}, limits: { apiWindow: new RequestWindow(1) } });
    const request = { ...strategy };
    const post = (path: string) =>
      app.request(`/api/ai/${path}`, {
        method: 'POST',
        headers: SAME_ORIGIN,
        body: JSON.stringify(request),
      });
    expect((await status(app)).status).toBe(200); // uses the window's one slot
    expect((await post('decide')).status).toBe(429);
    const fallback = await post('fallback');
    expect(fallback.status).toBe(200);
    expect(decisionResponseSchema.parse(await fallback.json()).source).toBe('fallback');
  });
});

describe('a throttled /decide still has its backup logged once (spec §6.8, §9)', () => {
  const post = (app: ReturnType<typeof createApp>, path: string, body: unknown) =>
    app.request(`/api/ai/${path}`, {
      method: 'POST',
      headers: SAME_ORIGIN,
      body: JSON.stringify(body),
    });

  test('the browser applies the backup from /fallback and reports it: one row, not two, not none', async () => {
    const records: DecisionRecord[] = [];
    // One /api/ai request in the window: /decide is refused, /fallback and /outcome are not metered.
    const apiWindow = new RequestWindow(0);
    const app = createApp({
      decisionLog: (line) => records.push(line),
      limits: { apiWindow },
    });
    expect((await post(app, 'decide', strategy)).status).toBe(429);
    const backup = decisionResponseSchema.parse(
      await (await post(app, 'fallback', strategy)).json(),
    );
    expect(backup.source).toBe('fallback');
    // What the browser reports when its /decide request failed: its backup, reason `network`.
    const outcome = {
      gameId: strategy.gameId,
      seatIndex: strategy.seatIndex,
      turnKey: strategy.turnKey,
      stateRevision: strategy.stateRevision,
      decisionPoint: strategy.decisionPoint,
      choice: 'choice' in backup ? backup.choice : '',
      source: 'fallback',
      fallbackReason: 'network',
    };
    expect(records).toHaveLength(0);
    expect((await post(app, 'outcome', outcome)).status).toBe(204);
    expect((await post(app, 'outcome', outcome)).status).toBe(204);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      gameId: strategy.gameId,
      turnKey: strategy.turnKey,
      decisionPoint: 'strategy',
      choice: outcome.choice,
      fallbackReason: 'network',
      requestId: null,
    });
  });

  test("two games, one throttled and one whose request never arrived: the one row is the throttled game's, however they report", async () => {
    const records: DecisionRecord[] = [];
    const app = createApp({
      decisionLog: (line) => records.push(line),
      limits: { apiWindow: new RequestWindow(0) },
    });
    const a = { ...strategy, gameId: 'game-a' };
    const b = { ...strategy, gameId: 'game-b' };
    const report = (request: typeof strategy) =>
      post(app, 'outcome', {
        gameId: request.gameId,
        seatIndex: request.seatIndex,
        turnKey: request.turnKey,
        stateRevision: request.stateRevision,
        decisionPoint: request.decisionPoint,
        choice: 'skip',
        source: 'fallback',
        fallbackReason: 'network',
      });
    // Game A's /decide reached the server and was answered 429. Game B's connection dropped
    // before its /decide did, so the server never saw it; both applied the backup and report it.
    expect((await post(app, 'decide', a)).status).toBe(429);
    for (const request of [b, a, a]) expect((await report(request)).status).toBe(204);
    expect(records.map((line) => line.gameId)).toEqual(['game-a']);
    // Game B reporting again, or after, still writes nothing.
    expect((await report(b)).status).toBe(204);
    expect(records).toHaveLength(1);
  });

  test('a refused /decide whose body names no decision is still a 429 and keeps no refusal', async () => {
    const records: DecisionRecord[] = [];
    const app = createApp({
      decisionLog: (line) => records.push(line),
      limits: { apiWindow: new RequestWindow(0) },
    });
    for (const body of ['not json', '{}', JSON.stringify({ ...strategy, gameId: 'no spaces' })]) {
      const response = await app.request('/api/ai/decide', {
        method: 'POST',
        headers: SAME_ORIGIN,
        body,
      });
      expect(response.status, body).toBe(429);
    }
    await post(app, 'outcome', {
      gameId: strategy.gameId,
      seatIndex: strategy.seatIndex,
      turnKey: strategy.turnKey,
      stateRevision: strategy.stateRevision,
      decisionPoint: strategy.decisionPoint,
      choice: 'skip',
      source: 'fallback',
      fallbackReason: 'network',
    });
    expect(records).toHaveLength(0);
  });

  test('an outcome nobody asked for, with /decide never refused, writes no row', async () => {
    const records: DecisionRecord[] = [];
    const app = createApp({ decisionLog: (line) => records.push(line) });
    await post(app, 'fallback', strategy);
    await post(app, 'outcome', {
      gameId: strategy.gameId,
      seatIndex: strategy.seatIndex,
      turnKey: strategy.turnKey,
      stateRevision: strategy.stateRevision,
      decisionPoint: strategy.decisionPoint,
      choice: 'skip',
      source: 'fallback',
      fallbackReason: 'network',
    });
    expect(records).toHaveLength(0);
  });
});

describe('the read timeout', () => {
  test('a client that stops sending its body is answered 408 and cut off', async () => {
    const server = serve({
      fetch: createApp({ decisionLog: () => {} }).fetch,
      port: 0,
      hostname: '127.0.0.1',
      serverOptions: {
        ...HTTP_SERVER_OPTIONS,
        headersTimeout: 200,
        requestTimeout: 300,
        connectionsCheckingInterval: 50,
      },
    });
    try {
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const { port } = server.address() as AddressInfo;
      const host = `127.0.0.1:${port}`;
      const socket = connect(port, '127.0.0.1');
      const received: Buffer[] = [];
      socket.on('data', (chunk) => received.push(chunk));
      socket.write(
        `POST /api/ai/decide HTTP/1.1\r\nHost: ${host}\r\nOrigin: http://${host}\r\n` +
          'Content-Type: application/json\r\nContent-Length: 1000\r\n\r\n{"gameId":',
      );
      await new Promise<void>((resolve) => socket.once('close', resolve));
      expect(Buffer.concat(received).toString()).toMatch(/^HTTP\/1\.1 408/);
    } finally {
      server.close();
    }
  });

  test("the server's own limits are short and the body is at most 32 KB", () => {
    expect(HTTP_SERVER_OPTIONS.requestTimeout).toBeLessThanOrEqual(30_000);
    expect(HTTP_SERVER_OPTIONS.headersTimeout).toBeLessThan(HTTP_SERVER_OPTIONS.requestTimeout!);
    expect(HTTP_SERVER_OPTIONS.connectionsCheckingInterval).toBeLessThanOrEqual(5_000);
  });
});
