import { classBonus } from './classes.ts';
import { isHostileItem } from './items.ts';
import { int } from './rng.ts';
import { publicRevision } from './visibility.ts';
import type { Action, Content, EngineEvent, GameState } from './contract/schema.ts';

/** Utility items the Shop can offer; setup rejects content with fewer than 2 (§4.6). */
export function shopUtilityPool(content: Content) {
  const pool = content.items.filter((item) => item.kind === 'utility');
  if (pool.length < 2) throw new RangeError('Shop needs 2 utility items in content');
  return pool;
}

/** Offer every Ball plus 2 distinct utility items drawn with the logged RNG (§4.6). */
export function openShop(next: GameState): EngineEvent[] {
  const pool = shopUtilityPool(next.content);
  const first = int(next.rng, pool.length, 'shop:item');
  const [picked] = pool.splice(first.value, 1);
  const second = int(first.rng, pool.length, 'shop:item');
  next.rng = second.rng;
  const player = next.players.find((entry) => entry.seatIndex === next.activeSeatIndex)!;
  const discount = classBonus(next.content, player.classId, { kind: 'hostile_shop_discount' });
  const balls = next.content.items.flatMap((item) =>
    item.kind === 'ball'
      ? [
          {
            id: `offer-${item.ballType}`,
            itemId: item.id,
            kind: 'ball' as const,
            ballType: item.ballType,
            price: item.price,
          },
        ]
      : [],
  );
  next.phase = {
    kind: 'shop',
    offers: [
      ...balls,
      ...[picked!, pool[second.value]!].map((item) => ({
        id: `offer-${item.id}`,
        itemId: item.id,
        kind: 'utility' as const,
        price: discount && isHostileItem(item.id) ? Math.max(1, item.price - discount) : item.price,
      })),
    ],
  };
  return [...first.events, ...second.events];
}

/** One validated purchase or skip closes the Shop; there is no refresh (§4.6). */
export function confirmShop(next: GameState, action: Action): EngineEvent[] {
  if (next.phase.kind !== 'shop') return [];
  const events: EngineEvent[] = [];
  if (action.kind === 'buy') {
    const offerId = action.payload.offerId;
    const offer = next.phase.offers.find((entry) => entry.id === offerId)!;
    const player = next.players.find((entry) => entry.seatIndex === next.activeSeatIndex)!;
    player.coins -= offer.price;
    events.push({
      kind: 'coin_transfer',
      source: { kind: 'player', actorId: player.actorId },
      destination: { kind: 'bank' },
      amount: offer.price,
      reason: 'shop_purchase',
    });
    if (offer.kind === 'ball') {
      player.balls[offer.ballType]++;
    } else {
      // The revision without chats is unique to this (non-chat) record, so this cannot collide with an existing UID.
      const instanceId = `bought:${player.seatIndex}:${publicRevision(next)}`;
      const item = next.content.items.find((entry) => entry.id === offer.itemId)!;
      // Utility items gained after setup are secret (§4.1).
      player.items.push({ instanceId, itemId: item.id, name: item.name, visibility: 'secret' });
      events.push({ kind: 'uid_created', instanceId, entity: 'item', ownerId: player.actorId });
    }
  }
  next.phase = { kind: 'end' };
  return [...events, { kind: 'phase_changed', from: 'shop', to: 'end' }];
}
