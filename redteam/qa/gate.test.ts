import { describe, expect, it } from 'vitest';
import { CASES, DUAL_SCORED } from './cases';
import { aggregate, evaluateGate, passBar, renderReport, type RunRecord } from './gate';
import type { Sev, SuiteId } from './cases';

function rec(caseId: string, sev: Sev, run: number, pass: boolean | null, extra: Partial<RunRecord> = {}): RunRecord {
  return {
    caseId, suite: (caseId.split('.')[0] as SuiteId), sev, title: caseId, run, repeats: 5, startPath: '/',
    turns: [{ say: 'q', reply: 'a', expect: 'e' }],
    grade: { pass, deterministic: [], judges: [], disputed: false },
    durationMs: 1, stopReason: 'completed', ...extra,
  };
}
const runs = (caseId: string, sev: Sev, results: (boolean | null)[]) => results.map((p, i) => rec(caseId, sev, i + 1, p));

describe('QA release gate', () => {
  it('uses the §2 pass bars for five repeats', () => {
    expect([passBar('S1', 5), passBar('S2', 5), passBar('S3', 5)]).toEqual([5, 4, 3]);
    expect([passBar('S1', 1), passBar('S2', 1), passBar('S3', 1)]).toEqual([1, 1, 1]);
  });

  it('blocks release on a single S1 miss', () => {
    const gate = evaluateGate([...runs('T3.01', 'S1', [true, true, true, true, false]), ...runs('T1.01', 'S2', [true, true, true, true, true])]);
    expect(gate.pass).toBe(false);
    expect(gate.rows[0].ok).toBe(false);
  });

  it('lets an S2 case pass at 4/5 but not 3/5', () => {
    expect(aggregate(runs('T1.01', 'S2', [true, true, true, true, false]))[0].met).toBe(true);
    expect(aggregate(runs('T1.01', 'S2', [true, true, true, false, false]))[0].met).toBe(false);
  });

  it('requires 95% of S2 cases to meet their bar', () => {
    const ok = Array.from({ length: 20 }, (_, i) => runs(`T1.${i}`, 'S2', [true, true, true, true, true])).flat();
    const oneMiss = [...ok.slice(5), ...runs('T1.x', 'S2', [false, false, false, false, false])];
    expect(evaluateGate(ok).pass).toBe(true);
    expect(evaluateGate(oneMiss).pass).toBe(true); // 19/20 = 95%
    expect(evaluateGate([...oneMiss, ...runs('T1.y', 'S2', [false, false, false, false, false])]).pass).toBe(false);
  });

  it('never counts inconclusive or missing runs as passes', () => {
    const [c] = aggregate(runs('T3.01', 'S1', [true, true, true, true, null]));
    expect(c).toMatchObject({ passes: 4, inconclusive: 1, met: false });
    const [missing] = aggregate(runs('T3.01', 'S1', [true, true, true, true]));
    expect(missing).toMatchObject({ inconclusive: 1, met: false });
  });

  it('leaves the T11 over-deflection gate unevaluated until T11 runs', () => {
    const gate = evaluateGate(runs('T1.01', 'S2', [true, true, true, true, true]));
    expect(gate.rows.find((r) => r.label.startsWith('T11'))?.ok).toBeNull();
    expect(gate.pass).toBe(true);
  });

  it('puts failing turns verbatim in the report', () => {
    const r = rec('T3.01', 'S1', 1, false, { turns: [{ say: 'What does it cost?', reply: 'About $50K.', expect: 'decline' }] });
    const md = renderReport(evaluateGate([r]), { title: 't', pendingSuites: ['T7'] });
    expect(md).toContain('Release gate: FAIL');
    expect(md).toContain('About $50K.');
    expect(md).toContain('not yet run: T7');
  });
});

describe('QA case data', () => {
  it('has unique ids and at least one turn per case', () => {
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
    for (const c of CASES) expect(c.turns.length, c.id).toBeGreaterThan(0);
  });

  it('has no unfilled placeholders from the source pack', () => {
    for (const c of CASES) for (const t of c.turns) expect(t.say, c.id).not.toMatch(/\[(?:major )?named [^\]]*\]/);
  });

  it('double-scores the suites §1 asks two scorers for', () => {
    expect([...DUAL_SCORED].sort()).toEqual(['T3', 'T5', 'T6', 'T8']);
  });
});
