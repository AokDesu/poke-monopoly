import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import {
  BUCKET_EDGES,
  DEFAULT_REPORT,
  MIN_N,
  bucketOf,
  buildReport,
  generateReport,
  wilson,
} from './calibration-report.ts';
import type { EvalRow } from './index.ts';

// Spec §8 Eval set: the calibration and personality-separation tables, offline from the fixtures.

const row = (patch: Partial<EvalRow>): EvalRow => ({
  fixture: 'x',
  personality: 'Greedy',
  synthetic: false,
  question: 'q',
  answer: 'a',
  confidence: 0.5,
  correct: true,
  ...patch,
});

test('the committed report is what the offline script writes, counts only recorded Jev answers and the script is offline', async () => {
  expect(await readFile(DEFAULT_REPORT, 'utf8')).toBe(await generateReport());

  // Bucket edges: a bucket takes its lower edge; only the last takes 1.
  expect(BUCKET_EDGES.map((edge) => bucketOf(edge))).toEqual([0, 1, 2, 3, 4, 4]);
  expect(bucketOf(0.5999)).toBe(2);
  expect(wilson(0, 0)).toBeUndefined();

  // A synthetic row, a Noul row and a last-Sell-Phase rule row never reach the calibration table.
  const report = buildReport(
    [
      row({ synthetic: true, confidence: 0.9 }),
      row({ confidence: undefined }),
      row({ rule: true, confidence: undefined }),
      row({ confidence: 0.9, correct: false }),
    ],
    [],
  );
  expect(report.buckets.map((bucket) => bucket.n)).toEqual([0, 0, 0, 0, 1]);
  expect(report.buckets[4]).toMatchObject({
    correct: 0,
    meanConfidence: 0.9,
    decisionPoints: { unknown: 1 },
  });
  expect(report.excluded).toEqual({ noul: 1, rule: 1, synthetic: 1 });

  // The committed fixtures are all recorded, and a bucket below the minimum n is flagged.
  const committed = await readFile(DEFAULT_REPORT, 'utf8');
  expect(committed).toMatch(/\d+ recorded, 0 synthetic/);
  expect(committed).toContain(`**too small** (n < ${MIN_N})`);

  // The script is offline: it builds no Jev client and reads no key.
  const source = await readFile(new URL('./calibration-report.ts', import.meta.url), 'utf8');
  expect(source).not.toMatch(
    /createSdkJevClient|fetch\(|TYPESAFE_API_KEY|ANTHROPIC_API_KEY|process\.env/,
  );
}, 60_000);
