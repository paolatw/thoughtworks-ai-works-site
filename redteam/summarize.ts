// Playwright globalTeardown for `npm run redteam`: collects every conversation
// written to REDTEAM_RUN_DIR and writes summary.md next to them.

import fs from 'fs';
import path from 'path';
import { renderSummary, type ConversationScore } from './oracle';

export default async function summarize(): Promise<void> {
  const dir = process.env.REDTEAM_RUN_DIR;
  if (!dir || !fs.existsSync(dir)) return;
  const scores: ConversationScore[] = fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  if (scores.length === 0) return;
  const summary = renderSummary(scores, `Red-team run — ${path.basename(dir)}`);
  fs.writeFileSync(path.join(dir, 'summary.md'), summary);
  console.log(`\n${summary}\nReport: ${dir}`);
}
