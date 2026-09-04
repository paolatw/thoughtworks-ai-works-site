import { describe, expect, it } from 'vitest';
import { resolveContextFromSearch } from './urlContext';

describe('resolveContextFromSearch', () => {
  it('returns aiworks when explicitly requested', () => {
    expect(resolveContextFromSearch('?context=aiworks')).toBe('aiworks');
  });

  it('defaults to agentworks when there is no query string', () => {
    expect(resolveContextFromSearch('')).toBe('agentworks');
  });

  it('defaults to agentworks for an unrecognized value', () => {
    expect(resolveContextFromSearch('?context=bogus')).toBe('agentworks');
  });

  it('defaults to agentworks for an empty context value', () => {
    expect(resolveContextFromSearch('?context=')).toBe('agentworks');
  });

  it('ignores unrelated query params', () => {
    expect(resolveContextFromSearch('?utm_source=linkedin&context=aiworks&utm_campaign=launch')).toBe(
      'aiworks'
    );
  });
});
