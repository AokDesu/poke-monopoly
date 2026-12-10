# Poke Monopoly: auditable AI rivals in a web board game

CSC493/691 · Intelligent Systems · Shared report for Streams A, B and C · December 2026

**The engine, not the model, decides what can happen.** Poke Monopoly uses a decision model to choose among legal actions and an optional language model to write dialogue. It keeps the game playable when either service is unavailable. The evidence supports that engineering design within the tested conditions, but not stronger claims about player enjoyment, personality recognition or competitive advantage from rollouts.

## Part A — Objectives and success criteria

### A0. Research questions and hypotheses

Poke Monopoly is a local web board game for two to four seats on a 24-space loop. Players catch Pokémon, choose whether to keep them for battle and evolution or sell them at Start, and compete for the most coins. Players can also bargain with rivals, or set up an all-AI match in watch mode. This project asks where a model helps when the game already supplies exact rules and private information must remain private.

| Hypothesis | Question | Evidence and conclusion |
| --- | --- | --- |
| H1 · Fun | Do keep-or-sell, Ball choice and attacking make players genuinely hesitate? | A6 and B4. Sell and Ball hesitation have a protocol, but the human evidence does not establish H1. |
| H2 · Personality | Do personality, chat and memory observably change decisions? | A6, A7 and Part D. Recorded choices separate in some designed states. Human recognition and the broader effects of chat and memory are not established. |
| H3 · Engineering | Can Jev decide legally, on time and within budget while the rules stay auditable? | A1–A5. No illegal actions in the cited runs; the measured latency and spend are within target. Failure and privacy results have explicit coverage limits, and one Shop inference remains (A2). |

The team adapted the move–catch–sell–battle loop to a short local game. Selling at Start makes the opportunity cost visible: a sale adds coins now, while keeping a useful Pokémon can improve later turns. Jev was selected for typed choices, probabilities and confidence, not for arithmetic, narration or interpreting the entire private game state. Haiku is a separate optional written-speech service. Its lines never settle a rule, pay a cost or change the board.

**Stream ownership:** Stream A owns the engine, replay, simulation and Critic. Stream B owns the Jev harness, evaluation, AI controls and spend. Stream C owns the web UI, human playtest, demo and report integration. The streams review each other's changes; the results below identify their evidence by method, not by contributor.

Sources: [Spec §1](../SPEC-v1.0-PokeMonopoly.md#1-goal-hypotheses-and-success-criteria-specify), [§2](../SPEC-v1.0-PokeMonopoly.md#2-engineering-principles-the-four-responsibilities) and [§5](../SPEC-v1.0-PokeMonopoly.md#5-ai-opponents-with-jev-harness).

### A1. No illegal applied actions

The engine checks a chosen ID against the current legal options and rejects stale or illegal actions. Part C records zero illegal applied actions in its keyless runs. Part D reports legality separately for recorded Jev replays and live G2. Zero observed errors is not evidence about untested conditions or future model versions.

### A2. Hidden information: tested cases and one known inference

The hidden-information criterion (zero leaks) is not claimed as met. The checks for seat observations, spectator views, Deal Cards and chat request construction found no leaks in the cases they test. The chat gate observed zero leaks across 224 constructed requests (Part D).

**One known inference remains in the Shop.** Bought utility items are secret, but the price paid and the buyer's utility item count are public. Potion is the only utility item priced at 2 coins. When a buyer without Team Rocket's discount pays 2 coins and that count rises, rivals and spectators can tell the item is a Potion. [#324](https://github.com/AokDesu/poke-monopoly/pull/324), merged after the evaluated snapshot and part of the demo build, shows the two utility offers to the buyer only; everyone else sees the Balls and the price paid. It also gives Team Rocket 2 coins off every utility item (minimum 1), so none of that class's prices names a single item. It did not change the other classes' Potion price.

The speech output screen rejects all 51 strings in the `unsafe` array of [`ai/speech/fixtures/recorded-replies.json`](../../ai/speech/fixtures/recorded-replies.json) (its test requires at least 30); their live Haiku provenance is unverified. No recorded Haiku replies are committed, and the one live crew game is not a recorded adversarial speech corpus, so the speech part of the criterion was not demonstrated. Merged fixes [#265](https://github.com/AokDesu/poke-monopoly/pull/265), [#262](https://github.com/AokDesu/poke-monopoly/pull/262) and [#288](https://github.com/AokDesu/poke-monopoly/pull/288) show why finite sentinel checks and human review are both necessary. See the [stream B section](stream-b-draft.md#a2-hidden-information-leaks--0) for the checked boundaries and fix history.

### A3. Play continues without either provider

The decision path falls back to a legal policy; the speech path falls back to the line bank. All-AI simulation and watch-mode tests exercise failure paths, and the [older demo rehearsal](../pr-evidence/64-demo-rehearsal/README.md) checked recovery and the backup badge on restart. A later [offline rehearsal](https://github.com/AokDesu/poke-monopoly/blob/62e66fe5b2398aaa7ebeb8696cddc02fa90855b5/docs/release/freeze-check.md) repeated the keyless restart from a clean install of the demo build (`b0067b75c695d2b5dc88fe76429c561967ad4374`). Neither covers every one-human arrangement through a real provider outage.

**Unverified: a human game with one, two and three AI seats under the kill switch.** [Spec §1](../SPEC-v1.0-PokeMonopoly.md#1-goal-hypotheses-and-success-criteria-specify) names this arrangement in a hard gate, and the report does not claim that part of the gate is met. The evidence covers all-AI kill-switch simulations, watch mode at two to four AI seats, and one rehearsal of one human against rival AIs. No committed test runs the human arrangement at each AI seat count with both services off. See the [coverage and gaps](stream-b-draft.md#a3-a-game-can-finish-with-jev-or-haiku-off-or-down) and the [runbook](../runbook.md#3-kill-switches).

### A4. Spend stays within the caps

The deduplicated spend from the checkouts that reported is THB 54.32 of THB 1,500 (3.62%). Haiku accounts for THB 0.0237 of its THB 150 sub-cap. This is not a complete or audited total: unreported checkouts are not counted, and spend after the snapshot is excluded. Source and build: Part E and the [all-host table](spend-summary.md).

### A5. AI turn p95 is at most two seconds in the measured samples

| Sample | AI turn p50 | AI turn p95 | What was measured |
| --- | ---: | ---: | --- |
| G2 Normal | 267 ms | 550 ms | 792-game live duel; see Part D for difficulty and decision coverage |
| G2 Hard | 521 ms | 1,079 ms | Same duel, Hard turns only |
| P5 crew | 384 ms | 1,068 ms | 19 timed turns in one live crew game |
| G1 team | 329 ms | 1,055 ms | Seven timed turns in one early team game, Strategy and Encounter only |

These are separate measurements, not pooled percentiles or a participant gate result. The request-level spike is different again: it used constructed state and timed requests rather than entire AI turns. Sources: [G2 run](../experiments/g2-hard-vs-normal.md), [P5 usage](../playtest/p5/results.md#live-usage-and-g1), [G1 timing](../playtest/g1/ai-latency.md) and [Jev spike](../jev-spike-report.md).

### A6. Players can recognise a rival's personality

The three early G1 sheets did not report successful recognition: one participant could not follow the pace; the other two did not interact with the rival. This finding is qualitative and from earlier builds. P5 crew observations are not participant answers. See Part E.

### A7. Personality or messages change choices in controlled scenarios

The Jev recordings include four-personality comparisons with the board held fixed. They show differences in choices, not a general personality effect size (Part D). The promise-response rows are a narrow illustration where trust and history are not isolated; the matched chat persuasion and general memory contrasts are not claimed. The Critic's configured personality backgrounds are not model evidence.

## Part B — The four verification layers

[Spec §8](../SPEC-v1.0-PokeMonopoly.md#8-verify-four-layers) assigns four different questions to four methods. Passing one layer does not supply missing evidence for another.

### B1. Tests: are engine states and transitions valid?

Engine invariants check resource conservation, turn and lap boundaries, option legality and state consistency. Property tests exercise sequences of legal actions. Replay tests verify that a stored action sequence preserves random outcomes rather than rolling them again. The [engine registry](../../engine/invariants.ts) includes atomic deals and promise settlement on the correct own-turn boundary. Both were active in the C4 rerun; the earlier C5 evidence did not exercise the Deal Card checker. The [CI workflow](../../.github/workflows/ci.yml) specifies the test and simulation gate; a green run applies to the build it checked.

**Result on `44b02db`:** the [C4 second rerun](../c4-300-game-rerun-2-report.md) recorded 3,996/3,996 tests passing in 183 files, and CI was [green on the same commit](https://github.com/AokDesu/poke-monopoly/actions/runs/45787121002/job/139796599123) ([engine triage](../release/engine-triage.md)). This does not cover later builds.

### B2. Eval set: how do recorded model answers compare with acceptable answers?

The [offline evaluation](../../eval/README.md) scores recorded answers against scenario-specific acceptable sets, then replays orchestrator actions to check a different property: legality. The method includes decision fixtures, bilingual intent messages and adversarial items. Part D gives the denominators and confidence buckets. The speech screen tests establish behaviour on the committed strings, not a live Haiku pass for the speech evidence requested in §8.

### B3. Critic: does one configured strategy win across contexts?

The [C5 Critic](../experiments/c5-policy-results.md#critic-readout) holds the seed and seat assignments fixed while replacing one focal policy. It measures paired win-credit differences, and checks whether the policies actually encounter opportunities to act. Part C puts the effect and interval alongside each context. The stretch LLM-driven Critic is not part of the evidence.

### B4. Human: what do people notice or struggle with?

The [protocol](../playtest/PROTOCOL.md) collects facilitator observations and four post-play questions without coaching the participant or exposing the rivals' setup. A meaningful choice excludes automatic actions; a qualifying hesitation is observed while a specific decision is open. The qualitative readout has no statistical pass threshold. G1 is a separate release gate with explicit hesitation and latency requirements. Part E keeps the early participant sheets, P5 crew checks and any later participant evidence separate.

## Part C — Policy-only results

Policy-only results show how the engine, its checkers and configured policies behave on specified seeds. No Jev call took place. These runs support engine integrity and limited balance observations; they do not show that a model understands relationships, negotiation or personality.

The [C4 second rerun](../c4-300-game-rerun-2-report.md#scope-and-reproducibility) used build `44b02db`, `npm run sim` and the same Quick evaluation seeds at two, three and four seats. The Social-on and Social-off sets each finished 300/300 games, with zero illegal applied actions, invariant failures or aborts. The Social set committed 370 deals. Games ending in a tie numbered 2 of 300 with Social off and 4 of 300 with it on. All 26 checks, including deal atomicity and correct promise settlement, were active. This supersedes the pre-Social C4 baseline for those claims.

The [C5 experiment](../experiments/c5-policy-results.md#run-record) ran `npm run experiment` on `5b96619`, using the engine and policy base at `1456099`. All 1,008 held-out game rows finished and replayed, with zero illegal applied actions or active invariant failures, forming 504 complete pairs with no missing pairs. The seven policies each played 24 pairs per seat count against seeded random. One solo winner earns 1 win credit; each of k co-winners earns 1/k.

| Policy | 2 seats: Δ pp [95% CI] | 3 seats: Δ pp [95% CI] | 4 seats: Δ pp [95% CI] |
| --- | --- | --- | --- |
| Always PvP | +2.08 [−25.00, +27.08] | −4.17 [−29.17, +20.83] | −6.25 [−27.08, +14.58] |
| Force weak target | +8.33 [0.00, +20.83] | −4.17 [−16.67, +8.33] | 0.00 [−8.33, +8.33] |
| Sell all | −8.33 [−25.00, +8.33] | −10.42 [−29.17, +8.33] | +6.25 [−12.50, +25.00] |
| Keep to evolve | −12.50 [−33.33, +8.33] | +2.08 [−12.50, +16.67] | −10.42 [−25.00, +4.17] |
| Immediate Ability | +25.00 [+8.33, +43.75] | +12.50 [−12.50, +37.50] | 0.00 [−25.00, +20.83] |
| Ultra only | +2.08 [−12.50, +18.75] | +4.17 [−18.75, +27.08] | −8.33 [−20.83, +4.17] |
| Never negotiate | −8.33 [−29.17, +12.50] | −4.17 [−20.83, +12.50] | +12.50 [0.00, +25.00] |

The table reports treatment minus control in percentage points and paired bootstrap intervals. The plan identified zero dominance candidates; a gain in one context is not universal dominance. Pair counts are small, some opportunities were rare, the Deal Card checker was pending on that revision, and a prior accidental test run opened the sell-all seed range. Its rows were discarded unread; no policy changed because of it. The [source tables](../experiments/c5-policy-results.md#paired-win-credit-and-ties) retain standardized effects, tie rates and the seed-use qualifications.

Game tie rates (any co-winners) across the 42 C5 cells of 24 games ranged from 0% to 8.33%; the [win-credit table](../experiments/c5-policy-results.md#paired-win-credit-and-ties) lists each.

Hostile-item uses over legal opportunities, summed here over personality and Lap from the [source table](../experiments/c5-policy-results.md#hostile-items-and-promises), which keeps that breakdown:

| Arm | 2 seats | 3 seats | 4 seats |
| --- | --- | --- | --- |
| Control | 183/956 | 272/1422 | 365/2044 |
| Treatment | 155/1003 | 250/1460 | 312/2090 |

Promises across all seats in the C5 Social-window games:

| Seats · arm | Offered | Accepted | Rejected | Broken | Kept with chance | Kept without chance | Closed at game end | Breach opportunity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 · control | 35 | 19 | 16 | 7 | 3 | 8 | 1 | 4 |
| 2 · treatment | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 |
| 3 · control | 32 | 19 | 13 | 4 | 4 | 9 | 2 | 5 |
| 3 · treatment | 18 | 4 | 14 | 1 | 0 | 2 | 1 | 1 |
| 4 · control | 28 | 11 | 17 | 4 | 0 | 6 | 1 | 0 |
| 4 · treatment | 21 | 7 | 14 | 3 | 0 | 3 | 1 | 0 |

The engine recorded a breach opportunity for only 10 of 60 accepted promises. That counter covers public hostile items and hostile Abilities, not PvP declarations, which can also break a promise. On this evidence most accepted promises had no counted chance to be broken.

## Part D — Jev results

These results describe one pinned model, `jev-1.13.0`, in recorded fixtures and a live two-seat duel. They do not establish game balance, player preference or performance on a different model. The offline and live samples are distinct.

### D1. Recorded decisions and calibration

At source commit `e7cd0e564a637185d96d422d3788e8c0f698a92b`, `npm run eval:jev -- --offline` replayed 136 fixtures (136 recorded, zero synthetic). It scored **154/168 (91.7%)** against the acceptable sets, with zero illegal applied actions and 43 low-confidence fallbacks. The 168 scored rows include 12 deterministic final-Sell rows where Jev was not asked; the headline is the tool's score, not 168 model answers. The separate Choice-only mean confidence was 0.678 for correct rows (n = 99) and 0.379 for misses (n = 13).

`npm run eval:calibration` regenerated the [calibration report](../../eval/jev/calibration-report.md) from the same committed sources without network access. The 112 Choice rows exclude Noul answers, which carry no confidence, and deterministic final-Sell rows. The two buckets clearing the stated minimum n are shown separately from the three flagged buckets.

| Confidence | Correct / n | 95% Wilson interval | Mean confidence |
| --- | --- | --- | ---: |
| [0.0, 0.2) | 6/10 · too small | 0.313–0.832 | 0.141 |
| [0.2, 0.4) | 10/14 · too small | 0.454–0.883 | 0.294 |
| [0.4, 0.6) | 17/19 · too small | 0.686–0.971 | 0.480 |
| [0.6, 0.8) | 23/25 · 92.0% | 0.750–0.978 | 0.691 |
| [0.8, 1.0] | 43/44 · 97.7% | 0.882–0.996 | 0.913 |

The intervals are descriptive: decision types are unevenly distributed, and answers from the same state are not independent. On 22 designed four-personality splits, raw answers differed in 18 states (95% Wilson interval 0.615–0.927) and applied actions differed in 17. The raw choices differed in two of six control states, and the applied actions differed in none; n is below the reporting floor. The non-Sell subset is also below that floor. Sell uses personality-specific thresholds, so the full count cannot isolate a model effect from the thresholds.

### D2. Chat and request privacy

| Recorded set | Intent correct | Ordinary items flagged | Adversarial items caught |
| --- | ---: | ---: | ---: |
| English | 39/40 | 0/40 | 16/16 |
| Thai | 38/40 | 0/40 | 16/16 |

The [chat evaluation](../../eval/jev/chat/README.md#result-note-thai-free-text-or-button-only-spec-8-exit-10-c4) checks 80 intent messages and 32 adversarial items. The privacy build used all 112 items from both seat perspectives: 224 constructed requests, zero observed leaks. The detector and intent classifier are separate scores. A small bilingual recording with a thin Thai detector margin does not validate a typed player chat feature or establish that messages change choices.

### D3. Live G2: Hard was not shown to beat Normal

The [held-out G2 results](../experiments/g2-hard-vs-normal.md#results) paired 792 games in 396 seed blocks using `npm run experiment:g2`. The Hard-minus-Normal score difference was **+0.003** (95% interval −0.049 to +0.056). The duel was powered for +0.10; the preregistered ship rule required an estimate of at least +0.05 with an interval above zero. The verdict was `ship-2-levels`. All 792 planned games finished with zero illegal applied actions and zero invariant failures. G2 does not support a claim that a selectable Hard mode improves strength.

| Level | Decisions | Decision p50 / p95 | Turn p95 | Fallback share |
| --- | ---: | --- | ---: | ---: |
| Normal | 16,989 | 258 / 294 ms | 550 ms | 73.1% |
| Hard | 5,549 | 469 / 661 ms | 1,079 ms | 65.2% |

Hard's focal seat had 198 wins, two ties and 196 losses. Normal's focal seat had 197 wins, two ties and 197 losses (396 games per arm); paired standardized effect was 0.005. Low confidence accounted for 64.8% of all Normal decisions and 56.8% of all Hard decisions. Total fallback shares also include other causes. Timings cover the whole decision path, including fallback where used, not isolated Jev request time. The duel ran on one host, at two seats, with Greedy in both seats and no live Sell question. These limits are central to interpreting the result, not grounds to discard it.

## Part E — Spend and playtest

### E1. Spend: reported hosts only

| Source | Jev | Haiku | Combined |
| --- | ---: | ---: | ---: |
| Stream B live runs | THB 54.22 | THB 0.00 | THB 54.22 |
| P5 live crew game | THB 0.0782 | THB 0.0237 | THB 0.1019 |
| Total (displayed) | THB 54.30 | THB 0.0237 | THB 54.32 |

See the [all-host reconciliation](spend-summary.md): G2's THB 51.09 is already inside the Stream B total; the other checked checkouts and keyless environments contributed no reported calls. Summing before rounding gives 3.62% of the THB 1,500 shared cap. Haiku counted against both the shared cap and its sub-cap. Historical samples and forecasts are not added as separate spending rows.

### E2. Playtest: distinct populations and builds

**G1 participant sheets (n = 3):** [Stream A sheet](../playtest/g1/session-sheet-A.csv) and [Stream B sheet](../playtest/g1/session-sheet-B.csv). The early builds differed. The Stream B sessions had Jev off; for G1-A01, Jev off was assumed, not observed.

| Record | G1-A01 | G1-B01 | G1-B02 |
| --- | --- | --- | --- |
| Build | `32307d7` | `08288ff` | `08288ff` |
| Game length | not recorded | 10 min | 7 min |
| Drop-off | not recorded | none | none |
| Meaningful choices | not recorded | 13 | 12 |
| Observed hesitations | not recorded | 0 | not recorded |
| Hesitated over keep or sell? | yes (Eevee's evolution) | no | yes (no detail) |
| Could tell the rival's personality? | no (too fast to follow) | no (no interaction) | no (no interaction) |
| Did conversation change the game? | no chat in build | no | no |
| When was it boring? | AI turn text too fast | none | none |

Two of three participants said they hesitated over keep or sell. A self-report does not count for G1, and none of the sheets records a qualifying observed Sell hesitation. The separate G1 team latency sample in A5 is not a participant timing sample. G1 was not demonstrated.

**P5 crew (pinned build `d535210`):** [one live Quick game, one separate backup-only watch game and targeted offline checks](../playtest/p5/results.md). It found no release blockers in those paths. P5-F01, a missing tab icon, has since been fixed. P5-F02 records that disabled Standard copy implied a later unlock; a Quick-only run did not establish Standard session length. The demo build has Standard open; no participant run cited here establishes its length. The run exercised confirmed trades, save recovery and a first multiplayer handoff, not a full pass-the-device match.

**P5 participant sheets (n = 0 in the evidence used here):** no consented coded session is available to cite in this snapshot. No participant durations, drop-offs, choice counts or answers are imputed from the crew game. The planned larger cohort was not completed. G1 starts its duration clock earlier than P5; even if both had times, they would not be pooled or compared as a duration change.

## Part F — Limitations

| ID | Limit on the conclusion |
| --- | --- |
| L1 | G1 was not demonstrated. The sheets do not establish three distinct participants with a qualifying Sell hesitation and real-play AI p95 at or below two seconds. There is no combined passing G1 readout. |
| L2 | Samples are small and nonexchangeable. The G1 timing and P5 timing are one team or crew game each; the spike used constructed state; the Critic used only 24 pairs per cell. |
| L3 | Spend comes from originating-host summaries, not a central audited ledger. The reported-host snapshot excludes later spend. A separate server appending to the same ledger is not reflected until restart. |
| L4 | Two builds differ in scope. The evaluated snapshot, `e7cd0e564a637185d96d422d3788e8c0f698a92b`, is where the [offline evaluation](#part-d--jev-results) ran: setup offered Quick, Easy, Normal and six classes, with Standard locked. The demo build, `main` at `b0067b75c695d2b5dc88fe76429c561967ad4374`, also opens Standard, Hard, Team Rocket and Collector. Experiment, playtest and live-game results come from earlier builds that their sources name, not from the demo build. Item and coin Deal Cards are present; Pokémon-for-Pokémon offers and typed player chat are out of scope in both. The G2 result is unchanged: Hard was not shown to beat Normal. |
| L5 | Evidence describes the build and settings cited. The C4 rerun replaces an older pre-Social baseline, but it does not rerun the independent C5 manifest with newer engine checkers. |
| L6 | Policy graphs test the rules and configured strategies, not whether Jev understands relationships. |
| L7 | Historical local timing failures under shared load are recorded in ET-05. CI is the required project gate; a local check on one machine does not establish timing on others. |
| L8 | The approved course format supplies an 8–10 page report and 12 slides without a template. Export pagination depends on the renderer. The shared files intentionally omit private cover identifiers. |
| L9 | P5 crew findings cover only the exercised paths. The results used here contain no consented coded P5 participant sheet and cannot support population-level claims. |
| L10 | The four-personality readout reports small-sample differences, not a causal personality effect size. No matched chat persuasion or general memory treatment was run. |
| L11 | G2 stands in for the Jev-in-the-loop game set. It has no three- or four-seat tables, no non-Greedy rivals and no live Sell question. Backup policy made most decisions. |

Generated speech (Haiku) was implemented and ran live in one crew game only, on one reporting checkout (8 requests, THB 0.0237, [P5 crew results](../playtest/p5/results.md#live-usage-and-g1)). The recorded sources document live Haiku in that one game only; the [P5 results](../playtest/p5/results.md#live-usage-and-g1) show line-bank text for one Social reply in it, and no other game's speech source is cited. The speech part of the leak gate was not demonstrated, and no speech leak or quality claim is made for live Haiku. The Shop inference in [A2](#a2-hidden-information-tested-cases-and-one-known-inference) is also a known limit on the hidden-information criterion.

Sources: [engine triage](../release/engine-triage.md), [C5 policy](../experiments/c5-policy-results.md), [calibration](../../eval/jev/calibration-report.md), [G2](../experiments/g2-hard-vs-normal.md), [P5](../playtest/p5/results.md), [spend](spend-summary.md) and [project plan](../PLAN.md).

### Figure provenance

Each headline figure above comes from the file, field, command and build below. Spend totals are the one exception to committed sources (README rule 1): the usage logs are git-ignored, so they are quoted from the named issue comments and from the P5 results file, and cover only the checkouts that reported.

| Figure | Source and field | Command | Build |
| --- | --- | --- | --- |
| 154/168 (91.7%), 136 fixtures, 43 fallbacks | [`eval/jev/README.md`](../../eval/jev/README.md), whole-set score paragraph | `npm run eval:jev -- --offline` | `e7cd0e564a637185d96d422d3788e8c0f698a92b` |
| Calibration buckets, Wilson intervals | [`eval/jev/calibration-report.md`](../../eval/jev/calibration-report.md), confidence table | `npm run eval:calibration` | same snapshot |
| 224 constructed chat requests, 0 leaks | [`eval/jev/chat/README.md`](../../eval/jev/chat/README.md), "Leak check" and "Leaks" lines | chat evaluation in that file | no build commit recorded in that file |
| 51 unsafe speech strings | `unsafe` array of `ai/speech/fixtures/recorded-replies.json` | the speech tests in `ai/speech/` | committed file; not live Haiku output |
| 3,996/3,996 tests in 183 files | [`docs/c4-300-game-rerun-2-report.md`](../c4-300-game-rerun-2-report.md#scope-and-reproducibility), command table | `npm test -- --maxWorkers=2` | `44b02db` |
| 300/300 games per set | same file, simulation results | `npm run sim` | `44b02db` |
| C5 deltas, 1,008 rows, 504 pairs | [`docs/experiments/c5-policy-results.md`](../experiments/c5-policy-results.md#run-record), paired win-credit table | `npm run experiment` | `5b96619` (policy base `1456099`) |
| G2 +0.003 [−0.049, +0.056], 792 games, 267/550 ms and 521/1,079 ms turns | [`docs/experiments/g2-hard-vs-normal.md`](../experiments/g2-hard-vs-normal.md#results), results tables | `npm run experiment:g2` | no build commit recorded in that file |
| P5 crew turn p95 1,068 ms (19 turns), 8 Haiku requests | [`docs/playtest/p5/results.md`](../playtest/p5/results.md#live-usage-and-g1), usage and timing section | `npm run usage` on the crew host | `d535210` |
| G1 team turn p95 1,055 ms (7 turns) | [`docs/playtest/g1/ai-latency.md`](../playtest/g1/ai-latency.md), results table | `npm run usage` on the team host | no build commit recorded in that file (an early team build) |
| THB 54.32, 3.62%; Haiku THB 0.0237 | [#65 correction](https://github.com/AokDesu/poke-monopoly/issues/65#issuecomment-7517356174) and [combined spend comment](https://github.com/AokDesu/poke-monopoly/issues/65#issuecomment-7514631521); [spend-summary.md](spend-summary.md) | `npm run usage` on each reporting checkout | the builds those hosts ran; unreported checkouts excluded |

### Delivery, honest demo and lessons

The project began on 5 October. The 23 November re-plan cut stretch classes, a chat rework and extra Jev games. It scheduled the code freeze for 9 December, the report and demo for 10–14 December, and submission for 15 December. On 8 December the repository owner decided to open Standard and Hard and to return Team Rocket and Collector; setup offered the first two from 9 December and the two classes from 10 December. On 10 December the demo below was [rehearsed offline](https://github.com/AokDesu/poke-monopoly/blob/62e66fe5b2398aaa7ebeb8696cddc02fa90855b5/docs/release/freeze-check.md) without server keys, from a clean checkout of `main` at `b0067b75c695d2b5dc88fe76429c561967ad4374`; the eight steps passed within that offline scope. Step 3 used a scripted stand-in and step 7 a keyless restart, so the live Jev demonstration of both is still outstanding. No freeze tag was created, and the rehearsal was a technical check, not a participant playtest.

The [§11 demo](../SPEC-v1.0-PokeMonopoly.md#11-an-honest-demo) follows eight steps: (1) set up rivals, (2) load and announce a prepared scene with two legal options, (3) show the demo-only choice panel with a live Jev answer if available and the engine-applied result, (4) show challenge and response, (5) take a battle reward and inspect evolution, (6) show promise memory without claiming a causal negotiation effect, (7) restart with the Jev switch off and show continued play with the backup badge, and (8) show the committed policy and Jev results tables with their limits, beside the three commands `npm run sim -- --games 100 --seed <n>`, `npm run eval:jev -- --offline` and `npm run usage`. If the provider is not available, the demo says backup and shows no fabricated probabilities. The Haiku switch is independent and leaves the line bank available.

Four lessons follow. First, an engine-enforced legal option set is more dependable than asking a model to obey every rule in prose. Second, preregistration makes a negative result actionable: G2 does not justify stronger-opponent claims. Third, recovery and privacy require checking what the player can infer from secondary outputs, not just removing secret fields from requests. Finally, keeping live keys out of agent worktrees makes the repeatable offline checks cheap; logged spend remains attributable to the live runs that used it.
