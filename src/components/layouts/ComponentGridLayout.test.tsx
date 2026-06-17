import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockTellAgent = vi.fn();

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { ComponentGridLayout } from './ComponentGridLayout';

describe('ComponentGridLayout', () => {
  const mockComponents = [
    { type: 'component' as const, title: 'Reverse engineering', description: 'Legacy extraction with analysis' },
    { type: 'component' as const, title: 'Forward engineering', description: 'AI-assisted code generation' },
    { type: 'component' as const, title: 'Control Plane', description: 'Governance and security' },
  ];

  beforeEach(() => {
    mockTellAgent.mockClear();
    vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => {
      const store = { tellAgent: mockTellAgent };
      return selector(store);
    });
  });

  it('renders title and subtitle', () => {
    render(
      <ComponentGridLayout
        cards={mockComponents}
        title="Explore AI/works components"
        subtitle="The key components driving AI/works"
      />,
    );

    expect(screen.getByText('Explore AI/works components')).toBeInTheDocument();
    expect(screen.getByText('The key components driving AI/works')).toBeInTheDocument();
  });

  it('renders all component cards with titles and descriptions', () => {
    render(
      <ComponentGridLayout cards={mockComponents} title="Test" />,
    );

    expect(screen.getByText('Reverse engineering')).toBeInTheDocument();
    expect(screen.getByText('Legacy extraction with analysis')).toBeInTheDocument();
    expect(screen.getByText('Forward engineering')).toBeInTheDocument();
    expect(screen.getByText('Control Plane')).toBeInTheDocument();
  });

  it('calls tellAgent when a card is clicked', () => {
    render(
      <ComponentGridLayout cards={mockComponents} title="Test" />,
    );

    fireEvent.click(screen.getByText('Reverse engineering'));
    expect(mockTellAgent).toHaveBeenCalledWith('Tell me more about Reverse engineering');
  });

  it('filters out non-component cards', () => {
    const mixed = [
      ...mockComponents,
      { type: 'section' as const, heading: 'Hidden Section', summary: 'Nope', body: '' },
    ];

    render(
      <ComponentGridLayout cards={mixed} title="Test" />,
    );

    expect(screen.queryByText('Hidden Section')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });
});
