import { describe, expect, it, vi } from 'vitest';
import type { SceneData } from '@/types';
import { SCENE_LIMITS, sanitizeScene } from './sceneSchema';

vi.spyOn(console, 'warn').mockImplementation(() => {});

const baseScene = (overrides: Partial<SceneData> = {}): SceneData => ({
  id: 'scene-1',
  title: 'Title',
  layout: 'component-detail',
  cards: [{ type: 'feature', text: 'Feature', query: 'Tell me more' }],
  timestamp: new Date(),
  ...overrides,
});

describe('sanitizeScene', () => {
  it('passes a well-formed scene through unchanged', () => {
    const scene = baseScene({
      badge: 'AI/works',
      subtitle: 'Sub',
      image: '/images/components/hero.jpg',
      context: 'aiworks',
      followupQuestions: ['What next?'],
    });
    expect(sanitizeScene(scene)).toMatchObject({
      id: 'scene-1',
      badge: 'AI/works',
      title: 'Title',
      subtitle: 'Sub',
      image: '/images/components/hero.jpg',
      layout: 'component-detail',
      context: 'aiworks',
      cards: scene.cards,
      followupQuestions: ['What next?'],
    });
  });

  it('keeps nested container cards produced by parseDSL', () => {
    const card = { type: 'bar-chart', title: 'Chart', bars: [{ label: 'A', value: 1 }, { label: 'B', value: 2 }] };
    expect(sanitizeScene(baseScene({ cards: [card] })).cards).toEqual([card]);
  });

  it('drops cards with unknown types, keeping valid ones', () => {
    const cards = [{ type: 'script', src: 'x' }, { type: 'component', name: 'Context library' }];
    expect(sanitizeScene(baseScene({ cards })).cards).toEqual([{ type: 'component', name: 'Context library' }]);
  });

  it('drops malformed card entries', () => {
    const cards = [null, 'feature', 42, { text: 'no type' }] as unknown as SceneData['cards'];
    expect(sanitizeScene(baseScene({ cards })).cards).toEqual([]);
  });

  it('drops cards with oversized text or nesting', () => {
    const long = 'x'.repeat(SCENE_LIMITS.maxTextChars + 1);
    const tooMany = Array.from({ length: SCENE_LIMITS.maxNestedEntries + 1 }, (_, i) => ({ label: `${i}`, value: i }));
    const tooDeep = { type: 'section', body: { a: { b: { c: { d: 'x' } } } } };
    const cards = [{ type: 'feature', text: long }, { type: 'bar-chart', bars: tooMany }, tooDeep];
    expect(sanitizeScene(baseScene({ cards })).cards).toEqual([]);
  });

  it('caps the number of cards', () => {
    const cards = Array.from({ length: SCENE_LIMITS.maxCards + 10 }, (_, i) => ({ type: 'feature', text: `F${i}` }));
    expect(sanitizeScene(baseScene({ cards })).cards).toHaveLength(SCENE_LIMITS.maxCards);
  });

  it('treats a non-array cards value as empty', () => {
    const cards = { 0: { type: 'feature' } } as unknown as SceneData['cards'];
    expect(sanitizeScene(baseScene({ cards })).cards).toEqual([]);
  });

  it('truncates overlong headings instead of dropping them', () => {
    const title = 'T'.repeat(SCENE_LIMITS.maxHeadingChars + 50);
    expect(sanitizeScene(baseScene({ title })).title).toHaveLength(SCENE_LIMITS.maxHeadingChars);
  });

  it('drops scalar fields of the wrong type', () => {
    const scene = baseScene({
      title: { toString: 'x' } as unknown as string,
      layout: 42 as unknown as string,
      maxRows: 1e9,
      context: 'evil' as SceneData['context'],
    });
    const result = sanitizeScene(scene);
    expect(result.title).toBeUndefined();
    expect(result.layout).toBeUndefined();
    expect(result.maxRows).toBeUndefined();
    expect(result.context).toBeUndefined();
  });

  it.each(['https://tracker.example.com/p.gif', '//tracker.example.com/p.gif', 'javascript:alert(1)'])(
    'drops remote or scripted image %j',
    (image) => {
      expect(sanitizeScene(baseScene({ image })).image).toBeUndefined();
    },
  );

  it('filters and caps follow-up questions', () => {
    const followupQuestions = [
      'Valid?',
      '',
      'q'.repeat(SCENE_LIMITS.maxHeadingChars + 1),
      7 as unknown as string,
      ...Array.from({ length: SCENE_LIMITS.maxFollowups + 5 }, (_, i) => `Q${i}`),
    ];
    const result = sanitizeScene(baseScene({ followupQuestions })).followupQuestions!;
    expect(result[0]).toBe('Valid?');
    expect(result).toHaveLength(SCENE_LIMITS.maxFollowups);
    expect(result.every((q) => typeof q === 'string' && q.length > 0)).toBe(true);
  });

  it('replaces an invalid id', () => {
    expect(sanitizeScene(baseScene({ id: '' })).id).toMatch(/^scene-\d+$/);
  });
});
