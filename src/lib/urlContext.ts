import type { AvatarContext } from '@/types';

const VALID_CONTEXTS: AvatarContext[] = ['aiworks', 'agentworks'];

export function resolveContextFromSearch(search: string): AvatarContext {
  const value = new URLSearchParams(search).get('context');
  return (VALID_CONTEXTS as string[]).includes(value ?? '') ? (value as AvatarContext) : 'agentworks';
}

// Unlike resolveContextFromSearch (which always falls back to 'agentworks'),
// this returns null when the URL did not explicitly request a context —
// used to distinguish "visitor asked for a platform via the link" from
// "no platform specified, default UI happens to show agentworks".
export function explicitContextFromSearch(search: string): AvatarContext | null {
  const value = new URLSearchParams(search).get('context');
  return (VALID_CONTEXTS as string[]).includes(value ?? '') ? (value as AvatarContext) : null;
}

// Reads context straight from the current URL rather than the store's
// activeContext, which goes sticky to whatever scene the visitor last
// navigated to. Use this where the value must stay fixed for the whole
// session regardless of in-session scene changes (e.g. which Marketo form
// a contact CTA submits to) — the query param a visitor arrived with is far
// less likely to change mid-session than the scene-driven store value.
export function getQueryContext(): AvatarContext {
  return typeof window !== 'undefined' ? resolveContextFromSearch(window.location.search) : 'agentworks';
}
