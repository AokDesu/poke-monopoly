# Spec §11 demo rehearsal on main

Walked on 10 December 2026 from clean `main` at `b0067b75c695d2b5dc88fe76429c561967ad4374`, including the Standard, Hard and additional class unlocks. The SHA identifies the checkout tested; no freeze tag was created.

**Result:** The eight steps were exercised within the offline rehearsal scope. The real Jev demonstration for steps 3 and 7 remains for the 10–14 December live rehearsal. This was a technical check, not a participant playtest.

## Environment

Node 24.22.2, npm 11.19.1 and Chromium 159 on Linux, at a 1440 × 950 desktop viewport. `npm ci` and `npm run build` completed in a fresh export of `main`. No `.env` or server keys were present. The built web app used the production server on a private loopback network. The ordinary keyless server reported `missing_key` for Jev; generated speech was off.

## The eight steps

| Step | Result | What to show |
| --- | --- | --- |
| 1. Setup | Pass | Start a Quick game with Researcher/Porygon. Set Main Character to Greedy and Bug Catcher to Cautious; both used Normal. Review lists the classes and personalities, then the first-player roll leads to the board. |
| 2. Prepared scene | Pass | Open `?demo` → Prepared scenarios → **Two Balls to choose from**. The board announces that the scene was prepared. The same encounter offers Poké Ball at 83%, Great Ball at 100%, and Release. |
| 3. What Jev chose | Pass with offline stand-in | In the Quick game started at `?demo&seed=5001`, the Bug Catcher chose a Poké Ball for Psyduck. The demo showed the two options, a chosen row, probabilities 0.95 and 0.05, confidence 0.93, and the engine's separate catch result. The ordinary game did not show the panel. The inputs shown as probabilities and confidence were scripted, not live measurements. |
| 4. PvP challenge | Pass | Open **Challenge a rival** and choose Rival's Force a challenge action. The preview said it could not be declined; confirmation opened the battle before the roll. |
| 5. Reward | Pass | Open **Win a battle, pick a reward**. The battle record shows the win; the reward offers coins or evolution. Choose and confirm Vaporeon, then open the team inspector: Battle 4 (up from 2), base value 18, and Adaptability. |
| 6. Promise memory | Pass for accepted scope | Open **A promise the rival broke** → Game record. Memory shows the accepted and broken promise, the challenge event that broke it, and trust −2. The [accepted scope](../SPEC-v1.0-PokeMonopoly.md#11-an-honest-demo) is memory only; the scene does not show a change in negotiation behavior. |
| 7. Kill switch | Pass for keyless restart | Stop the production server while the Ball scene is saved. Restart on the same port with `JEV_ENABLED=false`, keeping `DEMO_MODE=1` to reopen that scene. Status changed from `missing_key` to `disabled` with `backupOnly: true`. Continue restored the unchanged save, showed the backup badge and banner, and Release advanced the game. This does not show a transition from a live Jev decision. |
| 8. Evidence | Pass for accepted scope | Show the separate committed policy and Jev tables below, then run the simulation, recorded eval and spend commands. The spec does not require a figure page. |

For step 3, use the [earlier rehearsal's stand-in pattern](../pr-evidence/64-demo-rehearsal/README.md#249-what-jev-chose-panel-step-3): the built game, real app routes and orchestrator, and the repository's deterministic fake Jev client. The temporary server treated a missing key as available for its status response and its injected decider only. It did not set a key or call the provider. Use the ordinary production server, not the stand-in, for the keyless startup and restart in step 7.

## Step 8: keep the evidence sets separate

- **Policy only:** [C5's held-out table](../experiments/c5-policy-results.md#run-record) records 1,008 games with no illegal applied actions or invariant failures. The fresh `npm run sim -- --games 100 --seed 1` was a separate two-seat policy smoke: 100 completed, zero aborted, zero illegal applied actions and zero invariant failures. Neither set measures Jev latency or spending.
- **Recorded Jev answers:** `npm run eval:jev -- --offline` completed from committed fixtures, including 136 orchestrator replays with zero illegal applied actions and the chat leak check with zero leaks in 224 requests. It does not measure live service latency. `npm run usage` reported no live-call log and THB 0 in this clean checkout; that is not project-wide spend.
- **Historical live Jev:** [G2's Results](../experiments/g2-hard-vs-normal.md#results) give 792 games, 20,669 requests and THB 51.09. The table gives Hard and Normal decision p95 (661 ms and 294 ms) and fallback shares (65.2% and 73.1%). This was a two-seat Greedy comparison with no live Sell question; it was not replayed here. The [report's spend table](../report/stream-b-draft.md#a4-ai-spend-against-the-caps) covers reporting checkouts only.

## Browser console and local multiplayer

| Surface | Observation |
| --- | --- |
| Production game | The played path carried the production Content Security Policy (CSP) header with no CSP console messages or browser violation events. |
| Production `?demo` | The Ball scene carried the production CSP header with no CSP console messages or violation events. |
| Production watch mode | **Watch AIs play** reached the watch board with the production CSP header and no CSP console messages or violation events. |
| Developer gallery | The gallery loaded with no CSP messages or violation events under Vite, which sends no CSP header. The production `?gallery` URL served the game home under the production CSP, not the gallery. This does not claim CSP enforcement on the development gallery. |

The production board emitted Three.js/graphics warnings, not CSP violations. These checks cover the exercised desktop paths, not all browser configurations.

**Local multiplayer smoke:** From `?seed=1`, open **Play with people**, choose Quick and two humans, then choose Researcher and Fisherman. Complete Player 1's turn and verify **Pass to Player 2**. Player 2 acknowledged the screen and received control. Known UI defect: the keyless game incorrectly showed the backup bot banner and labeled a human seat as a backup bot even with zero AIs. It did not block the handoff. This does not cover network multiplayer.
