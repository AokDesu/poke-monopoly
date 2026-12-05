import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { t } from './i18n/en.ts';
import { Root } from './Root.tsx';

// Named per-test budgets (ET-05): these take 2 to 8 s at full parallelism, so the 5 s default is too tight on a loaded machine.
const SLOW_TEST_MS = 30_000;

// A dev server's Vite plugin supplies the fixtures to the route; the test hands the page its own.
vi.mock('./gallery/GalleryRoute.tsx', async () => {
  const { GalleryPage } = await import('./gallery/GalleryPage.tsx');
  const fixtures = {
    'encounter-no-ball': (await import('../../engine/fixtures/encounter-no-ball.json')).default,
    'sell-phase-three-pokemon': (
      await import('../../engine/fixtures/sell-phase-three-pokemon.json')
    ).default,
    'shop-low-coins': (await import('../../engine/fixtures/shop-low-coins.json')).default,
    'shop-no-coins': (await import('../../engine/fixtures/shop-no-coins.json')).default,
  };
  return { default: () => <GalleryPage fixtures={fixtures} /> };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test(
  'a dev build opens the gallery at ?gallery',
  async () => {
    render(<Root search="?gallery" dev />);
    // The lazy gallery chunk renders every screen state once: most of a second cold, ~3 s at full parallelism.
    expect(await screen.findByTestId('ui-gallery', undefined, { timeout: 20_000 })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: t('gallery.title') })).toBeTruthy();
  },
  SLOW_TEST_MS,
);

test.each(['?gallery', '?gallery=1', '?seed=3&gallery'])(
  'a production build ignores %s and opens the game',
  (search) => {
    render(<Root search={search} dev={false} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(t('home.heading'));
    expect(screen.queryByTestId('ui-gallery')).toBeNull();
  },
);

test('without ?gallery a dev build opens the game too', () => {
  render(<Root search="" dev />);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(t('home.heading'));
  expect(screen.queryByTestId('ui-gallery')).toBeNull();
});

test(
  'when WebGL 2 is exposed but refuses a context, Home and the live board are usable',
  async () => {
    vi.stubGlobal('WebGL2RenderingContext', class {});
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const user = userEvent.setup();
    render(<Root search="?seed=1" dev={false} />);

    expect(screen.getByRole('heading', { name: t('home.heading') })).toBeTruthy();
    expect(screen.getByText(t('board.kind.gym'))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: t('home.newGame') }));
    await user.click(screen.getByRole('button', { name: new RegExp(t('mode.quick')) }));
    await user.click(screen.getByRole('radio', { name: /^Researcher/ }));
    await user.click(screen.getByRole('button', { name: t('nav.next') }));
    await user.click(screen.getByRole('button', { name: t('opponents.next') }));
    await user.click(screen.getByRole('button', { name: t('review.roll') }));
    await user.click(screen.getByRole('button', { name: t('firstPlayer.toBoard') }));

    expect(screen.getByRole('list', { name: t('board.loop') })).toBeTruthy();
    expect(screen.getByTestId('token-0')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: t('error.heading') })).toBeNull();
    expect(document.querySelector('canvas')).toBeNull();
    expect(getContext).toHaveBeenCalledTimes(1);
  },
  SLOW_TEST_MS,
);
