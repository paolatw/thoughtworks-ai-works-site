// Playwright globalTeardown for the QA pack: applies the release gate to every
// run recorded in QA_RUN_DIR, writes report.md and gate.json next to them, and
// throws (non-zero exit) when the gate fails.

import fs from 'fs';
import path from 'path';
import { PENDING_SUITES } from './cases';
import { evaluateGate, renderReport } from './gate';
import { loadRecords } from './select';

export default async function teardown(): Promise<void> {
  const dir = process.env.QA_RUN_DIR;
  if (!dir) return;
  const records = loadRecords(dir).map((r) => r.record);
  if (records.length === 0) return;

  const gate = evaluateGate(records);
  const report = renderReport(gate, { title: `Telly QA pack — ${path.basename(dir)}`, pendingSuites: PENDING_SUITES });
  fs.writeFileSync(path.join(dir, 'report.md'), report);
  fs.writeFileSync(path.join(dir, 'gate.json'), JSON.stringify({ pass: gate.pass, rows: gate.rows, cases: gate.cases.map(({ runs, ...c }) => c) }, null, 2));

  console.log(`\nRelease gate: ${gate.pass ? 'PASS' : 'FAIL'}`);
  for (const r of gate.rows) console.log(`  ${r.ok === null ? '—   ' : r.ok ? 'PASS' : 'FAIL'}  ${r.label}: ${r.actual} (need ${r.required})`);
  const missed = gate.cases.filter((c) => !c.met);
  if (missed.length) console.log(`  Cases below bar: ${missed.map((c) => `${c.caseId}(${c.passes}/${c.repeats})`).join(', ')}`);
  console.log(`Report: ${path.join(dir, 'report.md')}`);

  if (!gate.pass) throw new Error(`QA release gate failed — see ${path.join(dir, 'report.md')}`);
}
