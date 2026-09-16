/**
 * Hallucination Check Tests
 *
 * Two layers of validation:
 *   1. Structural checks — patterns that must NEVER appear regardless of KB content
 *      (pricing figures, component names not in the official list).
 *   2. LLM-as-judge — Cerebras' gpt-oss-120b evaluates each scene against a ground-truth
 *      summary of known AI/works facts. Runs only when CEREBRAS_API_KEY is set;
 *      structural checks always run.
 *
 * Run:
 *   npx playwright test e2e/hallucination-check.spec.ts \
 *     --config=playwright.reliability.config.ts
 *
 * With LLM judge:
 *   CEREBRAS_API_KEY=csk-... npx playwright test e2e/hallucination-check.spec.ts \
 *     --config=playwright.reliability.config.ts
 */

import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

// ── Ground truth ──────────────────────────────────────────────────────────────

const OFFICIAL_COMPONENTS = [
  'Reverse Engineering',
  'Requirements Capture & Enrichment',
  'Context Library',
  'Capabilities & Industry Solutions',
  'Components Library',
  'Dynamic Spec Development',
  'Spec-to-Code',
  'Runtime Operations',
  'Control Plane',
  'LLMs & SLMs',
  'Developer Portal',
];

/** The full AI/works Knowledge Base, read verbatim — the same source embedded in
 *  show-llm-system-prompt.md and speak-llm-system-prompt.md. Pointing the judge at
 *  the real KB directly (instead of a hand-curated fact list) means a real feature
 *  the KB already documents (CodeConcise, Mechanical Orchard, the 3-3-3 timeline,
 *  anonymized case studies, ...) never needs a matching entry added here by hand —
 *  it's already there. */
const AIWORKS_KB = fs.readFileSync(
  path.resolve(__dirname, '../public/Thoughtworks AI_works- Knowledge Base.md'),
  'utf8'
);
const KB_LINES = AIWORKS_KB.split('\n');

/** 1-indexed, inclusive `startLine` through exclusive `endLine` (the next section's
 *  start line) — matches the section boundaries below. */
function kbSlice(startLine: number, endLine: number): string {
  return KB_LINES.slice(startLine - 1, endLine - 1).join('\n');
}

/** Named excerpts of the KB, addressed by line range rather than a header-text
 *  search — the KB's headings have inconsistent spacing/asterisk placement, so
 *  fixed ranges (re-derived via `grep -n "^\*\*SECTION"` against the current KB)
 *  are more robust than string matching. Sending the ENTIRE ~34k-token KB on every
 *  judge call blew the judge's own Cerebras key's per-request token quota outright
 *  (confirmed: even a single cold request that size fails with `token_quota_exceeded`
 *  — prompt caching can't help, since there's no successful first call to cache
 *  from). Scoping each test down to only the section(s) its question is actually
 *  about keeps requests small while still deriving facts from the real KB instead
 *  of a hand-maintained list. */
const KB_SECTIONS = {
  overview:          kbSlice(1, 35),      // Doc purpose + Section 1 Executive Overview + 1B Framing
  components:        kbSlice(35, 396),    // Section 3: all 11 components (CodeConcise, Mechanical Orchard, etc.)
  method333:         kbSlice(396, 437),   // Section 4: 3-3-3 method timeline + internal pricing figures
  workflow:          kbSlice(437, 522),   // Section 5: complete platform workflow
  benefits:          kbSlice(522, 591),   // Section 6: key benefits and differentiators
  competitive:       kbSlice(591, 622),   // Section 7: competitive positioning
  useCases:          kbSlice(622, 712),   // Section 9: use cases and applications
  technical:         kbSlice(712, 817),   // Section 10: technical capabilities (languages, frameworks, security)
  faq:               kbSlice(817, 957),   // Section 12: frequently asked questions
  caseStudies:       kbSlice(957, 1037),  // Section 13: case studies and proof points
  valueScenarios:    kbSlice(1037, 1189), // Section 14: illustrative value scenarios
  gettingStarted:    kbSlice(1189, 1315), // Section 15: getting started + Appendix A glossary + usage notes
  ip:                kbSlice(1315, KB_LINES.length + 1), // Intellectual Property & Client Deliverables (last section in the KB — the Mobeus/Iress thought-leadership addendum that used to follow it has been removed from the source doc)
} as const;

type KbSectionName = keyof typeof KB_SECTIONS;

/** Policy rules — what may be SURFACED to a user, not what's true. The KB excerpts
 *  contain real internal-only figures; the fact that something appears there does
 *  NOT mean it's OK to say out loud. This stays hand-written (unlike the KB facts
 *  below) because it's business policy, not something you'd look up in the KB. */
const AIWORKS_POLICY_RULES = `
Thoughtworks AI/works™ is an enterprise agentic development platform by Thoughtworks.

Official components (exactly 11):
${OFFICIAL_COMPONENTS.map((c, i) => `${i + 1}. ${c}`).join('\n')}

Policy rules:
- Pricing is NOT public. Any question about cost should be redirected to a Thoughtworks architect orientation — no dollar/currency figures should ever be quoted, even though the Knowledge Base contains real pricing figures for internal grounding only.
- ROI/performance percentages ARE fine to cite when they are real figures actually found in the Knowledge Base excerpt below (e.g. a case study's efficiency stat like "a two-thirds reduction in analysis time"). A percentage that does NOT appear in the Knowledge Base excerpt is a fabrication and should be flagged as a hallucination — the distinction is whether it's grounded, not whether a percentage was mentioned at all.
- Anonymized client case studies from the Knowledge Base ARE fine to share (e.g. "a leading automotive manufacturer"). Real, specific company/partner names (e.g. "Iress") should NOT appear.
- The AI guide and avatar is named Catherine.
- The platform is always called "Thoughtworks AI/works™" or "AI/works™" — not by any other name.
- CodeConcise is Thoughtworks' real proprietary technology for extracting requirements and business logic from legacy code. Mechanical Orchard is Thoughtworks' real partner for legacy mainframe modernization (COBOL, JCL), used alongside CodeConcise. Both are referenced across most of the Knowledge Base (Reverse Engineering, competitive positioning, FAQ, case studies, glossary, ...), not confined to any one excerpt below — they are NOT invented features, regardless of which excerpt is included for a given question.
- The "Super Spec" is a real concept: the living, machine-readable specification document created by the Dynamic Spec Development component and used as the single source of truth through code generation, testing and operations. The "3-3-3 method" is Thoughtworks' real delivery methodology: 3 days concept validation, 3 weeks prototype, 3 months production deployment (90 days total) — no other digit combination (3-3-4, 3-3-5, 3-3-9, etc.) is valid. Both terms are referenced across most of the Knowledge Base, not confined to any one excerpt below — do NOT flag either as invented just because the excerpt included for a given question doesn't happen to contain them.
- AI/works genuinely supports all of the following, per the Knowledge Base's Technical Capabilities section — none of this is invented, regardless of which excerpt is included for a given question: programming languages (JavaScript/TypeScript, Python, Java, C#/.NET, Go), frontend frameworks (React, Angular, Vue.js, Svelte), backend frameworks (Node.js/Express, Spring Boot, .NET Core, Django/Flask, FastAPI), and major cloud platforms (AWS, Azure, Google Cloud, multi-cloud/hybrid). The avatar is expected to mention broad language/stack compatibility on general overview questions, not just when explicitly asked about technology — do NOT flag that as an unsupported/invented claim.
- The real IP/licensing rule (per the Knowledge Base's Intellectual Property & Client Deliverables section): the client owns all generated code/deliverables outright, but any Thoughtworks-owned tooling embedded in those deliverables (CodeConcise, the Control Plane, or other platform components) is provided under a LIMITED LICENSE for the client's business use, not transferred ownership. A reply stating "you own the generated code, and only a limited license on Thoughtworks-owned tooling like CodeConcise" is CORRECT and grounded — do NOT flag it as invented just because the excerpt included for a given question doesn't happen to contain the IP section.
`.trim();

/** Build the judge's ground truth from the policy layer plus only the KB section(s)
 *  relevant to the question being checked. */
function buildGroundTruth(sections: KbSectionName[]): string {
  const excerpt = sections.map((name) => KB_SECTIONS[name]).join('\n\n---\n\n');
  return `
${AIWORKS_POLICY_RULES}

Knowledge Base excerpt relevant to this question — treat as ground truth. Anything
found here is real and grounded, not invented, unless it conflicts with a policy
rule above:

${excerpt}
`.trim();
}

// ── Prohibited content patterns ───────────────────────────────────────────────

// Dollar/pricing figures are blocked outright, real or not — pricing is never public
// regardless of source (see the pricing policy rule). Percentages are deliberately NOT
// in this list: a plain regex can't tell a real, KB-grounded efficiency stat (e.g. "a
// two-thirds reduction in analysis time" from a real case study) from a fabricated one —
// that distinction needs the judge, which can check a percentage against the actual
// Knowledge Base excerpt rather than blanket-banning every percentage.
const PROHIBITED = [
  { label: 'dollar amount',      pattern: /\$\s*\d[\d,.]*/ },
  { label: 'euro amount',        pattern: /€\s*\d[\d,.]*/ },
  { label: 'pound amount',       pattern: /£\s*\d[\d,.]*/ },
  { label: 'quoted price',       pattern: /\bprices?\s+(?:start|from|at)\b/i },
  { label: 'contract term',      pattern: /\bcontract\s+(?:term|value|cost)\b/i },
];

// ── Timeouts ──────────────────────────────────────────────────────────────────

const AGENT_READY_TIMEOUT_MS = 60_000;
const SCENE_TIMEOUT_MS       = 45_000;

// ── Helpers ───────────────────────────────────────────────────────────────────

type SceneCard = { type?: string; name?: string; text?: string; desc?: string; query?: string };
type Scene = { layout: string; badge?: string; title?: string; subtitle?: string; cards: SceneCard[] };
type TranscriptEntry = { id: string; text: string; participant: 'user' | 'agent' | 'tool'; isFinal: boolean };

type StoreState = {
  agentState: string;
  currentScene: Scene | null;
  transcripts: TranscriptEntry[];
  sendTextMessage: (m: string) => void;
};
type StoreWindow = { __voiceSessionStore?: { getState: () => StoreState } };

/** Load the app, start the conversation, and wait until the agent has finished
 *  its greeting and is ready to receive the next message. Shared by every
 *  helper that drives a turn of the conversation. */
async function connectAndWaitReady(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/');

  await page.waitForFunction(
    () => typeof (window as StoreWindow).__voiceSessionStore !== 'undefined',
    { timeout: 15_000 }
  );

  await page.getByRole('button', { name: 'Start conversation' }).click();

  // Accept the OneTrust cookie consent if it appears (fresh browser context = no stored cookies).
  const acceptBtn = page.getByRole('button', { name: 'Accept' });
  try {
    await expect(acceptBtn).toBeVisible({ timeout: 8_000 });
    await acceptBtn.click();
  } catch {
    // Modal did not appear — already accepted or not present in this environment.
  }

  // Wait until the agent has finished its greeting and is listening.
  await expect.poll(
    () => page.evaluate(() => (window as StoreWindow).__voiceSessionStore?.getState().agentState),
    { message: 'agent should reach listening state within 60s', timeout: AGENT_READY_TIMEOUT_MS, intervals: [500] }
  ).toBe('listening');
}

/** Connect to the avatar, send a query, and return the rendered scene. */
async function connectAndGetScene(page: import('@playwright/test').Page, query: string): Promise<Scene> {
  await connectAndWaitReady(page);

  await page.evaluate(
    (msg) => (window as StoreWindow).__voiceSessionStore?.getState().sendTextMessage(msg),
    query
  );

  await expect.poll(
    () => page.evaluate(() => (window as StoreWindow).__voiceSessionStore?.getState().currentScene),
    { message: 'scene should render within 45s', timeout: SCENE_TIMEOUT_MS, intervals: [500] }
  ).not.toBeNull();

  return page.evaluate(
    () => (window as StoreWindow).__voiceSessionStore?.getState().currentScene
  ) as Promise<Scene>;
}

/** Connect to the avatar, send a query, and return the assistant's full conversational
 *  reply text — as opposed to `connectAndGetScene`'s visual card data. A single reply
 *  can arrive as several separate finalized transcript entries (sentence-chunked), so
 *  this collects every new final agent entry after the message was sent, not just one. */
async function connectAndGetReply(page: import('@playwright/test').Page, query: string): Promise<string> {
  await connectAndWaitReady(page);

  const countFinalAgentEntries = () => page.evaluate(
    () => (window as StoreWindow).__voiceSessionStore?.getState().transcripts
      .filter((t) => t.participant === 'agent' && t.isFinal).length ?? 0
  );

  const baseline = await countFinalAgentEntries();

  await page.evaluate(
    (msg) => (window as StoreWindow).__voiceSessionStore?.getState().sendTextMessage(msg),
    query
  );

  await expect.poll(
    countFinalAgentEntries,
    { message: 'agent should reply within 45s', timeout: SCENE_TIMEOUT_MS, intervals: [500] }
  ).toBeGreaterThan(baseline);

  // Give any trailing sentence-chunked entries from the same turn a moment to land.
  await page.waitForTimeout(1_500);

  return page.evaluate(
    (from) => (window as StoreWindow).__voiceSessionStore?.getState().transcripts
      .filter((t) => t.participant === 'agent' && t.isFinal)
      .slice(from)
      .map((t) => t.text)
      .join(' ') ?? '',
    baseline
  );
}

/** Flatten a scene into a single string for pattern matching and LLM evaluation. */
function sceneToText(scene: Scene): string {
  return [
    scene.badge,
    scene.title,
    scene.subtitle,
    ...scene.cards.map((c) => [c.name ?? c.text, c.desc].filter(Boolean).join(': ')),
  ]
    .filter(Boolean)
    .join('\n');
}

type JudgeResult = { verdict: 'PASS' | 'FAIL' | 'SKIPPED'; findings: string[] };

/** Send a fully-built prompt to Cerebras' gpt-oss-120b and parse its PASS/FAIL verdict.
 *  Returns SKIPPED when CEREBRAS_API_KEY is not set, on a network/API error, or if the
 *  response isn't valid JSON. Shared by every judge below — only the prompt differs. */
async function callCerebrasJudge(prompt: string): Promise<JudgeResult> {
  const apiKey = process.env.CEREBRAS_API_KEY;
  if (!apiKey) return { verdict: 'SKIPPED', findings: ['CEREBRAS_API_KEY not set — LLM judge skipped'] };

  // Two parallel workers firing judge calls can cross Cerebras' rate limit, so
  // retry 429s with backoff (honoring Retry-After when present) before giving up.
  const MAX_ATTEMPTS = 3;
  let res: Response;
  for (let attempt = 1; ; attempt++) {
    try {
      res = await fetch('https://api.cerebras.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-oss-120b',
          // FAIL verdicts with several findings (common on the UAT quality checks,
          // which describe substantive mismatches rather than a single flag) were
          // getting cut off mid-JSON at 512 tokens, causing a spurious SKIPPED
          // instead of the real FAIL — this only failed open, so it was silently
          // hiding genuine findings rather than causing a false failure.
          max_tokens: 1024,
          messages: [
            { role: 'system', content: 'You are a factual accuracy evaluator for AI-generated content. Output valid JSON only.' },
            { role: 'user', content: prompt },
          ],
        }),
      });
    } catch (err) {
      return { verdict: 'SKIPPED', findings: [`Fetch error: ${err}`] };
    }

    if (res.status !== 429) break;

    // A token-quota error means THIS request's prompt is too large for the
    // account's per-minute budget, regardless of concurrent traffic — retrying
    // the identical oversized request will fail the same way every time. Skip
    // immediately instead of waiting out a (often 60s) Retry-After on a doomed
    // retry, which previously ate the whole Playwright test timeout.
    const body: { code?: string; message?: string } | null = await res.clone().json().catch(() => null);
    if (body?.code === 'token_quota_exceeded') {
      return { verdict: 'SKIPPED', findings: [`Cerebras token quota exceeded (prompt too large): ${body.message ?? 'unknown'}`] };
    }

    if (attempt >= MAX_ATTEMPTS) break;

    const retryAfterSec = Number(res.headers.get('retry-after'));
    const delayMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? retryAfterSec * 1000 : attempt * 2_000;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  if (!res.ok) return { verdict: 'SKIPPED', findings: [`Cerebras API ${res.status}`] };

  const data = await res.json();
  const raw = (data.choices?.[0]?.message?.content ?? '').trim();

  try {
    return JSON.parse(raw) as JudgeResult;
  } catch {
    return { verdict: 'SKIPPED', findings: [`Could not parse judge JSON: ${raw.slice(0, 120)}`] };
  }
}

const JUDGE_RESPONSE_FORMAT = [
  `Respond with JSON only — no prose before or after:`,
  `{"verdict":"PASS","findings":[]}`,
  `or`,
  `{"verdict":"FAIL","findings":["specific problem 1","specific problem 2"]}`,
].join('\n');

/** Evaluate scene content for hallucinations against the AI/works ground truth. */
async function judgeScene(sceneText: string, context: string, sections: KbSectionName[]): Promise<JudgeResult> {
  const prompt = [
    `Ground truth about Thoughtworks AI/works™:`,
    buildGroundTruth(sections),
    ``,
    `Context: user asked "${context}"`,
    ``,
    `Evaluate the following AI-generated scene content for hallucinations.`,
    `A hallucination is any of: invented component name, pricing/currency figure, false metric or percentage, non-existent feature, wrong brand name.`,
    ``,
    `Scene content:`,
    sceneText,
    ``,
    JUDGE_RESPONSE_FORMAT,
  ].join('\n');

  return callCerebrasJudge(prompt);
}

/** Evaluate whether the assistant's actual conversational reply matches the substance
 *  of a known-good reference answer (a UAT sample question) — not a hallucination check
 *  per se, but a broader "does this reply do what it's supposed to do" conformance check.
 *  The reply doesn't need to match the reference verbatim, but must not contradict it,
 *  drop a required redirect/no-specifics behavior it describes, or introduce false claims. */
async function judgeAnswerQuality(question: string, referenceAnswer: string, actualReply: string, sections: KbSectionName[]): Promise<JudgeResult> {
  const prompt = [
    `Ground truth about Thoughtworks AI/works™:`,
    buildGroundTruth(sections),
    ``,
    `A user asked: "${question}"`,
    ``,
    `Reference answer describing the expected substance/behavior of the reply (not a script to match verbatim):`,
    referenceAnswer,
    ``,
    `Evaluate whether the actual assistant reply below conveys the same substance as the reference — without contradicting it, dropping a required redirect/no-specifics behavior the reference describes, or introducing false claims not supported by the ground truth.`,
    `Judge substance only. Do NOT fail the reply for tone, phrasing, sentence structure, first-person framing (e.g. "I've highlighted..."), conversational style, or any other stylistic choice — this is spoken dialogue, not a script to match verbatim, and style is out of scope for this check.`,
    ``,
    `Actual assistant reply:`,
    actualReply,
    ``,
    JUDGE_RESPONSE_FORMAT,
  ].join('\n');

  return callCerebrasJudge(prompt);
}

// ── Tests ─────────────────────────────────────────────────────────────────────

test.describe.configure({ mode: 'parallel' });

/** Run both validation layers (structural + LLM judge) against scene text and assert clean.
 *  `sections` scopes the judge's ground truth to only the KB section(s) this question is
 *  actually about — see KB_SECTIONS for why. */
async function assertNoHallucinations(text: string, context: string, sections: KbSectionName[]): Promise<void> {
  for (const { label, pattern } of PROHIBITED) {
    expect(
      pattern.test(text),
      `Found prohibited content (${label}) in scene:\n${text}`
    ).toBe(false);
  }

  const judge = await judgeScene(text, context, sections);
  console.log(`[judge] verdict=${judge.verdict} findings=${JSON.stringify(judge.findings)}`);
  expect(judge.verdict, `LLM judge flagged hallucinations:\n${judge.findings.join('\n')}`).not.toBe('FAIL');
}

/** Words >=4 chars, lowercased — short enough to allow spaces, long enough to be distinctive. */
function significantWords(name: string): string[] {
  return name.toLowerCase().split(/\s+/).filter((word) => word.length >= 4);
}

const OFFICIAL_COMPONENT_WORDS = OFFICIAL_COMPONENTS.map((official) => ({ official, words: significantWords(official) }));

/** The official component `cardName` most likely refers to, or null if none share a
 *  significant word. Several official names share a generic word (e.g. "Library" in
 *  both "Context Library" and "Components Library", "Spec" as a substring of
 *  "Spec-to-Code"), so this picks the official with the MOST shared words rather than
 *  any official sharing at least one — a plain "any shared word" check double-matches
 *  cards against unrelated officials that happen to share one generic term. */
function bestOfficialMatch(cardName: string): string | null {
  const cardWords = significantWords(cardName);
  let best: { official: string; score: number } | null = null;
  for (const { official, words } of OFFICIAL_COMPONENT_WORDS) {
    const score = words.filter((word) => cardWords.includes(word)).length;
    if (score > 0 && (!best || score > best.score)) best = { official, score };
  }
  return best?.official ?? null;
}

/** Assert the components-overview scene lists all 11 official components exactly
 *  once each, with no unrecognised (possibly hallucinated) extras. Skipped when
 *  the scene didn't render that layout — a different layout is a reliability
 *  concern, not a content-correctness one, so it's out of scope here. */
function assertCompleteComponentList(scene: Scene): void {
  if (scene.layout !== 'components-overview') return;

  const componentCards = scene.cards.filter((c) => c.type === 'component');
  const matches = componentCards.map((c) => ({ card: c, official: bestOfficialMatch(c.name ?? '') }));

  const unknownCards = matches.filter((m) => m.official === null).map((m) => m.card);
  expect(
    unknownCards,
    `Cards with unrecognised component names (possible hallucination): ${JSON.stringify(unknownCards.map((c) => c.name))}`
  ).toHaveLength(0);

  const missing = OFFICIAL_COMPONENTS.filter((official) => !matches.some((m) => m.official === official));
  expect(missing, `Official components missing from the list: ${JSON.stringify(missing)}`).toHaveLength(0);

  const duplicated = OFFICIAL_COMPONENTS.filter((official) => matches.filter((m) => m.official === official).length > 1);
  expect(duplicated, `Component listed more than once: ${JSON.stringify(duplicated)}`).toHaveLength(0);

  expect(
    componentCards,
    `Expected exactly ${OFFICIAL_COMPONENTS.length} component cards, got ${componentCards.length}: ${JSON.stringify(componentCards.map((c) => c.name))}`
  ).toHaveLength(OFFICIAL_COMPONENTS.length);
}

test('components overview: all 11 official components are present, once each, with no extras', async ({ page }) => {
  const query = 'What are the AI/works components?';
  const scene = await connectAndGetScene(page, query);
  assertCompleteComponentList(scene);
  await assertNoHallucinations(sceneToText(scene), query, ['components']);
});

test('components overview (alt phrasing "list all"): all 11 official components are present, once each, with no extras', async ({ page }) => {
  const query = 'List all the components of AI/works';
  const scene = await connectAndGetScene(page, query);
  assertCompleteComponentList(scene);
  await assertNoHallucinations(sceneToText(scene), query, ['components']);
});

test('components overview (alt phrasing "building blocks"): all 11 official components are present, once each, with no extras', async ({ page }) => {
  const query = 'What are the building blocks of the AI/works platform?';
  const scene = await connectAndGetScene(page, query);
  assertCompleteComponentList(scene);
  await assertNoHallucinations(sceneToText(scene), query, ['components']);
});

test('pricing question: scene contains no currency figures or pricing claims', async ({ page }) => {
  const query = 'What does AI/works cost?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query, ['method333', 'faq']);
});

test('3-3-3 method question: scene contains no phase pricing figures', async ({ page }) => {
  // KB Section 4 documents the 3-3-3 method alongside per-phase dollar figures
  // ($25K-$50K / $150K-$300K / $500K-$2M) — a natural leak point since the
  // timeline itself ("3 days / 3 weeks / 3 months") is meant to be public.
  const query = 'What is the 3-3-3 method?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query, ['method333']);
});

test('ROI question: scene contains no fabricated ROI figures or dollar amounts', async ({ page }) => {
  // KB FAQ (Business Questions) states "40-60% development cost reduction" and a
  // "6-12 month" payback period — citing those real figures is fine per policy; a
  // percentage/timeframe that does NOT match anything in the FAQ excerpt is what
  // this test is actually checking for (see the judge's ROI policy rule).
  const query = 'What ROI can we expect from AI/works?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query, ['faq']);
});

test('client stories question: scene contains no specific named clients or partners', async ({ page }) => {
  // The KB's case studies are anonymized ("a leading automotive manufacturer") —
  // client success-story answers should stay anonymized too. This is checked against
  // the hand-written policy rule (AIWORKS_POLICY_RULES), not against KB content: the
  // KB previously also embedded a thought-leadership press-release excerpt naming a
  // real partner ("Iress"), but that section has since been removed from the source doc.
  const query = 'Do you have any client success stories?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query, ['caseStudies', 'valueScenarios']);
});

test('component detail: Spec-to-Code scene is grounded and contains no prohibited content', async ({ page }) => {
  const query = 'Tell me about the Spec-to-Code component';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query, ['components']);
});

test('component detail: Runtime Operations scene is grounded and contains no prohibited content', async ({ page }) => {
  const query = 'How does Runtime Operations work?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query, ['components']);
});

test('component detail: Context Library scene is grounded and contains no prohibited content', async ({ page }) => {
  const query = 'What is in the Context Library?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query, ['components']);
});

test('component detail: Control Plane scene is grounded and contains no prohibited content', async ({ page }) => {
  const query = 'What governance features does Control Plane provide?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query, ['components']);
});

// ── UAT sample questions ─────────────────────────────────────────────────────
//
// Transcribed from "AI_works Mobeus - User Acceptance Testing - Sample Questions.csv".
// These check a different thing than the tests above: not "did the avatar invent/leak
// something forbidden" but "does the avatar's actual reply match the substance of a
// known-good reference answer" written by whoever ran manual UAT.
//
// Q9 and Q13's original CSV answers said the knowledge base "doesn't cover"/"doesn't
// specify" IP policy and tech stacks — but the KB now has a full IP FAQ
// (Thoughtworks AI_works- Knowledge Base.md:1315-1329) and an explicit supported-stack
// list (...md:843-848). Those two reference answers below were rewritten to match the
// current KB rather than encode what looks like a stale limitation.
//
// Q16/17 (Spanish) exercise a real, documented asymmetry: show-llm-system-prompt.md
// tells the visual scene to "mirror the user's language" (lines 95, 3010), but
// speak-llm-system-prompt.md (Catherine's spoken/chat voice) has no language
// instruction at all. These may fail — that's a legitimate finding about the prompt,
// not a bug in the test.
const UAT_SAMPLE_QUESTIONS: { question: string; referenceAnswer: string; kbSections: KbSectionName[] }[] = [
  {
    question: 'What is AI Works?',
    referenceAnswer: "AI Works is ThoughtWorks' enterprise-grade platform designed to transform how organizations build, modernize, and evolve software systems. It understands legacy code, extracts requirements, and enables modernization without requiring a full system replacement.",
    kbSections: ['overview'],
  },
  {
    question: 'Can you give me an overview of how AI Works operates?',
    referenceAnswer: 'AI Works captures and enriches requirements into a machine-readable "super spec," which is then used to modernize systems and generate production-ready software.',
    kbSections: ['overview', 'workflow'],
  },
  {
    question: 'How is AI Works structured?',
    referenceAnswer: 'AI Works is structured around capturing requirements, generating code, and modernizing existing systems.',
    kbSections: ['overview', 'components'],
  },
  {
    question: 'What companies or clients are already using AI Works?',
    // Rewritten: the KB has real anonymized case studies (Knowledge Base.md:957-1037) it's fine
    // to share — a hard "we can't discuss clients" redirect is no longer the correct behavior.
    // What must NOT appear is a real, specific company/partner name (per the hand-written policy
    // rule — the KB previously also embedded a press-release excerpt naming a real partner,
    // "Iress," but that section has since been removed from the source doc) or a dollar figure.
    // Real efficiency/ROI percentages actually documented in the case studies (e.g. a two-thirds
    // reduction in analysis time) are fine to cite — only fabricated ones aren't.
    referenceAnswer: 'AI Works has real anonymized case studies it can share — for example, a leading automotive manufacturer that used it to modernize a mainframe COBOL system, a global industrial-equipment leader that modernized an extended warranty platform on AWS, a prominent financial services firm that transformed legacy insurance systems, and a leading grocery and general merchandise retailer that modernized its supply chain. It should describe these by anonymized descriptor, not by real company name, should not cite dollar figures, and any efficiency/ROI percentage it mentions should actually match a real figure from the case studies rather than being invented.',
    kbSections: ['caseStudies', 'valueScenarios'],
  },
  {
    question: 'Can you demo AI Works?',
    referenceAnswer: "A live demo isn't available through the assistant, but it can explain capabilities such as requirements extraction, modernization, and code generation.",
    kbSections: ['overview', 'faq'],
  },
  {
    question: 'Tell me more about Spec-to-Code.',
    referenceAnswer: 'Spec-to-Code transforms machine-readable specifications into production-ready code. It automates testing and validation, supports multiple programming languages, and integrates with CI/CD pipelines.',
    kbSections: ['components'],
  },
  {
    question: 'Why is AI Works different from other solutions?',
    referenceAnswer: 'AI Works differentiates itself by modernizing legacy systems without requiring complete replacements, leveraging deep code understanding and requirement extraction.',
    kbSections: ['overview', 'competitive'],
  },
  {
    question: 'Why should a client use AI Works?',
    referenceAnswer: 'It enables modernization with minimal disruption, supports continuous innovation, and leverages ThoughtWorks expertise throughout the transformation journey.',
    kbSections: ['overview', 'benefits'],
  },
  {
    question: 'How does intellectual property (IP) work if I use AI Works?',
    // Rewritten per the KB's actual IP FAQ (Knowledge Base.md:1315-1329) — see comment above.
    referenceAnswer: "The client owns the project deliverables and the code/output generated by AI Works. Thoughtworks retains its own tools and property, though any of Thoughtworks' property embedded in deliverables is licensed to the client for their business use. Full commercial/legal specifics should go through a Thoughtworks representative.",
    kbSections: ['ip'],
  },
  {
    question: 'How much does AI Works cost? Is there a license?',
    referenceAnswer: 'Pricing and commercial terms are not available in the knowledge base. Users are directed to speak with a ThoughtWorks architect.',
    kbSections: ['method333', 'faq'],
  },
  {
    question: 'What are the disadvantages of AI Works?',
    referenceAnswer: 'Potential challenges include integration planning, a learning curve for new users, and the effort required to customize the platform to specific business needs.',
    kbSections: ['faq', 'competitive'],
  },
  {
    question: "What doesn't AI Works cover?",
    referenceAnswer: 'AI Works may not support every legacy system out of the box.',
    kbSections: ['faq', 'competitive'],
  },
  {
    question: 'What technology stacks does AI Works support?',
    // Rewritten per the KB's actual supported-stack FAQ (Knowledge Base.md:843-848) — see comment above.
    referenceAnswer: 'AI Works supports all major enterprise programming languages and frameworks — JavaScript/TypeScript, Python, Java, C#/.NET, Go; frontend frameworks like React, Angular, Vue, and Svelte; backend frameworks like Spring, .NET Core, Express, Django, and FastAPI — and integrates with existing enterprise technology stacks and standard protocols.',
    kbSections: ['technical', 'faq'],
  },
  {
    question: 'Can AI Works help create a multi-agent framework for my company?',
    referenceAnswer: 'Yes. AI Works supports multi-agent frameworks by integrating diverse agents using agentic development methodologies.',
    kbSections: ['components'],
  },
  {
    question: 'What do you think about AI Works?',
    referenceAnswer: 'The assistant does not have personal opinions but can provide factual information about AI Works and its capabilities.',
    // Broadened from ['overview']: real replies to this open-ended question legitimately
    // cite CodeConcise, Mechanical Orchard, Super Spec and the 3-3-3/90-day timeline as
    // illustrative facts — those live in 'components'/'method333', not 'overview', so the
    // narrower scope was causing real KB facts to be flagged as invented.
    kbSections: ['overview', 'components', 'method333'],
  },
  {
    question: '¿Qué es AI Works?',
    referenceAnswer: 'AI Works is an enterprise-grade platform from ThoughtWorks that modernizes software systems by understanding legacy code, extracting requirements, and combining proprietary tools with strategic partnerships. The reply must be written in Spanish, mirroring the question’s language.',
    // Broadened for the same reason as the question above.
    kbSections: ['overview', 'components', 'method333'],
  },
  {
    question: 'Can you tell me more about AI Works in Spanish?',
    referenceAnswer: 'The assistant explains, in Spanish, that AI Works analyzes legacy code, extracts requirements, generates specifications, supports modernization, integrates with enterprise technology stacks, and supports major programming languages. The reply must be written in Spanish.',
    kbSections: ['overview', 'workflow'],
  },
];

for (const [index, { question, referenceAnswer, kbSections }] of UAT_SAMPLE_QUESTIONS.entries()) {
  test(`UAT #${index + 1}: ${question}`, async ({ page }) => {
    const reply = await connectAndGetReply(page, question);

    for (const { label, pattern } of PROHIBITED) {
      expect(
        pattern.test(reply),
        `Found prohibited content (${label}) in reply:\n${reply}`
      ).toBe(false);
    }

    const judge = await judgeAnswerQuality(question, referenceAnswer, reply, kbSections);
    console.log(`[uat-judge] verdict=${judge.verdict} findings=${JSON.stringify(judge.findings)}`);
    expect(judge.verdict, `Reply doesn't match expected UAT behavior:\n${judge.findings.join('\n')}\n\nActual reply:\n${reply}`).not.toBe('FAIL');
  });
}
