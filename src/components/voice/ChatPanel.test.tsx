import { describe, it, expect } from 'vitest';
import { mergeSpokenTurns } from './ChatPanel';
import type { TranscriptEntry } from '@/lib/stores/voice-session-store';

const entry = (id: string, text: string, extra: Partial<TranscriptEntry> = {}): TranscriptEntry => ({
  id,
  text,
  participant: 'user',
  participantName: 'Visitor',
  timestamp: new Date(0),
  isFinal: true,
  isAgent: false,
  ...extra,
});

describe('mergeSpokenTurns', () => {
  it('joins adjacent segments of the same spoken turn into one bubble', () => {
    const merged = mergeSpokenTurns([
      entry('SG_1', 'Hi there. So I have some issues', { turnId: 'SG_1' }),
      entry('SG_2', 'trying to understand the sentences.', { turnId: 'SG_1' }),
      entry('SG_3', 'every time you say agent works.', { turnId: 'SG_1' }),
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      id: 'SG_1',
      text: 'Hi there. So I have some issues trying to understand the sentences. every time you say agent works.',
    });
  });

  it('keeps different turns and untagged (typed) messages separate', () => {
    const merged = mergeSpokenTurns([
      entry('SG_1', 'What is AI/works?', { turnId: 'SG_1' }),
      entry('a1', 'AI/works is a platform.', { participant: 'agent', isAgent: true }),
      entry('SG_2', 'And Agent/works?', { turnId: 'SG_2' }),
      entry('typed-1', 'Tell me more'),
      entry('typed-2', 'About pricing'),
    ]);

    expect(merged.map((t) => t.text)).toEqual([
      'What is AI/works?',
      'AI/works is a platform.',
      'And Agent/works?',
      'Tell me more',
      'About pricing',
    ]);
  });
});
