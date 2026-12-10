import { pendingChanceRollPurpose } from './abilities.ts';
import { observe } from './contract/stubs.ts';
import type { ActionRecord, EngineEvent, GameState, Observation } from './contract/schema.ts';
import {
  publicRevision,
  seatAttackAttempt,
  type SeatAction,
  type SeatActionRecord,
  type SeatEvent,
} from './visibility.ts';
import { publicShopPhase } from './shop.ts';

/** What a watcher with no seat sees: the public half of an observation (§4.1). */
export type SpectatorObservation = { public: Observation['public'] };

/**
 * The public view of a game, for a watcher who holds no seat (§4.1). Seat-relative attack evidence is
 * filtered to public declarations; the Ball pouches, secret items, peek
 * results and chats of `own` are never read. Its revision counts the records the spectator's
 * feed holds, the same count `publicRevision` gives, so a chat leaves no gap.
 */
export function observeSpectator(state: GameState): SpectatorObservation {
  const { public: view } = observe(state, state.players[0]!.seatIndex);
  return {
    public: {
      ...view,
      // `view` is a seat's, and that seat may be the buyer.
      phase: publicShopPhase(view.phase),
      stateRevision: publicRevision(state),
      ...(view.attackHistory && {
        attackHistory: view.attackHistory.filter((attempt) => attempt.source === 'pvp_declaration'),
      }),
    },
  };
}

function isPublicItem(before: GameState, instanceId: string): boolean {
  return before.players.some((player) =>
    player.items.some(
      (item) =>
        item.instanceId === instanceId &&
        item.visibility === 'public' &&
        item.itemId !== 'pickpocket',
    ),
  );
}

/**
 * Only what every seat may see, and nothing a pair of seats shares: a hostile item use and a chat
 * are private even in a two-seat game, where both seats are party to them. Any kind not listed
 * here is hidden, so a new event stays secret until it is deliberately made public.
 */
function publicEvent(before: GameState, event: EngineEvent): boolean {
  switch (event.kind) {
    case 'random_result':
      return (
        !event.purpose.startsWith('shuffle:') &&
        event.purpose !== 'shop:item' &&
        event.purpose !== 'event:e4:item' &&
        !(before.phase.kind === 'chance_roll' && event.purpose === pendingChanceRollPurpose(before))
      );
    case 'uid_created':
      return event.entity !== 'item';
    case 'uid_destroyed':
      return event.entity !== 'item' || isPublicItem(before, event.instanceId);
    case 'attack_attempt':
      return event.source === 'pvp_declaration';
    case 'ability_activated':
      return true;
    // A Deal Card's coins are its two parties' alone, like the deal itself (§4.8).
    case 'coin_transfer':
      return event.reason !== 'deal';
    case 'shield_armed':
      return event.visibility === 'public';
    case 'protection_applied':
      return event.source === 'pvp_coin_loss' || event.source === 'gym_coin_loss';
    case 'status_changed':
      return event.status !== 'combat_debuff';
    case 'block_triggered':
    case 'player_displaced':
    case 'event_deck_shuffled':
    case 'event_drawn':
    case 'event_resolved':
    case 'abilities_reset':
    case 'gym_confirmed':
    case 'gym_resolved':
    case 'badge_awarded':
    case 'pvp_response':
    case 'pvp_confirmed':
    case 'pvp_resolved':
    case 'pokemon_evolved':
    case 'battle_reward_resolved':
    case 'space_resolved':
    case 'phase_changed':
    case 'final_table_round':
      return true;
    default:
      return false;
  }
}

/** The events of one accepted action a spectator may see, in order; `before` is the state it was applied to. */
export function eventsVisibleToSpectator(before: GameState, events: EngineEvent[]): SeatEvent[] {
  return structuredClone(events)
    .filter((event) => publicEvent(before, event))
    .map((event) => {
      // The use of a hostile Ability is public; its target is not (§4.1, C.3).
      if (event.kind === 'ability_activated') delete event.targetId;
      // The draw cursor counts hidden draws too, such as deck shuffles (§4.1).
      if (event.kind === 'random_result') delete event.drawCounter;
      return event.kind === 'attack_attempt' ? seatAttackAttempt(event) : event;
    });
}

/**
 * A copy of one accepted record for a spectator's feed, or `null` for a chat or promise record, which must not be
 * known to have happened (§4.8). `shownBefore` is how many records the feed holds; the copy is
 * numbered after them, so a hidden record leaves no gap. A spectator is nobody's buyer, user or
 * target, so every field a seat only sees for itself is dropped (as `actionVisibleTo` does for others).
 */
export function actionVisibleToSpectator(
  before: GameState,
  record: ActionRecord,
  shownBefore: number,
): SeatActionRecord | null {
  const { kind } = record.action;
  if (
    kind === 'chat' ||
    kind === 'offer_promise' ||
    kind === 'respond' ||
    kind === 'propose_deal' ||
    kind === 'respond_deal' ||
    kind === 'counter_deal' ||
    kind === 'confirm_deal' ||
    kind === 'cancel_deal'
  ) {
    return null;
  }
  if (kind === 'skip' && before.pendingPickpocket) return null;
  const action: SeatAction = structuredClone(record.action);
  action.actionSeq = shownBefore + 1;
  action.stateRevisionBefore = shownBefore;
  if (action.kind === 'buy') delete action.payload.offerId;
  if (action.kind === 'use_item') {
    if (!isPublicItem(before, action.payload.itemInstanceId ?? '')) {
      delete action.payload.itemInstanceId;
    }
    delete action.payload.targetSeatIndex;
    if (action.payload.status === 'combat_debuff') {
      delete action.payload.status;
      delete action.payload.targetPokemonInstanceId;
    }
  }
  if (action.kind === 'activate_ability') {
    if (action.payload.targetSeatIndex !== undefined || action.payload.status === 'combat_debuff') {
      delete action.payload.targetPokemonInstanceId;
    }
    delete action.payload.targetSeatIndex;
    delete action.payload.status;
  }
  if (
    action.kind === 'dice_result' &&
    before.phase.kind === 'chance_roll' &&
    action.payload.purpose === pendingChanceRollPurpose(before)
  )
    delete action.payload.value;
  if (action.kind === 'shuffle') delete action.payload.order;
  if (action.kind === 'event_draw') delete action.payload.eventId;
  const copy: SeatActionRecord = {
    ...structuredClone(record),
    action,
    events: eventsVisibleToSpectator(before, record.events),
  };
  // Whether a Social step had alternatives would tell whether its seat spent a chat (§4.8).
  if (before.phase.kind === 'social' && before.config.socialWindow === true) delete copy.auto;
  return copy;
}
