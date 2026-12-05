# eval/

Spec: v1.0 §7, §8 (Eval set), §10 C2 (recorded fixtures in CI).

Run `npm run eval:jev -- --offline` to replay every JSON fixture in `eval/jev/fixtures/`
without a key or network. The report prints accuracy against the acceptable sets, the mean
confidence of correct versus incorrect answers (no calibration claim yet) and a per-question
table. A legal answer outside its acceptable set lowers accuracy; malformed fixtures, illegal
answers and changed requests fail the command.

## Scenarios (spec §10 C2)

`eval/jev/scenarios.ts` holds 20 decision scenarios: 8 Strategy, 6 Encounter and 6 Sell, all
Greedy (the one personality so far). Each builds a live engine state with seat 0, the AI, to act.
The engine supplies every number: catch odds come from `oddsForAllBalls`, and sale prices and
class bonuses from `saleQuote`. Keep values have no engine source yet, so each Sell scenario
supplies them as engine inputs. A scenario's `acceptable` set is chosen by a teammate: engine
action IDs for Strategy and Encounter, and per Pokémon instance ID the acceptable Noul answers
for Sell.

A fixture whose `id` names a scenario is replayed through the real `Orchestrator`
(`ai/orchestrator.ts`). The offline run checks that:

- the orchestrator builds the same request today as the one recorded;
- it asks exactly one request and applies an action among the legal options, so
  `illegalAppliedActionCount` stays 0;
- its fallback reason is the expected one: `low_confidence` when a Choice answer is below the
  confidence floor, otherwise none;
- the fixture's acceptable labels match the scenario.

When question wording changes, for example Strategy criteria text, the run fails with
`request changed, re-record: <fixture IDs>`. That is the signal to record those fixtures again.
Every scenario needs a fixture. Replay ignores `JEV_ENABLED`, because fixtures never reach the
network.

The 20 committed scenario fixtures are real recordings (`synthetic: false`) from `jev-1.13.0`,
each with its request ID. `npm run eval:jev -- --placeholders` (offline, no key) writes a
`synthetic: true` placeholder for a new or stale unrecorded scenario. Its answers are seeded
from the fixture ID and come from no model, so it proves the harness, not Jev quality, until a
person with the key records it. It also copies a changed description or acceptable set into a
current fixture. It never replaces a recording.

### Recording (a person with the key, never CI or a coding agent)

From the repository root, with `TYPESAFE_API_KEY` and `JEV_ENABLED=true` in your git-ignored
`.env` (see `docs/team-setup.md`):

```sh
node --env-file=.env --import tsx eval/jev/cli.ts --record
```

`npm run eval:jev -- --record` runs the same command when the key is already in your
environment; the CLI does not load `.env` itself. The recorder sends each scenario whose
fixture is missing, synthetic or stale through the orchestrator, using `createSdkJevClient`
from `ai/`. It writes the full response with `synthetic: false`. A current recording is kept and
not sent again. That is one request of roughly 3k input tokens per scenario: 20 requests cost
well under a cent of the spec §9 budget. Each request is logged to `logs/jev-usage.jsonl` and nothing is sent once
the spec §9 total cap or `JEV_DAILY_BUDGET_THB` is reached, as for the sim and the server. It refuses when `CI` is set or the key is missing, and
it never serializes credentials. A scenario whose call fails is reported and keeps its old
fixture. Review the diff, then commit the fixtures.

After re-recording a fixture, or after a prettier bump, run `npm run eval:calibration` and commit
the rewritten `eval/jev/calibration-report.md`. It is generated offline from the fixtures, and
`eval/jev/calibration-report.test.ts` compares it with the script's output byte for byte, so a
stale file fails the test.

## Fixture format

`eval/jev/samples/synthetic-strategy.json` is a generic harness sample for the tests; the
offline command does not read it.

Each fixture has:

- `id`, `description`, `tags: { decisionPoint, personality }`, and `synthetic`.
- `request: { state, questions }`, in the `JevRequest` shape from `ai/jev/client.ts`.
- `recorded`: the full successful `JevClient` result (answers, model, request ID,
  latency and usage). This is the wrapper response, not an SDK HTTP response.
- `acceptable`: one nonempty array of acceptable answer IDs for every question.
- `requestHash`: a SHA-256 fingerprint saved when recording. Object key order is
  ignored; state, instructions, criteria and array order are significant. Editing
  a request without recording again fails with `request changed, re-record`.

Choice IDs are the offered criteria keys. Score IDs are the zero-based rubric
indices: accuracy uses the most probable level (first level wins a tie), while
keeping the full expected score in the recording. Noul IDs are `true`/`false`,
with `noul >= 0.5` counting as true; Noul has no confidence, so the table says `n/a`.
These are eval reporting conventions and do not change game decision thresholds.

A fixture that names no scenario is replayed directly, without the orchestrator. A person
with the server key may capture one from a hand-written request:

```bash
npm run eval:jev -- --record --input /path/to/scenario.json --output eval/jev/fixtures/new-scenario.json
```

The input has the fixture fields above except `recorded` and `requestHash`.
Prepare role-scoped state, English questions and acceptable sets first; mark a real
recording `synthetic: false`. The command uses `createSdkJevClient` from `ai/`, not
the SDK directly. Key setup belongs on the person's machine, as described in
`docs/team-setup.md`; this CLI does not load `.env` automatically. It refuses when
`CI` is set or the key is missing, never serializes credentials, and creates a new
output file without overwriting an existing fixture. To re-record, use a new output
path, review it, and replace the old fixture manually. Agents only replay offline
fixtures or inject the existing fake client in tests. Live recording remains
manual and subject to the spec §9 budget.

## Chat-intent set (issue #154)

`eval/jev/chat/` holds the chat-intent and adversarial messages, one file per language (the Thai
half is `th.json`). `npm run eval:jev -- --offline` prints their counts after the decision
report and leak-checks every request; `eval/jev/state-leaks.test.ts` runs the same check against
the engine fixtures. Format, pass expectations and role-scope rules: `eval/jev/chat/README.md`.

## Thai chat trial (issue #12)

Spec: v1.0 §3.1, §5.1, §5.3, §12. `eval/jev/thai-trial.json` holds 20 Thai chat
messages, each with an expected intent, an expected manipulation flag and an English
gloss for reviewers (the gloss is never sent). `eval/jev/thai-trial.ts` sends each
message once through `createSdkJevClient` (pinned `jev-1.13.0`, 1,000 ms timeout, no
retries) with the chat-intent Choice and the manipulation Noul from spec §5.3, then
writes the chosen intent, probabilities, Choice confidence and Noul probability back
into the same file and prints a summary. It is a trial, not a measurement.

A person with the key in the git-ignored `.env` runs it from the repository root:

```bash
npx tsx eval/jev/thai-trial.ts
```

It refuses when `CI` is set, when `JEV_ENABLED` is false, when `JEV_MODEL` is not
`jev-1.13.0`, and when the file already holds a recorded run (restore it with
`git checkout -- eval/jev/thai-trial.json` to run again). Tests use a fake client
or a fake `fetch` only.
