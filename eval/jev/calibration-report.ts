import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import type { Fixture } from './fixture.ts';
import { DEFAULT_FIXTURES, parseFixture, readJson, runOffline, type EvalRow } from './index.ts';

// Spec §8 Eval set: a calibration table and a personality-separation table, from the recorded
// Jev answers only. Offline: it replays the committed fixtures through `runOffline` (no network,
// no key, no `.env`) and reads the fixture files for the acceptable sets and provenance.

export const REPORT_COMMAND = 'npm run eval:calibration';
export const DEFAULT_REPORT = join(import.meta.dirname, 'calibration-report.md');

/** Confidence bucket edges: fifths of [0, 1]. A bucket is [low, high); the last includes 1. */
export const BUCKET_EDGES = Object.freeze([0, 0.2, 0.4, 0.6, 0.8, 1]);
/** Fewer rows (or scenarios) than this in a cell is too few to support a claim about it. */
export const MIN_N = 20;
const PERSONALITY_ORDER = Object.freeze(['Greedy', 'Aggressive', 'Cautious', 'Opportunist']);

export interface CalibrationBucket {
  low: number;
  high: number;
  n: number;
  correct: number;
  meanConfidence: number | undefined;
  /** Rows in the bucket per decision point (the fixture's tag), to show the mix is uneven. */
  decisionPoints: Record<string, number>;
}

export interface SeparationGroup {
  /** A table state with a recorded fixture for all four personalities. */
  scenarios: string[];
  /** Scenarios where at least one question got two different Jev answers across the four. */
  answerDiffers: string[];
  /** Scenarios where the four orchestrator-applied actions are not all the same. */
  appliedDiffers: string[];
}

export interface PersonalityRows {
  personality: string;
  scenarios: number;
  rows: number;
  correct: number;
}

export interface Report {
  fixtureCount: number;
  recordedFixtures: number;
  syntheticFixtures: number;
  models: string[];
  /** Rows with a confidence that count in the calibration table. */
  calibrationRows: number;
  calibrationFixtures: number;
  excluded: { noul: number; rule: number; synthetic: number };
  buckets: CalibrationBucket[];
  /** Table states that have all four recorded fixtures but cannot count in the separation table. */
  separationExcluded: { scenario: string; reason: string }[];
  /** Table states missing at least one personality (`tables`: how many personalities have one). */
  unpaired: { scenario: string; personalities: string[] }[];
  perPersonality: PersonalityRows[];
  /** Table states whose acceptable sets differ between personalities (the designed splits). */
  split: SeparationGroup;
  /** The split states that are not Sell: a Sell answer is a Noul read at each personality's threshold. */
  splitNonSell: SeparationGroup;
  control: SeparationGroup;
  /** Every paired table state that is not Sell. */
  allNonSell: SeparationGroup;
  /** The offline command's accuracy line: recorded rows correct over rows scored. */
  accuracy: { correct: number; total: number };
}

export const bucketOf = (confidence: number): number =>
  Math.min(
    BUCKET_EDGES.length - 2,
    BUCKET_EDGES.findLastIndex((edge) => confidence >= edge),
  );

/** The table state a fixture belongs to: its ID without the personality prefix. */
export const tableOf = (fixtureId: string, personality: string): string => {
  const prefix = `${personality.toLowerCase()}-`;
  return fixtureId.startsWith(prefix) ? fixtureId.slice(prefix.length) : fixtureId;
};

/**
 * The request state with the one field that names the personality (`you.personality`) removed:
 * within a table state the four requests must agree on everything else (`eval/jev/README.md`).
 */
const stateWithoutPersonality = ({ request }: Fixture): string => {
  const { state } = request;
  if (state === null || typeof state !== 'object' || Array.isArray(state))
    return JSON.stringify(state);
  const { you } = state;
  if (you === null || typeof you !== 'object' || Array.isArray(you)) return JSON.stringify(state);
  const rest = { ...you };
  delete rest.personality;
  return JSON.stringify({ ...state, you: rest });
};

const sorted = <T>(values: Iterable<T>): T[] => [...values].sort();
const sameSets = (sets: readonly Record<string, string[]>[]): boolean =>
  new Set(
    sets.map((set) =>
      JSON.stringify(Object.entries(set).map(([name, ids]) => [name, [...ids].sort()])),
    ),
  ).size === 1;

const countBy = (values: readonly string[]): Record<string, number> => {
  const counts: Record<string, number> = {};
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1)));
};

/** Builds both tables from the replayed rows and the fixtures they came from. Pure. */
export const buildReport = (rows: readonly EvalRow[], fixtures: readonly Fixture[]): Report => {
  const synthetic = new Set(fixtures.filter((fixture) => fixture.synthetic).map(({ id }) => id));
  const recordedRows = rows.filter((row) => !row.synthetic);

  // Calibration: a Choice answer's own confidence against the raw answer's correctness (before the
  // confidence floor and fallback). Noul answers carry no confidence, and a last-Sell-Phase row is
  // the applied sale, not a Jev answer, so neither counts here.
  const calibrationRows = recordedRows.filter((row) => row.confidence !== undefined && !row.rule);
  const decisionPointOf = new Map(
    fixtures.map((fixture) => [fixture.id, fixture.tags.decisionPoint as string]),
  );
  const buckets: CalibrationBucket[] = BUCKET_EDGES.slice(0, -1).map((low, index) => {
    const inBucket = calibrationRows.filter((row) => bucketOf(row.confidence!) === index);
    return {
      low,
      high: BUCKET_EDGES[index + 1]!,
      n: inBucket.length,
      correct: inBucket.filter((row) => row.correct).length,
      meanConfidence: inBucket.length
        ? inBucket.reduce((sum, row) => sum + row.confidence!, 0) / inBucket.length
        : undefined,
      decisionPoints: countBy(inBucket.map((row) => decisionPointOf.get(row.fixture) ?? 'unknown')),
    };
  });

  // Separation: only table states with a recorded fixture for all four personalities, the same
  // engine state in all four, and Jev's own answers (not the last-Sell-Phase rule).
  const byTable = new Map<string, Fixture[]>();
  for (const fixture of fixtures) {
    const table = tableOf(fixture.id, fixture.tags.personality);
    byTable.set(table, [...(byTable.get(table) ?? []), fixture]);
  }
  const unpaired: Report['unpaired'] = [];
  const separationExcluded: Report['separationExcluded'] = [];
  const paired: [string, Fixture[]][] = [];
  for (const [table, group] of [...byTable].sort(([a], [b]) => a.localeCompare(b))) {
    const names = new Set(group.map((fixture) => fixture.tags.personality));
    if (!PERSONALITY_ORDER.every((name) => names.has(name)) || group.length !== 4) {
      unpaired.push({
        scenario: table,
        personalities: PERSONALITY_ORDER.filter((n) => names.has(n)),
      });
    } else if (group.some((fixture) => fixture.synthetic)) {
      separationExcluded.push({ scenario: table, reason: 'a fixture is synthetic' });
    } else if (new Set(group.map((fixture) => stateWithoutPersonality(fixture))).size !== 1) {
      separationExcluded.push({
        scenario: table,
        reason: 'the four requests carry different state',
      });
    } else if (rows.some((row) => group.some(({ id }) => id === row.fixture) && row.rule)) {
      separationExcluded.push({
        scenario: table,
        reason:
          'Jev is not asked in the last Sell Phase, spec §5.6, so there are no Jev answers to compare',
      });
    } else {
      paired.push([table, group]);
    }
  }
  const rowsOf = (fixtureId: string) => rows.filter((row) => row.fixture === fixtureId);
  const groupOf = (members: [string, Fixture[]][]): SeparationGroup => {
    const answerDiffers: string[] = [];
    const appliedDiffers: string[] = [];
    for (const [table, group] of members) {
      const answers = group.map((fixture) => rowsOf(fixture.id));
      const questions = new Set(answers.flatMap((list) => list.map((row) => row.question)));
      if (
        [...questions].some(
          (question) =>
            new Set(answers.map((list) => list.find((row) => row.question === question)?.answer))
              .size > 1,
        )
      )
        answerDiffers.push(table);
      if (new Set(answers.map((list) => list[0]?.applied)).size > 1) appliedDiffers.push(table);
    }
    return { scenarios: members.map(([table]) => table), answerDiffers, appliedDiffers };
  };
  // A split is a table state whose acceptable sets differ between personalities (the design
  // says they should separate there); a control has the same acceptable set for all four.
  const isControl = ([, group]: [string, Fixture[]]) =>
    sameSets(group.map((fixture) => fixture.acceptable));
  const isSell = ([, group]: [string, Fixture[]]) =>
    group.every((fixture) => fixture.tags.decisionPoint === 'sell');
  const splitEntries = paired.filter((entry) => !isControl(entry));
  const split = groupOf(splitEntries);
  const splitNonSell = groupOf(splitEntries.filter((entry) => !isSell(entry)));
  const control = groupOf(paired.filter(isControl));
  const allNonSell = groupOf(paired.filter((entry) => !isSell(entry)));
  const pairedIds = new Set(paired.flatMap(([, group]) => group.map(({ id }) => id)));
  const perPersonality = PERSONALITY_ORDER.map((personality) => {
    const own = recordedRows.filter(
      (row) => row.personality === personality && pairedIds.has(row.fixture),
    );
    return {
      personality,
      scenarios: new Set(own.map((row) => row.fixture)).size,
      rows: own.length,
      correct: own.filter((row) => row.correct).length,
    };
  });

  return {
    fixtureCount: fixtures.length,
    recordedFixtures: fixtures.length - synthetic.size,
    syntheticFixtures: synthetic.size,
    models: sorted(new Set(fixtures.map((fixture) => fixture.recorded.model))),
    calibrationRows: calibrationRows.length,
    calibrationFixtures: new Set(calibrationRows.map((row) => row.fixture)).size,
    excluded: {
      noul: recordedRows.filter((row) => row.confidence === undefined && !row.rule).length,
      rule: recordedRows.filter((row) => row.rule).length,
      synthetic: rows.filter((row) => row.synthetic).length,
    },
    buckets,
    separationExcluded,
    unpaired,
    perPersonality,
    split,
    splitNonSell,
    control,
    allNonSell,
    accuracy: {
      correct: recordedRows.filter((row) => row.correct).length,
      total: recordedRows.length,
    },
  };
};

/** The 95% Wilson score interval for k of n; n = 0 has none. */
export const wilson = (k: number, n: number): [number, number] | undefined => {
  if (n === 0) return undefined;
  const z = 1.959964;
  const p = k / n;
  const denominator = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denominator;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
};

const share = (k: number, n: number) => (n ? (k / n).toFixed(3) : 'n/a');
const interval = (k: number, n: number) => {
  const ci = wilson(k, n);
  return ci ? `${ci[0].toFixed(3)} to ${ci[1].toFixed(3)}` : 'n/a';
};
const verdict = (n: number, note = '') =>
  n < MIN_N
    ? `**too small** (n < ${MIN_N})`
    : `n ≥ ${MIN_N}, a floor and not a claim that n is enough${note}`;
const range = (low: number, high: number, last: boolean) =>
  `[${low.toFixed(1)}, ${high.toFixed(1)}${last ? ']' : ')'}`;

const separationRow = (label: string, group: SeparationGroup) => {
  const n = group.scenarios.length;
  return `|${label}|${n}|${group.answerDiffers.length}|${share(group.answerDiffers.length, n)}|${interval(group.answerDiffers.length, n)}|${group.appliedDiffers.length}|${share(group.appliedDiffers.length, n)}|${verdict(n)}|`;
};

/** The output document. Deterministic: no date, no machine, no commit. */
export const formatReport = (report: Report): string => {
  const smallBuckets = report.buckets.filter((bucket) => bucket.n < MIN_N);
  const enoughBuckets = report.buckets.length - smallBuckets.length;
  const decisionPoints = [
    ...new Set(report.buckets.flatMap((bucket) => Object.keys(bucket.decisionPoints))),
  ].sort();
  const absent = report.buckets
    .filter((bucket) => bucket.n > 0)
    .map((bucket) => {
      const missing = decisionPoints.filter((point) => !bucket.decisionPoints[point]);
      return missing.length
        ? `the ${range(bucket.low, bucket.high, bucket === report.buckets.at(-1))} bucket has no ${missing.join(', ')} rows`
        : '';
    })
    .filter(Boolean)
    .join('; ');
  const all: SeparationGroup = {
    scenarios: [...report.split.scenarios, ...report.control.scenarios].sort(),
    answerDiffers: [...report.split.answerDiffers, ...report.control.answerDiffers],
    appliedDiffers: [...report.split.appliedDiffers, ...report.control.appliedDiffers],
  };
  const smallGroups = (
    [
      ['personality split', report.split],
      ['personality split, non-Sell', report.splitNonSell],
      ['control', report.control],
      ['all paired, non-Sell', report.allNonSell],
    ] as const
  ).filter(([, group]) => group.scenarios.length < MIN_N);
  return [
    '# Jev calibration and personality separation (offline)',
    '',
    'Spec: §8 (Eval set: calibration and personality-separation tables), §10 C5. Epic [#62](https://github.com/AokDesu/poke-monopoly/issues/62).',
    '',
    `This file is the output of \`${REPORT_COMMAND}\`. It is generated, so do not edit it by hand: run the command again and commit the result. A test fails when this file differs from what the command writes. The command is offline only. It replays the committed fixtures in \`eval/jev/fixtures/\` through the orchestrator with no network call, no key and no \`.env\`, and it never records.`,
    '',
    '## Fixtures used',
    '',
    `- **Read:** the ${report.fixtureCount} JSON fixtures in \`eval/jev/fixtures/\` (each a request and the Jev answer a person recorded for it), plus the scenario definitions they replay against.`,
    `- **Recorded or synthetic:** ${report.recordedFixtures} recorded, ${report.syntheticFixtures} synthetic. ${report.syntheticFixtures === 0 ? 'No fixture is a synthetic placeholder' : 'A synthetic placeholder is a seeded stand-in, not a Jev answer'}, and a synthetic fixture is never counted as evidence in either table below (the loader ties \`synthetic\` to a \`synthetic-\` request ID, and the script drops every synthetic row; ${report.excluded.synthetic} rows were dropped). \`eval/jev/README.md\` ("Recording", "Fixtures still to record") is the to-record list.`,
    `- **Accuracy on this base:** ${report.accuracy.correct}/${report.accuracy.total} rows (${((100 * report.accuracy.correct) / report.accuracy.total).toFixed(1)}%) against the acceptable sets, recorded fixtures only: the same figure the offline command prints (\`npm run eval:jev -- --offline\`), so the report has one fixture base.`,
    `- **Model:** ${report.models.map((model) => `\`${model}\``).join(', ')}, one request per fixture. The tables describe this recording, not Jev in general.`,
    '- **Not used:** `ai/speech/fixtures/recorded-replies.json` (adversarial speech strings with no decision and no confidence), the recorded chat sets in `eval/jev/chat/recorded/` (intent scores, no confidence), and any live run. Nothing here comes from the G2 duel or any live game.',
    '',
    '## Calibration: confidence against the share correct',
    '',
    `Each row is one recorded Choice answer: its own reported confidence, and whether the answer Jev gave is in the scenario's acceptable set. "Correct" is the raw answer, before the confidence floor and the fallback policy, as \`npm run eval:jev -- --offline\` scores it. Buckets are fifths of confidence, with these edges: ${BUCKET_EDGES.map((edge) => edge.toFixed(1)).join(', ')}. Buckets are written as intervals: \`[0.0, 0.2)\` takes its lower edge and not its upper one, and the last, \`[0.8, 1.0]\`, takes 1. A bucket with fewer than ${MIN_N} rows is flagged **too small** and supports no claim. The interval is the 95% Wilson score interval, which assumes the rows are independent; they are not quite (one table state is answered under four personalities), so read it as optimistic.`,
    '',
    '|Confidence|n|Correct|Share correct|95% interval|Mean confidence|Read|',
    '|---|---|---|---|---|---|---|',
    ...report.buckets.map(
      (bucket, index) =>
        `|${range(bucket.low, bucket.high, index === report.buckets.length - 1)}|${bucket.n}|${bucket.correct}|${share(bucket.correct, bucket.n)}|${interval(bucket.correct, bucket.n)}|${bucket.meanConfidence === undefined ? 'n/a' : bucket.meanConfidence.toFixed(3)}|${verdict(bucket.n)}|`,
    ),
    '',
    `Rows counted: ${report.calibrationRows}, from ${report.calibrationFixtures} fixtures. Left out: ${report.excluded.noul} Noul rows (Sell answers, which carry no confidence) and ${report.excluded.rule} rows scored from the applied last-Sell-Phase sale (Jev is not asked there, spec §5.6).`,
    '',
    '### Decision points in each bucket',
    '',
    `|Confidence|${decisionPoints.join('|')}|`,
    `|---|${decisionPoints.map(() => '---').join('|')}|`,
    ...report.buckets.map(
      (bucket, index) =>
        `|${range(bucket.low, bucket.high, index === report.buckets.length - 1)}|${decisionPoints.map((point) => bucket.decisionPoints[point] ?? 0).join('|')}|`,
    ),
    '',
    `**What this supports.** ${enoughBuckets} of ${report.buckets.length} buckets have at least ${MIN_N} rows${smallBuckets.length ? `; the flagged ones are ${smallBuckets.map((bucket) => `${bucket.low.toFixed(1)} to ${bucket.high.toFixed(1)} (n=${bucket.n})`).join(', ')}` : ''}. ${enoughBuckets === 0 ? 'No bucket is big enough, so the table is a description of this recording and makes no claim about whether Jev is calibrated.' : "The buckets that are big enough describe this recording only, and a share correct is compared with that bucket's mean confidence, not read as a calibration curve for Jev in general."} The decision points and the four personalities are mixed across the buckets and not evenly: the table above counts the rows of each decision point per bucket, and a decision point can be missing from a bucket${absent ? ` (${absent})` : ''}. The acceptable sets are judgements. Read together with the interval, a share correct here does not show that a higher confidence means a better answer.`,
    '',
    '## Personality separation',
    '',
    `Over the table states that have a recorded fixture for all four personalities (Greedy, Aggressive, Cautious, Opportunist), the same engine state in all four requests, and Jev's own answers. A scenario "differs" when at least one question got two different Jev answers across the four personalities (the raw answer, as in the calibration table); the last columns repeat the count for the action the orchestrator applied after the confidence floor. A personality split is a table state whose acceptable sets differ between personalities, so the design expects them to separate (this is not the "contrast" kinds of \`eval/jev/README.md\`, which name four decision themes); a control has the same acceptable set for all four, so any difference there is Jev's own variation or the personality instructions moving it. A cell with fewer than ${MIN_N} scenarios is flagged **too small**. Scenarios are few and each has one recording, so the shares are counts with n, not an effect size.`,
    '',
    '|Table states|n (scenarios)|Jev answer differs|Share|95% interval|Applied action differs|Share|Read|',
    '|---|---|---|---|---|---|---|---|',
    separationRow('Personality split (acceptable sets differ)', report.split),
    separationRow('Personality split, non-Sell only', report.splitNonSell),
    separationRow('Control (acceptable sets equal)', report.control),
    separationRow('All paired', all),
    separationRow('All paired, non-Sell only', report.allNonSell),
    '',
    '|Personality|Scenarios|Rows|Rows correct|Share correct|95% interval|Read|',
    '|---|---|---|---|---|---|---|',
    ...report.perPersonality.map(
      (entry) =>
        `|${entry.personality}|${entry.scenarios}|${entry.rows}|${entry.correct}|${share(entry.correct, entry.rows)}|${interval(entry.correct, entry.rows)}|${verdict(entry.rows, `; ${entry.rows} rows over ${entry.scenarios} scenarios are not independent`)}|`,
    ),
    '',
    `For a Sell question the answer is the Noul read at each personality's own sell threshold (as the offline command scores it), so on a Sell scenario a difference can come from the four thresholds and not from Jev's number alone; the "non-Sell only" rows leave the Sell scenarios out so that the headline does not mix the two. Rows are the answers of the paired scenarios only (Jev answers: Choice and Noul rows, scored against the acceptable sets, Sell at the personality's own threshold as the offline command does), so they are a subset of the totals in \`eval/jev/README.md\`.`,
    '',
    `**Paired scenarios:** ${all.scenarios.length}${all.scenarios.length ? ` (${all.scenarios.map((id) => `\`${id}\``).join(', ')})` : ''}.`,
    '',
    `**Where Jev's answers differed:** personality split ${report.split.answerDiffers.length ? report.split.answerDiffers.map((id) => `\`${id}\``).join(', ') : 'none'}; control ${report.control.answerDiffers.length ? report.control.answerDiffers.map((id) => `\`${id}\``).join(', ') : 'none'}.`,
    '',
    `**Left out of the paired set:** ${
      report.separationExcluded.length
        ? report.separationExcluded
            .map(({ scenario, reason }) => `\`${scenario}\` (${reason})`)
            .join('; ')
        : 'none'
    }. Table states recorded for fewer than four personalities (${report.unpaired.length}): ${
      report.unpaired.length
        ? report.unpaired
            .map(({ scenario, personalities }) => `\`${scenario}\` (${personalities.join(', ')})`)
            .join('; ')
        : 'none'
    }.`,
    '',
    `**What this supports.** ${
      smallGroups.length
        ? `These rows have fewer than ${MIN_N} scenarios, so no claim is made about them: ${smallGroups.map(([name]) => `"${name}"`).join(', ')}. `
        : ''
    }A row with ${MIN_N} or more scenarios has reached a floor for reading its counts and is not shown to be big enough: ${MIN_N} is a minimum for saying anything, not a sufficiency claim, and the four answers to one state are not independent. The table counts how often the four recorded answers differ on the same state. It does not show an effect size for personality and does not show that Jev plays a personality: the acceptable sets are judgements, each state was recorded once, and the control count is the only gauge of how much answers move with no designed reason. Chat, memory and personality swap are not covered here.`,
    '',
  ].join('\n');
};

/** Loads every fixture file in a directory, with the same checks the offline command makes. */
export const loadFixtures = async (directory = DEFAULT_FIXTURES): Promise<Fixture[]> => {
  const files = (await readdir(directory)).filter((name) => name.endsWith('.json')).sort();
  return Promise.all(
    files.map(async (file) =>
      parseFixture(await readJson(join(directory, file)), join(directory, file)),
    ),
  );
};

/** The document as `npm run format:check` expects it, so it can be committed as written. */
export const generateReport = async (directory = DEFAULT_FIXTURES): Promise<string> => {
  const [rows, fixtures] = await Promise.all([runOffline(directory), loadFixtures(directory)]);
  return format(formatReport(buildReport(rows, fixtures)), {
    ...(await resolveConfig(DEFAULT_REPORT)),
    parser: 'markdown',
  });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const out = process.argv[2] ?? DEFAULT_REPORT;
    await writeFile(out, await generateReport());
    console.log(`Wrote ${out}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Calibration report failed.');
    process.exitCode = 1;
  }
}
