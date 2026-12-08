# Final report: outline, section owners and an index of where each number comes from

Issue [#223](https://github.com/AokDesu/poke-monopoly/issues/223), under [#66](https://github.com/AokDesu/poke-monopoly/issues/66). Spec: §1 (success criteria), §8 (the four verification layers), §9 (spend), §10 C6 (the report separates policy-only results from Jev results), §11 step 8.

Runbook and key handling for the server, and for the `npm run usage` summary this report quotes: [../runbook.md](../runbook.md).

This folder is the scaffold of the course report. It holds no results. Course staff can open this file and see what the report will claim, which committed file backs each claim, who writes each part, and what is still open, before any prose is written. The slide deck is assembled from the same index.

Drafts of the stream B sections (A2, A3, A4, A5, A7, B2 and Part D) are in [stream-b-draft.md](stream-b-draft.md). They quote this outline's evidence and mark every live result pending.

The course's required report format and length are not recorded anywhere in the repository (`docs/PLAN.md` lists only the due date), so this scaffold is plain Markdown. Whoever learns the format records it in `docs/PLAN.md` and adjusts this outline in the same pull request.

## How to read this outline

Every row has one of three statuses.

|Status|Meaning|
|---|---|
|have|The evidence file is committed on `main` and answers the claim at the scope named in the row's limits.|
|pending|The evidence is a plan, an open task or a run that has not happened. The row links the plan or the issue. Nothing pending is quoted as a result.|
|not claimed|The report does not make this claim. The row says why, so the omission is a decision and not an oversight.|

Evidence reports are snapshots. Each one was run on a named build and says which merged work it does not cover. When the report is assembled, each file's own build record is read again and any change since then is stated (see the limitations list below).

## Rules for writing the report

1. **No number is typed into the report except as a quoted pointer to its source file.** A figure appears only as a quotation copied from a committed file, next to that file's path, the heading or field it came from, and the command and build that produced it. The outline below types no figure at all: it names the file and the field, and the quotation is made when the report is assembled. A figure that has no committed source file is not used.
2. **Policy-only results and Jev results never share a table.** Policy-only means a game or test where no Jev or Haiku call happens: random, scripted or fallback policies. Jev results are anything where Jev decided or was scored. A table, chart or slide shows one or the other.
3. **Each side says what it can and cannot show** (spec §8, last bullet): graphs from policies we configured ourselves prove only that the rules work, not that Jev understands relationships. The one sentence for each side is in its section below, and the report repeats it at the top of that section.
4. **Pending evidence is marked pending with its link.** A plan is not a result, and an open pull request is not on `main`.
5. **No participant is named.** Playtest evidence refers to participant codes only (spec §9, `docs/playtest/PROTOCOL.md` section 2).
6. **No key, usage-log body or game state** is copied into the report. The usage log is git-ignored and stays on the machine that wrote it.

## Section owners

Stream owners are those in `docs/PLAN.md`: A is punkharb (engine and sim), B is Mrmo0p (Jev, AI and eval), C is AokDesu (web UI and playtest).

Each owner confirms their sections in the review of the pull request that adds this folder: the owner reads the rows of the sections below that name their stream, and says in the review that the claims, evidence paths, statuses and limits are right for their work. The rota puts the stream C pull request with punkharb for review, so the stream B owner is asked to confirm by a review comment as well. A section whose owner has not confirmed is not final.

|Section|Content|Owner|
|---|---|---|
|[A0](#a0-hypotheses-h1-h2-and-h3)|Hypotheses H1, H2 and H3|C (AokDesu)|
|[Part A, section A1](#a1-illegalappliedactioncount--0)|Illegal applied actions, no model in the loop and Jev in the loop|A (punkharb)|
|[A2](#a2-hidden-information-leaks--0)|Hidden-information leaks|B (Mrmo0p)|
|[A3](#a3-a-game-can-finish-with-jev-or-haiku-off-or-down)|A game finishes with Jev or Haiku off or down|B (Mrmo0p)|
|[A4](#a4-ai-spend-against-the-caps)|AI spend against the caps|B (Mrmo0p)|
|[A5](#a5-ai-decision-time-per-turn)|AI decision time per turn|B (Mrmo0p)|
|[A6](#a6-players-can-tell-an-opponents-personality)|Players can tell an opponent's personality|C (AokDesu)|
|[A7](#a7-personality-or-messages-change-choices-in-controlled-scenarios)|Personality or messages change choices in controlled scenarios|B (Mrmo0p)|
|[Part B, B1](#b1-tests)|Tests layer|A (punkharb)|
|[B2](#b2-eval-set)|Eval set layer|B (Mrmo0p)|
|[B3](#b3-critic)|Critic layer|A (punkharb)|
|[B4](#b4-human)|Human layer|C (AokDesu)|
|[Part C](#part-c-policy-only-results)|Policy-only results and their figure index|A (punkharb)|
|[Part D](#part-d-jev-results)|Jev results and their figure index|B (Mrmo0p)|
|[Part E](#part-e-spend-and-playtest-figures)|Spend and playtest figure index|B for spend, C for playtest|
|[Part F](#part-f-limitations)|Limitations|C (AokDesu), each row names its source owner|

Final assembly and the demo script belong to stream C. The results prose is written later, by each owner, from the index below.

## Part A: one section per success criterion (spec §1)

The criteria are the rows of the §1 table, in that order. Evidence is split by what was in the loop, and a criterion that has both kinds gets two tables, one for no model and one for Jev, so no table mixes them. The `Stream` column names who produced or owns the evidence.

### A0. Hypotheses H1, H2 and H3

Spec §1 states three hypotheses. They have no row in the criteria table, so this section says which criteria test each.

|Hypothesis|Tested by|Note|
|---|---|---|
|H1 Fun: keep-or-sell, Ball choice and attacking are decisions players genuinely hesitate over|The Human layer only: the hesitation answers and the facilitator's hesitation record ([B4](#b4-human)).|No criterion row in the §1 table measures H1. The playtest reports findings and claims no statistical significance (spec §8, Human). Gate G1 asked a narrower version of it and has no verdict yet ([limitation L1](#part-f-limitations)).|
|H2 Personality: personality, chat and memory observably change what the AI does|[A6](#a6-players-can-tell-an-opponents-personality) and [A7](#a7-personality-or-messages-change-choices-in-controlled-scenarios)|Chat evidence covers the player's chat only. Table talk never enters a decision (spec §8, Personality and chat).|
|H3 Engineering: Jev decides on time, legally, at controlled cost, with auditable rules|[A1](#a1-illegalappliedactioncount--0) to [A5](#a5-ai-decision-time-per-turn)|"On time" is a target and "controlled cost" is a hard cap, so they are reported differently.|

### A1. `illegalAppliedActionCount = 0`

Spec §1: hard gate, measured over every test, sim and playtest. Writer: A (punkharb). The Jev part is confirmed by B.

**No model in the loop**

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`docs/c1-exit-report.md`, section "Criterion 1"|have|Policy-only sim batches at each seat count on the tuning seeds, each reporting `illegalAppliedActionCount` and `invariantFailures`.|An early engine, a random policy, tuning seeds that are not held out. Quote only as the cycle 1 record.|A|
|`docs/c4-300-game-report.md`, section "Results by seat count"|have|Policy-only batches at each seat count on evaluation seeds, class and seat balanced, failures per batch.|Its own words: a pre-merge baseline. Random policy, Social window off, no Events, no keep value, and two invariants then pending. Zero here does not claim the pending checks ran.|A|
|`docs/release/engine-triage.md`, ET-06|have|The same three commands re-run on a later build, with no failing seed.|The file itself calls the evidence stale for Events, Deals and settlement. It is a regression recheck on published seeds, not a new held-out set.|A|
|[C5 policy-only results](../experiments/c5-policy-results.md#run-record)|have|The held-out run finished 1,008 games with 0 illegal applied actions and 0 active-invariant failures.|Fixed policy-only runner and pinned build. The training run is recorded separately.|A|
|`.github/workflows/ci.yml`|have|Every pull request runs the engine tests and policy-only sims at each seat count (spec §7), so the gate is checked on every change.|The run logs are on GitHub and not in the repository. Cite a run by its URL if one is used.|A|

**Jev in the loop**

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`docs/c4-300-game-report.md`, section "Required validation", the offline Jev evaluation paragraph|have|Recorded Jev answers replayed through the orchestrator never produced an illegal applied action.|A replay of recordings over a fixed scenario set, not live play. Quote the command output, not the policy-only tables in the same file. That paragraph predates the personality scenarios and the recorded chat sets, so for the offline replay quote the newer source named in [Part D](#part-d-jev-results) instead.|B|
|The Jev-in-the-loop game set (spec §8 Simulation, §10 C5), issue [#62](https://github.com/AokDesu/poke-monopoly/issues/62): the paired Hard against Normal duel in `docs/experiments/g2-hard-vs-normal.md`, "Integrity"|have, 2 seats, Greedy only, no Sell question|`illegalAppliedActionCount` over live Jev games, with invariant and replay failures.|Two seats, Greedy on every seat, 792 games, no live Sell question. It stands in for the 100 Jev-in-the-loop games (spec §10 C5) and is not a three- or four-seat set ([L11](#part-f-limitations)). Its spend is in [A4](#a4-ai-spend-against-the-caps).|B|
|Playtest sheets, `docs/playtest/p5/`|pending|Spec §1 says "every playtest". The session sheet has no column for it, so the exported game log is where it would be read.|No Cycle 5 sheet is committed yet. Whether and where the report reads the count from a log is a decision for B and C.|C|

### A2. Hidden-information leaks = 0

Spec §1: hard gate, adversarial set including generated speech (§8). Writer: B (Mrmo0p).

**No model in the loop**

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`engine/observation.test.ts`, `engine/spectator.test.ts`, `engine/movement-effects.test.ts`|have|Each seat's observation carries no other seat's private data, over many generated states.|These are tests, so the evidence is the test run, not a table of figures. `docs/release/engine-triage.md` (ET-05) records that the observation check has little time margin and can time out on a loaded machine. The hostile Ability policy behind some of these tests is marked "Approved rule (#192, captain, 2026-11-17)" in spec §4.1 on `main` at commit `5fa9a43`; the triage file's ET-08 still calls it unapproved and is out of date on that point.|A|

**Jev and Haiku**

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`eval/jev/chat/README.md` with `eval/jev/chat/en.json` and `eval/jev/chat/th.json`; `eval/jev/state-leaks.test.ts`|have|Adversarial messages and request-construction checks: no hidden information reaches a Jev request.|`docs/c4-300-game-report.md` and the triage file were run before the English half merged, so they count only part of the set. Re-run `npm run eval:jev -- --offline` at assembly and quote the new output.|B|
|`ai/speech/speak.test.ts`, `ai/speech/speech.test.ts`, `ai/speech/exchange.test.ts`, with `ai/speech/fixtures/recorded-replies.json` and `ai/speech/fixtures/exchange-gate.json`|have|Generated speech is screened and cannot carry a digit, an offer, a promise or a non-public item name. The screen rejects every adversarial reply in `recorded-replies.json` (a test requires at least 30 across every category) and the line bank speaks instead.|Tests against a fake writer. They do not show what live Haiku writes. `recorded-replies.json` has no provenance field, so whether its replies came from Haiku is not stated in the repository (`exchange-gate.json` says its answers are hand-written). Until stream B confirms, the report calls it a committed set of adversarial reply strings, not recorded Haiku replies.|B|
|Speech items run against recorded Haiku replies (spec §8 Eval set)|not claimed|Nothing. The report makes no speech leak or quality claim for live Haiku.|`eval/` holds no recorded Haiku replies, and no recorder command for speech items exists (no coding agent may record Haiku, spec §9). Haiku ran live in one crew game only ([P5 crew results](../playtest/p5/results.md#live-usage-and-g1)), and no replies from it are committed. See [stream-b-draft.md](stream-b-draft.md#a2-hidden-information-leaks--0).|B|
|Leaks found and fixed after the sweeps existed: [#265](https://github.com/AokDesu/poke-monopoly/pull/265) (Poison Sting in odds), [#262](https://github.com/AokDesu/poke-monopoly/pull/262) (Deal privacy), [#288](https://github.com/AokDesu/poke-monopoly/pull/288) (Deal value from a private debuff, RNG cursor in feeds)|have|Each was fixed with regression tests. The report states them, so the gate reads "no known leak", not a proof.|Listed with their tests in [stream-b-draft.md](stream-b-draft.md#a2-hidden-information-leaks--0).|A and B|

### A3. A game can finish with Jev or Haiku off or down

Spec §1: hard gate, measured by tests and kill switches, with 1, 2 and 3 AIs and in watch mode. Writer: B (Mrmo0p).

**No model in the loop**

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`docs/c4-300-game-report.md`; `docs/release/engine-triage.md`, ET-06|have|Games at each seat count finish with both server keys absent and `JEV_ENABLED=false`, `HAIKU_ENABLED=false`.|Every seat is a policy, so these are the all-AI case. They say nothing about the one-human case.|A|
|`web/src/game/watch.test.tsx`, `web/src/board/BoardScreen.test.tsx`|have|Watch mode and a human game play on in the browser tests.|Tests, with the timing caveat in ET-05.|C|

**Jev and Haiku**

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`ai/orchestrator.test.ts`, `ai/ai.test.ts`, `ai/speech/speak.test.ts`|have|Every failure class falls back and the game continues; with Haiku off the line bank speaks and the badge says why.|Tests, not a live outage. The kill switch has not been shown live in a demo.|B|
|`docs/pr-evidence/64-demo-rehearsal/README.md`, step 7 and "Step 7 detail"|have, rehearsal|A one-human game kept going with the backup-bot badge after a mid-game flip (scratch server, fake Jev client) and after a real `JEV_ENABLED=false npm start`.|Walked 2026-11-21 at `b077c1d`, before the fail-closed change in [#291](https://github.com/AokDesu/poke-monopoly/pull/291). Desktop, headless. A rehearsal, not the demo.|B|
|Demo step 7, the kill switch with a visible badge (spec §11), live|pending|A live demonstration.|Owned by the stream B epic [#65](https://github.com/AokDesu/poke-monopoly/issues/65) and the demo recipe in `docs/release/engine-triage.md` (A64-3).|B|

### A4. AI spend against the caps

Spec §1: hard cap on the total of Jev and Haiku together, and a separate hard cap on Haiku alone, tracked from the usage log (spec §9). The cap values are in `ai/jev/spend.ts` (`SPEND_CONFIG.totalCapThb` and `SPEND_CONFIG.haikuCapThb`) and in spec §1 and §9. Writer: B (Mrmo0p).

**How to read spend.** Every Jev and Haiku request writes one line to `logs/jev-usage.jsonl` (`provider` is `jev` or `haiku`; tokens and timings only). `npm run usage` prints Jev and Haiku spend separately, each with its share of its own cap, and the total against the total cap. `npm run usage -- --log <file>` reads another copy of the log. Both behaviours are described in `docs/team-setup.md`, section on the usage log.

The log is git-ignored, so each machine that made a live call has its own. The report's actual spend is the sum over every such machine's log. Which machines made live calls is not recorded in the repository, so stream B lists them when the spend report is written.

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`docs/jev-spike-report.md`, section "Cost"|have|The measured cost per game and the projection to larger game sets, from real token counts.|A projection from synthetic state, not actual spend. It covers Jev only. The report must label it a projection.|B|
|`ai/jev/spend.ts`, `ai/jev/usage-report.ts`, `ai/jev/usage-cli.ts`|have|The guard that enforces both caps and the command that reports them.|Code, not a figure. It proves the cap is enforced in code, not how much was spent. [#293](https://github.com/AokDesu/poke-monopoly/issues/293) is closed (2026-12-05) but its body still shows every checkbox unticked, so read the code, not the boxes. Checked on `main` on 2026-12-08, each item has code and a test: item 3 ([#299](https://github.com/AokDesu/poke-monopoly/pull/299): `ai/admission.ts`, `ai/jev/window.ts`; `ai/server-limits.test.ts`); items 4, 6 and 9 ([#295](https://github.com/AokDesu/poke-monopoly/pull/295): spend reservation in `ai/jev/spend.ts`, `hardOutcomesYielding` in `ai/hard.ts`; `ai/server-audit.test.ts` findings 4, 6, 9); items 5, 7, 8 and 11 ([#300](https://github.com/AokDesu/poke-monopoly/pull/300): `ai/jev/spend.ts`, speech book, ID schemas and `DecisionJournal`, `ai/security.ts`; `ai/server-audit.test.ts` findings 5, 7, 8 and `ai/security.test.ts`). Nothing in the list is unlanded. Not fixed and documented in #300: a second server process appending to the same usage log is not seen until restart. Severities were proposed, not audit verdicts, and the CSP was not checked in a browser (#300).|B|
|The spend report, `npm run usage` summaries from every machine that made live calls|have, summaries from two hosts|Total spend THB 54.32, 3.62% of the THB 1,500 cap; Haiku THB 0.0237 of its THB 150 cap.|Sum of issue [#65](https://github.com/AokDesu/poke-monopoly/issues/65) (the combined spend comment, posted 2026-12-08: THB 54.22) and the [P5 crew results](../playtest/p5/results.md#live-usage-and-g1) (THB 0.1019, of which Haiku THB 0.0237). The usage logs are git-ignored, so the figures are summaries as reported, not re-run. Table and limits in [stream-b-draft.md](stream-b-draft.md#a4-ai-spend-against-the-caps).|B|
|[P5 crew results](../playtest/p5/results.md#live-usage-and-g1)|have, provisional|Estimated Jev, Haiku and combined spend from `npm run usage` on the crew playtest host.|One live crew game; not an all-host total.|B|
|`docs/playtest/g1/ai-latency.md`|have|Spend for one live team game.|One game, Jev only, and Sell Phase requests were not included then (issue [#150](https://github.com/AokDesu/poke-monopoly/issues/150), since closed, needs a re-measure).|B|
|Policy-only runs|have|Spend is nil by construction: they ran with both keys absent.|Stated by `docs/c4-300-game-report.md`. No figure is needed.|A|

### A5. AI decision time per turn

Spec §1: a target (the 95th percentile at or under the limit in §1), "report actuals". It is not a hard gate. Writer: B (Mrmo0p).

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`docs/jev-spike-report.md`, section "Latency"|have|Live request latency from a home network, with the request deadlines of spec §5.6 compared.|A request-level measurement on synthetic state, not decision time per turn. Network and city are recorded for part of the runs only.|B|
|`docs/playtest/g1/ai-latency.md`, "Results"|have|An early measurement of AI decision time per turn.|Its own words: provisional, from one team game, "not a gate measurement". It covers Strategy and Encounter only and predates the Sell fix.|B|
|[P5 crew results](../playtest/p5/results.md#live-usage-and-g1)|have, provisional|Jev turn latency over 19 logged turns.|One live crew game on the pinned P5 build; not a participant latency sample.|B|
|Per-session decision time from each live-Jev playtest, read with `npm run usage -- --log <file>` (`docs/playtest/PROTOCOL.md`, section 1)|pending|Decision time per turn over real participant sessions.|Needs sessions run on a build with live Jev. None is committed.|B and C|
|Decision time over the Jev-in-the-loop game set, the paired Hard against Normal duel (`docs/experiments/g2-hard-vs-normal.md`, "Decision latency and fallbacks by difficulty")|have|End-to-end decision time, measured around the whole decision including the Jev request: Hard p50 / p95 469 / 661 ms, AI turn p95 1,079 ms; Normal 258 / 294 ms, AI turn p95 550 ms. Separately, the fallback policy chose 65.2% of Hard and 73.1% of Normal actions, mostly because a valid Jev answer came back below the confidence threshold (`low_confidence` 56.8% and 64.8%).|The decision counts (5,549 Hard, 16,989 Normal) include about 8% `missing_facts` fallbacks (0.084 Hard, 0.083 Normal) that sent no Jev request. The source does not split the time between Jev and the fallback policy, so no figure here is Jev's time alone. Two seats, Greedy, one machine and its load on 2 Dec 2026 ([L11](#part-f-limitations)).|B|
|Decision time for fallback or policy-only games|not claimed|n/a|The criterion is about Jev. Fallback timing is not a claim.|n/a|

### A6. Players can tell an opponent's personality

Spec §1: playtest with the Human-layer cohort, reported with no claim of statistical significance. Writer: C (AokDesu).

**People**

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`docs/playtest/PROTOCOL.md` section 6 (the four questions) and `docs/playtest/session-sheet.csv` (column `q2_opponent_personality`)|have|How the answers will be collected. The protocol is the method.|A method, not results.|C|
|`docs/playtest/p5/README.md`, with the Cycle 5 sheets `docs/playtest/p5/session-sheet-<host>.csv`|pending|The participants' answers about each rival's personality, one row per session.|The build is pinned. No participant answers are available from the crew playtest.|C|
|`docs/playtest/g1/session-sheet-A.csv`, `docs/playtest/g1/session-sheet-B.csv`|have|Early answers from the gate G1 round. Question 2 is answered there.|A different round, a much earlier build, and Jev off in some sessions. Do not mix G1 and Cycle 5 rows in one table.|C|
|Statistical significance of any personality finding|not claimed|n/a|Spec §1 and §8 say none is claimed.|n/a|

### A7. Personality or messages change choices in controlled scenarios

Spec §1: eval set, reported with n and effect size. Writer: B (Mrmo0p). Policy-only and Jev are in separate tables.

**No model in the loop**

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`sim/analysis/paired.ts` and `sim/analysis/paired.test.ts`|have|The paired-block method used in the [C5 policy-only results](../experiments/c5-policy-results.md#paired-win-credit-and-ties).|The paired effects describe configured policy choices.|A|
|`docs/experiments/c5-policy-plan.md`, "Background seats"|have|States that personality backgrounds in the policy experiment are configured behaviour.|Its own words: "not Jev personality evidence". Nothing in the policy-only runs supports a personality claim about Jev.|A|

**Jev in the loop**

|Evidence|Status|What it can show|Limits|Stream|
|---|---|---|---|---|
|`eval/jev/scenarios.ts`, `eval/jev/personality-scenarios.ts`, `eval/jev/scenario-kit.ts` and `eval/jev/fixtures/`; the scenario tables and the section "Results of the recording" in `eval/jev/README.md`; `eval/README.md` (merged in pull request [#235](https://github.com/AokDesu/poke-monopoly/pull/235) for issue [#233](https://github.com/AokDesu/poke-monopoly/issues/233))|have|The decision scenarios for Greedy, Aggressive, Cautious and Opportunist, each with an acceptable-answer set, a written reason and a recorded `jev` answer. Within one state the requests differ only in the personality, which is the paired design of spec §8, and a test checks that. The README gives rows correct per personality and the misses.|Accuracy against acceptable sets that are themselves judgements, with small counts. The README says these are "not a general claim about Jev or the personalities", and `eval/README.md` itself says no calibration claim yet. Recorded once against one pinned model.|B|
|Personality-separation table over those paired scenarios, `eval/jev/calibration-report.md`|have, small n|How often the four personalities answered differently on the same scenario, with n, split into designed personality splits and controls.|It counts differing answers and gives no effect size. The control cell is below the file's minimum n and is flagged. One recording of one pinned model.|B|
|Effect size for the personality contrast|pending|Personality changes choices, with n and effect size (spec §8).|No committed file reports an effect size. Stream B epic [#62](https://github.com/AokDesu/poke-monopoly/issues/62).|B|
|Chat compared as no message, neutral and relevant persuasion|not claimed|n/a|Not run. The report does not say chat changes choices ([L10](#part-f-limitations)). Table talk is excluded from this comparison by spec.|B|
|`eval/jev/promise-scenarios.ts` and the section "Promise response scenarios" in `eval/jev/README.md`|have, partial|A first, narrow look at memory: the `promise_response` answer after two promises kept (high trust) against one broken (low trust), per personality, with recorded answers.|Trust, history and role change together, and one decision point is covered, so it is not the memory-only contrast of spec §8. It does not replace the row below. Stream B decides whether the report calls it memory evidence.|B|
|A history of kept promises compared with a history of broken ones, over choices generally|not claimed|n/a|Not run. The report does not say memory changes choices beyond the narrow promise-response row above ([L10](#part-f-limitations)).|B|
|Deal Card response, accuracy of the raw answer against the applied action|have, small n|Jev's answer to a Deal question scored raw (`eval/jev/README.md`, "Deal Card scenarios", the table of the 20 deal rows) and, separately, the applied action's legality (the offline command's replay check, `illegalAppliedActionCount`, which covers the 20 Deal fixtures).|[#286](https://github.com/AokDesu/poke-monopoly/pull/286) merged: the Deal question, `ai/deal-response.ts` and the 20 fixtures are on `main`. The raw score is 20 rows from one recording. No committed file scores the applied action for accuracy, so none is quoted. Report the two figures apart.|B|
|Calibration (confidence against correctness) and personality-separation tables, `eval/jev/calibration-report.md`|have, small n|Spec §8 Eval set deliverables, from the recorded answers, offline.|Buckets and cells under the file's minimum n are flagged and support no claim. Raw answers against the acceptable sets, which are judgements. No synthetic fixture counts.|B|

## Part B: one section per verification layer (spec §8)

Each layer covers what the one below misses. A section here names the layer's gate and where the evidence is. Rows that already appear in Part A are named by section, not repeated.

### B1. Tests

Owner: A (punkharb). Gate: every test passes in CI (spec §8).

|Claim|Evidence|Status|Limits|
|---|---|---|---|
|Engine invariants hold over generated action sequences and replay is deterministic|The engine, sim and property tests; `.github/workflows/ci.yml`; [A1](#a1-illegalappliedactioncount--0)|have|The triage file's reading (two invariants pending, deals atomic and promises close on the right turn) is older than `main`. On `main` (checked 2026-12-08), `engine/invariants.ts` marks both `promise-closes-on-own-turn` and `deals-atomic` `active`, so deal atomicity is checked by an invariant (L4). Read `INVARIANTS` at assembly for what is active.|
|The full suite passes in one run on a developer machine|`docs/release/engine-triage.md`, ET-05|pending|Its own words: the suite times out under load while the rules hold. CI is the record. Do not quote a local full-suite pass unless one was observed.|

### B2. Eval set

Owner: B (Mrmo0p). Gate: report accuracy, calibration and personality separation, leaks = 0 (spec §8). This layer is **Jev-only**.

|Claim|Evidence|Status|Limits|
|---|---|---|---|
|Decision scenarios, chat-intent messages and adversarial items exist and run offline|`eval/README.md`, `eval/jev/README.md`, `eval/jev/scenarios.ts`, `eval/jev/personality-scenarios.ts`, `eval/jev/chat/README.md`, `eval/jev/chat/`, `npm run eval:jev -- --offline`|have|Whether the set meets the sizes spec §8 asks for is read from the command's own output at assembly, not typed here. Speech items are pending ([A2](#a2-hidden-information-leaks--0)). Take counts from `eval/jev/README.md` and the command output: the "Scenarios (spec §10 C2)" section of `eval/README.md` is the C2 snapshot (20 Greedy scenarios) and is out of date.|
|Chat-intent scores from recorded Jev answers, English and Thai|`eval/jev/chat/recorded/en.json`, `eval/jev/chat/recorded/th.json`; the section "Result note" in `eval/jev/chat/README.md` (merged in pull request [#236](https://github.com/AokDesu/poke-monopoly/pull/236))|have|Intent accuracy, ordinary messages wrongly flagged, adversarial items caught and the leak check, per language, with n.|One recording of one pinned model, counts with n, not a general accuracy claim. The recordings are Jev answers, not Haiku replies.|
|Accuracy, calibration, separation tables|[A7](#a7-personality-or-messages-change-choices-in-controlled-scenarios); `eval/jev/calibration-report.md`|have, small n|Accuracy and mean confidence are printed by the offline command; the calibration and separation tables are in the generated file, with cells below its minimum n flagged. The command's own README line is still not a calibration claim.|
|Thai free text works, or chat stays button-only (a spec §10 C4 decision)|`eval/jev/chat/README.md`, "Result note: Thai free text or button-only"; the earlier trial in `docs/jev-thai-trial.md`|have|The note compares Thai with English on the same recorded set and gives its reasons. Its own words: the decision is "proposed; the captain confirms", so the report states it as proposed until the confirmation is recorded in a committed file. The trial before it is "a trial, not a measurement", from messages the team wrote.|

### B3. Critic

Owner: A (punkharb). Gate: no single exploit policy dominates every context, reported with n (spec §8). This layer is **policy-only**.

|Claim|Evidence|Status|Limits|
|---|---|---|---|
|The plan found zero dominance candidates across the tested seat counts|[C5 Critic readout](../experiments/c5-policy-results.md#critic-readout)|have|24 pairs per cell with a seeded random control. Never-negotiate exercised chat and promises. The C5 results doc says the Deal Card checker "remained pending on this revision" (its wording, dated by that run); `deals-atomic` is active on `main` today (checked 2026-12-08), but this report does not claim the 504 pairs were re-checked against it.|
|An LLM agent hunting for exploits through MCP tools|n/a|not claimed|Spec §8 marks it a stretch layer and it is not built.|

### B4. Human

Owner: C (AokDesu). Gate: report issues and findings from a playtest, with no artificial thresholds (spec §8).

|Claim|Evidence|Status|Limits|
|---|---|---|---|
|The participant protocol stores no personal data|`docs/playtest/PROTOCOL.md`|have|A method, not proof that participant sessions ran. Participants appear as codes only.|
|Gate G1 (a gate of cycle 2) has a verdict|`docs/release/engine-triage.md`, ET-07; `docs/playtest/g1/ai-latency.md`|pending|`docs/playtest/g1/G1-report.md` does not exist. See [L1](#part-f-limitations).|
|Cycle 5 findings, issues prioritised|[P5 crew results](../playtest/p5/results.md#ranked-findings); epic [#63](https://github.com/AokDesu/poke-monopoly/issues/63)|have, provisional|Two non-blocking findings from crew testing; no human-participant sessions reported.|

## Part C: policy-only results

**What it can and cannot show.** Policy-only results show that the rules, the engine checkers and the simulation work and what configured policies do on given seeds. They cannot show that Jev decides well, understands relationships or plays a personality, because no Jev call happened in any of them (spec §8, last bullet).

Everything in this part comes from games with both server keys absent. This is the figure index for the policy-only results table or slide. No figure is typed here: each row names where the quotation comes from.

|Figure the report will quote|Source file and place|Produced by|Status|
|---|---|---|---|
|Games finished, illegal applied actions, invariant failures and aborts, per seat count, on tuning seeds|`docs/c1-exit-report.md`, "Criterion 1" tables|`npm run sim` with the commands printed in the file|have|
|The same, per seat count, on evaluation seeds, with ties, mean turns, mean final coins and win credit by seat|`docs/c4-300-game-report.md`, "Results by seat count"|The three commands in "Scope and reproducibility"|have|
|Win credit by class and participation by seat and class|`docs/c4-300-game-report.md`, "Results by class"|Same commands|have|
|The same run re-checked on a later build|`docs/release/engine-triage.md`, ET-06|The commands under "Re-run" in that file|have|
|Catching, shop and sale metrics per seat count|`docs/c1-exit-report.md`, the run output under "Criterion 1"; `docs/sim.md` defines every field|`npm run sim`|have (tuning seeds, early engine)|
|Hostile-item use per opportunity and promise accounting|[C5 hostile-item and promise tables](../experiments/c5-policy-results.md#hostile-items-and-promises)|`npm run experiment` on the C5 held-out range|have|
|Exploit-policy paired differences with intervals, per policy and seat count, with missing pairs and vacuity flags|[C5 paired results](../experiments/c5-policy-results.md#paired-win-credit-and-ties) and [exploit opportunities](../experiments/c5-policy-results.md#exploit-opportunities)|`npm run experiment` and `sim/analysis/paired.ts` on the C5 held-out range|have|
|A refreshed record for the current build, including Events, keep value, settlement and personalities|`docs/release/engine-triage.md`, ET-06 "What is still missing"|A refresh run, owned by A|pending|

The C4 report and the C5 held-out run used disjoint evaluation ranges. Both ranges are recorded as consumed in the [C5 seed ledger](../experiments/c5-policy-plan.md#seed-use-ledger).

## Part D: Jev results

**What it can and cannot show.** Jev results show what Jev answered, how fast, how often a fallback replaced it and what it cost, on the scenarios and games listed. They cannot show a balance result, a human's opinion, or anything about a Jev release other than the pinned one named in spec §12.

This is the figure index for the Jev results table or slide.

|Figure the report will quote|Source file and place|Produced by|Status|
|---|---|---|---|
|Live request latency, errors, tokens and the cost projection|`docs/jev-spike-report.md`, "Latency", "Errors and rate limits", "Tokens", "Cost"|`eval/jev/spike.ts`, raw runs in `eval/jev/results/`|have|
|Thai chat trial accuracy and latency|`docs/jev-thai-trial.md`, "Verdict" and "Run"|`eval/jev/thai-trial.ts`, raw run `eval/jev/thai-trial.json`|have, as a trial only|
|Offline scenario accuracy, fixture replays, illegal applied actions and leak checks, for all four personalities|The headline lines of `npm run eval:jev -- --offline`, quoted from the command's own output (136 fixtures, run on `e74e503`) and `eval/jev/calibration-report.md`; the section "Results of the recording" in `eval/jev/README.md` is an older base and is quoted only with that label. `docs/c4-300-game-report.md`, "Required validation", is the older quotation and is not used.|The command, run on `main` at commit `9cacb98` and again on `main` at commit `5fa9a43` (Node 24), both on 2026-11-19, after pull requests [#235](https://github.com/AokDesu/poke-monopoly/pull/235) and [#236](https://github.com/AokDesu/poke-monopoly/pull/236) merged, a third time on `main` at commit `533314e` on 2026-11-24 (Node 22.22.1), and a fourth time on `main` at commit `e74e503` on 2026-12-05 (Node 22.22.1), which holds the Deal and Battle fixtures: 136 fixtures, all recorded, accuracy 154/168 (91.7%), `illegalAppliedActionCount` 0. That is the one fixture base the report uses, and `eval/jev/calibration-report.md` states the same figures. The per-personality table in the section "Results of the recording" of `eval/jev/README.md` is an older 84-fixture base (before the Deal and Battle fixtures), so quote it only with that label. The run output itself is not committed. Run it again at assembly and quote that output with the commit it ran on.|have, refreshed on 2026-12-05|
|Chat-intent scores, English and Thai, from recorded answers|`eval/jev/chat/README.md`, "Result note"; per-item answers in `eval/jev/chat/recorded/`|`npm run eval:jev -- --offline`, run in the same refresh|have, one recording, counts with n|
|Personality scenarios: rows correct per personality and the listed misses|`eval/jev/README.md`, "Results of the recording"|`npm run eval:jev -- --offline`, run in the same refresh|have, small counts, not a general claim|
|Decision time per turn and fallback rate, one team game|`docs/playtest/g1/ai-latency.md`, "Results"|`npm run usage` and `logs/jev-decisions.jsonl` (not committed)|have, provisional|
|Jev decision time per turn and applied Jev and low-confidence backup decisions, one live crew game|[P5 crew results](../playtest/p5/results.md#live-usage-and-g1) and "What the crew exercised"|`npm run usage` on the crew playtest host and the applied-decision record (raw logs not committed)|have, provisional|
|Results over the Jev-in-the-loop game set, which is the paired Hard against Normal duel: 792 games, 2 seats, Greedy on every seat, no live Sell question|`docs/experiments/g2-hard-vs-normal.md`, "Results": "Decision latency and fallbacks by difficulty" and "Integrity". Hard decision p50 / p95 / max 469 ms / 661 ms / 1224 ms, AI turn p50 / p95 521 ms / 1079 ms, fallback rate 0.652. Normal 258 ms / 294 ms / 1020 ms, 267 ms / 550 ms, 0.731|`npm run experiment:g2`, held-out live run on 2 Dec 2026, plan v2 (stream B, [#62](https://github.com/AokDesu/poke-monopoly/issues/62), spec §10 C5)|have, 2 seats, Greedy only, no Sell question (stands in for the 100 games, [L11](#part-f-limitations))|
|Hard against Normal on paired seeds (gate G2) and the plain statement that Hard is not shown to beat Normal|`docs/experiments/g2-hard-vs-normal.md`, "Results": verdict ship-2-levels, score difference 0.003, 95% interval -0.049 to 0.056, 396 blocks|`npm run experiment:g2`, held-out live run on 2 Dec 2026, plan v2 (stream B, [#62](https://github.com/AokDesu/poke-monopoly/issues/62), spec §10 C5)|have|
|Calibration table (confidence buckets against the share correct, n per bucket) and personality-separation table (rows correct per personality, how often the four personalities answered differently on the same scenario, n)|`eval/jev/calibration-report.md`, with the fixtures it used and which are synthetic stated at the top; cells under the stated minimum n are flagged there|`npm run eval:calibration`, offline: reads the committed fixtures, no key, no network|have, one recording of one pinned model, small n flagged, not a general claim|
|Personality-swap, chat and memory paired scenarios|None|n/a|not claimed|

## Part E: spend and playtest figures

These are neither policy-only nor Jev-only, so they have their own tables. Spend covers Jev and Haiku. Playtest figures come from people.

**Spend**

|Figure the report will quote|Source file and place|Produced by|Status|
|---|---|---|---|
|Total, Jev and Haiku spend against their caps: THB 54.32, 3.62% of the THB 1,500 cap; Haiku THB 0.0237 of THB 150|Issue [#65](https://github.com/AokDesu/poke-monopoly/issues/65), combined spend comment (2026-12-08), plus the [P5 crew results](../playtest/p5/results.md#live-usage-and-g1); table in [stream-b-draft.md](stream-b-draft.md#a4-ai-spend-against-the-caps)|Stream B, [#65](https://github.com/AokDesu/poke-monopoly/issues/65); `npm run usage` on each host (logs git-ignored, summaries as reported)|have, summaries from two hosts|
|Estimated Jev, Haiku and combined spend, one live crew game|[P5 crew results](../playtest/p5/results.md#live-usage-and-g1)|`npm run usage` on the crew playtest host (raw log not committed)|have, provisional|
|Cost per game and projection|`docs/jev-spike-report.md`, "Cost"|The spike|have, labelled a projection|
|Cap values|`ai/jev/spend.ts`, `SPEND_CONFIG`; spec §1 and §9|n/a|have|

**Playtest**

|Figure the report will quote|Source file and place|Produced by|Status|
|---|---|---|---|
|Game length, drop-off, meaningful choices, hesitation counts and the four answers, per participant code. `P5` game length starts at "Go to the board", `G1` at the first-player roll, so the two are not comparable: quote them apart, never pooled (`docs/playtest/p5/README.md`)|`docs/playtest/p5/session-sheet-<host>.csv`|Facilitators, following `docs/playtest/PROTOCOL.md`|pending|
|The pinned build used for the crew playtest|[P5 build record](../playtest/p5/README.md#build-record)|The build check and crew playtest|have|
|The build each participant session ran on|The `build_commit` field in the P5 session sheets|Facilitators, following `docs/playtest/PROTOCOL.md`|pending|
|Gate G1 sheets and latency|`docs/playtest/g1/`|The G1 round|have, with no verdict ([L1](#part-f-limitations))|

## Part F: limitations

Each row is seeded from what is known today. Whoever assembles the report re-reads each source and updates it. The owner is the stream that knows the row best.

|ID|Limitation|Source|Owner|
|---|---|---|---|
|L1|**Gate G1 was not demonstrated.** There is no combined G1 report, and no facilitator-observed hesitation is logged in the committed G1 sheets. The P5 crew latency sample does not replace participant evidence. The triage file calls G1 a hard gate, and the epic says never to cut the hard gates.|`docs/release/engine-triage.md`, ET-07; `docs/playtest/g1/ai-latency.md`; [P5 crew results](../playtest/p5/results.md#live-usage-and-g1); issue [#52](https://github.com/AokDesu/poke-monopoly/issues/52)|B and C|
|L2|**Sample sizes are small and differ by source.** One game for each playtest decision-time readout (the G1 team game and the P5 crew game), on different builds. A trial of messages the team wrote for Thai chat. Synthetic state for the latency spike. Each cell of the policy experiment has few pairs by design and its intervals will be wide. The playtest has no pass threshold and no claim of significance. The report quotes n from each source next to each figure and never pools sources.|`docs/playtest/g1/ai-latency.md`; [P5 crew results](../playtest/p5/results.md#live-usage-and-g1); `docs/jev-thai-trial.md`; `docs/jev-spike-report.md`; `docs/experiments/c5-policy-plan.md`, "Analysis"|A, B and C|
|L3|**Spend is read from a log that stays on each machine.** Jev and Haiku are counted together against one cap and Haiku also has its own. `npm run usage` reports both, each against its cap. The P5 estimate covers one live crew game, not all hosts.|[A4](#a4-ai-spend-against-the-caps)|B|
|L4|**Shipped differs from specified.** Hard is cut from the UI by the G2 decision (spec §5.6, §10 C5): the duel was run and Hard is not shown to beat Normal, so a report that mentions Hard says that. Deal Cards are no longer a difference: [#164](https://github.com/AokDesu/poke-monopoly/issues/164) is closed and `deals-atomic` is `active` in `engine/invariants.ts` (both checked on 2026-12-05; the earlier snapshot of 2026-11-19 said open and pending and is superseded). The hostile Ability policy is no longer a difference: spec §4.1 marks it approved, and only the triage file's ET-08 still says otherwise. Re-check each row against `main` again at assembly and add a row for any other difference found.|Spec §1 "Delivery scope", `docs/release/engine-triage.md` (ET-01, ET-08), `docs/engine-contract.md`|A and C|
|L5|**Evidence files are snapshots.** The 300-game policy-only report is a pre-merge baseline with the Social window off, and the triage file calls it stale. Both predate work merged since, for example the English chat set, the personality scenarios, settled promises and the Social window screen. The report cites the build each file was run on and says what has changed. The triage file's ET-02 text (promise settlement not yet on main) is already out of date: the invariant is active on `main` at commit `5fa9a43`.|`docs/c4-300-game-report.md`; `docs/release/engine-triage.md`|A|
|L6|**Policy-only graphs do not show that Jev understands relationships** (spec §8, last bullet).|Spec §8|A|
|L7|**The full test suite is not clean in one local run on a shared machine.** It times out under load while the rules hold, and CI is the record.|`docs/release/engine-triage.md`, ET-05|A|
|L8|**Course report format and length are not recorded.** This scaffold is plain Markdown.|`docs/PLAN.md`|C|
|L9|**The Cycle 5 readout is crew evidence only.** It records no human-participant sessions or names.|[P5 crew results](../playtest/p5/results.md); `docs/playtest/PROTOCOL.md` section 2|C|
|L10|**Personality-swap, chat and memory paired scenarios are not claimed.** They were not run, so the report does not say that chat or memory change Jev's choices; the calibration and separation tables count recorded answers only, with small n flagged in the file.|`eval/jev/calibration-report.md`; [A7](#a7-personality-or-messages-change-choices-in-controlled-scenarios)|B|
|L11|**The Jev-in-the-loop game set is a two-seat Greedy duel.** The 792-game G2 duel stands in for the 100 Jev-in-the-loop games (spec §10 C5: proposed by the repository owner on #62, accepted by the stream B owner). It has no three- or four-seat games, no non-Greedy personalities, and no live Sell question, and the fallback policy made most of its decisions (65% to 73%). It supports legality, latency, fallback and spend at two seats with Greedy, and nothing about other seat counts or personalities.|`docs/experiments/g2-hard-vs-normal.md`, "Limitations"; spec §10 C5|B|

## Open items that block the final report

None of these is done by this folder.

- The Jev-in-the-loop game set and the Hard against Normal duel are one run, done (`docs/experiments/g2-hard-vs-normal.md`). The personality-swap, chat and memory scenarios are not claimed ([L10](#part-f-limitations)); the epic is [#62](https://github.com/AokDesu/poke-monopoly/issues/62).
- The spend report and the demo's kill-switch step: [#65](https://github.com/AokDesu/poke-monopoly/issues/65).
- The held-out policy-only run and its report: tickets under [#61](https://github.com/AokDesu/poke-monopoly/issues/61).
- Cycle 5 participant sessions: [#63](https://github.com/AokDesu/poke-monopoly/issues/63).
- A verdict for gate G1 and a re-measure of decision time after the Sell fix: [#52](https://github.com/AokDesu/poke-monopoly/issues/52).
- The speech items for the eval set, recorded by a person with the Haiku key.
