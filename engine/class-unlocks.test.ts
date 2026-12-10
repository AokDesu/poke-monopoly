import { expect, test } from 'vitest';
import board from '../content/board.json' with { type: 'json' };
import classes from '../content/classes.json' with { type: 'json' };
import config from '../content/config.json' with { type: 'json' };
import events from '../content/events.json' with { type: 'json' };
import evolutions from '../content/evolutions.json' with { type: 'json' };
import items from '../content/items.json' with { type: 'json' };
import species from '../content/species.json' with { type: 'json' };
import { parseContent, toEngineContent } from '../content/schema.ts';
import {
  actionVisibleTo,
  actionVisibleToSpectator,
  applyAction,
  createGame,
  createGameConfig,
  legalActions,
  observe,
  observeSpectator,
  saleQuote,
} from './index.ts';
import type { Action, GameState, PokemonInstance } from './index.ts';

const content = toEngineContent(
  parseContent({ board, classes, config, events, evolutions, items, species }),
);

function game(seed: number, activeSeatIndex: number) {
  const state = createGame(
    createGameConfig({
      seats: [
        { actorId: 'rocket', seatIndex: 0, classId: 'team-rocket', controller: 'human' },
        { actorId: 'collector', seatIndex: 1, classId: 'collector', controller: 'human' },
      ],
      seed,
      lapTarget: 2,
    }),
    content,
  );
  state.activeSeatIndex = activeSeatIndex;
  return state;
}

function act(state: GameState, kind: Action['kind'], payload = {}) {
  const result = applyAction(state, {
    actorId: state.players[state.activeSeatIndex]!.actorId,
    actionSeq: state.stateRevision + 1,
    stateRevisionBefore: state.stateRevision,
    kind,
    payload,
  });
  if ('rejected' in result) throw new Error(result.reason);
  return result;
}

/** The Shop opened by landing on Shop space 5 and skipping its Resolve step. */
function openedShop(state: GameState, coins: number) {
  const seat = state.activeSeatIndex;
  state.phase = { kind: 'resolve' };
  state.players[seat]!.routeProgress = 4;
  state.players[seat]!.coins = coins;
  const result = act(state, 'skip');
  const { phase } = result.state;
  if (phase.kind !== 'shop') throw new Error('Expected a Shop');
  const prices = Object.fromEntries(phase.offers.map((offer) => [offer.itemId, offer.price]));
  return { before: state, ...result, offers: phase.offers, prices };
}

test('Team Rocket pays two fewer coins for every utility Shop item, to a minimum of one (Appendix A)', () => {
  const { state: opened, prices } = openedShop(game(4, 0), 1);
  expect(prices).toEqual({ 'poke-ball': 1, 'great-ball': 2, 'ultra-ball': 3, potion: 1, repel: 1 });
  expect(openedShop(game(4, 1), 1).prices.repel).toBe(3);
  expect(openedShop(game(1, 0), 2).prices).toMatchObject({
    'battle-ticket': 2,
    'price-shield': 2,
  });
  expect(legalActions(opened, 0).enabled.map((choice) => choice.id)).toContain('buy:offer-repel');
  const bought = act(opened, 'buy', { offerId: 'offer-repel' });
  expect(bought.state.players[0]!.coins).toBe(0);
  expect(bought.events).toContainEqual(
    expect.objectContaining({ kind: 'coin_transfer', amount: 1, reason: 'shop_purchase' }),
  );
});

/** Everything a rival seat and a spectator are shown from the Shop opening to the purchase. */
function purchaseViews(shopSeed: number) {
  const state = game(1, 0);
  // Only the Shop draw differs between seeds, so any difference in a view comes from the offers.
  state.rng = game(shopSeed, 0).rng;
  const opened = openedShop(state, 20);
  return opened.offers
    .filter((offer) => offer.kind === 'utility')
    .map((offer) => {
      const bought = act(opened.state, 'buy', { offerId: offer.id });
      return {
        itemId: offer.itemId,
        rival: [
          actionVisibleTo(opened.before, opened.record, 1, 0),
          observe(opened.state, 1).public,
          actionVisibleTo(opened.state, bought.record, 1, 1),
          observe(bought.state, 1).public,
        ],
        spectator: [
          actionVisibleToSpectator(opened.before, opened.record, 0),
          observeSpectator(opened.state).public,
          actionVisibleToSpectator(opened.state, bought.record, 1),
          observeSpectator(bought.state).public,
        ],
        buyerOffers: observe(opened.state, 0).public.phase,
        offers: opened.offers,
      };
    });
}

test('neither a rival nor a spectator can tell which utility item Team Rocket bought (§4.1, §4.6, §5.4)', () => {
  const purchases = new Map<string, ReturnType<typeof purchaseViews>[number]>();
  for (let seed = 1; seed <= 200 && purchases.size < 7; seed++) {
    for (const purchase of purchaseViews(seed)) purchases.set(purchase.itemId, purchase);
  }
  // Items sharing a price must look the same to everyone but the buyer.
  const samePrice = [
    ['price-shield', 'battle-ticket'],
    ['repel', 'sticky-web', 'pickpocket', 'lucky-egg', 'potion'],
  ];
  expect([...purchases.keys()].sort()).toEqual(samePrice.flat().sort());
  for (const [first, ...others] of samePrice) {
    const expected = purchases.get(first!)!;
    expect(expected.buyerOffers).toEqual({ kind: 'shop', offers: expected.offers });
    for (const itemId of others) {
      expect(purchases.get(itemId)!.rival, itemId).toEqual(expected.rival);
      expect(purchases.get(itemId)!.spectator, itemId).toEqual(expected.spectator);
    }
  }
});

function pokemon(speciesId: string, overrides: Partial<PokemonInstance> = {}): PokemonInstance {
  return {
    instanceId: `caught:${speciesId}`,
    speciesId,
    origin: 'caught',
    evolutionStage: 0,
    tired: false,
    abilityReady: true,
    ...overrides,
  };
}

test('Collector earns two extra coins per rare Pokémon sold at Start after the Tired adjustment (Appendix A, §4.7)', () => {
  const state = game(4, 1);
  const collector = state.players[1]!;
  collector.team = [
    pokemon('chansey'),
    pokemon('gyarados', { evolutionStage: 1, tired: true }),
    pokemon('caterpie'),
    pokemon('pidgey', { instanceId: 'rescue:1:1', origin: 'rescue_starter', tradeable: false }),
  ];
  state.phase = { kind: 'sell', destinationPosition: 2 };
  const ids = collector.team.map((member) => member.instanceId);
  const expectedPrices = [
    { basePrice: 16, classBonus: 2 },
    { basePrice: 16, classBonus: 2 },
    { basePrice: 4, classBonus: 0 },
    { basePrice: 0, classBonus: 0 },
  ];
  expect(saleQuote(state, 1, ids)).toMatchObject({
    rows: expectedPrices.map((price, index) => ({ instanceId: ids[index], ...price })),
    total: 40,
  });
  const sold = act(state, 'sell', { pokemonInstanceIds: ids });
  expect(
    sold.events.flatMap((event) => (event.kind === 'coin_transfer' ? [event.sale] : [])),
  ).toEqual(expectedPrices);
  expect(sold.state.players[1]!.coins).toBe(60);
});
