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
