import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const css = readFileSync(path.resolve(__dirname, './globals.css'), 'utf-8');

describe('scene overflow lock (prevents content scrolling behind the fixed header)', () => {
  it('is not gated behind a desktop-only min-width media query', () => {
    expect(css).not.toMatch(/@media \(min-width:\s*1024px\)\s*\{\s*html:has\(\.scene-content\)/);
  });

  it('does not reintroduce a mobile-only #scene-root height override that unlocks page scroll', () => {
    expect(css).not.toMatch(/#scene-root\s*\{\s*height:\s*auto/);
  });

  it('locks html/body scroll whenever a scene is active', () => {
    expect(css).toMatch(/html:has\(\.scene-content\),\s*body:has\(\.scene-content\)\s*\{\s*height:\s*100dvh;\s*overflow:\s*hidden;?\s*\}/);
  });
});
