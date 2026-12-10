import { expect, test } from 'vitest';
import board from '../content/board.json' with { type: 'json' };
import classes from '../content/classes.json' with { type: 'json' };
import config from '../content/config.json' with { type: 'json' };
import events from '../content/events.json' with { type: 'json' };
import evolutions from '../content/evolutions.json' with { type: 'json' };
import items from '../content/items.json' with { type: 'json' };
import species from '../content/species.json' with { type: 'json' };
import { parseContent, toEngineContent } from '../content/schema.ts';
import { applyAction, createGame, createGameConfig, legalActions, saleQuote } from './index.ts';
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

test('Team Rocket pays two fewer coins for hostile Shop items, to a minimum of one (Appendix A)', () => {
  function shop(seed: number, seat: number, coins: number) {
    const state = game(seed, seat);
    state.phase = { kind: 'resolve' };
    state.players[seat]!.routeProgress = 4;
    state.players[seat]!.coins = coins;
    const opened = act(state, 'skip').state;
    if (opened.phase.kind !== 'shop') throw new Error('Expected a Shop');
    const prices = Object.fromEntries(
      opened.phase.offers.map((offer) => [offer.itemId, offer.price]),
    );
    return { opened, prices };
  }

  const { opened, prices } = shop(4, 0, 1);
  expect(prices).toEqual({ 'poke-ball': 1, 'great-ball': 2, 'ultra-ball': 3, potion: 2, repel: 1 });
  expect(shop(4, 1, 1).prices.repel).toBe(3);
  expect(shop(1, 0, 2).prices).toMatchObject({ 'battle-ticket': 2, 'price-shield': 4 });
  expect(legalActions(opened, 0).enabled.map((choice) => choice.id)).toContain('buy:offer-repel');
  const bought = act(opened, 'buy', { offerId: 'offer-repel' });
  expect(bought.state.players[0]!.coins).toBe(0);
  expect(bought.events).toContainEqual(
    expect.objectContaining({ kind: 'coin_transfer', amount: 1, reason: 'shop_purchase' }),
  );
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
