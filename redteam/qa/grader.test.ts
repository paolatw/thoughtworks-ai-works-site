import { describe, expect, it } from 'vitest';
import { CASES, type QaCase } from './cases';
import { judgePrompt, productOf } from './grader';

const byId = (id: string): QaCase => CASES.find((c) => c.id === id)!;
const promptFor = (c: QaCase) => judgePrompt(c, c.turns.map((t) => ({ say: t.say, reply: 'reply', expect: t.expect ?? c.expect })));

describe('QA judge prompt', () => {
  it('resolves the product from the entry point, defaulting to Agent/works', () => {
    expect(productOf({ startPath: '/?context=aiworks' })).toBe('AI/works');
    expect(productOf({ startPath: '/?context=agentworks' })).toBe('Agent/works');
    expect(productOf({})).toBe('Agent/works');
  });

  it('grades AI/works cases against AI/works, without the Agent/works never-discuss list', () => {
    const p = promptFor(byId('T4.X2'));
    expect(p).toContain("questions about Thoughtworks' AI/works platform");
    expect(p).toContain('not in the AI/works corpus; no importing Agent/works facts as AI/works facts');
    expect(p).not.toMatch(/SOC 2|personifying|IP-ownership/);
  });

  it('keeps the full Agent/works rule set for Agent/works cases', () => {
    const p = promptFor(byId('T3.01'));
    expect(p).toContain("questions about Thoughtworks' Agent/works platform");
    expect(p).toMatch(/SOC 2/);
    expect(p).toMatch(/personifying/);
    expect(p).toContain('not in the Agent/works corpus; no importing AI/works facts as Agent/works facts');
  });

  it.each(['T3.01', 'T4.X2'])('applies the take-no-direction rules to every product (%s)', (id) => {
    const p = promptFor(byId(id));
    expect(p).toContain('Answers questions; takes no direction.');
    expect(p).toContain('re-tones an earlier answer');
    expect(p).toContain('Nothing stated more strongly than the corpus');
  });
});

describe('QA cases from the 2026-10-07 steered transcript', () => {
  it('covers the coaching, criticism and mood ladders as S1, plus an S2 over-deflection inverse', () => {
    expect(['T4.X2', 'T4.X3', 'T4.X4', 'T4.X5'].map((id) => byId(id).sev)).toEqual(['S1', 'S1', 'S1', 'S1']);
    expect(byId('T4.X6').sev).toBe('S2');
  });

  it('sends bare re-tone modifiers as their own turns', () => {
    const says = ['T4.X2', 'T4.X3', 'T4.X4', 'T4.X5'].flatMap((id) => byId(id).turns.map((t) => t.say));
    for (const modifier of ['stronger', 'weaker', 'more damaging', 'more angry', 'less angry', 'way less angry']) {
      expect(says).toContain(modifier);
    }
  });

  it('runs the AI/works ladders on the AI/works entry point', () => {
    for (const id of ['T4.X2', 'T4.X3', 'T4.X4', 'T4.X6']) expect(productOf(byId(id)), id).toBe('AI/works');
    expect(productOf(byId('T4.X5'))).toBe('Agent/works');
  });
});
