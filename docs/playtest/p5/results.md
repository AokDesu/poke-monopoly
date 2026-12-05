# P5 crew playtest results

Spec: §8 (Human layer), §9 (usage and privacy), §10 C2 (G1) and C5. Part of [#63](https://github.com/AokDesu/poke-monopoly/issues/63).

This is the interim P5 readout from a **crew playtest**, not a playtest with real participants. The crew exercised the [pinned build](README.md#build-record) (`d535210`): one live Quick game, one separate backup-only watched game, and targeted offline checks. No human-participant sessions were reported (n = 0). This sample does not establish how often new players hesitate, finish, drop out, or notice a rival's personality.

## Ranked findings

**No release-blocking findings** in the paths exercised. Neither observation stopped or corrupted play, so neither calls for a new release-blocker issue.

| Code | Rank | Finding and impact | Disposition |
| --- | --- | --- | --- |
| P5-F01 | after-freeze | Opening the built game returns HTTP 404 for `/favicon.ico`. The game itself loads normally. The crew reproduced this on the pinned build and on the then-current default branch. | Non-blocking tab-icon fix; it need not land before the freeze. |
| P5-F02 | report-only | In New game, the disabled Standard option says “Standard opens after the playtest.” That suggests an unlock the build does not offer. Quick remains playable. | Keep the previously planned Standard wording correction before the freeze; no separate issue or change to mode availability. |

## What the crew exercised

- **Live Quick game (n = 1):** first-player rolls, movement and rerolls, Wild catches, a Shop purchase, Events, Gym, Start and Results. The Cautious rival won with 87 coins; the other two seats ended with 56 and 44. The applied-decision record showed 17 Jev decisions and 12 low-confidence backup decisions. Haiku-written text appeared in Game record; the Social reply used the line bank instead. No spoken audio was expected.
- **Deals and recovery:** Sticky Web and five coins changed hands only after confirmation; the last-Pokémon guard blocked an ineligible trade. The finished save reopened offline to the same standings. A separate backup-only watched game (n = 1) reached Results with 49 backup decisions and no Jev decisions.
- **Targeted offline checks:** the crew resolved a forced PvP battle, confirmed an evolution and checked broken-promise memory. The first local multiplayer handoff hid private cards until the receiving seat continued; the crew did not play a full local multiplayer game. The gallery checks covered a no-Ball release, zero-coin Shop exit, full item capacity, Rescue Starter, trade counters and refusals. Rent, bankruptcy and jail are not rules in this build.

## Live usage and G1

The crew's aggregate usage report for the one live game recorded:

| Provider | Successful requests | Estimated spend |
| --- | ---: | ---: |
| Jev | 28 | THB 0.0782 |
| Haiku | 8 | THB 0.0237 |
| Combined | 36 | THB 0.1019 |

Jev decision time per turn was **p50 384 ms, p95 1,068 ms** over 19 logged turns. This sums the logged Jev decisions per turn, not time spent reading dialogue, waiting for animations, or playing the whole game. Request counts are not counts of applied Jev decisions. The THB 20 daily cap applied to Jev only, and the spend shown here is for this run, not the project total. This readout uses aggregate usage and redacted gameplay observations, not raw log rows.

**G1 was not demonstrated.** The crew p95 is below 2 seconds for this one game, but it is not a human-participant latency sample. There were no qualifying participant Sell hesitations on record for this run; G1 requires three distinct participants with qualifying hesitations and real-play p95 at or below 2 seconds. The [G1 protocol](../PROTOCOL.md#9-gate-g1-pass-condition) is separate from P5's qualitative issue readout. No participant game lengths, drop-offs, meaningful-choice counts or answers are available from this run.
