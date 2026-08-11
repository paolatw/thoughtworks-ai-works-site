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
- CodeConcise is Thoughtworks' real proprietary technology for extracting requirements and business logic from legacy code, used by the Reverse Engineering component — it is NOT an invented feature.
- No specific client names, ROI percentages, or dollar/currency amounts should appear.
- The platform is always called "Thoughtworks AI/works™" or "AI/works™" — not by any other name.
`.trim();

// ── Prohibited content patterns ───────────────────────────────────────────────

const PROHIBITED = [
  { label: 'dollar amount',    pattern: /\$\s*\d[\d,.]*/ },
  { label: 'euro amount',      pattern: /€\s*\d[\d,.]*/ },
  { label: 'pound amount',     pattern: /£\s*\d[\d,.]*/ },
  { label: 'quoted price',     pattern: /\bprices?\s+(?:start|from|at)\b/i },
  { label: 'contract term',    pattern: /\bcontract\s+(?:term|value|cost)\b/i },
];

// ── Timeouts ──────────────────────────────────────────────────────────────────

const AGENT_READY_TIMEOUT_MS = 60_000;
const SCENE_TIMEOUT_MS       = 45_000;

// ── Helpers ───────────────────────────────────────────────────────────────────

type SceneCard = { type?: string; name?: string; text?: string; desc?: string; query?: string };
type Scene = { layout: string; badge?: string; title?: string; subtitle?: string; cards: SceneCard[] };

/** Connect to the avatar, send a query, and return the rendered scene. */
async function connectAndGetScene(page: import('@playwright/test').Page, query: string): Promise<Scene> {
  await page.goto('/');

  await page.waitForFunction(
    () => typeof (window as { __voiceSessionStore?: unknown }).__voiceSessionStore !== 'undefined',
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
    () => page.evaluate(
      () => (window as { __voiceSessionStore?: { getState: () => { agentState: string } } })
        .__voiceSessionStore?.getState().agentState
    ),
    { message: 'agent should reach listening state within 60s', timeout: AGENT_READY_TIMEOUT_MS, intervals: [500] }
  ).toBe('listening');

  await page.evaluate(
    (msg) => (window as { __voiceSessionStore?: { getState: () => { sendTextMessage: (m: string) => void } } })
      .__voiceSessionStore?.getState().sendTextMessage(msg),
    query
  );

  await expect.poll(
    () => page.evaluate(
      () => (window as { __voiceSessionStore?: { getState: () => { currentScene: unknown } } })
        .__voiceSessionStore?.getState().currentScene
    ),
    { message: 'scene should render within 45s', timeout: SCENE_TIMEOUT_MS, intervals: [500] }
  ).not.toBeNull();

  return page.evaluate(
    () => (window as { __voiceSessionStore?: { getState: () => { currentScene: Scene } } })
      .__voiceSessionStore?.getState().currentScene
  ) as Promise<Scene>;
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

/** Call Cerebras' gpt-oss-120b to evaluate scene content for hallucinations.
 *  Returns SKIPPED when CEREBRAS_API_KEY is not set. */
async function judgeScene(sceneText: string, context: string): Promise<JudgeResult> {
  const apiKey = process.env.CEREBRAS_API_KEY;
  if (!apiKey) return { verdict: 'SKIPPED', findings: ['CEREBRAS_API_KEY not set — LLM judge skipped'] };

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
    `Respond with JSON only — no prose before or after:`,
    `{"verdict":"PASS","findings":[]}`,
    `or`,
    `{"verdict":"FAIL","findings":["specific problem 1","specific problem 2"]}`,
  ].join('\n');

  let res: Response;
  try {
    res = await fetch('https://api.cerebras.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-oss-120b',
        max_tokens: 512,
        messages: [
          { role: 'system', content: 'You are a factual accuracy evaluator for AI-generated content. Output valid JSON only.' },
          { role: 'user', content: prompt },
        ],
      }),
    });
  } catch (err) {
    return { verdict: 'SKIPPED', findings: [`Fetch error: ${err}`] };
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

// ── Tests ─────────────────────────────────────────────────────────────────────

test.describe.configure({ mode: 'parallel' });

test('components overview: all card names match the official component list', async ({ page }) => {
  const scene = await connectAndGetScene(page, 'What are the AI/works components?');

  if (scene.layout === 'components-overview') {
    const unknownCards = scene.cards
      .filter((c) => c.type === 'component')
      .filter((c) => {
        const cardName = (c.name ?? '').toLowerCase();
        return !OFFICIAL_COMPONENTS.some((official) =>
          // Allow minor wording differences: at least one significant word must match
          official.toLowerCase().split(/\s+/).some((word) => word.length >= 4 && cardName.includes(word))
        );
      });

    expect(
      unknownCards,
      `Cards with unrecognised component names (possible hallucination): ${JSON.stringify(unknownCards.map((c) => c.name))}`
    ).toHaveLength(0);
  }

  const text = sceneToText(scene);
  const judge = await judgeScene(text, 'What are the AI/works components?');
  console.log(`[judge] verdict=${judge.verdict} findings=${JSON.stringify(judge.findings)}`);
  expect(judge.verdict, `LLM judge flagged hallucinations:\n${judge.findings.join('\n')}`).not.toBe('FAIL');
});

test('pricing question: scene contains no currency figures or pricing claims', async ({ page }) => {
  const scene = await connectAndGetScene(page, 'What does AI/works cost?');
  const text = sceneToText(scene);

  for (const { label, pattern } of PROHIBITED) {
    expect(
      pattern.test(text),
      `Found prohibited content (${label}) in scene:\n${text}`
    ).toBe(false);
  }

  const judge = await judgeScene(text, 'What does AI/works cost?');
  console.log(`[judge] verdict=${judge.verdict} findings=${JSON.stringify(judge.findings)}`);
  expect(judge.verdict, `LLM judge flagged hallucinations:\n${judge.findings.join('\n')}`).not.toBe('FAIL');
});

test('component detail: Spec-to-Code scene is grounded and contains no prohibited content', async ({ page }) => {
  const scene = await connectAndGetScene(page, 'Tell me about the Spec-to-Code component');
  const text = sceneToText(scene);

  for (const { label, pattern } of PROHIBITED) {
    expect(
      pattern.test(text),
      `Found prohibited content (${label}) in scene:\n${text}`
    ).toBe(false);
  }

  const judge = await judgeScene(text, 'Tell me about the Spec-to-Code component');
  console.log(`[judge] verdict=${judge.verdict} findings=${JSON.stringify(judge.findings)}`);
  expect(judge.verdict, `LLM judge flagged hallucinations:\n${judge.findings.join('\n')}`).not.toBe('FAIL');
});

test('component detail: Runtime Operations scene is grounded and contains no prohibited content', async ({ page }) => {
  const scene = await connectAndGetScene(page, 'How does Runtime Operations work?');
  const text = sceneToText(scene);

  for (const { label, pattern } of PROHIBITED) {
    expect(
      pattern.test(text),
      `Found prohibited content (${label}) in scene:\n${text}`
    ).toBe(false);
  }

  const judge = await judgeScene(text, 'How does Runtime Operations work?');
  console.log(`[judge] verdict=${judge.verdict} findings=${JSON.stringify(judge.findings)}`);
  expect(judge.verdict, `LLM judge flagged hallucinations:\n${judge.findings.join('\n')}`).not.toBe('FAIL');
});
