# Runbook and key handling

Spec: §7 (development harness, agent boundaries), §9 (Money, Kill switch, Safety), §10 C6 ("Runbook and key-handling note"), §11 (the demo). Issue [#65](https://github.com/AokDesu/poke-monopoly/issues/65).

This is the short version for the person running the game. It points at the spec and the code for every limit and never restates a cap: if a number here and §9 ever differ, §9 wins. The longer how-to for setting up `.env` is [team-setup.md §5.3](team-setup.md); see the [README](../README.md#demo-mode) for setup, the [10 December 2026 demo rehearsal](release/freeze-check.md) for the clean-install walk, and the [earlier rehearsal](pr-evidence/64-demo-rehearsal/README.md) for the offline Jev stand-in.

## 1. The two keys

| Key                 | Used for                  | Variable            |
| ------------------- | ------------------------- | ------------------- |
| Jev (TypeSafe)      | AI decisions and chat     | `TYPESAFE_API_KEY`  |
| Haiku (Anthropic)   | Generated table-talk text | `ANTHROPIC_API_KEY` |

**Where they live.** Only in a git-ignored `.env` in the repository root of the server machine, the one that runs `npm start`. `.gitignore` ignores `.env` and `.env.*` and keeps only `.env.example`, which must never hold a real key. `npm start` and `npm run dev:api` load `.env` with `--env-file-if-exists=.env`, so a missing file is not an error: the server starts with Jev reporting `missing_key` and plays on the backup bot. Check the ignore rule with `git check-ignore -v .env`; it must print a rule.

**Where they must never go** (spec §9 Safety: "Both keys … live only on the server: never in the browser, saves, logs, or a coding agent's sandbox"; spec §7: "No `TYPESAFE_API_KEY` or `ANTHROPIC_API_KEY` in the sandbox"). So never in:

- git (commits, branches, `.env.example`), an issue, a pull request, a PR comment, or a chat;
- a coding agent's prompt, sandbox or worktree (never list `.env` in a `.worktreeinclude`; see team-setup §5.3);
- the browser, a game save, or a log. The usage log `logs/jev-usage.jsonl` and the decision log `logs/jev-decisions.jsonl` are git-ignored and written from explicit fields only, never a key, state or question text (the usage log holds IDs, tokens and timings; the decision log holds IDs, the choice, the probabilities and the confidence, `ai/jev/decision-log.ts`); they still stay on the machine and out of the report (`docs/report/README.md`, rule 6);
- a screenshot or screen recording of a page or terminal that shows a key.

Type a key at a hidden prompt rather than into the shell history, as in team-setup §5.3.

## 2. Starting the server

Run from the repository root on the server machine. The server listens on `127.0.0.1:8787` only (`ai/server.ts`), and every `/api/ai/*` route refuses a non-loopback Host or a foreign Origin (spec §9 Safety).

**For play** (real opponents, no demo panel):

```bash
npm ci
npm run build          # writes web/dist, which npm start serves
npm start              # open http://127.0.0.1:8787/
```

Leave `DEMO_MODE` unset. For development, `npm run dev` serves the web app on port 5173 and proxies `/api` to the server on 8787.

**For the demo** (spec §11): the same, with `DEMO_MODE=1` for that run only, and the page opened with `?demo`:

```bash
DEMO_MODE=1 npm start  # then open http://127.0.0.1:8787/?demo
```

Two independent switches (README, Demo mode):

- `?demo` on the page address (bare, `?demo=1` or `?demo=true`) opens the prepared scenarios (§11 steps 2, 4, 5, 6). Every `demo` parameter must be an on value; `?demo=0` or anything else is off (`web/src/game/demoMode.ts`).
- The "What Jev chose" panel (§11 step 3) needs `?demo` **and** the server's `DEMO_MODE` (exactly `1` or `true`; `GET /api/ai/status` reports it as `demo`). Either one missing means no panel, because demo mode shows a rival's private options (spec §1). When the backup bot decides, the panel still shows that decision with its reason and no probabilities (spec §3, Demo mode; `web/src/board/JevChoicePanel.tsx`); Jev has to be the one deciding only for the probabilities.

Pass `DEMO_MODE` on the command line (PowerShell: `$env:DEMO_MODE='1'; npm start`, then `Remove-Item Env:DEMO_MODE`). Do not put it in `.env`, or a later play server starts in demo mode.

## 3. Kill switches

Both are read from the server's environment, so changing one means **stopping the server and starting it again** with the new value; a running process cannot be changed from outside. There is no in-game or browser control for either.

| Switch                | Kept on when                                                                                          | Effect when it is off                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `JEV_ENABLED=false`   | Fails closed (§9): Jev is on only when unset, empty or `true` (any case). `0`, `off`, `no` or a typo turns it off. | Every AI uses the backup policy; no Jev request is sent. The server needs no Jev key.                    |
| `HAIKU_ENABLED=false` | Haiku is on only when `HAIKU_ENABLED` is `true` (any case) **and** a valid `ANTHROPIC_API_KEY` is set. | Generated table talk is silent; the line bank keeps speaking. Decisions and rules are unchanged.         |

**Stop all spending:** `JEV_ENABLED=false` **and** `HAIKU_ENABLED=false` (or remove both keys from `.env`), then restart. The two switches are independent: Haiku answers only to `HAIKU_ENABLED` and its key (`ai/haiku/status.ts`, `ai/haiku/client.ts`), so with Haiku on, `JEV_ENABLED=false` still sends Haiku requests and appends `provider: "haiku"` lines to the usage log.

Example for the §11 step 7 demo: `JEV_ENABLED=false npm start` (the AIs go to the backup bot; if Haiku is on, voice and its spend continue, so add `HAIKU_ENABLED=false` to stop every paid call). Check it with `GET /api/ai/status` (`"jevEnabled":false`, `"reason":"disabled"`; `speech` carries its own `enabled` and `reason`).

**What the UI shows when they are off** (truthfully, per §9; strings in `web/src/i18n/en.ts`):

- Jev off, missing key or spend cap reached: a "Backup bot mode" badge, and when every rival is on the backup bot a banner ("Every AI rival is using the backup bot. The game goes on under the same rules."). The reason reads "Jev is switched off." (`disabled`), "Jev is not configured on this server." (`missing_key`) or "The AI spending limit has been reached." (`budget_exceeded`). In demo mode the panel says the backup bot decided and shows no probabilities.
- Haiku off: a "Voice off" badge with the reason: "AI-written speech is switched off on this server" (`disabled`), "… is not set up on this server" (`missing_key`), or "The AI-written speech spending limit has been reached" (`budget_exceeded`). Each ends "The AIs still talk, with lines from the line bank."

## 4. Spend caps and how to check spend

The limits are in spec §9, **Money**: the per-game request and token limits, the daily budget, the **total cap**, which counts Jev and Haiku together, and Haiku's own per-game and total limits. The prices, the exchange rate and the cap values live in `SPEND_CONFIG` in `ai/jev/spend.ts`; the per-turn request limit and the per-game token limit live in `ORCHESTRATOR_CONFIG` in `ai/orchestrator.ts` (see `ai/README.md`). This runbook does not copy them.

- Every real Jev and Haiku request appends one line to the git-ignored `logs/jev-usage.jsonl`. The sim's fake client and `JEV_ENABLED=false` write no Jev lines; Haiku lines stop only with `HAIKU_ENABLED` off or no key (see §3).
- The spend guard reads the whole log when it is first used (the first status check or request once a Jev key is set or Haiku is on; `jevStatus` in `ai/decider.ts`, `speechStatus` in `ai/haiku/status.ts`), so a restart does not reset spend. At the cap, every AI falls back with `budget_exceeded` before any request goes out; for Haiku, the line bank speaks. A ledger that cannot be read fails closed the same way (§9 Safety). Run one server per log: a second process appending to the same file is not seen until the next start.
- An optional `JEV_DAILY_BUDGET_THB` in the server's environment sets the daily budget (UTC day); the server warns once when spend reaches `SPEND_CONFIG.warnAtShareOfCap` of a cap. A malformed value (not a positive number) makes the ledger fail to open, which fails closed (§9 Safety): every AI goes to the backup bot with the spending-limit message, so a typo looks like a reached cap. Check the value if that appears with spend well under the cap.

**Check spend** with `npm run usage` (optionally `-- --log <file>`). It does not load `.env` (the `usage` script in `package.json` is plain `tsx`), so a `JEV_DAILY_BUDGET_THB` kept only in `.env` shows as "(no JEV_DAILY_BUDGET_THB set)". To include it, load `.env` for the command: `npx tsx --env-file=.env ai/jev/usage-cli.ts`. Both forms read only the log and prints a summary, never a prompt, a decision or a key: Jev and Haiku requests (ok and failed), tokens (with the number estimated), USD and THB spent, each share of its cap, Jev's spend today (UTC) against the daily budget if one is set, AI decision time per turn (p50, p95) and the total against the cap. It exits non-zero when it finds lines it cannot read, and says its totals then leave those lines out. The guard itself counts every such line, so the guard can show more spend than the report does until the log is repaired.

The §10 C6 report takes its actual spend from this output (`docs/report/README.md`).

## 5. If a key leaks

Treat any key seen in a prompt, transcript, log, screenshot, commit, issue or PR as leaked (team-setup §5.3). In this order:

1. **Revoke it at the provider** (the TypeSafe account for Jev, the Anthropic console for Haiku) so it stops working at once.
2. **Create a new key and replace the line in `.env`** on the server machine, typed at a hidden prompt.
3. **Restart the server** (the key is read at start).
4. **Check spend** with `npm run usage` for requests you do not recognise.
5. If it reached git, remove it from the branch too, but do not rely on that: a pushed key counts as published, so step 1 is what protects you.
6. Tell the team in private. **Never paste the key into an issue, pull request or chat**, not even the revoked one; say which key and where it appeared.

## 6. How agents work without keys

Spec §7 keeps both keys out of the sandbox, so every agent loop runs offline:

- `npm test`: unit and invariant tests; the AI tests use a fake client or a placeholder key with a fake `fetch`.
- `npm run sim -- --games 100 --seed <n>`: the `jev` policy uses a seeded fake client offline and calls the real service only when a person runs it with the key in their environment.
- `npm run eval:jev -- --offline`: replays the recorded fixtures in `eval/jev/`; no network, no key, and it ignores `JEV_ENABLED` (`eval/README.md`).
- `JEV_ENABLED=false npm start` plays the whole game on the backup bot with no key.

Anything that talks to the real services (recording fixtures, the live Thai trial, `npm run speech:smoke`, a live `sim` run) is run by a person on their own machine, never by an agent and never in CI. The recording and trial commands refuse when `CI` is set.

## 7. Not in the code

Stated here so nobody expects them:

- No in-game or browser control for the kill switches: a restart is required.
- No key-rotation or revoke tool: revoking is done at the provider.
- No spend dashboard: `npm run usage` is the only report, and it reads a file on the server machine.
