import { describe, expect, it } from 'vitest';
import { isRootRelativePath, resolveAgentNavigation } from './safeUrl';

describe('resolveAgentNavigation', () => {
  it('allows the root route', () => {
    expect(resolveAgentNavigation('/')).toBe('/');
  });

  it('appends primitive params', () => {
    expect(resolveAgentNavigation('/', { context: 'aiworks', n: 2 })).toBe('/?context=aiworks&n=2');
  });

  it('drops non-primitive param values', () => {
    expect(resolveAgentNavigation('/', { context: 'aiworks', evil: { a: 1 } })).toBe('/?context=aiworks');
  });

  it.each([
    'https://evil.example.com',
    'http://evil.example.com/',
    '//evil.example.com',
    '/\\evil.example.com',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    ' javascript:alert(1)',
    '/%0a//evil.example.com',
    'evil',
    '/not-a-route',
    '/\u0000/',
    '',
  ])('rejects %j', (page) => {
    expect(resolveAgentNavigation(page)).toBeNull();
  });

  it('rejects non-string pages', () => {
    expect(resolveAgentNavigation(undefined)).toBeNull();
    expect(resolveAgentNavigation({ href: '/' })).toBeNull();
  });
});

describe('isRootRelativePath', () => {
  it('accepts local asset paths', () => {
    expect(isRootRelativePath('/images/components/hero.jpg')).toBe(true);
  });

  it.each([
    'https://tracker.example.com/pixel.gif',
    '//tracker.example.com/pixel.gif',
    '/\\tracker.example.com/pixel.gif',
    'javascript:alert(1)',
    'data:image/svg+xml,<svg onload=alert(1)>',
    'images/relative.png',
  ])('rejects %j', (src) => {
    expect(isRootRelativePath(src)).toBe(false);
  });
});
