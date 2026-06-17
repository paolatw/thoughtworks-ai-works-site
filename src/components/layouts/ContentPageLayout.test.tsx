import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ContentPageLayout } from './ContentPageLayout';

describe('ContentPageLayout', () => {
  const mockSections = [
    {
      type: 'section' as const,
      heading: 'Developer portal',
      summary: 'Three primary access points for developers.',
      body: 'Portal: Central access;IDE: Code generation;Ops: Monitoring',
    },
    {
      type: 'section' as const,
      heading: 'AI-assisted development',
      summary: 'Intelligent code generation and review.',
      body: 'Code Gen: NL to code;Review: Automated analysis',
    },
  ];

  it('renders title and subtitle', () => {
    render(
      <ContentPageLayout
        cards={mockSections}
        title="Developer experience in AI/works"
        subtitle="Deep dive into developer workflow"
      />,
    );

    expect(screen.getByText('Developer experience in AI/works')).toBeInTheDocument();
    expect(screen.getByText('Deep dive into developer workflow')).toBeInTheDocument();
  });

  it('renders section headings and summaries', () => {
    const singleSection = [
      {
        type: 'section' as const,
        heading: 'Portal heading',
        summary: 'Portal summary text.',
        body: 'Body line one',
      },
    ];

    render(
      <ContentPageLayout cards={singleSection} title="Test" />,
    );

    expect(screen.getByText('Portal heading')).toBeInTheDocument();
    expect(screen.getByText('Portal summary text.')).toBeInTheDocument();
  });

  it('splits semicolons in body into separate paragraphs', () => {
    const sectionWithSemicolons = [
      {
        type: 'section' as const,
        heading: 'Heading',
        summary: 'Summary',
        body: 'Line A;Line B;Line C',
      },
    ];

    render(
      <ContentPageLayout cards={sectionWithSemicolons} title="Test" />,
    );

    expect(screen.getByText('Line A')).toBeInTheDocument();
    expect(screen.getByText('Line B')).toBeInTheDocument();
    expect(screen.getByText('Line C')).toBeInTheDocument();
  });

  it('filters out non-section cards', () => {
    const mixed = [
      ...mockSections,
      { type: 'component' as const, title: 'Should not render', description: 'Nope' },
    ];

    render(
      <ContentPageLayout cards={mixed} title="Test" />,
    );

    expect(screen.queryByText('Should not render')).not.toBeInTheDocument();
  });

  it('renders nothing for title/subtitle when both are absent', () => {
    const { container } = render(
      <ContentPageLayout cards={mockSections} />,
    );

    const h1 = container.querySelector('h1');
    expect(h1).toBeNull();
  });
});
