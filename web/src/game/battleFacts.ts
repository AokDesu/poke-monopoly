import type { BattlePreview } from '../../../engine/index.ts';
import type { DecisionFacts } from '../../../engine/contract/decision.ts';

/** The decision wire's battle facts (spec §4.4, §5.3): the engine's own chances, as the request carries them. */
export type WireBattleFacts = NonNullable<DecisionFacts['battle']>;

/**
 * The wire's battle facts from the engine's own `battlePreview` for the asked seat: its exact odds as
 * probabilities, with the odds after each open Ability activation. A change of shape only; the server
 * reads the asked seat's own side from its observation (§5.4), so nothing is computed here.
 */
export function wireBattleFacts(preview: BattlePreview): WireBattleFacts {
  const chances = ({ odds }: Pick<BattlePreview, 'odds'>) => ({
    win: odds.win.probability,
    tie: odds.tie.probability,
    loss: odds.loss.probability,
  });
  return {
    kind: preview.kind,
    ...chances(preview),
    ...(preview.choices.length > 0 && {
      choices: preview.choices.map((choice) => ({ id: choice.id, ...chances(choice) })),
    }),
  };
}
