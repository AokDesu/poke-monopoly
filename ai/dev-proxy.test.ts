import { once } from 'node:events';
import { mkdtempDisposable } from 'node:fs/promises';
import { createServer as createHttpServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { getRequestListener } from '@hono/node-server';
import { createServer as createViteServer } from 'vite';
import { expect, test, vi } from 'vitest';
import fixture from '../engine/fixtures/shop-low-coins.json';
import { fixtureSchema } from '../engine/index.ts';
import { createApp } from './app.ts';

async function listen(server: Server) {
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected a TCP listener');
  return `http://127.0.0.1:${address.port}`;
}

// Spec §9: the dev hop must keep the page's Host and Origin paired for the AI POSTs.
test('the Vite proxy admits same-origin AI POSTs and still refuses a foreign origin', async ({
  onTestFinished,
}) => {
  // Spec §9 kill switch plus no key: the default decider can never reach the paid provider, whatever the shell exports.
  vi.stubEnv('JEV_ENABLED', 'false');
  vi.stubEnv('TYPESAFE_API_KEY', '');
  onTestFinished(() => void vi.unstubAllEnvs());
  const { state, observation, legalActions } = fixtureSchema.parse(fixture);
  const seatIndex = state.activeSeatIndex;
  const body = JSON.stringify({
    gameId: 'dev-proxy-shop',
    seatIndex,
    decisionPoint: 'shop',
    stateRevision: state.stateRevision,
    observation: observation[String(seatIndex)],
    enabledActions: legalActions[String(seatIndex)]!.enabled,
    facts: {},
    difficulty: 'normal',
    personalityId: 'greedy',
    turnKey: `${state.globalTurnNo}:${seatIndex}`,
  });

  await using api = createHttpServer(getRequestListener(createApp().fetch));
  const target = await listen(api);
  const root = resolve(import.meta.dirname, '../web');
  await using cache = await mkdtempDisposable(join(tmpdir(), 'poke-dev-proxy-'));
  const vite = await createViteServer({
    root,
    configFile: resolve(root, 'vite.config.ts'),
    cacheDir: cache.path,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, ws: false },
    plugins: [
      {
        name: 'test-api-port',
        configResolved({ server }) {
          const proxy = server.proxy?.['/api'];
          if (!server.proxy || !proxy) throw new Error('Expected the dev API proxy');
          // Keep the string shorthand as-is apart from its target, so Vite applies its defaults.
          server.proxy['/api'] = typeof proxy === 'string' ? target : { ...proxy, target };
        },
      },
    ],
  });
  try {
    await using web = createHttpServer(vite.middlewares);
    const origin = await listen(web);
    const post = async (route: string, requestOrigin: string) => {
      const response = await fetch(`${origin}/api/ai/${route}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: requestOrigin },
        body,
        signal: AbortSignal.timeout(5000),
      });
      return { status: response.status, body: await response.json() };
    };
    expect(
      await Promise.all([
        post('decide', origin),
        post('fallback', origin),
        post('decide', 'https://example.invalid'),
      ]),
    ).toEqual([
      { status: 200, body: expect.objectContaining({ source: 'fallback' }) },
      { status: 200, body: expect.objectContaining({ source: 'fallback' }) },
      { status: 403, body: { error: 'forbidden_origin' } },
    ]);
  } finally {
    await vite.close();
  }
}, 15000);
