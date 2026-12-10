# Poke Monopoly — 12-slide speaker script

Shared CSC493/691 presentation · Approximately 10 minutes including demo transitions. The paragraphs are speaker notes; the evidence and visual cues are not spoken. The evaluated snapshot is `e7cd0e564a637185d96d422d3788e8c0f698a92b`; the demo build is `main` at `b0067b75c695d2b5dc88fe76429c561967ad4374`. Results come from the builds their sources name. Before deck export, update S10 and S11 if the live Jev rehearsal has run. Do not replace a pending fact with a planned result.

## S01 — Auditable AI rivals in a web board game

**Visual:** Title and Thai subtitle, โปเก โมโนโพลี. Separate the offline evaluation headline from the overall spend; save the policy and live-game counts for their own slides.

Good afternoon. Poke Monopoly is a twenty-four-space web board game for two to four seats. You can play with people on the same computer, fill seats with AI, or watch an all-AI game. The question behind the project was simple: can an AI rival make interesting choices without becoming the referee? On our recorded Jev evaluation, the scoring harness returned ninety-one point seven percent against our acceptable sets. Spend from the checkouts that reported was fifty-four baht and thirty-two satang; unreported checkouts are not counted. Both results need some explanation, so we'll show what we measured, what we actually shipped, and what we cannot yet conclude.

**Evidence:** [Spec §1](../SPEC-v1.0-PokeMonopoly.md#1-goal-hypotheses-and-success-criteria-specify), [Part D](final-report.md#part-d--jev-results), [spend summary](spend-summary.md).

## S02 — Objectives, questions and hypotheses

**Visual:** H1 fun, H2 personality and H3 engineering.

We started with three questions. First, do decisions like keeping or selling, choosing a Ball, and challenging a rival make players genuinely hesitate? Second, do personality, chat and memory change what the AI does in ways we can observe? Third, can Jev choose legally, within a time and cost budget, while every rule stays auditable? Jev returns typed choices, probabilities and confidence. That made it useful for ranking options. We did not need it to count coins, resolve a battle or write the rules. We'll finish with stronger evidence on the third question than on the first two.

**Evidence:** [Part A](final-report.md#part-a--objectives-and-success-criteria), [Spec §5](../SPEC-v1.0-PokeMonopoly.md#5-ai-opponents-with-jev-harness).

## S03 — Game loop and shipped scope

**Visual:** Board and hand frame, with catch, keep or sell, battle or evolve, and Social. Scope matrix with two columns: evaluated snapshot `e7cd0e564a637185d96d422d3788e8c0f698a92b` and demo build `b0067b75c695d2b5dc88fe76429c561967ad4374`.

Here is one trip around the board. Catching gets you a Pokémon, not an automatic point. At Start you decide whether to sell for coins now or keep it for its Ability, fights and evolution later. Social play gives players topic buttons, instant trades and a no-attack promise. Local seats share the device, and watch mode has no human seat. Two builds matter here. The snapshot we evaluated offline had Quick, Easy and Normal, six classes and four personalities. The build we demo adds Standard, Hard, Team Rocket and Collector. Typed chat and Pokémon-for-Pokémon offers are in neither.

**Evidence:** [Spec §1 and §§3–4](../SPEC-v1.0-PokeMonopoly.md), [L4](final-report.md#part-f--limitations).

## S04 — Four runtime responsibilities

**Visual:** Engine, decision model, dialogue, backup policy.

The engine owns the numbers, random draws, legal actions and what happens next. Jev receives the acting seat's filtered facts and ranks eligible options; it never sees the entire private table. Separately, Haiku receives only public facts to write a short line, which we screen before the player sees it. The line itself cannot change game state. If Jev is disabled, late or below the confidence floor, the backup policy takes over using the same legal options. If written speech is disabled or rejected, a line from the line bank takes its place. That separation is why game rules don't change when a service goes away.

**Evidence:** [Spec §2 and §5](../SPEC-v1.0-PokeMonopoly.md), [runbook](../runbook.md).

## S05 — Architecture and stream ownership

**Visual:** Three-stream ownership slide and engine–server–browser boundary.

Stream A owned engine rules, replay and the simulation work. Stream B owned Jev, the evaluation set, fallback and spend controls. Stream C owned the web UI, human testing and the demo and report integration. We reviewed across streams. The shared rules are that the engine has no input or output, it owns the game calculations, the AI gets no unauthorised hidden information, rule changes update the spec and tests together, and no keys go in Git. Browser code and server AI code do not import each other. People ran the paid checks on their own hosts; CI and coding worktrees used keyless, repeatable checks.

**Evidence:** [House rules](../../AGENTS.md), [Spec §§6–9](../SPEC-v1.0-PokeMonopoly.md), [team setup](../team-setup.md).

## S06 — Live Jev and the G2 difficulty duel

**Visual:** What Jev chose beside the G2 interval. Use a measured demo result or label the illustrative probabilities; never substitute illustration for a live answer.

This is a Jev-only result. In demo mode, the choice panel can show a rival's private options, probabilities and confidence. Normal play does not show them. The engine still applies the action. To test Hard, we played seven hundred and ninety-two live games in paired blocks, with two Greedy seats. Hard minus Normal was plus zero point zero zero three; the ninety-five percent interval ran from minus zero point zero four nine to plus zero point zero five six. Hard was not shown to beat Normal, so G2 recommended shipping two levels. The demo build offers Hard by a later decision, which does not change that result. The backup policy made most decisions on both levels.

**Evidence:** [G2](../experiments/g2-hard-vs-normal.md#results), [Spec §11](../SPEC-v1.0-PokeMonopoly.md#11-an-honest-demo).

## S07 — Offline Jev accuracy, calibration and separation

**Visual:** Accuracy and calibration denominators, then four-personality split counts.

The offline evaluation used one hundred and thirty-six recordings from Jev version one point thirteen point zero. Our harness scored one hundred and fifty-four out of one hundred and sixty-eight rows, including twelve rule-resolved final Sell rows, and applied no illegal actions. In the two confidence buckets with at least twenty Choice rows, acceptable answers were ninety-two and ninety-seven point seven percent. That's a property of this recording, not a general calibration guarantee. On twenty-two designed personality splits with the board held fixed, the raw answers differed in eighteen states and the applied actions differed in seventeen. Those are counts, not a causal effect size or evidence that players can recognise a personality.

**Evidence:** [Calibration](../../eval/jev/calibration-report.md), [Part D](final-report.md#part-d--jev-results).

## S08 — Chat, privacy and written speech

**Visual:** Bilingual intent and detector results; speech-screen tests shown as a separate check; the known Shop inference beside them.

Our recorded chat set contains forty intent messages and sixteen adversarial items in each language. Jev got thirty-nine English intents and thirty-eight Thai intents right. The detector caught all sixteen adversarial items in each language and flagged no ordinary messages. Separately, a request-construction test found no leaks in two hundred and twenty-four constructed chat requests across two seats; that zero covers those requests. The speech screen rejected fifty-one unsafe test strings, but we have no recorded Haiku replies, and live Haiku ran in one crew game only, so we have not shown that generated speech is leak-free. Reviews found indirect leaks even after sentinel tests existed, including a private effect changing visible odds, and we fixed those. One inference remains. Utility offers are hidden from rivals and spectators, but price and item count are public: without Team Rocket's discount, a two-coin utility item must be a Potion. No other utility price names one item.

**Evidence:** [Chat results](../../eval/jev/chat/README.md), [privacy fixes](stream-b-draft.md#a2-hidden-information-leaks--0), [the Shop change and what it leaves visible](final-report.md#a2-hidden-information-tested-cases-and-one-known-inference).

## S09 — Policy-only engine and Critic results

**Visual:** Keyless banner, C4 completion and C5 paired matrix. No Jev metrics on this slide.

These games used neither paid service. In the Cycle 4 rerun, six hundred games finished with no illegal actions or invariant failures. Half had Social enabled, and those games committed three hundred and seventy deals. In Cycle 5, we paired a configured strategy against seeded random across two-, three- and four-seat tables. All one thousand and eight measured games finished, giving five hundred and four complete pairs. None of the seven strategies met the plan's dominance rule across every context. Only one strategy at one seat count, using Abilities immediately with two seats, had an interval above zero. The other twenty intervals include zero, and they are wide. This tests the rules and policies we wrote; it tells us nothing about Jev understanding a relationship.

**Evidence:** [C4 rerun](../c4-300-game-rerun-2-report.md), [C5 Critic](../experiments/c5-policy-results.md).

## S10 — Kill switches, budgets and the honest demo

**Visual:** Separate latency labels, budget bar and §11 walk, labelled as an offline rehearsal of `b0067b75c695d2b5dc88fe76429c561967ad4374`. No freeze tag was created.

In the live duel, Normal's turn p95 was five hundred and fifty milliseconds. In a separate crew game, it was one thousand and sixty-eight over nineteen timed turns. We do not average those. Spend from the checkouts that reported was fifty-four baht and thirty-two satang out of fifteen hundred baht, with the duel already inside the Stream B total. That is not an audited total. For the demo, we announce the prepared scene, show the choice and engine result, show a challenge and reward, and inspect promise memory. Then we restart with Jev disabled; the backup badge tells you a different policy is deciding. We have not verified a human game with one, two and three AI seats under the kill switch; we tested all-AI games, watch mode and one rehearsal. Haiku has a separate switch. We have rehearsed these steps offline; showing them with the live Jev service is a separate check.

**Evidence:** [Runbook](../runbook.md), [spend](spend-summary.md), [§11](../SPEC-v1.0-PokeMonopoly.md#11-an-honest-demo), [offline rehearsal](https://github.com/AokDesu/poke-monopoly/blob/62e66fe5b2398aaa7ebeb8696cddc02fa90855b5/docs/release/freeze-check.md) ([#325](https://github.com/AokDesu/poke-monopoly/pull/325)).

## S11 — Human evidence, timeline and limitations

**Visual:** October start, November re-plan, December offline rehearsal, live rehearsal still open, and due date. Keep early G1 and P5 rows separate; P5-F02 is a finding from before Standard opened.

We began in October, cut stretch work in November, then reopened Standard, Hard and two classes in December. On December tenth we rehearsed all eight demo steps from a clean install, offline and without keys. They passed within that scope. Steps three and seven still need the real Jev service. We submit on the fifteenth. The three early participant sheets did not establish the G1 hesitation and live-turn requirement. The later P5 crew round used a pinned build and found no release blockers in the paths tested. Its tab-icon finding was fixed. Its note on locked Standard was a separate observation; Standard is open now, but no participant run shows how the longer game plays. No consented coded P5 sheet is in this evidence snapshot. The duel also covered only two Greedy seats and no live Sell question; we make no general chat or memory effect claim.

**Evidence:** [Plan](../PLAN.md), [offline rehearsal](https://github.com/AokDesu/poke-monopoly/blob/62e66fe5b2398aaa7ebeb8696cddc02fa90855b5/docs/release/freeze-check.md), [P5](../playtest/p5/results.md), [limitations](final-report.md#part-f--limitations).

## S12 — What is done, what remains and what we learned

**Visual:** Shipped local game and reproducible checks versus unresolved evidence and out-of-scope features.

We delivered a playable local game, watch mode, replay, keyless evaluation and controls that let us turn off either AI service. Public hosting is out of scope. A larger participant cohort and a verified live adversarial speech recording would answer questions that this evidence cannot. Four lessons stand out. Keep legality in the engine. Register a decision rule before looking at the result, so a negative duel tells you what not to claim. Check what indirect outputs tell other players, not just whether an obvious secret is absent. And keep paid calls out of the development loop so anyone can replay the same evidence. Thank you. We welcome your questions.

**Evidence:** [Report conclusion](final-report.md#delivery-honest-demo-and-lessons), [Spec §§8–9](../SPEC-v1.0-PokeMonopoly.md).
