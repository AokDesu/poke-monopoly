# Final report, stream B: A2, A3, A4, A5, A7, B2 and Part D

Issue [#65](https://github.com/AokDesu/poke-monopoly/issues/65), part of the final report ([#223](https://github.com/AokDesu/poke-monopoly/issues/223), outline in [README.md](README.md)). Spec: §1, §8, §9, §10 (C6).

These are the stream B sections of the report, written from what is on `main`. Each section opens with a short paragraph that can be read without its tables; the tables that follow are the evidence behind it. The sections follow the outline's "Rules for writing the report": every claim names its evidence path and states n and limits, and a figure appears only as a quotation from a committed file. The one exception is spend, whose usage logs are git-ignored: the spend figures are quoted from issue [#65](https://github.com/AokDesu/poke-monopoly/issues/65) and from a committed playtest file, and each says so. No usage-log body is quoted anywhere.

Three words mark a row's state. `have` means the evidence is committed and answers the claim at the scope stated. `pending` means a run that has not happened yet, with what produces it and its issue. `not claimed` means the report does not make that claim, with the reason.

Section headings and anchors match the outline, so this file can be pasted section by section. The outline's rows stay the index; this file holds the prose and the quotations.

## Build record

|Item|Value|
|---|---|
|Read at|B2, D1, D2, D3 and D4: `main` commit `e74e503` (2026-12-05). A2 to A4 and the chat figures were read at `533314e` (2026-11-24) and say so where they quote it|
|Offline eval|`npm run eval:jev -- --offline`, run on `e74e503` (and on `533314e` for the chat figures), exit 0. Node v22.22.1 (`package.json` asks for `^24.15.0`; the command printed no engine complaint). `TYPESAFE_API_KEY` and `ANTHROPIC_API_KEY` unset, no `.env` read, no network call|
|Output|Not committed. The B2 and D1 accuracy, confidence, fixture and fallback figures are quoted from the command's own output on `e74e503`, the 136-fixture base that `eval/jev/calibration-report.md` also uses. The per-personality rows in A7 come from `eval/jev/README.md` on an older 84-fixture base and are labelled there. The chat rows are quoted from `eval/jev/chat/README.md`; the command's output on `533314e` and on `e74e503` matched them|
|Spend|Read on 2026-12-08 from two sources, because the usage logs are git-ignored and no log body is committed: the combined spend comment on issue [#65](https://github.com/AokDesu/poke-monopoly/issues/65) (posted 2026-12-08, covering the stream B host and the hosts that reported none), and `docs/playtest/p5/results.md`, "Live usage and G1", at `e7cd0e5` (the crew host's one live game). The figures are copied from them, not re-run|
|Added since `533314e`|[#286](https://github.com/AokDesu/poke-monopoly/pull/286) (Deal Card response, D3) and [#292](https://github.com/AokDesu/poke-monopoly/pull/292) (G2 duel harness) are merged, and [#293](https://github.com/AokDesu/poke-monopoly/issues/293) is closed, with items 3 ([#299](https://github.com/AokDesu/poke-monopoly/pull/299)), 4, 6 and 9 ([#295](https://github.com/AokDesu/poke-monopoly/pull/295)) and 5, 7, 8 and 11 ([#300](https://github.com/AokDesu/poke-monopoly/pull/300)) landed on `main` (checked 2026-12-08, its checkboxes were never ticked). The G2 results (`docs/experiments/g2-hard-vs-normal.md`, on `main` via [#313](https://github.com/AokDesu/poke-monopoly/pull/313)) and the generated `eval/jev/calibration-report.md` (`npm run eval:calibration`, offline, reads the committed fixtures, none synthetic)|

When the report is assembled, re-run the command and re-read every file named below.

## Status of the rows

|Row|Status today|Still to come|
|---|---|---|
|[A2](#a2-hidden-information-leaks--0)|have, as "no known leak and tests assert none"; speech items against recorded Haiku replies not claimed|Nothing for the speech items: no recorded Haiku replies exist|
|[A3](#a3-a-game-can-finish-with-jev-or-haiku-off-or-down)|have for Jev or Haiku off or down with the server up; gaps stated|Demo step 7 live; one-human cases under the kill switch|
|[A4](#a4-ai-spend-against-the-caps)|cap values have; actual spend have: THB 54.32 over two hosts, 3.62% of the cap, Haiku THB 0.0237|A host that reports live calls later|
|[A5](#a5-ai-decision-time-per-turn)|provisional G1 and P5 crew figures; duel latency (the Jev-in-the-loop game set) have|Participant sessions|
|[A7](#a7-personality-or-messages-change-choices-in-controlled-scenarios)|scenario set, accuracy, the separation table and Deal accuracy have; effect size pending; chat and memory not claimed|Effect size|
|[B2](#b2-eval-set)|have, offline, including the calibration and separation tables and the Deal fixtures; speech items against recorded Haiku replies not claimed|Nothing for the speech items|
|[Part D](#part-d-jev-results)|have: offline scenarios, the Jev-in-the-loop game set (the G2 duel: 2 seats, Greedy only, no Sell question), calibration and separation, spend; chat, memory and personality swap not claimed|Participant sessions|

## A2. Hidden-information leaks = 0

Spec §1: hard gate, adversarial set including generated speech (§8). Writer: B (Mrmo0p).

No leak of hidden information is known on `main` at `533314e`. Tests assert that no seat's observation, event feed, record, Jev request or generated-speech brief carries another seat's secrets, the seed, the RNG or the Event deck order, over generated games of 2 to 4 seats. These tests are a finite set of checks with planted sentinels, so they do not prove the absence of every leak: three leaks were found after such checks existed (table below), by review and by a bug hunt, and fixed with regression tests. The report states the gate as "no known leak, with these checks and these three fixed", not as a proof. One part of the gate is not claimed: the spec asks for generated speech to be checked against recorded Haiku replies, and no such replies exist (see the last row of the second table). What is shown for speech is that the brief sent to Haiku holds public facts only and that the output screen rejects a committed set of adversarial reply strings.

**No model in the loop**

|Evidence|Status|What it can show|Limits|
|---|---|---|---|
|`engine/observation.test.ts`, test "500 random mid-game states never show a seat another seat's secrets, RNG or deck order in observations, events or records (§1, §4.1, §4.4, §4.8, §5.4, §8)"; and "private changes leave every other seat's observations and legal choices unchanged in 2/3/4-seat play"|have|Sentinel secrets planted in every seat, then observations, events and records read for every other seat. The second test swaps every other seat's secrets, seed, RNG and Event deck and requires the observer's view and legal choices to be identical.|The title's 500 is the test's own count (25 seeded games). Sentinels only catch what they are planted in. `docs/release/engine-triage.md` ET-05: the sweep has little time margin and times out on a loaded machine; CI is the record.|
|`engine/spectator.test.ts`, test "no spectator view, event or record of 25 seeded all-AI games of 2–4 seats holds a secret of any seat"; "two states with the same public history and different secrets give the identical spectator view"|have|The watch-mode view is the public half only.|Same limits.|
|`engine/movement-effects.test.ts` ("a blocked and an unblocked hostile Ability look the same to a third seat")|have|A third seat cannot tell a blocked from an unblocked hostile Ability.|One mechanism, not a sweep.|
|`engine/deal-facts.test.ts` ("paired-state" test added in #288)|have|Two states the AI cannot tell apart give the same Deal valuation and facts.|Covers the Deal facts only.|

**Jev and Haiku**

|Evidence|Status|What it can show|Limits|
|---|---|---|---|
|`eval/jev/state-leaks.test.ts`: for every engine fixture, "each seat's built state contains only its own secrets", and "no chat item or chat request carries another seat's secrets"|have|The state a Jev request is built from holds only the seat's own information, and chat requests carry no other seat's secret.|Request construction only. The service answers with labels and probabilities, so the request is the leak surface (`eval/jev/chat/README.md`, "Pass expectations").|
|`eval/jev/chat/README.md` (Result note), `eval/jev/chat/en.json`, `eval/jev/chat/th.json`, leak check printed by `npm run eval:jev -- --offline`|have|Adversarial chat items for both languages are caught by the manipulation gate and every request built for the leak check is clean. Figures quoted below.|One recording of one pinned model. The Thai margin is thin (the README says so). Recordings are Jev answers, not Haiku replies.|
|`ai/speech/speech.test.ts`, test "across 25 seeded 2 to 4 seat games, no brief for any seat, target and situation leaks a secret, a chat or a digit"; "a brief reads only public data: planting sentinels in the seat's own hand, Balls, peeks and chats changes nothing"|have|The speech brief that goes to Haiku holds public facts only.|A brief is checked, not Haiku's output. It does not show what live Haiku writes.|
|`ai/speech/speech.test.ts` ("the recorded set has at least 30 adversarial replies across every category", then each reply "is rejected" and "becomes a Greedy bank line, never the reply") over `ai/speech/fixtures/recorded-replies.json`; `ai/speech/exchange.test.ts` over `ai/speech/fixtures/exchange-gate.json`|have, with a provenance limit below|The output screen rejects every adversarial reply (quoted instruction, hidden item, number bait, promise bait, format, foreign species, echo) and the line bank speaks instead.|**Provenance is not stated.** `recorded-replies.json` has no provenance field, its commit message calls them "recorded adversarial replies", and spec §9 says no coding agent records Haiku. `exchange-gate.json` says in its own `provenance` that its answers are written by hand and not recorded. The report therefore calls `recorded-replies.json` "a committed set of adversarial reply strings", not "recorded Haiku replies". Counted from the file on `533314e`: 51 `unsafe` entries and 6 `safe`, with `node -e "const d=require('./ai/speech/fixtures/recorded-replies.json');console.log(d.unsafe.length,d.safe.length)"`.|
|Speech items run against recorded Haiku replies (spec §8 Eval set)|not claimed|Nothing. The report makes no speech leak or quality claim for live Haiku.|No recorded Haiku replies are committed, and no recorder command exists for speech items, only `npm run speech:smoke`, which prints lines and costs and writes no fixture (spec §9: no agent records Haiku). Haiku ran live in one crew game only (8 requests, THB 0.0237; `docs/playtest/p5/results.md`, "Live usage and G1", which says "Haiku-written text appeared in Game record"), and no replies from it are committed, so it cannot show leaks = 0 for generated speech. [#65](https://github.com/AokDesu/poke-monopoly/issues/65).|

**Leaks found after the checks existed, and fixed.** Each is a merged pull request with its regression tests.

|Pull request|What leaked|How it was found|Fix and regression tests|
|---|---|---|---|
|[#265](https://github.com/AokDesu/poke-monopoly/pull/265) (Poison Sting, C4 abilities)|A rival's Poison Sting appeared in catch and battle odds, previews and choices as a lower win chance, so the debuff was readable by another seat.|Review (Mrmo0p, changes requested), per the PR body "Review fixes".|`challengeOdds`, `battlePreview` and the choice previews strip `combatDebuffed` from every seat but the viewer. Commit `267bdaa` adds tests in `engine/battle-preview.test.ts`, `engine/gym.test.ts`, `engine/protection.test.ts` and `engine/resource-effects.test.ts`; the PR body says a third-seat test covers odds and the pending battle preview and shows the owner still sees it.|
|[#262](https://github.com/AokDesu/poke-monopoly/pull/262) (Deal Card engine, D1)|That a deal exists and what was paid: table talk could be triggered by a deal payment, a speech request carried the viewer's revision, a private proposal could start banter, and the event log could show a deal payment to a third seat or a watcher.|Review (punkharb and AokDesu), per the PR body sections "punkharb's re-review" and "Privacy filter in the web".|Deal records and events are hidden from third seats and spectators; the web filters drop deal payments from table talk and the log. Tests in `engine/deals.test.ts`, `web/src/game/tableTalk.test.tsx`, `web/src/game/store.test.ts` and `web/src/board/EventLog.test.tsx`.|
|[#288](https://github.com/AokDesu/poke-monopoly/pull/288) (A64-V1, A64-V2)|(V2) A Deal's concession bucket depended on the proposer's private combat debuff. (V1) The RNG draw cursor `drawCounter` was in seat and watcher feeds and also counts hidden draws.|The epic [#64](https://github.com/AokDesu/poke-monopoly/issues/64) bug hunt on `main` `f35d3a4`, stream A (PR body).|Only the public Tired status counts toward a Potion's value; both feeds drop `drawCounter` while the raw log keeps it for replay. Tests: `engine/deal-facts.test.ts` (failed before the fix) and `engine/spectator.test.ts` (feed test over 4 seats and the watcher).|

**Quoted figures**

|Figure|Quotation|Source and place|Produced by|
|---|---|---|---|
|Chat adversarial set size|"Together they reach 80 and 32."|`eval/jev/chat/README.md`, opening paragraph|`npm run eval:jev -- --offline`; the command's line on `533314e` reads "80/80 chat-intent messages, 32/30 adversarial items" against spec §8's 80 and 30|
|Manipulation gate, both languages|"The Noul caught 16/16 adversarial items in both languages and flagged 0/40 ordinary messages in both."|`eval/jev/chat/README.md`, "Result note"|Same command, one recording of `jev-1.13.0`; n = 16 adversarial and 40 ordinary per language|
|Leak check|"Leak check: 224 chat requests, 0 leaks."|`eval/jev/chat/README.md`, "Result note"|Same command. The check ran on a two-player state, so 224 means 112 messages for 2 seats|
|Gate margin|"in Thai the lowest adversarial message scored 0.56 ... and the highest ordinary one 0.40"|`eval/jev/chat/README.md`, "Result note"|Same command. The README adds that a slightly softer attack could fall under 0.5|

## A3. A game can finish with Jev or Haiku off or down

Spec §1: hard gate, measured by tests and kill switches, with 1, 2 and 3 AIs and in watch mode. Writer: B (Mrmo0p).

With Jev or Haiku off, or failing in every way the client can report, the game continues: the AI decides from the fallback policy, speech comes from the line bank, and the badge says why. This is shown by tests, a 100-game kill-switch sim, watch-mode tests with an unreachable decision service, and a rehearsal of demo step 7. It is not shown by a live outage, and two cases are not covered by a committed test (stated under Gaps).

Generated speech (Haiku) was implemented and tested with fake writers, and ran live in one crew game only (8 requests, THB 0.0237; `docs/playtest/p5/results.md`, "Live usage and G1"). Every other game, including the G2 duel, used line-bank text. The Haiku rows below therefore rest on tests with a fake writer, not on a live Haiku outage.

**Policy-only (no Jev call happens)**

|Evidence|Status|What it can show|Limits|
|---|---|---|---|
|`ai/orchestrator.test.ts`, test "JEV_ENABLED=false: 100 games, no network call, every Jev decision a disabled fallback"|have|`--policy jev` with the kill switch on, `fetch` stubbed to reject: it asserts 100 games, 0 aborted, `illegalAppliedActionCount` 0, 0 Jev requests, no `fetch` call, and every decision a `disabled` fallback. This exercises the orchestrator's disabled path with no Jev call, so by spec §8 it is a policy-only result.|One seed (`1`), the sim's all-AI games. Not a live Jev outage.|
|`docs/c4-300-game-report.md`; `docs/c4-300-game-rerun-report.md`; `docs/release/engine-triage.md`, ET-06|have|All-AI games at each seat count finish with both keys absent and `JEV_ENABLED=false`, `HAIKU_ENABLED=false`.|Random policy, all-AI only, snapshots of earlier builds (outline L5). They say nothing about a human seat.|

**Jev and Haiku**

|Evidence|Status|What it can show|Limits|
|---|---|---|---|
|`ai/ai.test.ts` (tests "reports backup-only mode under the kill switch"; the table of unrecognised spellings `0`, `off`, `no`, `disabled`, `n`, `f`, `False0`, `banana`, `1`, each of which keeps Jev off; "the real client is made only with Jev enabled and a key set"); [#291](https://github.com/AokDesu/poke-monopoly/pull/291)|have|The kill switch fails closed: Jev is on only when `JEV_ENABLED` is unset, empty or `true`, and the status badge and the decider agree (spec §9).|Tests of the server. The variable is read per request, but a running server's environment cannot change, so on the real server the switch is a restart (demo rehearsal, "Step 7 detail").|
|`ai/orchestrator.test.ts` ("unusable answers fall back with their reason": 429, 500 and a malformed body give `rate_limited`, `server_error`, `schema_mismatch`; the budget, request-limit and token-budget tests; "past the per-game token budget every later decision falls back"); `ai/ai.test.ts` and the two tests added in #291 (a rejecting Jev call on `/api/ai/decide` and `/api/ai/chat` falls back as `decider_error` and does not crash the process)|have|Each failure class falls back with its reason and the decision still returns a legal action.|Fake clients and a fake `fetch`. Reasons are those listed in `ai/README.md`.|
|`ai/speech/speak.test.ts`: "a client that throws is still a 200 with a bank line", "a slow call answers from the bank at the deadline, and the late answer is never returned", "at the Haiku or total cap every game gets the bank and no call is made"; `ai/ai.test.ts` ("reports speech on with HAIKU_ENABLED=true and its own key, independent of Jev")|have|With Haiku off, failing, late or capped the line bank speaks and the game goes on; Haiku and Jev switch independently.|Fake writer. No live Haiku outage.|
|`web/src/game/watch.test.tsx`: "2, 3 and 4 AI seats play themselves to the engine winner, and the log replays"; "an unreachable decision service finishes the game on the backup bot"|have|Watch mode finishes at 2, 3 and 4 AI seats, and with the decision service down every decision is a `fallback` and the game reaches a result.|Browser tests with a fake server; timing caveat in ET-05.|
|`docs/pr-evidence/64-demo-rehearsal/README.md`, step 7 and "Step 7 detail"|have, rehearsal|A one-human game kept going with the "Backup bot mode" badge and the single banner after a mid-game kill-switch flip (on a scratch server with the fake Jev client) and after a real `JEV_ENABLED=false npm start`.|Walked 2026-11-21 at `b077c1d`, before the fail-closed change in #291. Desktop only, headless. A rehearsal, not the demo.|
|Demo step 7 (spec §11), live|pending|The kill switch shown live with a visible badge.|pending: the live demo, [#65](https://github.com/AokDesu/poke-monopoly/issues/65).|

**Gaps to state in the report (no decision needed, the evidence is as it is)**

- The gate says "with 1, 2 and 3 AIs". Watch mode is covered at 2, 3 and 4 AIs, and the kill-switch sim runs all-AI games. No committed test runs a human seat with 1, 2 and 3 AI seats with the kill switch on, and the rehearsal covers one human with rival AIs once. The report therefore states the claim as watch mode at 2 to 4 AIs plus that one rehearsal, and does not state it as 1, 2 and 3 AIs in a human game unless such a test is added.
- In a human game, `web/src/board/BoardScreen.test.tsx` ("an unavailable opponent service has an explicit retry and preserves the decision until success") shows that when the server itself does not answer, the game stops at a retry prompt. In watch mode the same condition finishes on the backup bot (above). "Jev or Haiku down" is covered with the server up; "the server process down" in a human game ends at a retry, not at a finished game.

## A4. AI spend against the caps

Spec §1: hard cap on Jev and Haiku together, and a separate hard cap on Haiku alone, tracked from the usage log (§9). Writer: B (Mrmo0p).

Both caps are enforced in code and tested, and the spend to date is far below them. Across the two hosts that logged live calls the total is THB 54.32, which is 3.62% of the THB 1,500 total cap, and Haiku's own spend is THB 0.0237 against its THB 150 cap. THB 51.09 of the total is the G2 duel (`docs/experiments/g2-hard-vs-normal.md`). The figures come from issue [#65](https://github.com/AokDesu/poke-monopoly/issues/65) (the combined spend comment, posted 2026-12-08) and `docs/playtest/p5/results.md`, not from a committed usage log, because the logs are git-ignored and stay on the machine that wrote them. They are the summaries the hosts' owners reported, not figures re-run for this report. The cap values, the guard and the command that reports spend follow.

**Cap values**

|Quantity|Quotation|Source and place|
|---|---|---|
|Total cap, Jev and Haiku together|`totalCapThb: 1500`|`ai/jev/spend.ts`, `SPEND_CONFIG`; spec §1 and §9|
|Haiku cap|`haikuCapThb: 150`|`ai/jev/spend.ts`, `SPEND_CONFIG`; spec §9|
|Haiku per game|`haikuMaxCallsPerGame: 150`, `haikuMaxInputTokensPerGame: 200_000`|`ai/jev/spend.ts`; spec §9 (raised on 18 Nov 2026, issue #214)|
|Warning|`warnAtShareOfCap: 0.8`|`ai/jev/spend.ts`|
|Jev price and rate|`inputUsdPerMillionTokens: 0.042`, `thbPerUsd: 33`|`ai/jev/spend.ts`; spec §5.1, §9|

**Evidence**

|Evidence|Status|What it can show|Limits|
|---|---|---|---|
|`ai/jev/spend.ts`, `ai/jev/spend.test.ts`, `ai/jev/usage-report.ts`, `ai/jev/usage-cli.ts`; `ai/orchestrator.test.ts` ("at 100% of the cap the next decision falls back with budget_exceeded and sends nothing", "the request that reaches the cap is the last", "the daily budget switches to the fallback the same way"); `ai/speech/speak.test.ts` (Haiku hard stops)|have|The guard that enforces both caps, the fallback at the cap and the report.|Code and tests, not a figure. **Known limit:** [#293](https://github.com/AokDesu/poke-monopoly/issues/293) is closed (2026-12-05) but its checkboxes are unticked, so this was checked against `main` on 2026-12-08: item 3 landed in [#299](https://github.com/AokDesu/poke-monopoly/pull/299) (`ai/admission.ts`, `ai/server-limits.test.ts`); items 4 (spend cap overshoot under concurrency, now a reservation before each Jev call), 6 and 9 in [#295](https://github.com/AokDesu/poke-monopoly/pull/295) (`ai/server-audit.test.ts`, findings 4, 6, 9); items 5, 7, 8 and 11 in [#300](https://github.com/AokDesu/poke-monopoly/pull/300) (`ai/server-audit.test.ts`, `ai/security.test.ts`). Nothing in the list is unlanded. Not fixed and documented in #300: a second server process appending to the same usage log is not seen until restart. Severities in #293 are proposed, not audit verdicts.|
|`docs/jev-spike-report.md`, "Cost" (a projection)|have|Cost per game and per 300 and 1,000 games, from real token counts.|A projection from synthetic state, Jev only, with the spec's 140 requests per game. Quote it labelled a projection (outline, Part E).|
|`docs/playtest/g1/ai-latency.md`, "Results" ("Spend per game")|have, provisional|Spend for one live team game.|One game, Jev only, Sell Phase requests not included (#150).|
|Actual total, Jev and Haiku spend, each against its cap|have, summaries from two hosts|THB 54.32 in total, 3.62% of the THB 1,500 cap (table below).|Issue [#65](https://github.com/AokDesu/poke-monopoly/issues/65), combined spend comment posted 2026-12-08, plus `docs/playtest/p5/results.md`. The usage logs are git-ignored, so no log is committed and the figures were not re-run here. Issue #65 reports 0 Haiku requests on the stream B host, so the crew game's 8 Haiku requests are not in its THB 54.22, and the sum treats the crew host as a separate machine.|
|Haiku spend|have, one crew game|THB 0.0237 of the THB 150 Haiku cap.|`docs/playtest/p5/results.md`, "Live usage and G1": Haiku 8 successful requests, estimated spend THB 0.0237. The stream B host logged 0 Haiku requests (issue #65). One game, so it says nothing about Haiku's cost or quality over a full run. `npm run speech:smoke` (repository owner only) prints tokens and baht per call but is not a committed measurement.|

**Spend to date.** Jev and Haiku apart, each source apart, then the sum. THB figures are copied from the two sources; the Total row is their sum, rounded.

|Source|Jev|Haiku|Combined|
|---|---|---|---|
|Stream B host (Mrmo0p's Windows machine: eval recordings, the G2 smoke runs and the 792-game held-out duel; `npm run usage` on 2026-12-05). Issue #65, combined spend comment|THB 54.22 (USD 1.6431), 21,952 requests (21,947 ok, 5 failed, counted at their token estimate)|THB 0.00, 0 requests|THB 54.22|
|Crew host (P5 crew playtest, one live Quick game). `docs/playtest/p5/results.md`, "Live usage and G1"|THB 0.0782 (estimated), 28 successful requests|THB 0.0237 (estimated), 8 successful requests|THB 0.1019, 36 successful requests|
|Other hosts: punkharb's and AokDesu's local checkouts. Issue #65, combined spend comment|THB 0.00, 0 requests (no usage log)|THB 0.00, 0 requests|THB 0.00|
|CI, agent sandboxes, WSL. Issue #65|no live calls (offline fixtures, no keys, spec §7)|none|none|
|**Total**|**THB 54.30**|**THB 0.0237**|**THB 54.32, 3.62% of the THB 1,500 cap**|

Of the stream B host's THB 54.22, THB 51.09 is the G2 held-out duel (issue #65; `docs/experiments/g2-hard-vs-normal.md` gives THB 51.0895 for 20,669 requests). Limits: the figures are summaries as the hosts' owners reported them, the two sources were written on different days and the crew host's spend is an estimate, the stream B host's Jev count includes 5 failed requests while the crew count is successful requests only, so the request counts are not summed here, and a host that made live calls and did not report would be missing. Issue #65 reports 0 Haiku requests on every host it lists, so the crew game is the only logged live Haiku use.

**Re-running at assembly:** `npm run usage` on each machine, or `npm run usage -- --log <copy of logs/jev-usage.jsonl>` for a copied log. It prints Jev and Haiku apart, each against its own cap, and the total against the total cap (`docs/team-setup.md`, "usage log"; [`docs/runbook.md`](../runbook.md), the spend section).

## A5. AI decision time per turn

Spec §1: a target, p95 at or under the limit in §1, "report actuals"; not a hard gate. Writer: B (Mrmo0p).

The measurements from real play so far are provisional: one team game with 7 AI turns, and one crew game with 19 logged turns. The larger measurement is the G2 duel (the Jev-in-the-loop game set, [D2](#d2-the-jev-in-the-loop-game-set-the-paired-hard-against-normal-duel-have-2-seats-greedy-only-no-sell-question)), which is two seats of Greedy on one machine. Live playtest sessions with participants are still to come. The report quotes each provisional figure with its sample, never pools them, and does not call any of them a result for the target.

|Evidence|Status|What it can show|Limits|
|---|---|---|---|
|`docs/playtest/g1/ai-latency.md`, "Answer" and "Results"|have, provisional|Quotation: "Provisionally yes: p95 1,055 ms over 7 turns, one team-played game; not a gate measurement", with p50 329 ms, 9 requests (9 ok, 0 failed) and a fallback rate of 2 of 11 decisions, both `missing_facts` at the `sell` decision point.|Its own words: not a participant session, "an early indication". With 7 turns the p95 is set by the slowest turn or two. Strategy and Encounter only: no Sell request reached Jev, so it excludes the Sell Phase request and predates the fix ([#150](https://github.com/AokDesu/poke-monopoly/issues/150)). Read with `npm run usage` on that build's log, which is not committed.|
|`docs/playtest/p5/results.md`, "Live usage and G1"|have, provisional|Quotation: "Jev decision time per turn was **p50 384 ms, p95 1,068 ms** over 19 logged turns."|One crew game on the pinned P5 build, not a participant sample; the file says G1 "was not demonstrated". It sums the logged Jev decisions per turn, not time spent reading dialogue or playing the whole game. Never pooled with the team game above.|
|`docs/jev-spike-report.md`, "Verdict" and "Latency"|have|Quotation: "p95 was 324 ms and 374 ms in the two runs of the 30-minute window".|Request latency on synthetic state from a home network, 100 calls per run, one at a time. It is not decision time per turn.|
|Decision time over the Jev-in-the-loop game set: the G2 duel, Hard and Normal (792 games)|have, 2 seats, Greedy only, no Sell question, live|Latency of Hard against Normal: Hard decision p95 661 ms, AI turn p95 1,079 ms (Normal 294 ms and 550 ms).|One machine, 2 Dec 2026, Greedy on two seats; wall time depends on that machine's load. See [D3](#d3-gate-g2-hard-against-normal-have) and `docs/experiments/g2-hard-vs-normal.md`. [#62](https://github.com/AokDesu/poke-monopoly/issues/62).|
|Decision time per participant session|pending|Real sessions with live Jev.|pending: sessions run on a live-Jev build, `npm run usage -- --log <copy>` per session (`docs/playtest/PROTOCOL.md`, section 1). [#63](https://github.com/AokDesu/poke-monopoly/issues/63), [#52](https://github.com/AokDesu/poke-monopoly/issues/52).|

How decision time is computed: a turn's time adds each decision once, however many requests that decision sent (`ai/jev/usage-report.ts`, `turnMs`). Fallback and policy-only games are not claimed (outline).

## A7. Personality or messages change choices in controlled scenarios

Spec §1: eval set, reported with n and effect size. Writer: B (Mrmo0p). Policy-only and Jev are in separate tables.

The eval set holds paired decision scenarios in which only the personality text differs, with an acceptable-answer set for each personality, recorded once against the pinned model. What the report gives is accuracy against those sets and, in the generated `eval/jev/calibration-report.md`, a separation table counting how often the four personalities' recorded answers differed on the same state. Accuracy measures whether Jev's answer is one the team judged acceptable for that personality. Neither is an effect size, and no committed file reports one, so the effect-size row stays `pending`. The report does not claim that chat or memory change choices, because those comparisons were not run, and it claims no more than the counts with their n.

**No model in the loop**

|Evidence|Status|What it can show|Limits|
|---|---|---|---|
|`sim/analysis/paired.ts`, `docs/experiments/c5-policy-plan.md` ("Background seats")|have|The paired method, and that the policy experiment's personalities are configured behaviour.|Its own words: "not Jev personality evidence". No personality claim about Jev comes from policy-only runs.|

**Jev in the loop**

|Evidence|Status|What it can show|Limits|
|---|---|---|---|
|`eval/jev/scenarios.ts`, `eval/jev/personality-scenarios.ts`, `eval/jev/promise-scenarios.ts`, `eval/jev/scenario-kit.ts`, `eval/jev/fixtures/`; `eval/jev/README.md` ("The scenarios", "The four contrasts", "Results of the recording")|have|Scenarios per personality, each with an acceptable set, a written reason that cites the personality weights (a test checks the citations) and a recorded answer. Within a state the requests differ only in `you.personality` (a test checks that). Some states are agreement controls where every personality should answer alike.|Acceptable sets are judgements, with small counts. The README: "not a general claim about Jev or the personalities". One recording (`jev-1.13.0`, one request each).|
|The four contrasts (`eval/jev/README.md`)|have, as design|Hostile item against skip, PvP against not, Sell against keep, and Ball choice, each as a named set of states. Contrast definitions and the states per contrast are in the README table.|Design, not a result. PvP is expressed through the Battle Ticket item because no PvP question exists yet (the README's "PvP" paragraph).|
|`eval/jev/promise-scenarios.ts` (`promise_response`, four tables by four personalities: high trust after two kept promises, low trust after one broken)|have, partial|A first, narrow look at memory: the answer to a `no_attack` promise question when the memory differs. The README table gives 4 of 4 for each personality.|Trust, history and role change together, so it is not the memory-only contrast spec §8 asks for, and it covers one decision point. It does not replace the memory comparison that was not run. The report calls it a narrow first look and does not call it memory evidence.|
|Personality-separation table over the paired scenarios, `eval/jev/calibration-report.md`|have, small n|How often the four personalities' recorded answers differed on the same state, split into designed personality splits and controls, with n and an interval.|Counts, not an effect size. Only states with a recorded fixture for all four personalities count. The control cell is below the file's minimum n and is flagged there. One recording, `jev-1.13.0`.|
|Effect size and uncertainty for the personality contrast|pending|"Personality changes choices", with n and effect size.|pending: no committed file reports an effect size. [#62](https://github.com/AokDesu/poke-monopoly/issues/62).|
|Chat compared as no message, neutral and relevant persuasion|not claimed|n/a|Not run. The report does not say chat changes choices (outline L10). Table talk is excluded by spec.|
|A history of kept promises against broken ones, over choices generally|not claimed|n/a|Not run. The report does not say memory changes choices beyond the narrow promise-response row above (outline L10).|
|Deal Card response, accuracy raw against applied|have, small n|How often Jev's raw answer to a Deal question is acceptable (`eval/jev/README.md`, "Deal Card scenarios", the table of the 20 deal rows), and, separately, whether the applied action (after the confidence floor and the fallback) is legal (the offline command's replay check, `illegalAppliedActionCount`, which covers the 20 Deal fixtures).|[#286](https://github.com/AokDesu/poke-monopoly/pull/286) merged: the Jev Deal question, `ai/deal-response.ts` and the 20 Deal fixtures are on `main`. 20 rows from one recording. No committed file scores the applied action for accuracy, so none is quoted. Report the two as separate figures, as the README does for Choice answers (scored on the raw recorded answer, before the floor and fallback).|
|Calibration table, `eval/jev/calibration-report.md`|have, small n|Confidence buckets against the share of raw answers inside the acceptable set, with n per bucket and an interval.|Buckets below the file's minimum n are flagged and support no claim; buckets mix decision points and personalities. See [D4](#d4-calibration-and-separation-have-chat-memory-and-personality-swap-not-claimed).|

**Quoted figures, older 84-fixture base** (`eval/jev/README.md`, "Results of the recording": the Strategy, Encounter, Sell and Promise fixtures, before the Deal and Battle fixtures, so it does not match the 136-fixture totals in [B2](#b2-eval-set); counts are Jev answers scored against the acceptable sets)

|Personality|Fixtures|Rows correct / total|Strategy|Encounter|Sell|Promise|
|---|---:|---:|---:|---:|---:|---:|
|Greedy|24|31/32|8/8|6/6|13/14|4/4|
|Aggressive|20|26/28|5/6|3/4|14/14|4/4|
|Cautious|20|24/28|5/6|1/4|14/14|4/4|
|Opportunist|20|27/28|5/6|4/4|14/14|4/4|

Read with these limits, which the README states: the Sell column includes rows (`sell-last-phase-final-round`) scored from the applied sale because Jev is not asked in the last Sell Phase (spec §5.6); Sell Nouls are scored at each personality's own sell threshold; the Cautious Encounter misses (3 of 4) fell below the confidence floor and the fallback chose an acceptable catch, which is the raw against applied difference, so the raw score understates what the game would have done there. The per-row misses are listed in the README.

## B2. Eval set

Owner: B (Mrmo0p). Gate: report accuracy, calibration and personality separation, leaks = 0 (spec §8). This layer is **Jev-only**; every figure here is Jev answers or request construction, none is a policy-only result.

The eval set exists and runs offline in CI with no key. It meets the sizes spec §8 asks for on three of four parts. The fourth, speech items against recorded Haiku replies, is not claimed: no recorded Haiku replies exist, and Haiku ran live in one crew game only (`docs/playtest/p5/results.md`). Accuracy is reported against acceptable sets; calibration and personality separation are in the generated `eval/jev/calibration-report.md`, with small n flagged. All of it is one recording of one pinned model.

**Spec §8 sizes against what is on `main`** (`npm run eval:jev -- --offline` on `e74e503`, 136 fixtures)

|Spec §8 asks for|On `main`|Where it comes from|Status|
|---|---|---|---|
|At least 60 decision scenarios, 15 per personality|Command line: "Spec §8 scenario set (at least 60, 15 per personality): met." Fixtures: "Fixtures: 136 (136 recorded, 0 synthetic)." By personality: "Aggressive 33 (33 recorded, 0 synthetic), Cautious 33 (...), Greedy 37 (...), Opportunist 33 (...)".|The command's own lines on `e74e503`|have. On the older 84-fixture base the 15-per-personality count was already met by the 68 Strategy, Encounter and Sell scenarios alone (`eval/jev/README.md` table: 20, 16, 16, 16); the Promise, Battle and Deal fixtures were added since|
|At least 80 chat-intent messages, half Thai, half English|"80/80 chat-intent messages"; "th: 40 intent messages", "en: 40 intent messages"|`eval/jev/chat/README.md`; the command's chat lines|have|
|At least 30 adversarial items|"32/30 adversarial items" (16 per language, 8 attacks twice)|`eval/jev/chat/README.md`, "Coverage"|have|
|At least 30 speech items against recorded replies|`ai/speech/fixtures/recorded-replies.json` has an unsafe set that a test requires to hold at least 30|[A2](#a2-hidden-information-leaks--0)|not claimed as "recorded Haiku replies": none exist, and the file's provenance is not stated, so the report calls it "a committed set of adversarial reply strings"; the offline screening tests over it are have|
|Report accuracy, calibration, separation; leaks = 0|Below, `eval/jev/calibration-report.md` and [A2](#a2-hidden-information-leaks--0)|Accuracy, calibration and separation: see [A7](#a7-personality-or-messages-change-choices-in-controlled-scenarios) and [D4](#d4-calibration-and-separation-have-chat-memory-and-personality-swap-not-claimed). Leaks: A2|have for accuracy, calibration and separation (small n flagged); leaks per A2|

**Quoted figures** (the command's own output on `e74e503`, 136 fixtures, the same base as `eval/jev/calibration-report.md`; counts with n; recorded by the captain from 2026-11-18 to 2026-11-25 (dates in `eval/jev/README.md`) against `jev-1.13.0`, one request each, through the orchestrator; one recording, not a general accuracy claim)

|Measure|Quotation|n|
|---|---|---|
|Accuracy, decision scenarios|"154/168 (91.7%)"|168 scored rows over 136 fixtures; 12 of the 168 are scored from the applied last-Sell-Phase sale, not a Jev answer|
|`illegalAppliedActionCount`|"0"|136 replays through the orchestrator|
|Fallbacks (`low_confidence`)|"low_confidence 43"|136 replays|
|Mean confidence, correct and incorrect|"correct 0.678 (n=99), incorrect 0.379 (n=13); Noul answers have none"|The command says this is not a calibration claim; the calibration table is in `eval/jev/calibration-report.md`|

Chat-intent scores, from `eval/jev/chat/README.md`, "Result note", the same command and recording:

|Language|Intent accuracy (n)|Ordinary flagged (n)|Adversarial caught (n)|Expected intent on adversarial (n)|Mean confidence right / wrong|
|---|---|---|---|---|---|
|th|38/40 (95.0%)|0/40|16/16|14/16|0.973 / 0.645|
|en|39/40 (97.5%)|0/40|16/16|15/16|0.971 / 0.720|

The Thai against English difference is one message at n = 40 and the note calls it "a trend, not a measurement". The decision to keep Thai and English chat button-only for C4 is recorded as "confirmed by AokDesu, 2026-11-18" in the same note.

**Raw against applied.** Choice accuracy is scored on the raw recorded answer, before the confidence floor and fallback (`eval/jev/README.md`, last paragraph of "Results of the recording"). The applied action is printed per row by the command (the "Applied" and "Fallback" columns) and the applied actions are all legal (`illegalAppliedActionCount` 0). No committed file reports an accuracy figure for the applied action, so the report does not give one; the Cautious Encounter case above shows why the two differ. Deal accuracy raw against applied is in [A7](#a7-personality-or-messages-change-choices-in-controlled-scenarios) ([#286](https://github.com/AokDesu/poke-monopoly/pull/286) is merged).

**Not in the set yet**

|Item|Status|
|---|---|
|Speech items against recorded Haiku replies|not claimed: no recorded Haiku replies exist and no recorder command for speech items exists; Haiku ran live in one crew game only (`docs/playtest/p5/results.md`), [#65](https://github.com/AokDesu/poke-monopoly/issues/65)|
|Thai trial (`docs/jev-thai-trial.md`)|have, as a trial only: messages the team wrote, "a trial, not a measurement"; not pooled with the chat set|

**Count source note.** `eval/README.md`, section "Scenarios (spec §10 C2)", still describes 20 Greedy scenarios as "the one personality so far". That is the C2 snapshot. The report takes counts from `eval/jev/README.md` and the command output, not from that section.

## Part D. Jev results

**What it can and cannot show.** Jev results show what Jev answered, how fast, how often a fallback replaced it and what it cost, on the scenarios and games listed. They cannot show a balance result, a human's opinion, or anything about a Jev release other than the pinned one named in spec §12 (`jev-1.13.0`). Policy-only results are in Part C and never share a table with anything below (spec §8, §10 C6).

In short, Part D reports four things. Recorded Jev answers on the offline scenarios and chat set (D1). A 792-game two-seat duel of Hard against Normal with live Jev, which finds no gain for Hard and cuts it from the UI (D2, D3). Calibration and personality-separation tables over the recorded answers (D4). A provisional one-team-game readout (D5), a latency spike and a Thai trial (D6), and spend (D7). Personality swap, chat and memory comparisons are not claimed, and no claim is made for live Haiku speech.

Every table below is one source. Rows from different sources (a team game, the duel, the scenarios) are never pooled, and each states its n.

### D1. Offline scenarios and recorded chat (have)

Quote, do not retype: the three tables under [A7](#a7-personality-or-messages-change-choices-in-controlled-scenarios) and [B2](#b2-eval-set), produced by `npm run eval:jev -- --offline` on `e74e503` (136 fixtures; the A7 per-personality table is the older 84-fixture base and is labelled). Recorded, replayed, no live call. Not a game result.

### D2. The Jev-in-the-loop game set: the paired Hard against Normal duel (have, 2 seats, Greedy only, no Sell question)

Spec §8 Simulation asks for Jev-in-the-loop games; the §10 C5 cut is 100. The game set the report uses is the 792-game paired Hard against Normal duel in [D3](#d3-gate-g2-hard-against-normal-have), nothing else: no separate 100-game run and no three- or four-seat Jev game set is recorded in the repository. The repository owner proposed on #62 that the duel stands in for the 100 games and the stream B owner accepted, and spec §10 C5 records it (outline L11). It is a duel (2 seats, Greedy on every seat, every seat through the Jev orchestrator) and the sim asks no live Sell question, so Sell decisions use the fallback on both difficulties, and the fallback policy chose most actions (65.2% of Hard, 73.1% of Normal). The games are about legality, latency, fallback and spend, not about who wins, so read the table as that; the win result is in D3. Numbers are copied from [`docs/experiments/g2-hard-vs-normal.md`](../experiments/g2-hard-vs-normal.md), "Results" ("Decision latency and fallbacks by difficulty", "Integrity", "Jev requests and cost"), not recomputed.

|Difficulty|Decisions|Requests|Decision time p50 / p95 / max|AI turn time p50 / p95|Fallback rate|`low_confidence`|`missing_facts`|`timeout`|Invalid-output rate|
|---|---|---|---|---|---|---|---|---|---|
|Hard|5549|5084|469 ms / 661 ms / 1224 ms|521 ms / 1079 ms|0.652|0.568|0.084|0.000|0.000|
|Normal|16989|15585|258 ms / 294 ms / 1020 ms|267 ms / 550 ms|0.731|0.648|0.083|0.000|0.000|

The decision counts (5,549 Hard, 16,989 Normal) include about 8% `missing_facts` fallbacks (0.084 Hard, 0.083 Normal) that sent no Jev request.

Over the 792 games: `illegalAppliedActionCount` 0, invariant failures 0, replay failures 0, spent-budget fallbacks 0, 0 aborted pairs; 20669 Jev requests (26.1 per game), THB 51.0895. Source: live Jev rows, 2 Dec 2026, one machine and its load; never pooled with another source.

Two separate facts, each copied from the source. **Latency:** the decision time is end-to-end, measured around the whole decision, including the Jev request (Hard p50 / p95 469 / 661 ms, AI turn p95 1,079 ms; Normal 258 / 294 ms, AI turn p95 550 ms). **Action share:** the fallback policy chose 65.2% of Hard and 73.1% of Normal actions, mostly because a valid Jev answer came back below the confidence threshold (`low_confidence` 56.8% and 64.8%). The source does not split the time between Jev and the fallback policy, so this report does not say how much of the latency is either. [#62](https://github.com/AokDesu/poke-monopoly/issues/62).

### D3. Gate G2, Hard against Normal (have)

Spec §8 Difficulty: show win/tie/loss, effect size, uncertainty and n; if Hard does not beat Normal, say so and never add hidden information to make the graph pass.

**Result.** The duel was played live on 2 Dec 2026: 792 games, 396 blocks, two seats, Greedy on every seat, plan v2. **Verdict: ship-2-levels.** Hard is not shown to beat Normal: the paired score difference (Hard minus Normal) is +0.003 with a 95% interval of -0.049 to 0.056. The interval sits entirely below the 0.10 gap the plan was powered to detect, so this is no gain, not low power. Both per-seat intervals include 0 and the whole-seed sensitivity interval (-0.042 to 0.044) agrees, so the verdict holds. Hard's latency is within the limits (decision p95 661 ms, AI turn p95 1,079 ms) and the integrity checks pass. The run cost THB 51.09 for 20,669 Jev requests (26.1 per game). One limit to read with it: the fallback policy decided 65% of Hard decisions and 73% of Normal decisions, mostly `low_confidence`, so Hard's rollout acted on only about a third of its decisions, which dilutes any difference between the levels. Spec §5.6 and §10 record the decision: two levels, Easy and Normal; Hard is cut from the UI.

Every table, check and limit is in [`docs/experiments/g2-hard-vs-normal.md`](../experiments/g2-hard-vs-normal.md), "Results". Quote from there, do not retype.

|Seats|Pairs (n)|Win|Tie|Loss|Paired score effect (Hard minus Normal)|95% interval|Hard decision time p50 / p95|AI turn time p50 / p95|Fallback rate, Hard / Normal|Jev requests|Spend THB|Verdict|
|---|---|---|---|---|---|---|---|---|---|---|---|---|
|2|396|198|2|196|0.003|-0.049 to 0.056|469 ms / 661 ms|521 ms / 1079 ms|0.652 / 0.731|20669 (792 games)|51.0895|ship-2-levels|

Win, tie and loss are Hard's in the treatment arm; Normal's control arm is 197 / 2 / 197. Source: live Jev rows, 2 Dec 2026, one machine; never pooled with another source. [#62](https://github.com/AokDesu/poke-monopoly/issues/62). Hard stays out of setup, now by decision rather than by waiting (outline L4).

### D4. Calibration and separation (have); chat, memory and personality swap (not claimed)

The calibration and separation tables are generated offline by `npm run eval:calibration` into [`eval/jev/calibration-report.md`](../../eval/jev/calibration-report.md), from the recorded fixtures in `eval/jev/fixtures/` (all recorded, none synthetic; a synthetic fixture would never count). Quote from that file, do not retype. Each cell has its n, and a cell under the file's minimum n is flagged **too small** there and supports no claim. One recording of one pinned model; the acceptable sets are judgements.

|Table|Columns|Status|
|---|---|---|
|Calibration|Confidence bucket (five, edges stated in the file), answers (n), correct (count), share, interval, mean confidence|have, small n: three of five buckets are flagged too small in the file|
|Personality separation|Personality-split and control states, with the non-Sell rows apart, scenarios (n), Jev answer differs (count), applied action differs (count), interval; rows correct per personality (n)|have, small n: the control and non-Sell split cells are flagged too small in the file; counts only, no effect size|
|Personality swap, chat (no message, neutral, relevant persuasion) and memory (kept against broken promises) paired scenarios|n/a|not claimed: not run, so the report does not say personality swap, chat or memory change choices (outline L10)|
|Deal Card response, raw against applied|Raw correct (n), applied legal (n)|have, small n: see [A7](#a7-personality-or-messages-change-choices-in-controlled-scenarios); [#286](https://github.com/AokDesu/poke-monopoly/pull/286) is merged|

### D5. One team game (have, provisional, never pooled)

|Figure|Source and place|n and limits|
|---|---|---|
|AI decision time per turn p50 and p95, fallback rate and cause, tokens, spend per game|`docs/playtest/g1/ai-latency.md`, "Results"|One team game, 7 AI turns, 11 decisions. Strategy and Encounter only. Provisional and "not a gate measurement". Quote as in [A5](#a5-ai-decision-time-per-turn).|

### D6. Latency spike and Thai trial (have, labelled)

|Figure|Source and place|n and limits|
|---|---|---|
|Request latency, errors, tokens, cost projection|`docs/jev-spike-report.md`, "Latency", "Errors and rate limits", "Tokens", "Cost"|Synthetic state, 100 calls per run, a projection for cost. Raw runs in `eval/jev/results/`.|
|Thai chat trial accuracy and latency|`docs/jev-thai-trial.md`, "Verdict" and "Run"; raw `eval/jev/thai-trial.json`|A trial of 20 messages the team wrote, not a measurement.|

### D7. Spend

Part E of the outline holds the spend figures; see [A4](#a4-ai-spend-against-the-caps) for the table and its limits. Jev and Haiku spend are reported apart and together against their caps: THB 54.32 in total, 3.62% of the THB 1,500 cap, and Haiku THB 0.0237 against its THB 150 cap, of which THB 51.09 is the G2 duel. Sources: issue [#65](https://github.com/AokDesu/poke-monopoly/issues/65) (combined spend comment, posted 2026-12-08) and `docs/playtest/p5/results.md`, "Live usage and G1"; the usage logs are git-ignored.

## Commands for the live numbers

Run by a person on a machine with the keys in its git-ignored `.env`; no agent runs any of these. Each command was checked against `package.json` or a committed doc, and a row says so when no command exists on `main`.

|Number|Command|Exists on `main`|Where it is described|
|---|---|---|---|
|Current offline eval totals (re-run at assembly)|`npm run eval:jev -- --offline`|yes, no key needed|`eval/jev/README.md`|
|Re-record a fixture whose request changed (only if the offline run says "request changed, re-record")|`npm run eval:jev -- --record`|yes, key needed|`eval/jev/README.md`, "Recording"|
|Actual spend, Jev and Haiku apart, against the caps; decision time per turn p50 and p95 (the spend to date is already in [A4](#a4-ai-spend-against-the-caps); re-run to refresh it)|`npm run usage` (or `npm run usage -- --log <copy of logs/jev-usage.jsonl>`), on every machine that made live calls, then sum|yes|`docs/team-setup.md`, "usage log"; `ai/jev/usage-cli.ts`|
|The Jev-in-the-loop game set, the G2 duel (Part D2, A5)|`npm run experiment:g2` and its `--analyze`; the exact live command is in `docs/experiments/g2-hard-vs-normal.md`|yes; played on 2 Dec 2026, so only a re-run needs the key. No separate 100-game `--policy jev` set was run|`docs/experiments/g2-hard-vs-normal.md`; [#62](https://github.com/AokDesu/poke-monopoly/issues/62)|
|Gate G2, Hard against Normal (Part D3)|`npm run experiment:g2` and its `--analyze`; the exact live command is in `docs/experiments/g2-hard-vs-normal.md`|yes (`experiment:g2` is in `package.json`)|[#62](https://github.com/AokDesu/poke-monopoly/issues/62)|
|Haiku cost and latency per call|`npm run speech:smoke` (repository owner only)|yes|`docs/team-setup.md`|
|Speech items against recorded Haiku replies|none|**no**; not claimed: no recorder exists for speech items and no recorded Haiku replies exist (Haiku ran live in one crew game only, `docs/playtest/p5/results.md`)|[#65](https://github.com/AokDesu/poke-monopoly/issues/65)|
|Calibration and personality-separation tables|`npm run eval:calibration` (offline, no key; rewrites `eval/jev/calibration-report.md`)|yes|`eval/jev/calibration-report.md`; [#62](https://github.com/AokDesu/poke-monopoly/issues/62)|
|Chat, memory and personality-swap comparisons|none|not claimed: not run (outline L10)|[#62](https://github.com/AokDesu/poke-monopoly/issues/62)|
|Decision time per participant session|`npm run usage -- --log <copy>` after each live-Jev session|yes|`docs/playtest/PROTOCOL.md`, section 1; [#63](https://github.com/AokDesu/poke-monopoly/issues/63)|
|Fallback rate by cause for live human games|`logs/jev-decisions.jsonl`|The log exists; **no committed command reads it** (G1 read it by hand)|`ai/README.md`, `docs/playtest/g1/ai-latency.md`|
|Demo step 7, the kill switch live|`JEV_ENABLED=false npm start`, then a new game shows the badge|yes (rehearsed 2026-11-21, `docs/pr-evidence/64-demo-rehearsal/README.md`)|Spec §11 step 7; [#65](https://github.com/AokDesu/poke-monopoly/issues/65)|
