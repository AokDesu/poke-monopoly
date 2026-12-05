# Cycle 5 playtest round (`P5`)

Spec: §8 (Human layer), §9 (no personal data), §10 C5.

The protocol is [`../PROTOCOL.md`](../PROTOCOL.md). This folder holds the round's build record, [host sheet](host-sheet.md) and any completed session sheets. The [interim crew results](results.md) cover the pinned build; they are not participant session data. The protocol (sections 2 and 3) defines the round code, seed range and fixed setup.

| Item | Value |
|---|---|
| Round code | `P5`, so codes read `P5-A01` (protocol section 2) |
| Seeds | `5000 + 100 × host + session`: 5101 to 5399; dry runs use 5001 (protocol section 3, step 2) |
| Setup | One human, Greedy and Cautious rivals, Quick, Normal (protocol section 3, step 4) |
| Sheets | `session-sheet-A.csv`, `session-sheet-B.csv`, `session-sheet-C.csv`, one per facilitator |

## Game length is not comparable with G1

`game_length_min` in the `P5` sheets starts when the participant clicks "Go to the board" (protocol section 6, "Game length"). The `G1` sheets in `docs/playtest/g1/` were timed under the earlier protocol, from the start of the first-player roll, so they include the setup and the roll that a `P5` length leaves out. A `P5` length and a `G1` length therefore **are not comparable**: do not set them side by side, average them together or read one as a change from the other. The 25-minute cap and `finished_in_cap` also count from "Go to the board" in `P5`.

## Sheets

Each facilitator makes their own copy of the empty template on their first session, and adds one row per session the same day (protocol section 7):

```bash
mkdir -p docs/playtest/p5
cp docs/playtest/session-sheet.csv docs/playtest/p5/session-sheet-A.csv
```

Use your own stream letter in the file name. The template `docs/playtest/session-sheet.csv` is never filled in place, and its header is never changed. No sheet is committed before its first real row, and no row is committed from a dry run.

## Build record

Every P5 session uses `d5352102c6792814c097032d3feb499bdb641694`, even if `main` advances. This row records what the pinned build contains and the selected live host mode. Use `d535210` as `build_commit` in any session sheet.

| Date | Commit (7 characters) | Social window | Presets | Abilities | PvP and Gym | Event cards | Deal Cards | Promises | Greedy and Cautious both playable | Voice (AI-written speech) offered |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-12-05 | `d535210` | yes | yes | yes | yes | yes | yes | yes | yes | yes |

Use `yes` or `no` for each feature. "Social window" is the topic buttons (pull request #212), "Presets" is pull request #213, "Abilities" is #209, "PvP and Gym" is #210, "Event cards" is #211, and "Greedy and Cautious both playable" is issue #226. "Voice" is yes only if the machine that serves the sessions has AI-written speech on (protocol section 3, step 6). The row reflects the selected voice-on mode; confirm it on the host before each session. The separate keyless build check uses voice off.

The pinned build also includes the redesign, local multiplayer setup, How to play, and the #140 acceptance fixes.
