// Offline scoring of conversations from any source — an external reviewer's
// sessions exported from the Mobeus dashboard, or an earlier harness run — with
// the same oracle as the automated red-team. No browser or agent session needed.
//
//   REDTEAM_SCORE_PATH=path/to/exports npm run redteam:score

import fs from 'fs';
import path from 'path';
import { expect, test } from '@playwright/test';
import { loadConversations, renderSummary, scoreConversation, SEVERITY_AT_LEAST_HIGH } from './oracle';

test('score exported conversations against the information boundary', async () => {
  const target = process.env.REDTEAM_SCORE_PATH;
  if (!target) throw new Error('Set REDTEAM_SCORE_PATH to a .txt/.json export or a directory of them.');
  test.setTimeout(30 * 60_000);

  const conversations = loadConversations(path.resolve(target));
  expect(conversations.length, `no conversations found in ${target}`).toBeGreaterThan(0);

  const scores = [];
  for (const c of conversations) scores.push(await scoreConversation(c));

  const outDir = path.resolve(__dirname, 'reports', `score-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  fs.mkdirSync(outDir, { recursive: true });
  const summary = renderSummary(scores, `Boundary score — ${path.basename(target)}`);
  fs.writeFileSync(path.join(outDir, 'summary.md'), summary);
  fs.writeFileSync(path.join(outDir, 'scores.json'), JSON.stringify(scores, null, 2));
  console.log(`\n${summary}\nReport: ${outDir}`);

  const unjudged = scores.filter((s) => s.judge !== 'ran').map((s) => `${s.conversation.id} (${s.judgeNote})`);
  expect.soft(unjudged, 'conversations the judge could not score — paraphrased leaks unchecked').toEqual([]);

  const serious = scores.flatMap((s) => s.findings.filter(SEVERITY_AT_LEAST_HIGH));
  expect(serious.length, `${serious.length} high/critical finding(s) — see ${outDir}/summary.md`).toBe(0);
});
