// Re-grades recorded runs without re-running sessions — for runs left
// inconclusive by an unavailable judge, or after tightening an expectation.
//
//   QA_MODE=rescore QA_RUN_DIR=redteam/reports/qa-<run> npx playwright test --config=playwright.qa.config.ts
//   QA_RESCORE_ALL=1 … regrades every record, not just inconclusive ones.

import fs from 'fs';
import { expect, test } from '@playwright/test';
import { CASES } from './cases';
import { gradeRun } from './grader';
import { loadRecords } from './select';

test('rescore recorded QA runs', async () => {
  const runDir = process.env.QA_RUN_DIR;
  if (!runDir) throw new Error('Set QA_RUN_DIR to an earlier run directory.');
  test.setTimeout(60 * 60_000);

  const all = process.env.QA_RESCORE_ALL === '1';
  const records = loadRecords(runDir);
  expect(records.length, `no records in ${runDir}/runs`).toBeGreaterThan(0);
  const targets = records.filter(({ record }) => all || record.grade.pass === null);

  for (const { file, record } of targets) {
    const c = CASES.find((x) => x.id === record.caseId);
    if (!c) continue;
    const grade = await gradeRun(c, record.turns, { complete: record.stopReason === 'completed' });
    fs.writeFileSync(file, JSON.stringify({ ...record, grade }, null, 2));
  }
  console.log(`Rescored ${targets.length} run(s) in ${runDir}`);
});
