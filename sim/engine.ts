import { toEngineContent } from '../content/schema.ts';
import { ownBattle, wireBattleFacts } from '../ai/fallback/index.ts';
import {
  advanceAutomatically,
  battlePreview,
  applyAction,
  createGame,
  createGameConfig,
  exploitFacts,
  legalActions,
  observe,
  oddsForAllBalls,
  saleFacts,
  winner,
  type GameState,
} from '../engine/index.ts';
import { loadContent } from './content.ts';
import type { PolicyFacts, SeatFacts } from './policy.ts';
import { scriptedHumanCount, type SimEngine } from './runner.ts';

const parsed = loadContent();
const content = toEngineContent(parsed);

/**
 * The real engine over a class pool, built from `content/*.json`. The runner rotates the pool;
 * a class with several Starters takes them in turn once per full rotation, so every class and
 * seat pairing plays every Starter and a single re-run gets the same Starter.
 */
function engineFor(classIds: readonly string[]): SimEngine {
  return {
    classIds,
    createGame(setup) {
      const { seed, seats, lapTarget } = setup;
      const humanSeats = scriptedHumanCount(setup, seats.length);
      const config = createGameConfig({
        seats: seats.map(({ seatIndex, actorId, classId }) => {
          const starters = parsed.classes.find((entry) => entry.id === classId)!.starterSpeciesIds;
          return {
            seatIndex,
            actorId,
            classId,
            starterSpeciesId: starters[Math.floor(seed / classIds.length) % starters.length],
            controller: seatIndex < humanSeats ? ('human' as const) : ('ai' as const),
          };
        }),
        seed,
        lapTarget,
        ...(humanSeats > 0 && { socialWindow: true }),
      });
      return createGame(config, content);
    },
    observe,
    legalActions,
    applyAction,
    advanceAutomatically,
    facts,
    outcome(state) {
      if (state.phase.kind !== 'finished') return { finished: false };
      const winners = winner(state).winners;
      return {
        finished: true,
        winnerSeats: state.players
          .filter((player) => winners.includes(player.actorId))
          .map((player) => player.seatIndex),
      };
    },
  };
}

/** `npm run sim` rotates every class (spec §1, Appendix A). */
export const realEngine = engineFor(parsed.classes.map((entry) => entry.id));

/**
 * The C5 and G2 plans were declared over these six classes before v1.2 added two (spec §0, §8):
 * their seat rotation and seed counts only hold for this pool.
 */
export const experimentEngine = engineFor([
  'main-character',
  'rival',
  'fisherman',
  'nurse-joy',
  'bug-catcher',
  'researcher',
]);

/**
 * The engine's own numbers for the deciding seat (spec §5.2): the exploit facts (`exploitFacts`:
 * action classes and the public-information strength proxy), catch odds from `oddsForAllBalls`,
 * and each sellable Pokémon's payout within one batch selling every one of them (§4.7: a batch
 * is priced as a whole), read from the coin transfers `applyAction` reports on a detached copy
 * and keep values from `saleFacts`. Nothing here is shown to other seats.
 */
function facts(state: GameState, seatIndex: number): SeatFacts {
  // Exploit facts come from the deciding seat's own observation and legal actions alone (§5.4,
  // §8 Critic); a seat answering a challenge or reaction is not the active one, so they come first.
  return {
    ...exploitFacts(state.content, observe(state, seatIndex), legalActions(state, seatIndex)),
    ...numberFacts(state, seatIndex),
  };
}

function numberFacts(state: GameState, seatIndex: number): PolicyFacts {
  // A battle's chances for the seat asked, active or not (spec §4.4, §5.3): the engine's preview.
  if (state.phase.kind === 'pvp' || state.phase.kind === 'gym') {
    const preview = battlePreview(state, seatIndex);
    if (!preview) return {};
    const own = ownBattle(observe(state, seatIndex), wireBattleFacts(preview));
    return { battle: own.now, battleChoices: own.choices };
  }
  if (seatIndex !== state.activeSeatIndex) return {};
  if (state.phase.kind === 'encounter' && !state.phase.catchRoll) {
    const odds = oddsForAllBalls(state, seatIndex);
    return {
      catchChance: Object.fromEntries(odds.map((entry) => [entry.ballType, entry.probability])),
      catchSuccessFaces: Object.fromEntries(
        odds.map((entry) => [entry.ballType, entry.successFaces]),
      ),
    };
  }
  if (state.phase.kind !== 'sell') return {};
  const actorId = state.config.seats.find((seat) => seat.seatIndex === seatIndex)!.actorId;
  const ids = legalActions(state, seatIndex).enabled.flatMap((choice) =>
    choice.kind === 'sell' ? choice.payload.pokemonInstanceIds : [],
  );
  const result = applyAction(state, {
    actorId,
    actionSeq: observe(state, seatIndex).public.stateRevision + 1,
    stateRevisionBefore: observe(state, seatIndex).public.stateRevision,
    kind: 'sell',
    payload: { pokemonInstanceIds: ids },
  });
  if ('rejected' in result) return {};
  // Each sold Pokémon's coin transfer comes in batch order, ahead of its uid_destroyed event.
  const payouts = result.events.flatMap((event) =>
    event.kind === 'coin_transfer' && event.reason === 'pokemon_sale' ? [event.amount] : [],
  );
  return {
    saleValue: Object.fromEntries(ids.map((id, index) => [id, payouts[index] ?? 0])),
    keepValue: Object.fromEntries(
      saleFacts(state, seatIndex).map((row) => [row.instanceId, row.keepValue]),
    ),
  };
}
