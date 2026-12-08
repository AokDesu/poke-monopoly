# Jev calibration and personality separation (offline)

Spec: §8 (Eval set: calibration and personality-separation tables), §10 C5. Epic [#62](https://github.com/AokDesu/poke-monopoly/issues/62).

This file is the output of `npm run eval:calibration`. It is generated, so do not edit it by hand: run the command again and commit the result. A test fails when this file differs from what the command writes. The command is offline only. It replays the committed fixtures in `eval/jev/fixtures/` through the orchestrator with no network call, no key and no `.env`, and it never records.

## Fixtures used

- **Read:** the 136 JSON fixtures in `eval/jev/fixtures/` (each a request and the Jev answer a person recorded for it), plus the scenario definitions they replay against.
- **Recorded or synthetic:** 136 recorded, 0 synthetic. No fixture is a synthetic placeholder, and a synthetic fixture is never counted as evidence in either table below (the loader ties `synthetic` to a `synthetic-` request ID, and the script drops every synthetic row; 0 rows were dropped). `eval/jev/README.md` ("Recording", "Fixtures still to record") is the to-record list.
- **Accuracy on this base:** 154/168 rows (91.7%) against the acceptable sets, recorded fixtures only: the same figure the offline command prints (`npm run eval:jev -- --offline`), so the report has one fixture base.
- **Model:** `jev-1.13.0`, one request per fixture. The tables describe this recording, not Jev in general.
- **Not used:** `ai/speech/fixtures/recorded-replies.json` (adversarial speech strings with no decision and no confidence), the recorded chat sets in `eval/jev/chat/recorded/` (intent scores, no confidence), and any live run. Nothing here comes from the G2 duel or any live game.

## Calibration: confidence against the share correct

Each row is one recorded Choice answer: its own reported confidence, and whether the answer Jev gave is in the scenario's acceptable set. "Correct" is the raw answer, before the confidence floor and the fallback policy, as `npm run eval:jev -- --offline` scores it. Buckets are fifths of confidence, with these edges: 0.0, 0.2, 0.4, 0.6, 0.8, 1.0. Buckets are written as intervals: `[0.0, 0.2)` takes its lower edge and not its upper one, and the last, `[0.8, 1.0]`, takes 1. A bucket with fewer than 20 rows is flagged **too small** and supports no claim. The interval is the 95% Wilson score interval, which assumes the rows are independent; they are not quite (one table state is answered under four personalities), so read it as optimistic.

| Confidence | n   | Correct | Share correct | 95% interval   | Mean confidence | Read                                             |
| ---------- | --- | ------- | ------------- | -------------- | --------------- | ------------------------------------------------ |
| [0.0, 0.2) | 10  | 6       | 0.600         | 0.313 to 0.832 | 0.141           | **too small** (n < 20)                           |
| [0.2, 0.4) | 14  | 10      | 0.714         | 0.454 to 0.883 | 0.294           | **too small** (n < 20)                           |
| [0.4, 0.6) | 19  | 17      | 0.895         | 0.686 to 0.971 | 0.480           | **too small** (n < 20)                           |
| [0.6, 0.8) | 25  | 23      | 0.920         | 0.750 to 0.978 | 0.691           | n ≥ 20, a floor and not a claim that n is enough |
| [0.8, 1.0] | 44  | 43      | 0.977         | 0.882 to 0.996 | 0.913           | n ≥ 20, a floor and not a claim that n is enough |

Rows counted: 112, from 112 fixtures. Left out: 44 Noul rows (Sell answers, which carry no confidence) and 12 rows scored from the applied last-Sell-Phase sale (Jev is not asked there, spec §5.6).

### Decision points in each bucket

| Confidence | ability_window | deal_response | encounter | promise_response | pvp_response | reward | strategy |
| ---------- | -------------- | ------------- | --------- | ---------------- | ------------ | ------ | -------- |
| [0.0, 0.2) | 2              | 5             | 1         | 0                | 1            | 0      | 1        |
| [0.2, 0.4) | 1              | 5             | 5         | 1                | 1            | 0      | 1        |
| [0.4, 0.6) | 3              | 6             | 4         | 1                | 0            | 1      | 4        |
| [0.6, 0.8) | 3              | 3             | 8         | 3                | 1            | 3      | 4        |
| [0.8, 1.0] | 3              | 1             | 0         | 11               | 9            | 4      | 16       |

**What this supports.** 2 of 5 buckets have at least 20 rows; the flagged ones are 0.0 to 0.2 (n=10), 0.2 to 0.4 (n=14), 0.4 to 0.6 (n=19). The buckets that are big enough describe this recording only, and a share correct is compared with that bucket's mean confidence, not read as a calibration curve for Jev in general. The decision points and the four personalities are mixed across the buckets and not evenly: the table above counts the rows of each decision point per bucket, and a decision point can be missing from a bucket (the [0.0, 0.2) bucket has no promise_response, reward rows; the [0.2, 0.4) bucket has no reward rows; the [0.4, 0.6) bucket has no pvp_response rows; the [0.8, 1.0] bucket has no encounter rows). The acceptable sets are judgements. Read together with the interval, a share correct here does not show that a higher confidence means a better answer.

## Personality separation

Over the table states that have a recorded fixture for all four personalities (Greedy, Aggressive, Cautious, Opportunist), the same engine state in all four requests, and Jev's own answers. A scenario "differs" when at least one question got two different Jev answers across the four personalities (the raw answer, as in the calibration table); the last columns repeat the count for the action the orchestrator applied after the confidence floor. A personality split is a table state whose acceptable sets differ between personalities, so the design expects them to separate (this is not the "contrast" kinds of `eval/jev/README.md`, which name four decision themes); a control has the same acceptable set for all four, so any difference there is Jev's own variation or the personality instructions moving it. A cell with fewer than 20 scenarios is flagged **too small**. Scenarios are few and each has one recording, so the shares are counts with n, not an effect size.

| Table states                               | n (scenarios) | Jev answer differs | Share | 95% interval   | Applied action differs | Share | Read                                             |
| ------------------------------------------ | ------------- | ------------------ | ----- | -------------- | ---------------------- | ----- | ------------------------------------------------ |
| Personality split (acceptable sets differ) | 22            | 18                 | 0.818 | 0.615 to 0.927 | 17                     | 0.773 | n ≥ 20, a floor and not a claim that n is enough |
| Personality split, non-Sell only           | 18            | 15                 | 0.833 | 0.608 to 0.942 | 14                     | 0.778 | **too small** (n < 20)                           |
| Control (acceptable sets equal)            | 6             | 2                  | 0.333 | 0.097 to 0.700 | 0                      | 0.000 | **too small** (n < 20)                           |
| All paired                                 | 28            | 20                 | 0.714 | 0.529 to 0.847 | 17                     | 0.607 | n ≥ 20, a floor and not a claim that n is enough |
| All paired, non-Sell only                  | 24            | 17                 | 0.708 | 0.508 to 0.851 | 14                     | 0.583 | n ≥ 20, a floor and not a claim that n is enough |

| Personality | Scenarios | Rows | Rows correct | Share correct | 95% interval   | Read                                                                                            |
| ----------- | --------- | ---- | ------------ | ------------- | -------------- | ----------------------------------------------------------------------------------------------- |
| Greedy      | 28        | 32   | 30           | 0.938         | 0.799 to 0.983 | n ≥ 20, a floor and not a claim that n is enough; 32 rows over 28 scenarios are not independent |
| Aggressive  | 28        | 32   | 30           | 0.938         | 0.799 to 0.983 | n ≥ 20, a floor and not a claim that n is enough; 32 rows over 28 scenarios are not independent |
| Cautious    | 28        | 32   | 28           | 0.875         | 0.719 to 0.950 | n ≥ 20, a floor and not a claim that n is enough; 32 rows over 28 scenarios are not independent |
| Opportunist | 28        | 32   | 30           | 0.938         | 0.799 to 0.983 | n ≥ 20, a floor and not a claim that n is enough; 32 rows over 28 scenarios are not independent |

For a Sell question the answer is the Noul read at each personality's own sell threshold (as the offline command scores it), so on a Sell scenario a difference can come from the four thresholds and not from Jev's number alone; the "non-Sell only" rows leave the Sell scenarios out so that the headline does not mix the two. Rows are the answers of the paired scenarios only (Jev answers: Choice and Noul rows, scored against the acceptable sets, Sell at the personality's own threshold as the offline command does), so they are a subset of the totals in `eval/jev/README.md`.

**Paired scenarios:** 28 (`deal-counter-repel-overpay`, `deal-fair-eevee-sale`, `deal-lopsided-snorlax-sale`, `deal-low-trust-eevee-sale`, `deal-reject-repel-overpay-low-trust`, `encounter-magikarp-only-ultra`, `encounter-pidgey-poke-or-great`, `encounter-rare-snorlax-ultra`, `promise-promiser-high-trust`, `promise-promiser-low-trust`, `promise-recipient-high-trust`, `promise-recipient-low-trust`, `pvp-response-even`, `pvp-response-favoured`, `pvp-response-underdog`, `reward-gym-won`, `reward-pvp-won`, `sell-gyarados-early-lap`, `sell-magikarp-low-sale-high-keep`, `sell-snorlax-high-sale-low-keep`, `sell-tired-eevee`, `strategy-mixed-items-two-rivals`, `strategy-pickpocket-rich-rival`, `strategy-pickpocket-richer-target`, `strategy-repel-leader-near-start`, `window-defender-favoured`, `window-defender-underdog`, `window-pickpocket-block`).

**Where Jev's answers differed:** personality split `deal-counter-repel-overpay`, `deal-fair-eevee-sale`, `deal-low-trust-eevee-sale`, `deal-reject-repel-overpay-low-trust`, `encounter-magikarp-only-ultra`, `pvp-response-even`, `pvp-response-underdog`, `reward-gym-won`, `reward-pvp-won`, `sell-magikarp-low-sale-high-keep`, `sell-snorlax-high-sale-low-keep`, `sell-tired-eevee`, `strategy-mixed-items-two-rivals`, `strategy-pickpocket-rich-rival`, `strategy-pickpocket-richer-target`, `strategy-repel-leader-near-start`, `window-defender-favoured`, `window-defender-underdog`; control `encounter-pidgey-poke-or-great`, `encounter-rare-snorlax-ultra`.

**Left out of the paired set:** `sell-last-phase-final-round` (Jev is not asked in the last Sell Phase, spec §5.6, so there are no Jev answers to compare). Table states recorded for fewer than four personalities (12): `encounter-common-many-poke-balls` (Greedy); `encounter-rare-dratini-poke-only` (Greedy); `encounter-scyther-great` (Greedy); `encounter-weedle-poke-or-great` (Aggressive, Cautious, Opportunist); `sell-last-phase-gym-ahead` (Aggressive, Cautious, Opportunist); `sell-researcher-class-bonus` (Greedy); `strategy-battle-ticket-ahead` (Aggressive, Cautious, Opportunist); `strategy-battle-ticket-leader` (Aggressive, Cautious, Opportunist); `strategy-far-ahead-pickpocket-poor` (Greedy); `strategy-four-seats-pickpocket-repel` (Greedy); `strategy-lucky-egg-only` (Greedy); `strategy-pickpocket-final-round` (Greedy).

**What this supports.** These rows have fewer than 20 scenarios, so no claim is made about them: "personality split, non-Sell", "control". A row with 20 or more scenarios has reached a floor for reading its counts and is not shown to be big enough: 20 is a minimum for saying anything, not a sufficiency claim, and the four answers to one state are not independent. The table counts how often the four recorded answers differ on the same state. It does not show an effect size for personality and does not show that Jev plays a personality: the acceptable sets are judgements, each state was recorded once, and the control count is the only gauge of how much answers move with no designed reason. Chat, memory and personality swap are not covered here.
