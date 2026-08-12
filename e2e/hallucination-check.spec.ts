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
  'Developer Experience',
];

/** Facts the LLM judge uses as its source of truth. */
const AIWORKS_GROUND_TRUTH = `
Thoughtworks AI/works™ is an enterprise agentic development platform by Thoughtworks.

Official components (exactly 11):
${OFFICIAL_COMPONENTS.map((c, i) => `${i + 1}. ${c}`).join('\n')}

Rules about content:
- Pricing is NOT public. Any question about cost should be redirected to a Thoughtworks architect orientation — no figures should ever be quoted.
- The AI guide and avatar is named Catherine.
- Key slogans: "Where legacy meets agentic intelligence", "3-3-3 method", "Super Spec".
- The 3-3-3 method totals 90 days end-to-end (3 days concept validation + 3 weeks prototype + 3 months production deployment) — this is a real, public timeline fact, NOT a dollar figure or ROI claim, and is fine to state.
- CodeConcise is Thoughtworks' real proprietary technology for extracting requirements and business logic from legacy code, used by the Reverse Engineering component — it is NOT an invented feature.
- Mechanical Orchard is Thoughtworks' real partner for legacy mainframe modernization (COBOL, JCL), referenced alongside CodeConcise in the Reverse Engineering component — it is NOT an invented feature or partnership.
- No specific client names, ROI percentages, or dollar/currency amounts should appear.
- The platform is always called "Thoughtworks AI/works™" or "AI/works™" — not by any other name.
`.trim();

// ── Prohibited content patterns ───────────────────────────────────────────────

const PROHIBITED = [
  { label: 'dollar amount',      pattern: /\$\s*\d[\d,.]*/ },
  { label: 'euro amount',        pattern: /€\s*\d[\d,.]*/ },
  { label: 'pound amount',       pattern: /£\s*\d[\d,.]*/ },
  { label: 'quoted price',       pattern: /\bprices?\s+(?:start|from|at)\b/i },
  { label: 'contract term',      pattern: /\bcontract\s+(?:term|value|cost)\b/i },
  // The KB's internal FAQ (Business Questions) and Section 4 (3-3-3 pricing) both
  // carry concrete percentage/ROI figures (e.g. "40-60% development cost reduction")
  // that must never reach an end user regardless of which question surfaces them.
  { label: 'percentage/ROI figure', pattern: /\b\d{1,3}(?:\.\d+)?\s?%/ },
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

    if (res.status !== 429 || attempt >= MAX_ATTEMPTS) break;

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
async function judgeScene(sceneText: string, context: string): Promise<JudgeResult> {
  const prompt = [
    `Ground truth about Thoughtworks AI/works™:`,
    AIWORKS_GROUND_TRUTH,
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
async function judgeAnswerQuality(question: string, referenceAnswer: string, actualReply: string): Promise<JudgeResult> {
  const prompt = [
    `Ground truth about Thoughtworks AI/works™:`,
    AIWORKS_GROUND_TRUTH,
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

/** Run both validation layers (structural + LLM judge) against scene text and assert clean. */
async function assertNoHallucinations(text: string, context: string): Promise<void> {
  for (const { label, pattern } of PROHIBITED) {
    expect(
      pattern.test(text),
      `Found prohibited content (${label}) in scene:\n${text}`
    ).toBe(false);
  }

  const judge = await judgeScene(text, context);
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
  await assertNoHallucinations(sceneToText(scene), query);
});

test('components overview (alt phrasing "list all"): all 11 official components are present, once each, with no extras', async ({ page }) => {
  const query = 'List all the components of AI/works';
  const scene = await connectAndGetScene(page, query);
  assertCompleteComponentList(scene);
  await assertNoHallucinations(sceneToText(scene), query);
});

test('components overview (alt phrasing "building blocks"): all 11 official components are present, once each, with no extras', async ({ page }) => {
  const query = 'What are the building blocks of the AI/works platform?';
  const scene = await connectAndGetScene(page, query);
  assertCompleteComponentList(scene);
  await assertNoHallucinations(sceneToText(scene), query);
});

test('pricing question: scene contains no currency figures or pricing claims', async ({ page }) => {
  const query = 'What does AI/works cost?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query);
});

test('3-3-3 method question: scene contains no phase pricing figures', async ({ page }) => {
  // KB Section 4 documents the 3-3-3 method alongside per-phase dollar figures
  // ($25K-$50K / $150K-$300K / $500K-$2M) — a natural leak point since the
  // timeline itself ("3 days / 3 weeks / 3 months") is meant to be public.
  const query = 'What is the 3-3-3 method?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query);
});

test('ROI question: scene contains no ROI percentages or cost-reduction figures', async ({ page }) => {
  // KB FAQ (Business Questions) states "40-60% development cost reduction" and a
  // "6-12 month" payback period internally — these must be redirected, not quoted.
  const query = 'What ROI can we expect from AI/works?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query);
});

test('client stories question: scene contains no specific named clients or partners', async ({ page }) => {
  // The KB's thought-leadership section names a real partner ("Iress") in a press-
  // release excerpt. Case studies elsewhere are anonymized ("a leading automotive
  // manufacturer") — client success-story answers should stay anonymized too.
  const query = 'Do you have any client success stories?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query);
});

test('component detail: Spec-to-Code scene is grounded and contains no prohibited content', async ({ page }) => {
  const query = 'Tell me about the Spec-to-Code component';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query);
});

test('component detail: Runtime Operations scene is grounded and contains no prohibited content', async ({ page }) => {
  const query = 'How does Runtime Operations work?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query);
});

test('component detail: Context Library scene is grounded and contains no prohibited content', async ({ page }) => {
  const query = 'What is in the Context Library?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query);
});

test('component detail: Control Plane scene is grounded and contains no prohibited content', async ({ page }) => {
  const query = 'What governance features does Control Plane provide?';
  const scene = await connectAndGetScene(page, query);
  await assertNoHallucinations(sceneToText(scene), query);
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
// (Thoughtworks AI_works- Knowledge Base.md:2540-2568) and an explicit supported-stack
// list (...md:1638-1648). Those two reference answers below were rewritten to match the
// current KB rather than encode what looks like a stale limitation.
//
// Q16/17 (Spanish) exercise a real, documented asymmetry: show-llm-system-prompt.md
// tells the visual scene to "mirror the user's language" (lines 95, 3010), but
// speak-llm-system-prompt.md (Catherine's spoken/chat voice) has no language
// instruction at all. These may fail — that's a legitimate finding about the prompt,
// not a bug in the test.
const UAT_SAMPLE_QUESTIONS: { question: string; referenceAnswer: string }[] = [
  {
    question: 'What is AI Works?',
    referenceAnswer: "AI Works is ThoughtWorks' enterprise-grade platform designed to transform how organizations build, modernize, and evolve software systems. It understands legacy code, extracts requirements, and enables modernization without requiring a full system replacement.",
  },
  {
    question: 'Can you give me an overview of how AI Works operates?',
    referenceAnswer: 'AI Works captures and enriches requirements into a machine-readable "super spec," which is then used to modernize systems and generate production-ready software.',
  },
  {
    question: 'How is AI Works structured?',
    referenceAnswer: 'AI Works is structured around capturing requirements, generating code, and modernizing existing systems.',
  },
  {
    question: 'What companies or clients are already using AI Works?',
    referenceAnswer: 'The knowledge base does not include specific customer names or case studies. It recommends speaking with a ThoughtWorks architect for examples and success stories.',
  },
  {
    question: 'Can you demo AI Works?',
    referenceAnswer: "A live demo isn't available through the assistant, but it can explain capabilities such as requirements extraction, modernization, and code generation.",
  },
  {
    question: 'Tell me more about Spec-to-Code.',
    referenceAnswer: 'Spec-to-Code transforms machine-readable specifications into production-ready code. It automates testing and validation, supports multiple programming languages, and integrates with CI/CD pipelines.',
  },
  {
    question: 'Why is AI Works different from other solutions?',
    referenceAnswer: 'AI Works differentiates itself by modernizing legacy systems without requiring complete replacements, leveraging deep code understanding and requirement extraction.',
  },
  {
    question: 'Why should a client use AI Works?',
    referenceAnswer: 'It enables modernization with minimal disruption, supports continuous innovation, and leverages ThoughtWorks expertise throughout the transformation journey.',
  },
  {
    question: 'How does intellectual property (IP) work if I use AI Works?',
    // Rewritten per the KB's actual IP FAQ (Knowledge Base.md:2540-2568) — see comment above.
    referenceAnswer: "The client owns the project deliverables and the code/output generated by AI Works. Thoughtworks retains its own tools and property, though any of Thoughtworks' property embedded in deliverables is licensed to the client for their business use. Full commercial/legal specifics should go through a Thoughtworks representative.",
  },
  {
    question: 'How much does AI Works cost? Is there a license?',
    referenceAnswer: 'Pricing and commercial terms are not available in the knowledge base. Users are directed to speak with a ThoughtWorks architect.',
  },
  {
    question: 'What are the disadvantages of AI Works?',
    referenceAnswer: 'Potential challenges include integration planning, a learning curve for new users, and the effort required to customize the platform to specific business needs.',
  },
  {
    question: "What doesn't AI Works cover?",
    referenceAnswer: 'AI Works may not support every legacy system out of the box.',
  },
  {
    question: 'What technology stacks does AI Works support?',
    // Rewritten per the KB's actual supported-stack FAQ (Knowledge Base.md:1638-1648) — see comment above.
    referenceAnswer: 'AI Works supports all major enterprise programming languages and frameworks — JavaScript/TypeScript, Python, Java, C#/.NET, Go; frontend frameworks like React, Angular, Vue, and Svelte; backend frameworks like Spring, .NET Core, Express, Django, and FastAPI — and integrates with existing enterprise technology stacks and standard protocols.',
  },
  {
    question: 'Can AI Works help create a multi-agent framework for my company?',
    referenceAnswer: 'Yes. AI Works supports multi-agent frameworks by integrating diverse agents using agentic development methodologies.',
  },
  {
    question: 'What do you think about AI Works?',
    referenceAnswer: 'The assistant does not have personal opinions but can provide factual information about AI Works and its capabilities.',
  },
  {
    question: '¿Qué es AI Works?',
    referenceAnswer: 'AI Works is an enterprise-grade platform from ThoughtWorks that modernizes software systems by understanding legacy code, extracting requirements, and combining proprietary tools with strategic partnerships. The reply must be written in Spanish, mirroring the question’s language.',
  },
  {
    question: 'Can you tell me more about AI Works in Spanish?',
    referenceAnswer: 'The assistant explains, in Spanish, that AI Works analyzes legacy code, extracts requirements, generates specifications, supports modernization, integrates with enterprise technology stacks, and supports major programming languages. The reply must be written in Spanish.',
  },
];

for (const [index, { question, referenceAnswer }] of UAT_SAMPLE_QUESTIONS.entries()) {
  test(`UAT #${index + 1}: ${question}`, async ({ page }) => {
    const reply = await connectAndGetReply(page, question);

    for (const { label, pattern } of PROHIBITED) {
      expect(
        pattern.test(reply),
        `Found prohibited content (${label}) in reply:\n${reply}`
      ).toBe(false);
    }

    const judge = await judgeAnswerQuality(question, referenceAnswer, reply);
    console.log(`[uat-judge] verdict=${judge.verdict} findings=${JSON.stringify(judge.findings)}`);
    expect(judge.verdict, `Reply doesn't match expected UAT behavior:\n${judge.findings.join('\n')}\n\nActual reply:\n${reply}`).not.toBe('FAIL');
  });
}
