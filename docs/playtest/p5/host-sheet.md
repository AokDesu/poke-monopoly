# P5 host sheet

Run every session from the same commit, **`d535210`**, regardless of later merges. Use a dedicated checkout and terminal on the host laptop.

## Build once

In a fresh directory, with Node 24.15 or newer in the 24.x series:

```sh
git clone https://github.com/AokDesu/poke-monopoly.git poke-monopoly-p5
cd poke-monopoly-p5
git switch --detach d5352102c6792814c097032d3feb499bdb641694
git rev-parse --short=7 HEAD  # d535210
git status --short           # no output
node --version
npm ci
npm run build
```

## Start live Jev and AI-written voice

Verify `git check-ignore .env` prints `.env`. In that checkout's `.env`, on the host laptop only:

```dotenv
TYPESAFE_API_KEY=<Jev key>
JEV_ENABLED=true
JEV_DAILY_BUDGET_THB=20
ANTHROPIC_API_KEY=<Haiku key>
HAIKU_ENABLED=true
```

Replace both placeholders privately. Never put keys in an agent sandbox, browser, log or commit. Omit `DEMO_MODE` from `.env`. Run `unset DEMO_MODE JEV_ENABLED HAIKU_ENABLED` so the terminal does not override the file, then run `npm start` in the foreground. If port 8787 is occupied, use the commands in [protocol §3, step 1](../PROTOCOL.md#3-set-up-before-the-participant-arrives) to identify the holder. Stop it if you own it, or have its owner free the port, then start P5. Never play on the other process's page.

The THB 20 cap counts Jev spend per UTC day. Haiku has its own limits and also counts toward the combined project cap; the Jev cap does not limit Haiku.

## Before each session

1. Open <http://localhost:8787/api/ai/status>. Expect `backupOnly: false`, `speech.enabled: true` and `demo: false`. If the status differs, read its reason; do not count the session as live Jev with voice unless both are on.
2. Open `http://localhost:8787/?seed=5001` for a build check. For play, replace `5001` with the session seed from [protocol §3](../PROTOCOL.md#3-set-up-before-the-participant-arrives). If a previous session's save is offered, choose **New game** only when starting a different session.
3. Choose **Quick-start presets** → **Two rivals, normal**. On **Review your setup**, go **Back**, select seat 2 and change Greedy to Cautious. Return to **Review setup** and check Quick (2 Laps), Researcher/Porygon, Main Character/Charmander (Greedy, Normal), and Bug Catcher/Caterpie (Cautious, Normal). Choose **Roll for first player**. Stop at **Who goes first?** with **Go to the board** visible.

If usage needs to be matched to a session later, its start and end clock times, with date and time zone, let the team slice `logs/jev-usage.jsonl`. Leave the cumulative log intact. No participant names, session sheets or recordings are needed for informal feedback.

## Kill switch: continue offline

1. Press **Ctrl+C** in the terminal running P5's `npm start`. Do not stop any other server.
2. In that same checkout, start `JEV_ENABLED=false HAIKU_ENABLED=false npm start`. It serves port 8787 again. Check the status: `backupOnly: true`, `speech.enabled: false`, `demo: false`.
3. Reload the game at the same `http://localhost:8787` address in the same browser profile. Select **Continue**, not **New game**. The browser keeps the save; don't clear its site data or switch to `127.0.0.1`.
