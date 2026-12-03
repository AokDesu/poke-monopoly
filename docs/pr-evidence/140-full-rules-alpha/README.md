# Full-rules alpha: button-only Quick games

Part of [#140](https://github.com/AokDesu/poke-monopoly/issues/140). Spec: §1, §3.1, §4.4, §4.8, §8, §10 C3. Tested `origin/main` at `649713fb673f86c3e6c3ecb68a2025c794dc802a` (2026-12-02), with both Deal Cards and the pace rows. This is browser acceptance evidence, not the combined G1 verdict or a request to close the epic.

## Run setup

Built and served the production web app locally, Node 24.22.2, isolated Chromium 158, 1440×900, software WebGL. Used `?seed=5001`, `?seed=5002` and `?seed=5003`, actual board play (not gallery or a fixture), and Instant playback. Browser automation clicked the same controls a player sees; no chat text, save edits or direct engine submissions. The browser run used the worktree's existing dependency install (`@hono/node-server` 2.1.3, `hono` 4.13.13 and `zod` 4.6.5, behind the lockfile); the local regression checks below use the lockfile.

No Jev or Haiku keys or paid calls. As in the [clean-install rehearsal](../64-demo-rehearsal/README.md#249-what-jev-chose-panel-step-3), a scratch loopback server serves the built app with real `createApp` and `createOrchestratorDecider`, injecting `createFakeJevClient` instead of the SDK. Only the injected decider's normal-path enable/key gate is bypassed; both paid services stay off. The fake chooses the first offered label in this order: `accept`, `skip`, `ultra_ball`, `great_ball`, `poke_ball`; otherwise the first offered label. Choice confidence is 0.95; Sell Nouls are 0.10. The engine still owns legality, dice, budgets, commitments and results. Real automatic actions, the local Shop bot and the actual fallback policy still run when the app uses those paths. The one-rival run's status endpoint still advertised the kill switch even while the injected fake answered; its Backup bot badge is not the failure-path proof. The two-rival run used a local healthy status for the stand-in before injecting the failures below.

## Results and committed actions

Seat values are in order, starting with You. Wins on all recorded Results screens were by coins. A replay of each final browser save checked that the engine state matches the log, with exactly one accepted promise, one committed deal and one sourced deal coin transfer per run. No raw saves or opponent inventories are published here.

| Seed | Seats: class / Starter; rival personality, difficulty | Actions reached | Final coins / badges; engine turns |
| --- | --- | --- | --- |
| 5001 (one rival; One rival, easy preset) | Main Character / Bulbasaur; Fisherman / Magikarp (Greedy, Easy) | Offer and accept `no_attack` on turn 1 (records 6–7). Voluntary PvP against Fisherman accepted, challenger paid 6 (9–13). Buy Magikarp for 5 from Fisherman on turn 3, after reloading his yes (32). The promise closed broken on turn 3 (40). On turn 15 the rival refused a separate 1-coin Bulbasaur offer (133–134); Continue led to Strategy with no transfer. | **42 / 0**, **71 / 0**; **12 each**, rival seat 1 won. 218 records, replay `69b1fb0b`. |
| 5002 (two rivals; Two rivals, normal preset) | Researcher / Porygon; Main Character / Charmander and Bug Catcher / Caterpie (both Greedy, Normal) | Working Promise re-ask on turn 1 (8–9), then backup and return to You. Human Gym wins and 6-coin rewards; used Scyther's Quick Slash before Gym rolls (107, 370). After refusals of the 1-coin Potion offer, switched to **Buy** on turn 43: Main Character's Magikarp for 5 (423). | **62 / 3**, **115 / 1**, **61 / 1**; **15 each**, rival seat 1 won. 446 records, replay `575f01e9`. |
| 5003 (three rivals; manual Quick setup) | Rival / Eevee; Main Character / Bulbasaur, Fisherman / Magikarp and Nurse Joy / Chansey (all Greedy, Easy) | Offer and accept on turn 1 (10–11). Forced PvP against seat 1 went straight to the Ability window, with no defender response; used Adaptability and tied (13–16). Buy Nurse Joy's public Price Shield for 5 on turn 5 (51). The Game record showed the accepted promise; it later closed broken (59). | **48 / 0**, **57 / 2**, **45 / 0**, **64 / 1**; **12 each**, rival seat 3 won. 433 records, replay `fc564f1c`. |

### Replay route

Start each seed from Home, use Quick (2 Laps) and the seats above. On the first Social choose **I won’t attack them** for seat 1, Send and Continue. Use the turn-specific choices above rather than spending another window on chat. Outside those checkpoints: challenge Gyms when offered, take the strongest held Ball at each catch prompt (or Release), keep the whole team at Start, leave the Shop, and skip unused Social and Strategy actions. In 5002, keep Porygon's original die and take coins on the three Gym wins. That run repeated the refused Potion offer before switching terms; this is not an inference about willingness. In 5003, choose Adaptability's **boost catch rolls** in the forced battle window and use legal pre-roll Abilities when offered.

### Targeted Gym evolution

The three full games reached Gym battles, Gym coin rewards and pre-roll Ability windows. To isolate **evolution from a Gym reward**, use `?seed=5015`: Quick, You as Rival / Eevee, one Main Character / Bulbasaur (Greedy, Easy). Roll for first player (5–1); skip Social and Strategy to land on Gym 6. Challenge, use Adaptability **boost battle rolls**, then roll 6 for total 9 against DC 5. Choose Vaporeon and Confirm reward. The [preview](gym-evolution.webp) showed both reward types and no coins with evolution. The Game record showed a badge and “Your Eevee evolved into Vaporeon”; record 14 evolved the same Pokémon by one stage with no coin transfer. This is a targeted browser check, not a fourth full game.

## Criterion checks

- **Three complete Quick games with Deal and Promise — pass.** One for each rival count; browser Results match the engine saves and turn counts above.
- **Battle and Abilities — pass across the scenario set.** The voluntary battle asked a defender, the forced battle did not, and the Gym cases covered both reward types. The evolution commitment was observed in the separate short route.
- **Unavailable actions and continuation — pass on the played routes.** Reasons below were visible inline or after opening the unavailable-options fold. No visited pending decision was blank or blocked when the rules allowed play to continue. The [WebGL-disabled configuration](#defect-a--webgl-disabled-home) fails before any decision and is a separate open blocker for that configuration.
- **Save/reload and service unavailable — pass for the paths exercised.** In `5001` turn 3, reload after Fisherman's yes, before Confirm. Home said Social / waiting on You. Continue restored record 31 and the same review, with no asset or coin transfer; a single Confirm produced record 32, one transfer and one commit ([Deal Card](deal-committed.webp)). In `5002` turn 1, hold both local decision responses for the Promise. Reload from the waiting screen; Home named seat 1 as the pending responder. The save bytes were identical across navigation. Release the hold, click Continue: the server saw the same seat/turn/revision request again and the save appended only record 9 (`promise_accepted`), not a second offer, turn or roll. Then return HTTP 503 from `/api/ai/decide` only on the next AI rotation, leaving `/api/ai/fallback` up. The browser reached turn 4 with own-turn counts `2,1,1`, kept the prior action prefix, and had eleven unique recorded draw counters, one offer and one acceptance. The Bug Catcher row showed **Backup bot mode** and the [service-unavailable reason](backup.webp). Restored the primary route after that rotation and finished the game.

## Disabled reasons inspected

| Surface | Visible reason or guidance |
| --- | --- |
| Setup | Standard: “Standard opens after the playtest.” Next: “Choose a class first to go on.” Occupied rival classes: the holder is named and “Classes cannot repeat in one game” (see [copy defect](#defect-b--occupied-class-copy)). |
| Social and Promise | Point at the leader with one rival: “Needs a third player at the table to point at.” Send message: choose who to talk to or choose a topic first. Send offer: choose an offer first. Duplicate direction: “A promise for this pair is still active, and an active promise is not renewed.” After an answer, Continue; when unused, Skip talking. |
| Deal Card | “You cannot trade away your last Pokémon”, “They cannot trade away their last Pokémon”, “You already made a deal this Lap”, and Send needs an asset, then a price. A rival's refusal is an ordinary no, not a disclosure of willingness, quota or budget. Back to talking or Continue still works. |
| Strategy and Ability windows | Potion: “No tired or debuffed Pokémon to heal”. Calculate: “Usable right after your own die is revealed.” Adaptability and Dragon Rush: usable before your own catch or battle roll; Dragon Rush in Strategy: “Works only in a battle”. Track, Quick Flight, Lucky Splash and Scavenge: usable in Strategy. Adaptability and Quick Slash cooldown: “Already used this Lap; ready again after you pass Start”. |
| Sell | “Tick a Pokémon to sell first.” Keep all remains enabled. |
| Wild encounter | Catch: “No Ball”. Release is the legal continuation. |

## Open defects

The links in this report point to the reproductions below. No tracker issues filed and no product changes made.

### Defect A — WebGL-disabled Home

**Severity: medium; blocks starting a game on this configuration.** Open `/?seed=5001` in a fresh Chromium 158 session launched with `--disable-webgl`. Expected Home (and **New game**) to remain usable without its decorative 3D scene. Instead Home displayed only **This screen could not be shown** and **Try again**; the console reported failure to create a Three.js WebGL context. Resizing left the same error. [Browser screenshot](webgl-disabled.webp). Workaround used for all three games: restart the isolated browser with software WebGL (`--enable-unsafe-swiftshader --use-angle=swiftshader`). Other ways WebGL can fail were not tested.

### Defect B — occupied-class copy

**Severity: low; copy only.** Open `/?seed=5003` → New game → Quick → select Rival → Next → 3 AI rivals. In seat 3's class choices, Rival correctly remains unavailable; expected “You have this class” (or equivalent). Actual: “You has this class. Classes cannot repeat in one game.” Other occupied options correctly name the rival holding them. Review setup remains available with the default legal classes.

## Coverage limits

Unobserved: a stale Deal Confirm, a counteroffer, simultaneous loss of both local decision endpoints with Retry, live Jev or Haiku and their timing, typed chat, watch or local multiplayer, and mobile. Browser play is not a full §3.1 state matrix or a measurement of fun, personality or service performance.

Local checks use the lockfile: the existing Deal Card, Promise, battle, pace, engine save and engine deal/promise regressions, plus the offline Jev eval. No new browser test framework.
