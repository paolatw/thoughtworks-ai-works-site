import { z } from 'zod';
import type { CardDef, SceneData } from '@/types';
import { DSL_SCHEMA } from '@/utils/parseDSL';
import { isRootRelativePath } from '@/lib/safeUrl';

/**
 * Boundary validation for scene payloads. Scenes are LLM output arriving over
 * three channels (ui-engine:scene data, the setScene RPC, and DSL recovered
 * from a leaked transcript), so every one goes through `sanitizeScene` before
 * reaching the store.
 *
 * Policy: never reject a whole scene. Bad scalar fields are dropped (or
 * truncated when merely too long), bad cards are dropped individually, and an
 * empty result falls through to SceneManager's existing fallbacks.
 */

export const SCENE_LIMITS = {
  maxCards: 24,
  maxFollowups: 12,
  maxHeadingChars: 300,
  maxTextChars: 2000,
  maxNestedEntries: 50,
  maxNestingDepth: 4,
} as const;

// Everything parseDSL can emit: the grid DSL types plus the content-layout lines.
const CARD_TYPES: ReadonlySet<string> = new Set([
  ...Object.keys(DSL_SCHEMA),
  'component',
  'feature',
  'contact',
  'section',
]);

// Recursively bounds a card's payload: finite primitives, capped strings,
// capped array/object sizes, and a depth limit (cards → items → item fields).
function isBoundedValue(value: unknown, depth: number): boolean {
  if (value === null || value === undefined || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.length <= SCENE_LIMITS.maxTextChars;
  if (depth >= SCENE_LIMITS.maxNestingDepth) return false;
  if (typeof value !== 'object') return false;
  const entries = Array.isArray(value) ? value : Object.values(value);
  return entries.length <= SCENE_LIMITS.maxNestedEntries && entries.every((v) => isBoundedValue(v, depth + 1));
}

export const cardSchema = z
  .looseObject({ type: z.string().refine((t) => CARD_TYPES.has(t)) })
  .refine((card) => isBoundedValue(card, 0));

const optionalText = (max: number) =>
  z.string().transform((s) => s.slice(0, max)).optional().catch(undefined);

const sceneFieldsSchema = z.object({
  id: z.string().min(1).max(128).catch(() => `scene-${Date.now()}`),
  badge: optionalText(SCENE_LIMITS.maxHeadingChars),
  title: optionalText(SCENE_LIMITS.maxHeadingChars),
  subtitle: optionalText(SCENE_LIMITS.maxTextChars),
  image: z.string().refine(isRootRelativePath).optional().catch(undefined),
  layout: z.string().max(64).optional().catch(undefined),
  maxRows: z.number().int().min(1).max(10).optional().catch(undefined),
  context: z.enum(['aiworks', 'agentworks']).optional().catch(undefined),
  footerLeft: optionalText(SCENE_LIMITS.maxHeadingChars),
  footerRight: optionalText(SCENE_LIMITS.maxHeadingChars),
});

export function sanitizeScene(scene: SceneData): SceneData {
  const fields = sceneFieldsSchema.parse(scene);

  const rawCards: unknown[] = Array.isArray(scene.cards) ? scene.cards : [];
  const cards = rawCards
    .filter((card): card is CardDef => cardSchema.safeParse(card).success)
    .slice(0, SCENE_LIMITS.maxCards);
  if (cards.length !== rawCards.length) {
    console.warn(`[sceneSchema] Dropped ${rawCards.length - cards.length} invalid or excess card(s)`);
  }

  const followupQuestions = Array.isArray(scene.followupQuestions)
    ? scene.followupQuestions
        .filter((q): q is string => typeof q === 'string' && q.length > 0 && q.length <= SCENE_LIMITS.maxHeadingChars)
        .slice(0, SCENE_LIMITS.maxFollowups)
    : undefined;

  return {
    ...fields,
    cards,
    followupQuestions,
    timestamp: scene.timestamp instanceof Date ? scene.timestamp : new Date(),
  };
}
