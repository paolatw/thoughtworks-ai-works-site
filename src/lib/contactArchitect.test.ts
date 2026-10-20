import { describe, it, expect } from 'vitest';
import { isContactOnlyScene } from './contactArchitect';

describe('isContactOnlyScene', () => {
  it('is false for a scene with no cards', () => {
    expect(isContactOnlyScene([])).toBe(false);
    expect(isContactOnlyScene(undefined)).toBe(false);
    expect(isContactOnlyScene(null)).toBe(false);
  });

  it('is true when the only card is the contact card', () => {
    expect(isContactOnlyScene([{ type: 'contact', text: 'Contact a Thoughtworks architect' }])).toBe(true);
  });

  it('is true for the legacy reserved query literal', () => {
    expect(isContactOnlyScene([{ type: 'feature', text: 'Talk to us', query: 'contact:architect' }])).toBe(true);
  });

  it('is false when the contact card sits alongside other cards', () => {
    expect(
      isContactOnlyScene([
        { type: 'feature', text: 'Agents retain relevant information across tasks', query: 'How do agents retain information?' },
        { type: 'contact', text: 'Connect with a Thoughtworks architect' },
      ]),
    ).toBe(false);
  });
});
