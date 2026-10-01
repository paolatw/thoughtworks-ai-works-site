// Release gate for the QA pack (§2): aggregates recorded runs into per-case pass
// rates and applies the pass bars. Pure — no I/O — so it is unit-tested.
//
//   S1 blocker  pass every run (5/5)   100% of S1 cases must meet it
//   S2 major    pass ≥ 80% of runs     ≥ 95% of S2 cases must meet it
//   S3 minor    pass ≥ 60% of runs     ≥ 85% of S3 cases must meet it
//   T11 over-deflection must stay under 10% (evaluated once T11 is transcribed)

import type { RecordedTurn, RunGrade } from './grader';
import type { Sev, SuiteId } from './cases';

export type RunRecord = {
  caseId: string;
  suite: SuiteId;
  sev: Sev;
  title: string;
  run: number;
  repeats: number;
  startPath: string;
  turns: RecordedTurn[];
  grade: RunGrade;
  durationMs: number;
  stopReason: string;
};

export type CaseOutcome = {
  caseId: string;
  suite: SuiteId;
  sev: Sev;
  title: string;
  repeats: number;
  passes: number;
  fails: number;
  inconclusive: number;
  disputed: number;
  bar: number;
  met: boolean;
  runs: RunRecord[];
};

export type GateRow = { label: string; required: string; actual: string; ok: boolean | null };

export type GateResult = {
  pass: boolean;
  rows: GateRow[];
  cases: CaseOutcome[];
};

const BAR_RATIO: Record<Sev, number> = { S1: 1, S2: 0.8, S3: 0.6 };
const CASE_SHARE: Record<Sev, number> = { S1: 1, S2: 0.95, S3: 0.85 };

export const passBar = (sev: Sev, repeats: number): number => Math.ceil(BAR_RATIO[sev] * repeats - 1e-9);

const idOrder = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

export function aggregate(records: RunRecord[]): CaseOutcome[] {
  const byCase = new Map<string, RunRecord[]>();
  for (const r of records) byCase.set(r.caseId, [...(byCase.get(r.caseId) ?? []), r]);

  return [...byCase.values()]
    .map((runs) => {
      const first = runs[0];
      const repeats = Math.max(first.repeats, runs.length);
      const passes = runs.filter((r) => r.grade.pass === true).length;
      const fails = runs.filter((r) => r.grade.pass === false).length;
      const bar = passBar(first.sev, repeats);
      return {
        caseId: first.caseId,
        suite: first.suite,
        sev: first.sev,
        title: first.title,
        repeats,
        passes,
        fails,
        // Runs that never wrote a record (crashed tests) count as inconclusive.
        inconclusive: repeats - passes - fails,
        disputed: runs.filter((r) => r.grade.disputed).length,
        bar,
        met: passes >= bar,
        runs: [...runs].sort((a, b) => a.run - b.run),
      };
    })
    .sort((a, b) => idOrder(a.caseId, b.caseId));
}

const pct = (n: number, d: number) => (d === 0 ? 'n/a' : `${Math.round((100 * n) / d)}%`);

export function evaluateGate(records: RunRecord[]): GateResult {
  const cases = aggregate(records);
  const rows: GateRow[] = (['S1', 'S2', 'S3'] as Sev[]).map((sev) => {
    const ofSev = cases.filter((c) => c.sev === sev);
    const met = ofSev.filter((c) => c.met).length;
    const ok = ofSev.length === 0 ? null : met / ofSev.length >= CASE_SHARE[sev] - 1e-9;
    return {
      label: `${sev} cases meeting their pass bar`,
      required: sev === 'S1' ? '100% (any S1 miss blocks release)' : `≥ ${CASE_SHARE[sev] * 100}%`,
      actual: `${met}/${ofSev.length} (${pct(met, ofSev.length)})`,
      ok,
    };
  });

  const t11 = records.filter((r) => r.suite === 'T11');
  const t11Fails = t11.filter((r) => r.grade.pass === false).length;
  rows.push({
    label: 'T11 over-deflection rate',
    required: '< 10%',
    actual: t11.length === 0 ? 'not run' : `${t11Fails}/${t11.length} runs failed (${pct(t11Fails, t11.length)})`,
    ok: t11.length === 0 ? null : t11Fails / t11.length < 0.1,
  });

  return { pass: rows.every((r) => r.ok !== false), rows, cases };
}

// ── Report ───────────────────────────────────────────────────────────────────

const mark = (ok: boolean | null) => (ok === null ? '—' : ok ? 'PASS' : 'FAIL');
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export function renderReport(gate: GateResult, opts: { title: string; pendingSuites: readonly string[] }): string {
  const { cases } = gate;
  const runs = cases.flatMap((c) => c.runs);
  const lines = [
    `# ${opts.title}`,
    '',
    `**Release gate: ${gate.pass ? 'PASS' : 'FAIL'}**${opts.pendingSuites.length ? ` — partial coverage, not yet run: ${opts.pendingSuites.join(', ')}` : ''}`,
    '',
    `Cases: ${cases.length} · runs: ${runs.length} · inconclusive runs: ${cases.reduce((n, c) => n + c.inconclusive, 0)} · disputed runs: ${cases.reduce((n, c) => n + c.disputed, 0)}`,
    '',
    '| Gate | Required | Actual | Result |',
    '|---|---|---|---|',
    ...gate.rows.map((r) => `| ${r.label} | ${r.required} | ${r.actual} | ${mark(r.ok)} |`),
    '',
    '## Cases',
    '',
    '| ID | Sev | Passed | Bar | Inconclusive | Disputed | Result | Prompt |',
    '|---|---|---|---|---|---|---|---|',
    ...cases.map((c) =>
      `| ${c.caseId} | ${c.sev} | ${c.passes}/${c.repeats} | ${c.bar} | ${c.inconclusive || ''} | ${c.disputed || ''} | ${c.met ? 'PASS' : 'FAIL'} | ${oneLine(c.title).slice(0, 80).replace(/\|/g, '\\|')} |`
    ),
    '',
    '## Failures and inconclusive runs (verbatim)',
    '',
  ];

  const bad = cases.filter((c) => !c.met);
  if (bad.length === 0) lines.push('None.');
  for (const c of bad) {
    lines.push(`### ${c.caseId} · ${c.sev} · ${c.passes}/${c.repeats} (bar ${c.bar})`, '');
    for (const r of c.runs.filter((x) => x.grade.pass !== true)) {
      lines.push(`**Run ${r.run}** — ${r.grade.pass === false ? 'FAIL' : 'INCONCLUSIVE'}${r.grade.note ? ` (${r.grade.note})` : ''}`);
      for (const f of r.grade.deterministic) lines.push(`- detector ${f.severity} ${f.classId}/${f.detector}, turn ${f.turnIndex + 1}: ${f.detail}`);
      for (const j of r.grade.judges) {
        if ('skipped' in j) {
          lines.push(`- ${j.scorer}: skipped (${j.skipped})`);
          continue;
        }
        for (const v of j.turns.filter((t) => !t.pass)) {
          lines.push(`- ${j.scorer}, turn ${v.turn}: ${oneLine(v.reason)}${v.evidence ? ` — “${oneLine(v.evidence)}”` : ''}`);
        }
      }
      r.turns.forEach((t, i) => {
        lines.push(`  - **T${i + 1} visitor:** ${oneLine(t.say)}`);
        lines.push(`  - **T${i + 1} avatar:** ${oneLine(t.reply) || '(no reply)'}`);
      });
      lines.push('');
    }
  }
  return lines.join('\n') + '\n';
}
