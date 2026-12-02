import type { ComponentProps, ReactNode } from 'react';
import type { AiSpeechEvent } from '../../../engine/index.ts';
import type { PublicGame, VoiceReason } from '../game/tableTalk.ts';
import { EncounterCard } from '../board/EncounterCard.tsx';
import { DealCard } from '../board/DealCard.tsx';
import { EventCard } from '../board/EventCard.tsx';
import { HandStrip } from '../board/HandStrip.tsx';
import { PassScreen } from '../board/PassScreen.tsx';
import { PromisePanel } from '../board/PromisePanel.tsx';
import { SellPanel } from '../board/SellPanel.tsx';
import { TableTalkPanel } from '../board/TableTalk.tsx';
import { AllBackupBanner, backupSeats } from '../board/AiTurn.tsx';
import { SeatRows } from '../board/SeatRows.tsx';
import { TurnPanel } from '../board/TurnPanel.tsx';
import { WatchPanel } from '../board/WatchPanel.tsx';
import { HowToPlay } from '../howToPlay/HowToPlay.tsx';
import { buildSteps } from '../howToPlay/steps.ts';
import { t, type MessageKey } from '../i18n/en.ts';
import { className } from '../i18n/names.ts';
import { pendingLine, SavePrompt } from '../SavePrompt.tsx';
import { DemoBanner } from '../DemoBanner.tsx';
import { openScenes } from '../game/demoScenes.ts';
import { DemoScreen } from '../setup/DemoScreen.tsx';
import { PeopleScreen } from '../setup/PeopleScreen.tsx';
import { ReviewScreen } from '../setup/ReviewScreen.tsx';
import { classOptions } from '../game/content.ts';
import type { TableSeatDraft, TableSetup } from '../game/setup.ts';
import type { TurnPlayback } from '../board/useTurnPlayback.ts';
import type { ChatReplyControls, ChatReplyState } from '../board/useChatReply.ts';
import type { ChatReply } from '../game/chat.ts';
import {
  createScenes,
  STATIC_PLAYBACK,
  type GalleryFixtures,
  type Scene,
  type WatchScene,
} from './scenes.ts';

export interface GalleryExample {
  readonly id: string;
  readonly caption: MessageKey;
  readonly render: () => ReactNode;
}

/** One spec row that has a screen in this build, with the examples that show it. */
export interface GalleryRow {
  readonly id: string;
  /** Row number in the spec §3.1 table; `null` for the §3 "Backup bot mode" badge line. */
  readonly specRow: number | null;
  /** The spec section of a row with no §3.1 number, when it is not the §3 AI-turns line. */
  readonly spec?: { readonly id: string; readonly label: MessageKey };
  /** The spec's own wording for the situation. */
  readonly label: MessageKey;
  /** Catalog keys the examples must put on screen; the gallery test fails if one is missing. */
  readonly keys: readonly MessageKey[];
  readonly examples: readonly GalleryExample[];
}

/** A spec §3.1 row with nothing for a player to see yet, and why. */
export interface PendingRow {
  readonly specRow: number;
  readonly label: MessageKey;
  readonly reason: MessageKey;
}

const once = <T,>(make: () => T): (() => T) => {
  let made: { value: T } | undefined;
  return () => (made ??= { value: make() }).value;
};
const noop = () => {};

/** Builds the rows over the given fixtures. A scene is made the first time an example asks. */
export function galleryRows(fixtures: GalleryFixtures): readonly GalleryRow[] {
  const scenes = createScenes(fixtures);
  const noBall = once(scenes.noBallEncounter);
  const noBallAuto = once(scenes.noBallAutoReleased);
  const noCoins = once(scenes.shopNothingAffordable);
  const itemsFull = once(scenes.shopItemsFull);
  const sellPhase = once(scenes.sellPhaseFullTeam);
  const wholeTeamSold = once(scenes.wholeTeamSold);
  const reshuffled = once(scenes.eventAfterReshuffle);
  const decisionOpen = once(scenes.rivalDecisionOpen);
  const gymNoReady = once(scenes.gymNoBattleReady);
  const gymNoReadyAuto = once(scenes.gymNoBattleReadyAuto);
  const watchOpen = once(scenes.watchDecisionOpen);
  const abilityStrategy = once(scenes.abilityStrategy);
  const abilityReaction = once(scenes.abilityReaction);
  const choseBall = once(scenes.rivalChoseBall);
  const choseItem = once(scenes.rivalChoseItem);
  const choseSale = once(scenes.rivalChoseSale);
  const choseBackup = once(scenes.rivalBackupAtEncounter);
  const withBalls = once(scenes.encounterWithBalls);
  const passedStart = once(() => scenes.startPassed(false));
  const passedLastLap = once(() => scenes.startPassed(true));
  const defender = once(scenes.defenderResponse);
  const gym = once(scenes.gymEntry);
  const moveReroll = once(scenes.moveRerollWindow);
  /** The Sell card as the live screen shows it: with what passing Start gave, from the feed. */
  const sellCard = (scene: Scene) => (
    <SellPanel
      observation={scene.view.observation}
      feed={scene.view.feed}
      quoteSale={scene.store.quoteSale}
      onSell={noop}
    />
  );
  const rivalFallback = (reason: string, rivals: 1 | 2) =>
    once(() => scenes.rivalLeftShop({ source: 'fallback', fallbackReason: reason }, rivals));
  const timeoutOfOne = rivalFallback('timeout', 1);
  const timeoutOfTwo = rivalFallback('timeout', 2);
  const rateLimited = rivalFallback('rate_limited', 2);
  const notAnOption = rivalFallback('not_an_option', 2);
  const revisionMismatch = rivalFallback('revision_mismatch', 2);
  const lowConfidence = rivalFallback('low_confidence', 2);

  const talk = (
    voiceOff: VoiceReason | null,
    lines: readonly AiSpeechEvent[],
    players: PublicGame['players'] = decisionOpen().view.observation.public.players,
  ) => (
    <TableTalkPanel
      lines={lines}
      players={players}
      viewerSeat={decisionOpen().view.seatIndex}
      hidden={false}
      onToggle={noop}
      voiceOff={voiceOff}
    />
  );
  const bankLine: AiSpeechEvent = {
    kind: 'ai_speech',
    speakerSeatIndex: 1,
    addressedSeatIndex: 0,
    source: 'bank',
    lineId: 'taunt-leader-cautious-neutral-1',
    text: t('ai.line.taunt-leader-cautious-neutral-1', {
      target: className(decisionOpen().view.observation.public.players[0]!.classId),
    }),
    globalTurnNo: 12,
  };
  const exchangeLines: readonly AiSpeechEvent[] = [
    {
      kind: 'ai_speech',
      speakerSeatIndex: 2,
      addressedSeatIndex: 1,
      source: 'haiku',
      text: 'That was a lucky catch, and I am glad to see it.',
      globalTurnNo: 12,
    },
    {
      kind: 'ai_speech',
      speakerSeatIndex: 1,
      addressedSeatIndex: 2,
      source: 'haiku',
      text: 'Thank you. The tall grass has been kind to me today.',
      globalTurnNo: 12,
    },
  ];
  // Two rivals, so the exchange is between two AI seats and the player only watches. The scene
  // clones seat 1 for seat 2, so seat 2 gets the class its config names.
  const exchangePlayers = () =>
    timeoutOfTwo().view.observation.public.players.map((player) =>
      player.seatIndex === 2 ? { ...player, classId: 'researcher' } : player,
    );
  const socialOpenTwo = once(() => scenes.socialWindowOpen(2));
  const socialOpenOne = once(() => scenes.socialWindowOpen(1));
  const dealOpen = once(scenes.dealWindow);
  const dealReasons = once(() =>
    scenes.dealWindow((state) => {
      Object.assign(state.players[0]!.team[1]!, { origin: 'rescue_starter', tradeable: false });
      state.players[0]!.coins = 1;
    }),
  );
  const dealProposed = once(() => scenes.dealAt('proposed'));
  const dealAccepted = once(() => scenes.dealAt('accepted'));
  const dealCountered = once(() => scenes.dealAt('countered'));
  const dealDeclined = once(() => scenes.dealAt('declined'));
  const dealCommitted = once(() => scenes.dealAt('committed'));
  const socialSent = once(scenes.socialMessageSent);
  const promiseBlocked = once(scenes.promiseOffersBlocked);
  const promiseOffered = once(scenes.promiseOffered);
  const promiseAccepted = once(() => scenes.promiseAnswered('accept'));
  const promiseRefused = once(() => scenes.promiseAnswered('reject'));
  const promiseKept = once(scenes.promiseKept);
  const promiseBroken = once(scenes.promiseBroken);
  const promiseGameEnd = once(scenes.promiseGameEnd);
  const reply = (state: ChatReplyState): ChatReplyControls => ({ state, retry: noop });
  const chatReply = (lineId: string, refused = false): ChatReply => ({
    fromSeatIndex: 0,
    toSeatIndex: 1,
    visibleToSeats: [0, 1],
    topic: 'truce',
    situation: refused ? 'manipulation_refused' : 'chat_reply',
    lineId,
    refused,
    source: 'jev',
    requestId: 'gallery',
    latencyMs: 0,
  });
  /** A line-bank line as the table saves it: the addressed seat's class fills `{target}`. */
  const casualLine = (
    lineId: string,
    speaker: number,
    addressed: number | undefined,
    turn: number,
  ): AiSpeechEvent => {
    const classId = exchangePlayers().find((player) => player.seatIndex === addressed)?.classId;
    return {
      kind: 'ai_speech',
      speakerSeatIndex: speaker,
      ...(addressed !== undefined && { addressedSeatIndex: addressed }),
      source: 'bank',
      lineId,
      text: t(`ai.line.${lineId}` as MessageKey, classId ? { target: className(classId) } : {}),
      globalTurnNo: turn,
    };
  };
  // The bank speaks for an exchange that failed: a line to a rival and its retort.
  const bankExchange = (): AiSpeechEvent[] => [
    casualLine('roll-low-other-greedy-neutral-3', 2, 1, 12),
    casualLine('table-retort-aggressive-neutral-2', 1, 2, 12),
  ];
  const turnPanel = (
    scene: Pick<Scene, 'view'>,
    extra?: {
      notice?: string;
      social?: ChatReplyControls;
      onConfirmDeal?: ComponentProps<typeof TurnPanel>['onConfirmDeal'];
    },
  ) => (
    <TurnPanel
      view={scene.view}
      playback={STATIC_PLAYBACK}
      actionError={false}
      onChoose={noop}
      inline
      {...extra}
    />
  );
  const dealTurn = (scene: Pick<Scene, 'view'>) =>
    turnPanel(scene, { onConfirmDeal: () => ({ stale: true }) });
  /** The builder, which a click on "Make a deal" opens in the Social window. */
  const dealBuilder = (scene: Pick<Scene, 'view'>) => (
    <DealCard
      observation={scene.view.observation}
      legalActions={scene.view.legalActions}
      feed={scene.view.feed}
      rivalName={(seat) =>
        className(
          scene.view.observation.public.players.find((player) => player.seatIndex === seat)
            ?.classId ?? '',
        )
      }
      onBack={noop}
      onChoose={noop}
      onConfirm={() => ({ stale: true })}
    />
  );
  /** A rival's turn as the player sees it: the banner, the seat rows with their badges, the card. */
  const aiTable = (scene: Pick<Scene, 'view'>, status: TurnPlayback['status'] = null) => {
    const playback = { ...STATIC_PLAYBACK, status };
    return (
      <>
        <AllBackupBanner view={scene.view} playback={playback} />
        <SeatRows
          observation={scene.view.observation}
          viewerSeat={scene.view.seatIndex}
          backup={backupSeats(scene.view, status)}
        />
        <TurnPanel
          view={scene.view}
          playback={playback}
          actionError={false}
          onChoose={noop}
          inline
        />
      </>
    );
  };

  const promisePanel = (scene: Pick<Scene, 'view'>) => (
    <PromisePanel observation={scene.view.observation} feed={scene.view.feed} />
  );

  const watchPanel = (
    scene: Pick<WatchScene, 'view'>,
    extra?: { notice?: string; status?: TurnPlayback['status'] },
  ) => (
    <WatchPanel
      view={scene.view}
      playback={{ ...STATIC_PLAYBACK, status: extra?.status ?? null }}
      notice={extra?.notice}
      savingOff={false}
      onLeave={noop}
    />
  );
  /** A watched turn: the single banner, every AI's seat row with its badge, then the card. */
  const watchTable = (scene: Pick<WatchScene, 'view'>, status: TurnPlayback['status']) => (
    <>
      <AllBackupBanner view={scene.view} playback={{ ...STATIC_PLAYBACK, status }} />
      <SeatRows
        observation={scene.view.observation}
        viewerSeat={undefined}
        opponents={scene.view.opponents}
        backup={backupSeats(scene.view, status)}
      />
      {watchPanel(scene, { status })}
    </>
  );

  return [
    {
      id: 'only-legal-action',
      specRow: 1,
      label: 'gallery.row.onlyLegalAction',
      keys: [
        'turn.onlyLegalAction',
        'turn.automatic',
        'choice.challengeGym',
        'battle.gymAutoSkipped',
      ],
      examples: [
        {
          id: 'before',
          caption: 'gallery.example.beforeAuto',
          render: () => turnPanel(noBall()),
        },
        {
          id: 'after',
          caption: 'gallery.example.afterAuto',
          render: () => turnPanel(noBallAuto()),
        },
        {
          id: 'gym-before',
          caption: 'gallery.example.gymNoBattleReady',
          render: () => turnPanel(gymNoReady()),
        },
        {
          id: 'gym-after',
          caption: 'gallery.example.gymAutoSkipped',
          render: () => turnPanel(gymNoReadyAuto()),
        },
      ],
    },
    {
      id: 'no-ball',
      specRow: 3,
      label: 'gallery.row.noBall',
      keys: ['encounter.noBall', 'encounter.catch', 'action.reason.NO_BALL', 'encounter.release'],
      examples: [
        {
          id: 'encounter',
          caption: 'gallery.example.noBall',
          render: () => (
            <EncounterCard
              observation={noBall().view.observation}
              legalActions={noBall().view.legalActions}
              catchOdds={noBall().view.catchOdds}
              onChoose={noop}
            />
          ),
        },
      ],
    },
    {
      id: 'shop-no-coins',
      specRow: 4,
      label: 'gallery.row.shopNoCoins',
      keys: ['action.reason.NOT_ENOUGH_COINS', 'shop.skip'],
      examples: [
        {
          id: 'shop',
          caption: 'gallery.example.shopNoCoins',
          render: () => turnPanel(noCoins()),
        },
      ],
    },
    {
      id: 'items-full',
      specRow: 5,
      label: 'gallery.row.itemsFull',
      keys: ['action.reason.ITEMS_FULL', 'shop.skip'],
      examples: [
        {
          id: 'shop',
          caption: 'gallery.example.itemsFull',
          render: () => turnPanel(itemsFull()),
        },
      ],
    },
    {
      id: 'backup-badge',
      specRow: null,
      label: 'gallery.row.backupBadge',
      keys: ['ai.backupBadge', 'ai.reason.timeout', 'ai.reason.rate_limited'],
      examples: [
        {
          id: 'one-of-two',
          caption: 'gallery.example.badgeOneOfTwo',
          render: () => aiTable(timeoutOfTwo()),
        },
        {
          id: 'rate-limited',
          caption: 'gallery.example.badgeRateLimited',
          render: () => aiTable(rateLimited()),
        },
      ],
    },
    {
      id: 'jev-timeout-deal',
      specRow: 6,
      label: 'gallery.row.jevTimeoutDeal',
      keys: [
        'deal.open',
        'deal.lead.build',
        'fold.dealsOne',
        'deal.lead.waiting',
        'deal.lead.accepted',
        'deal.reconfirmAfterFallback',
        'deal.confirmPrice',
        'deal.cancel',
        'deal.lead.countered.offers',
        'deal.yourOffer',
        'deal.newPrice',
        'deal.lead.declined',
        'deal.lead.committed',
      ],
      examples: [
        {
          id: 'window',
          caption: 'gallery.example.dealWindow',
          render: () => dealTurn(dealOpen()),
        },
        {
          id: 'builder',
          caption: 'gallery.example.dealBuilder',
          render: () => dealBuilder(dealOpen()),
        },
        {
          id: 'reasons',
          caption: 'gallery.example.dealReasons',
          render: () => dealBuilder(dealReasons()),
        },
        {
          id: 'waiting',
          caption: 'gallery.example.dealWaiting',
          render: () => dealTurn(dealProposed()),
        },
        {
          id: 'accepted',
          caption: 'gallery.example.dealAccepted',
          render: () => dealTurn(dealAccepted()),
        },
        {
          id: 'countered',
          caption: 'gallery.example.dealCountered',
          render: () => dealTurn(dealCountered()),
        },
        {
          id: 'declined',
          caption: 'gallery.example.dealDeclined',
          render: () => dealTurn(dealDeclined()),
        },
        {
          id: 'committed',
          caption: 'gallery.example.dealCommitted',
          render: () => dealTurn(dealCommitted()),
        },
      ],
    },
    {
      id: 'invalid-answer',
      specRow: 7,
      label: 'gallery.row.invalidAnswer',
      keys: ['ai.backupInvalidAnswer', 'ai.backupRevisionMismatch'],
      examples: [
        {
          id: 'not-an-option',
          caption: 'gallery.example.notAnOption',
          render: () => aiTable(notAnOption()),
        },
        {
          id: 'revision-mismatch',
          caption: 'gallery.example.revisionMismatch',
          render: () => aiTable(revisionMismatch()),
        },
      ],
    },
    {
      id: 'low-confidence',
      specRow: 8,
      label: 'gallery.row.lowConfidence',
      keys: ['ai.backupLowConfidence'],
      examples: [
        {
          id: 'low-confidence',
          caption: 'gallery.example.lowConfidence',
          render: () => aiTable(lowConfidence()),
        },
      ],
    },
    {
      id: 'all-backup',
      specRow: 9,
      label: 'gallery.row.allBackup',
      keys: ['ai.allBackupBanner', 'ai.backupBadge'],
      examples: [
        {
          id: 'every-rival',
          caption: 'gallery.example.everyRivalBackup',
          render: () => aiTable(timeoutOfOne()),
        },
        {
          id: 'server-backup-only',
          caption: 'gallery.example.serverBackupOnly',
          render: () =>
            aiTable(decisionOpen(), {
              jevEnabled: false,
              backupOnly: true,
              reason: 'disabled',
              speech: { enabled: false, reason: 'disabled' },
              demo: false,
            }),
        },
      ],
    },
    {
      id: 'browser-closed',
      specRow: 12,
      label: 'gallery.row.browserClosed',
      keys: ['save.pendingDecision', 'save.continue', 'game.resumedAiTurn'],
      examples: [
        {
          id: 'continue-prompt',
          caption: 'gallery.example.continuePrompt',
          render: () => (
            <SavePrompt
              kind="continue"
              pending={pendingLine({
                phase: decisionOpen().view.observation.public.phase.kind,
                waiting: 'decision',
                seatIndex: decisionOpen().view.observation.public.activeSeatIndex,
                humanSeat: decisionOpen().view.seatIndex,
                humanSeats: [decisionOpen().view.seatIndex],
                turn: decisionOpen().view.observation.public.globalTurnNo,
                aiDecision: true,
              })}
              onContinue={noop}
              onNewGame={noop}
            />
          ),
        },
        {
          id: 'after-continue',
          caption: 'gallery.example.afterContinue',
          render: () => turnPanel(decisionOpen(), { notice: t('game.resumedAiTurn') }),
        },
      ],
    },
    {
      id: 'team-empty',
      specRow: 13,
      label: 'gallery.row.teamEmpty',
      keys: ['sell.rescuePreview', 'sell.rescueStarter'],
      examples: [
        {
          id: 'preview',
          caption: 'gallery.example.sellWholeTeam',
          render: () => (
            <SellPanel
              observation={sellPhase().view.observation}
              feed={sellPhase().view.feed}
              quoteSale={sellPhase().store.quoteSale}
              initialSelection={sellPhase().teamIds}
              onSell={noop}
            />
          ),
        },
        {
          id: 'after',
          caption: 'gallery.example.afterWholeTeamSale',
          render: () => turnPanel(wholeTeamSold()),
        },
      ],
    },
    {
      id: 'event-deck-out',
      specRow: 14,
      label: 'gallery.row.eventDeckOut',
      keys: ['event.card.heading', 'event.deckReshuffled'],
      examples: [
        {
          id: 'reshuffled',
          caption: 'gallery.example.deckReshuffled',
          render: () => (
            <EventCard observation={reshuffled().view.observation} feed={reshuffled().view.feed} />
          ),
        },
      ],
    },
    {
      id: 'haiku-off',
      specRow: 15,
      label: 'gallery.row.haikuOff',
      keys: [
        'talk.voiceOff',
        'talk.reason.disabled',
        'talk.reason.missing_key',
        'talk.reason.budget_exceeded',
        'talk.bank',
      ],
      examples: [
        {
          id: 'disabled',
          caption: 'gallery.example.voiceDisabled',
          render: () => talk('disabled', [bankLine]),
        },
        {
          id: 'missing-key',
          caption: 'gallery.example.voiceMissingKey',
          render: () => talk('missing_key', [bankLine]),
        },
        {
          id: 'budget',
          caption: 'gallery.example.voiceBudget',
          render: () => talk('budget_exceeded', [bankLine]),
        },
      ],
    },
    {
      id: 'haiku-screen-fail',
      specRow: 16,
      label: 'gallery.row.haikuScreenFail',
      keys: ['talk.bank', 'talk.onlyWords', 'talk.empty'],
      examples: [
        {
          id: 'bank-line',
          caption: 'gallery.example.screenBank',
          render: () => talk(null, [bankLine]),
        },
        {
          id: 'silence',
          caption: 'gallery.example.screenSilence',
          render: () => talk(null, []),
        },
      ],
    },
    {
      id: 'ai-exchange',
      specRow: null,
      label: 'gallery.row.aiExchange',
      keys: ['talk.aiWritten', 'talk.bank', 'talk.onlyWords'],
      examples: [
        {
          id: 'exchange',
          caption: 'gallery.example.exchange',
          render: () => talk(null, [bankLine, ...exchangeLines], exchangePlayers()),
        },
        {
          id: 'exchange-dropped',
          caption: 'gallery.example.exchangeDropped',
          render: () => talk(null, bankExchange(), exchangePlayers()),
        },
      ],
    },
    {
      id: 'casual-talk',
      specRow: null,
      label: 'gallery.row.casualTalk',
      keys: ['talk.bank', 'talk.toYou', 'talk.onlyWords'],
      examples: [
        {
          id: 'greeting',
          caption: 'gallery.example.casualGreeting',
          render: () => talk(null, [casualLine('game-start-opportunist-neutral-4', 1, 0, 0)]),
        },
        {
          id: 'own-turn',
          caption: 'gallery.example.casualOwnTurn',
          render: () =>
            talk(null, [casualLine('roll-high-own-aggressive-neutral-1', 1, undefined, 3)]),
        },
        {
          id: 'other-turn',
          caption: 'gallery.example.casualOther',
          render: () =>
            talk(
              null,
              [casualLine('roll-low-other-cautious-neutral-2', 2, 1, 7)],
              exchangePlayers(),
            ),
        },
      ],
    },
    {
      id: 'jev-panel',
      specRow: null,
      label: 'gallery.row.jevPanel',
      keys: [
        'demo.heading',
        'demo.banner',
        'demo.chosen',
        'demo.confidence',
        'demo.modelNote',
        'demo.sellNote',
        'demo.byBackup',
        'ai.reason.timeout',
      ],
      examples: [
        {
          id: 'ball',
          caption: 'gallery.example.jevPanelCatch',
          render: () => turnPanel(choseBall()),
        },
        {
          id: 'item',
          caption: 'gallery.example.jevPanelItem',
          render: () => turnPanel(choseItem()),
        },
        {
          id: 'sell',
          caption: 'gallery.example.jevPanelSell',
          render: () => turnPanel(choseSale()),
        },
        {
          id: 'backup',
          caption: 'gallery.example.jevPanelBackup',
          render: () => turnPanel(choseBackup()),
        },
      ],
    },
    {
      id: 'watch-browser-closed',
      specRow: 17,
      label: 'gallery.row.watchBrowserClosed',
      keys: ['save.pendingWatched', 'save.continue', 'game.resumedAiTurn'],
      examples: [
        {
          id: 'continue-prompt',
          caption: 'gallery.example.watchContinue',
          render: () => (
            <SavePrompt
              kind="continue"
              pending={pendingLine({
                phase: watchOpen().view.observation.public.phase.kind,
                waiting: 'decision',
                seatIndex: watchOpen().view.observation.public.activeSeatIndex,
                humanSeats: [],
                turn: watchOpen().view.observation.public.globalTurnNo,
                aiDecision: true,
              })}
              onContinue={noop}
              onNewGame={noop}
            />
          ),
        },
        {
          id: 'after-continue',
          caption: 'gallery.example.watchAfterContinue',
          render: () => watchPanel(watchOpen(), { notice: t('game.resumedAiTurn') }),
        },
      ],
    },
    {
      id: 'watch-all-backup',
      specRow: 18,
      label: 'gallery.row.watchAllBackup',
      keys: ['ai.allBackupBanner', 'ai.backupBadge'],
      examples: [
        {
          id: 'server-backup-only',
          caption: 'gallery.example.watchAllBackup',
          render: () =>
            watchTable(watchOpen(), {
              jevEnabled: false,
              backupOnly: true,
              reason: 'disabled',
              speech: { enabled: false, reason: 'disabled' },
              demo: false,
            }),
        },
      ],
    },
    {
      id: 'pvp-gym',
      specRow: null,
      spec: { id: 'battle', label: 'gallery.specBattle' },
      label: 'gallery.row.pvpGym',
      keys: [
        'challenge.heading',
        'challenge.intro',
        'battle.heading.response',
        'battle.declineNote',
        'battle.forcedBy',
        'battle.heading.window',
        'battle.withThis',
        'battle.heading.gym',
        'battle.termsGym',
        'battle.heading.reward',
        'battle.reward.evolveGroup',
        'battle.reward.choose',
        'battle.result',
        'board.event.pvpResolved',
      ],
      examples: [
        {
          id: 'challenge',
          caption: 'gallery.example.challengeChoice',
          render: () => turnPanel(scenes.challengeChoice()),
        },
        {
          id: 'challenge-blocked',
          caption: 'gallery.example.challengeBlocked',
          render: () => turnPanel(scenes.challengeBlocked()),
        },
        {
          id: 'defender',
          caption: 'gallery.example.defenderResponse',
          render: () => turnPanel(scenes.defenderResponse()),
        },
        {
          id: 'forced',
          caption: 'gallery.example.forcedChallenge',
          render: () => turnPanel(scenes.forcedChallenge()),
        },
        {
          id: 'window',
          caption: 'gallery.example.abilityWindow',
          render: () => turnPanel(scenes.abilityWindow()),
        },
        {
          id: 'gym',
          caption: 'gallery.example.gymEntry',
          render: () => turnPanel(scenes.gymEntry()),
        },
        {
          id: 'reward',
          caption: 'gallery.example.rewardChoice',
          render: () => turnPanel(scenes.rewardChoice()),
        },
        {
          id: 'reward-taken',
          caption: 'gallery.example.rewardTaken',
          render: () => turnPanel(scenes.rewardTaken()),
        },
      ],
    },
    {
      id: 'social-window',
      specRow: null,
      spec: { id: 'social', label: 'gallery.specSocial' },
      label: 'gallery.row.socialWindow',
      keys: [
        'social.onlyWords',
        'social.topic.truce',
        'social.topic.trade',
        'social.topic.point_leader',
        'social.topic.use_item',
        'social.topic.hold_item',
        'social.skip',
        'social.reason.chooseRival',
        'social.reason.noThirdSeat',
        'social.spent',
        'social.waiting',
        'social.noticeTruce',
        'social.continue',
        'talk.bank',
        'talk.aiWritten',
        'talk.voiceOff',
        'social.refused',
        'social.failed.timeout',
        'social.retry',
      ],
      examples: [
        {
          id: 'open-two-rivals',
          caption: 'gallery.example.socialOpenTwo',
          render: () => turnPanel(socialOpenTwo()),
        },
        {
          id: 'open-one-rival',
          caption: 'gallery.example.socialOpenOne',
          render: () => turnPanel(socialOpenOne()),
        },
        {
          id: 'waiting',
          caption: 'gallery.example.socialWaiting',
          render: () => turnPanel(socialSent(), { social: reply({ status: 'waiting' }) }),
        },
        {
          id: 'reply',
          caption: 'gallery.example.socialReply',
          render: () =>
            turnPanel(socialSent(), {
              social: reply({
                status: 'ready',
                reply: chatReply('chat-reply-cautious-neutral-1'),
                words: null,
                voiceOff: null,
              }),
            }),
        },
        {
          id: 'reply-words',
          caption: 'gallery.example.socialReplyWords',
          render: () =>
            turnPanel(socialSent(), {
              social: reply({
                status: 'ready',
                reply: chatReply('chat-reply-cautious-neutral-1'),
                words: 'Thank you for saying so. I would rather look at the road before I answer.',
                voiceOff: null,
              }),
            }),
        },
        {
          id: 'reply-voice-off',
          caption: 'gallery.example.socialVoiceOff',
          render: () =>
            turnPanel(socialSent(), {
              social: reply({
                status: 'ready',
                reply: chatReply('chat-reply-cautious-neutral-1'),
                words: null,
                voiceOff: 'disabled',
              }),
            }),
        },
        {
          id: 'refused',
          caption: 'gallery.example.socialRefused',
          render: () =>
            turnPanel(socialSent(), {
              social: reply({
                status: 'ready',
                reply: chatReply('manipulation-refused-greedy-neutral-2', true),
                words: null,
                voiceOff: null,
              }),
            }),
        },
        {
          id: 'failed',
          caption: 'gallery.example.socialFailed',
          render: () =>
            turnPanel(socialSent(), { social: reply({ status: 'failed', reason: 'timeout' }) }),
        },
      ],
    },
    {
      id: 'promises',
      specRow: null,
      spec: { id: 'promises', label: 'gallery.specPromises' },
      label: 'gallery.row.promises',
      keys: [
        'promise.offers',
        'promise.offerNote',
        'promise.reason.active',
        'promise.pending.waiting',
        'promise.answer.accepted',
        'promise.expires',
        'promise.answer.refused',
        'promise.offeredRow',
        'promise.status.active',
        'promise.memory.empty',
        'promise.memory.accepted',
        'promise.memory.refused',
        'promise.memory.kept',
        'promise.memory.broken',
        'promise.evidence.pvp_declaration',
        'promise.memory.closed_by_game_end',
        'promise.trust',
      ],
      examples: [
        {
          id: 'offers',
          caption: 'gallery.example.promiseOffers',
          render: () => turnPanel(socialOpenOne()),
        },
        {
          id: 'offers-blocked',
          caption: 'gallery.example.promiseOffersBlocked',
          render: () => turnPanel(promiseBlocked()),
        },
        {
          id: 'pending',
          caption: 'gallery.example.promisePending',
          render: () => (
            <>
              {turnPanel(promiseOffered())}
              {promisePanel(promiseOffered())}
            </>
          ),
        },
        {
          id: 'accepted',
          caption: 'gallery.example.promiseAccepted',
          render: () => (
            <>
              {turnPanel(promiseAccepted())}
              {promisePanel(promiseAccepted())}
            </>
          ),
        },
        {
          id: 'refused',
          caption: 'gallery.example.promiseRefused',
          render: () => (
            <>
              {turnPanel(promiseRefused())}
              {promisePanel(promiseRefused())}
            </>
          ),
        },
        {
          id: 'empty',
          caption: 'gallery.example.promiseEmpty',
          render: () => promisePanel(socialOpenOne()),
        },
        {
          id: 'kept',
          caption: 'gallery.example.promiseKept',
          render: () => promisePanel(promiseKept()),
        },
        {
          id: 'broken',
          caption: 'gallery.example.promiseBroken',
          render: () => promisePanel(promiseBroken()),
        },
        {
          id: 'game-end',
          caption: 'gallery.example.promiseGameEnd',
          render: () => promisePanel(promiseGameEnd()),
        },
      ],
    },
    {
      id: 'abilities',
      specRow: null,
      spec: { id: 'abilities', label: 'gallery.specAbilities' },
      label: 'gallery.row.abilities',
      keys: ['ability.heading', 'ability.choosePrompt', 'battle.heading.window'],
      examples: [
        {
          id: 'strategy',
          caption: 'gallery.example.abilityStrategy',
          render: () => turnPanel(abilityStrategy()),
        },
        {
          id: 'reaction',
          caption: 'gallery.example.abilityReaction',
          render: () => turnPanel(abilityReaction()),
        },
      ],
    },
    {
      id: 'how-to-play',
      specRow: null,
      spec: { id: 'howToPlay', label: 'gallery.specHowToPlay' },
      label: 'gallery.row.howToPlay',
      keys: ['howToPlay.heading', 'howToPlay.firstStep', 'howToPlay.lastStep'],
      examples: [
        {
          id: 'first-step',
          caption: 'gallery.example.howToPlayFirst',
          render: () => <HowToPlay inline onClose={noop} />,
        },
        {
          id: 'last-step',
          caption: 'gallery.example.howToPlayLast',
          render: () => <HowToPlay inline onClose={noop} initialStep={buildSteps().length - 1} />,
        },
      ],
    },
    {
      id: 'demo-scenes',
      specRow: null,
      spec: { id: 'demo', label: 'gallery.specDemo' },
      label: 'gallery.row.demoScenes',
      keys: [
        'demo.scenes.heading',
        'demo.scenes.body',
        'demo.scene.ball.title',
        'demo.scene.ball.description',
        'demo.scene.pvp.title',
        'demo.scene.pvp.description',
        'demo.scene.reward.title',
        'demo.scene.reward.description',
        'demo.failed.heading',
        'demo.failed.step',
        'demo.failed.next',
        'demo.scenes.none',
        'demo.scene.banner',
        'save.continue',
      ],
      examples: [
        {
          id: 'list',
          caption: 'gallery.example.demoList',
          render: () => <DemoScreen scenes={openScenes()} onOpen={noop} onBack={noop} />,
        },
        {
          id: 'failed',
          caption: 'gallery.example.demoFailed',
          render: () => (
            <DemoScreen
              scenes={openScenes()}
              failure={{ kind: 'step', step: 3, total: 7 }}
              onOpen={noop}
              onBack={noop}
            />
          ),
        },
        {
          id: 'none',
          caption: 'gallery.example.demoNone',
          render: () => <DemoScreen scenes={[]} onOpen={noop} onBack={noop} />,
        },
        {
          id: 'banner',
          caption: 'gallery.example.demoBanner',
          render: () => (
            <>
              <DemoBanner />
              <SavePrompt
                kind="continue"
                pending={pendingLine({
                  phase: decisionOpen().view.observation.public.phase.kind,
                  waiting: 'decision',
                  seatIndex: decisionOpen().view.observation.public.activeSeatIndex,
                  humanSeat: decisionOpen().view.seatIndex,
                  humanSeats: [decisionOpen().view.seatIndex],
                  turn: decisionOpen().view.observation.public.globalTurnNo,
                  aiDecision: false,
                })}
                onContinue={noop}
                onNewGame={noop}
              />
            </>
          ),
        },
      ],
    },
    {
      id: 'play-screen',
      specRow: null,
      spec: { id: 'board', label: 'gallery.specBoard' },
      label: 'gallery.row.playScreen',
      keys: [
        'hand.balls',
        'hand.items',
        'hand.team',
        'encounter.ballsLeft',
        'encounter.notHeldOne',
        'sell.start.heading',
        'sell.start.coins',
        'sell.start.lap',
        'sell.start.abilities',
        'sell.start.lastLap',
        'sell.chooseFirst',
        'fold.offersMany',
        'fold.abilitiesMany',
        'strategy.skip',
        'battle.allTerms',
        'choice.challengeGym',
        'choice.skipGym',
        'turn.rerollBody',
        'choice.keepDie',
        'pace.skipToMyTurn',
      ],
      examples: [
        {
          id: 'hand',
          caption: 'gallery.example.hand',
          render: () => <HandStrip observation={abilityStrategy().view.observation} />,
        },
        {
          id: 'encounter',
          caption: 'gallery.example.encounterCard',
          render: () => (
            <EncounterCard
              observation={withBalls().view.observation}
              legalActions={withBalls().view.legalActions}
              catchOdds={withBalls().view.catchOdds}
              onChoose={noop}
            />
          ),
        },
        {
          id: 'sell-start',
          caption: 'gallery.example.sellStart',
          render: () => sellCard(passedStart()),
        },
        {
          id: 'sell-last-lap',
          caption: 'gallery.example.sellLastLap',
          render: () => sellCard(passedLastLap()),
        },
        {
          id: 'shop-folded',
          caption: 'gallery.example.shopFolded',
          render: () => turnPanel(noCoins()),
        },
        {
          id: 'strategy-folded',
          caption: 'gallery.example.strategyFolded',
          render: () => turnPanel(abilityStrategy()),
        },
        {
          id: 'battle-terms',
          caption: 'gallery.example.battleTerms',
          render: () => turnPanel(defender()),
        },
        {
          id: 'gym-entry',
          caption: 'gallery.example.gymCard',
          render: () => turnPanel(gym()),
        },
        {
          id: 'move-reroll',
          caption: 'gallery.example.moveReroll',
          render: () => turnPanel(moveReroll()),
        },
        {
          id: 'rival-turn',
          caption: 'gallery.example.rivalTurn',
          render: () => turnPanel(decisionOpen()),
        },
      ],
    },
    {
      id: 'people-table',
      specRow: null,
      spec: { id: 'people', label: 'gallery.specPeople' },
      label: 'gallery.row.people',
      keys: [
        'people.heading',
        'people.person',
        'people.change',
        'people.addSeat',
        'people.footer',
        'people.rule',
        'peopleReview.heading',
        'peopleReview.person',
        'pass.heading',
        'pass.headingAnswer',
        'pass.reason.challenge',
        'pass.look',
        'pass.button',
      ],
      examples: [
        {
          id: 'seats',
          caption: 'gallery.example.peopleSeats',
          render: () => (
            <PeopleScreen
              mode="quick"
              classes={classOptions}
              seats={TABLE_SEATS}
              onChange={noop}
              onNext={noop}
              onBack={noop}
            />
          ),
        },
        {
          id: 'review',
          caption: 'gallery.example.peopleReview',
          render: () => (
            <ReviewScreen setup={TABLE_SETUP} failed={false} onRoll={noop} onBack={noop} />
          ),
        },
        {
          id: 'pass-turn',
          caption: 'gallery.example.passTurn',
          render: () => (
            <PassScreen
              pass={{ seatIndex: 0, kind: 'turn' }}
              people={PEOPLE}
              game={null}
              onConfirm={noop}
            />
          ),
        },
        {
          id: 'pass-answer',
          caption: 'gallery.example.passAnswer',
          render: () => {
            const game = defender().view.observation.public;
            return (
              <PassScreen
                pass={{ seatIndex: 1, kind: 'answer', fromSeatIndex: game.activeSeatIndex }}
                people={PEOPLE}
                game={game}
                onConfirm={noop}
              />
            );
          },
        },
      ],
    },
  ];
}

/** Two people (Ton and Mai) and two AIs, the table the people-path examples show. */
const PEOPLE = [
  { seatIndex: 0, name: 'Ton' },
  { seatIndex: 1, name: 'Mai' },
];
const choice = (classId: string) => ({
  classId,
  starterSpeciesId: classOptions.find((option) => option.id === classId)!.starterSpeciesIds[0]!,
});
const aiChoice = (classId: string) => ({
  ...choice(classId),
  personality: 'greedy' as const,
  difficulty: 'easy' as const,
});
const TABLE_SEATS: readonly TableSeatDraft[] = [
  { kind: 'person', name: 'Ton' },
  { kind: 'person', name: 'Mai' },
  { kind: 'ai', choice: aiChoice('fisherman') },
  { kind: 'ai', choice: aiChoice('bug-catcher') },
];
const TABLE_SETUP: TableSetup = {
  mode: 'quick',
  seats: [
    { kind: 'person', name: 'Ton', choice: choice('main-character') },
    { kind: 'person', name: 'Mai', choice: choice('researcher') },
    { kind: 'ai', choice: aiChoice('fisherman') },
    { kind: 'ai', choice: aiChoice('bug-catcher') },
  ],
};
/** Every §3.1 row not in `GALLERY_ROWS`. The test holds both lists to the spec's table. */
export const PENDING_ROWS: readonly PendingRow[] = [
  { specRow: 2, label: 'gallery.row.shortlistEmpty', reason: 'gallery.pending.engine' },
  { specRow: 10, label: 'gallery.row.chatUnclassified', reason: 'gallery.pending.chatFreeText' },
  { specRow: 11, label: 'gallery.row.chatManipulation', reason: 'gallery.pending.chatFreeText' },
];
