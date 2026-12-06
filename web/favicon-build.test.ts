import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { expect, test } from 'vitest';

// A play-test of the built game found the browser's tab-icon request answered with 404 (spec §10
// C5, bug fixes from playtest). Build the shipped app, read the icon its page names, and ask the
// same static handler `npm start` uses for it: the icon is this origin's file, as §9 requires.
test('the built page names a tab icon that the game server answers with an SVG image', async () => {
  const out = mkdtempSync(join(tmpdir(), 'poke-favicon-build-'));
  try {
    execFileSync(
      process.execPath,
      [join('node_modules', 'vite', 'bin', 'vite.js'), 'build', 'web', '--outDir', out],
      { cwd: process.cwd(), stdio: 'pipe', timeout: 90_000 },
    );
    const page = new DOMParser().parseFromString(
      readFileSync(join(out, 'index.html'), 'utf8'),
      'text/html',
    );
    const href = page.querySelector('link[rel~="icon"]')?.getAttribute('href');
    expect(href, 'the page declares no icon, so the browser asks for /favicon.ico').toBeTruthy();

    const server = new Hono().use('/*', serveStatic({ root: out }));
    const response = await server.request(href!);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')?.split(';')[0]).toBe('image/svg+xml');
    const icon = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    expect(icon.querySelector('parsererror')).toBeNull();
    expect(icon.documentElement.localName).toBe('svg');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 120_000);
