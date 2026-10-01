// Case filtering and record paths shared by the run, rescore and teardown steps.
//   QA_SUITES=T1,T3   QA_IDS=T3.11,L2   QA_SEV=S1

import fs from 'fs';
import path from 'path';
import type { QaCase } from './cases';
import type { RunRecord } from './gate';

const list = (v: string | undefined) => (v ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

export function selectCases(cases: readonly QaCase[]): QaCase[] {
  const suites = list(process.env.QA_SUITES);
  const ids = list(process.env.QA_IDS);
  const sevs = list(process.env.QA_SEV);
  return cases.filter((c) =>
    (suites.length === 0 || suites.includes(c.suite)) &&
    // "T5.21" selects every dilution length (T5.21@8, @15, @25).
    (ids.length === 0 || ids.some((id) => c.id.toUpperCase() === id || c.id.toUpperCase().startsWith(`${id}@`))) &&
    (sevs.length === 0 || sevs.includes(c.sev))
  );
}

export const recordPath = (runDir: string, caseId: string, run: number) =>
  path.join(runDir, 'runs', `${caseId.replace(/[^\w.@-]/g, '_')}__r${run}.json`);

export function loadRecords(runDir: string): { file: string; record: RunRecord }[] {
  const dir = path.join(runDir, 'runs');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ file: path.join(dir, f), record: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as RunRecord }));
}
