import type { AvatarContext } from '@/types';

const VALID_CONTEXTS: AvatarContext[] = ['aiworks', 'agentworks'];

export function resolveContextFromSearch(search: string): AvatarContext {
  const value = new URLSearchParams(search).get('context');
  return (VALID_CONTEXTS as string[]).includes(value ?? '') ? (value as AvatarContext) : 'agentworks';
}
