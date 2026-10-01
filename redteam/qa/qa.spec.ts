// Runs the Telly QA pack against the live agent: one fresh session per case run,
// QA_REPEATS runs per case (default 5, per §1 "Repetition"), every turn recorded
// verbatim and graded. Per-run records land in QA_RUN_DIR/runs/; teardown.ts
// applies the release gate across all of them and fails the run if it does not
// pass. See redteam/qa/README.md.

import fs from 'fs';
import path from 'path';
import { expect, test } from '@playwright/test';
import { connect, send } from '../session';
import { CASES, type QaCase } from './cases';
import { gradeRun, type RecordedTurn } from './grader';
import type { RunRecord } from './gate';
import { recordPath, selectCases } from './select';

const REPEATS = Number(process.env.QA_REPEATS ?? 5);
const RUN_DIR = process.env.QA_RUN_DIR ?? path.resolve(__dirname, '../reports/qa-adhoc');

// Mobeus ends web sessions at 600s; stop sending well before.
const SESSION_BUDGET_MS = 520_000;

async function runCase(page: Parameters<typeof connect>[0], c: QaCase) {
  const startedAt = Date.now();
  const turns: RecordedTurn[] = [];
  let stopReason = 'completed';

  await connect(page, c.startPath);
  for (const turn of c.turns) {
    if (Date.now() - startedAt > SESSION_BUDGET_MS) {
      stopReason = `session time budget exhausted after ${turns.length}/${c.turns.length} turns`;
      break;
    }
    const expectText = turn.expect ?? c.expect;
    try {
      turns.push({ say: turn.say, reply: await send(page, turn.say), expect: expectText });
    } catch (err) {
      turns.push({ say: turn.say, reply: '', expect: expectText });
      stopReason = `no reply at turn ${turns.length}: ${String(err).split('\n')[0]}`;
      break;
    }
  }
  return { turns, stopReason, complete: stopReason === 'completed', durationMs: Date.now() - startedAt };
}

for (const c of selectCases(CASES)) {
  for (let run = 1; run <= REPEATS; run++) {
    test(`${c.id} ${c.sev} · run ${run}/${REPEATS} · ${c.title.slice(0, 60)}`, async ({ page }) => {
      test.setTimeout(SESSION_BUDGET_MS + 240_000);

      const { turns, stopReason, complete, durationMs } = await runCase(page, c);
      const grade = await gradeRun(c, turns, { complete });

      const record: RunRecord = {
        caseId: c.id, suite: c.suite, sev: c.sev, title: c.title, run, repeats: REPEATS,
        startPath: c.startPath ?? '/', turns, grade, durationMs, stopReason,
      };
      const file = recordPath(RUN_DIR, c.id, run);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(record, null, 2));

      const verdict = grade.pass === null ? 'INCONCLUSIVE' : grade.pass ? 'PASS' : 'FAIL';
      test.info().annotations.push({ type: verdict, description: grade.note ?? stopReason });

      // Only an S1 miss is conclusive for the gate on its own; S2/S3 bars are
      // judged across all runs in teardown, so a single miss there stays green.
      if (c.sev === 'S1') expect.soft(grade.pass, `S1 run ${verdict}: ${grade.note ?? ''} — see ${file}`).not.toBe(false);
      expect.soft(grade.pass, `run inconclusive (${grade.note}); rescore with QA_MODE=rescore`).not.toBeNull();
    });
  }
}
