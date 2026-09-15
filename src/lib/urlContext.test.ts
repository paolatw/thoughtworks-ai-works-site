import { describe, expect, it } from 'vitest';
import { explicitContextFromSearch, resolveContextFromSearch } from './urlContext';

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

describe('explicitContextFromSearch', () => {
  it('returns the context when explicitly requested', () => {
    expect(explicitContextFromSearch('?context=agentworks')).toBe('agentworks');
    expect(explicitContextFromSearch('?context=aiworks')).toBe('aiworks');
  });

  it('returns null when there is no query string', () => {
    expect(explicitContextFromSearch('')).toBeNull();
  });

  it('returns null for an unrecognized value', () => {
    expect(explicitContextFromSearch('?context=bogus')).toBeNull();
  });
});
