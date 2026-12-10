# AI spend across reported hosts

**THB 54.32 of the THB 1,500 combined cap (3.62%).** This is the all-host evidence snapshot for the C6 report: the [issue #65 summaries and correction](https://github.com/AokDesu/poke-monopoly/issues/65), reconciled with the [P5 crew usage aggregate](../playtest/p5/results.md#live-usage-and-g1). It is not a projection or a claim about spend after the snapshot.

| Source | Jev requests | Jev (THB) | Haiku requests | Haiku (THB) |
| --- | ---: | ---: | ---: | ---: |
| Stream B live-run host | 21,952 | 54.22 | 0 | 0.00 |
| P5 crew live-game host | 28 | 0.0782 | 8 | 0.0237 |
| Two other checked team checkouts | 0 reported | 0.00 | 0 reported | 0.00 |
| CI and keyless agent environments | No live calls | 0.00 | No live calls | 0.00 |
| **Total** | not summed | **54.2982** | **8** | **0.0237** |

Jev request counts are not summed, because the two sources count differently: the Stream B count includes 21,947 successful and 5 failed requests, with estimated tokens counted for the failures, while the P5 count is successful requests only. The 20,669 Jev requests and THB 51.09 from the [G2 duel](../experiments/g2-hard-vs-normal.md) are already included; they are not added again. The P5 crew game adds THB 0.1019 across the two providers. The zero rows describe the checkouts and keyless environments covered by issue #65, not an audit of unreported environments. The P5 crew game is the only reported live Haiku game in this snapshot.

Sum the amounts at their published precision: THB 54.22 + 0.0782 + 0.0237 = THB 54.3219, displayed as THB 54.32. Haiku contributes THB 0.0237 of its THB 150 sub-cap (about 0.016%) and is also counted against the shared THB 1,500 cap. Sources: the [#65 correction comment](https://github.com/AokDesu/poke-monopoly/issues/65#issuecomment-7517356174) and [combined spend comment](https://github.com/AokDesu/poke-monopoly/issues/65#issuecomment-7514631521) (Stream B host), and the P5 results file (crew host, build `d535210`). This total covers only the checkouts that reported; later spend and unreported hosts are excluded, so it is not an audited ledger. The aggregates come from `npm run usage`; individual ledger records remain on the originating hosts. See [spec §9](../SPEC-v1.0-PokeMonopoly.md#9-control) and the [runbook](../runbook.md#4-spend-caps-and-how-to-check-spend) for the controls and limits of those totals.
