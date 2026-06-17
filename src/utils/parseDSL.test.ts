import { describe, it, expect } from 'vitest';
import { parseDSL } from './parseDSL';

describe('parseDSL', () => {
  describe('===CONTENT=== sentinel', () => {
    it('parses a complete content-page DSL block', () => {
      const dsl = `
===CONTENT===
layout:content-page
title:Developer experience in AI/works
subtitle:Let's deep dive into developer workflow
section|Developer portal|Three primary access points.|Portal: Central access;IDE: Code generation;Ops: Monitoring
section|AI-assisted dev|Intelligent code generation.|Code Gen: NL to code;Review: Automated analysis
followup|How does the developer portal work?
followup|Are there additional costs?
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.layout).toBe('content-page');
      expect(result.title).toBe('Developer experience in AI/works');
      expect(result.subtitle).toBe("Let's deep dive into developer workflow");
      expect(result.cards).toHaveLength(2);
      expect(result.cards[0]).toMatchObject({
        type: 'section',
        heading: 'Developer portal',
        summary: 'Three primary access points.',
      });
      expect(result.cards[1]).toMatchObject({
        type: 'section',
        heading: 'AI-assisted dev',
      });
      expect(result.followupQuestions).toEqual([
        'How does the developer portal work?',
        'Are there additional costs?',
      ]);
    });
  });

  describe('===CARDS=== sentinel (legacy)', () => {
    it('still works with the legacy sentinel', () => {
      const dsl = `
===CARDS===
layout:1-2
badge:CTO Briefing
stat|Uptime|94.3%|down|bad|—|—
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.layout).toBe('1-2');
      expect(result.badge).toBe('CTO Briefing');
      expect(result.cards).toHaveLength(1);
      expect(result.cards[0].type).toBe('stat');
    });
  });

  describe('section card type', () => {
    it('parses section|heading|summary|body correctly', () => {
      const dsl = `
===CONTENT===
layout:content-page
title:Test
section|My Heading|My Summary|Line one;Line two;Line three
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.cards).toHaveLength(1);
      const section = result.cards[0] as any;
      expect(section.type).toBe('section');
      expect(section.heading).toBe('My Heading');
      expect(section.summary).toBe('My Summary');
      expect(section.body).toBe('Line one;Line two;Line three');
    });

    it('handles missing optional fields gracefully', () => {
      const dsl = `
===CONTENT===
layout:content-page
title:Test
section|Heading Only|—|—
===END===
      `;

      const result = parseDSL(dsl);
      const section = result.cards[0] as any;
      expect(section.heading).toBe('Heading Only');
      expect(section.summary).toBe('');
      expect(section.body).toBe('');
    });
  });

  describe('component card type', () => {
    it('parses component|title|description correctly', () => {
      const dsl = `
===CONTENT===
layout:component-grid
title:Explore components
component|Reverse engineering|Legacy extraction with analysis
component|Forward engineering|AI-assisted code generation
component|Control Plane|Governance and security
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.layout).toBe('component-grid');
      expect(result.cards).toHaveLength(3);
      expect(result.cards[0]).toMatchObject({
        type: 'component',
        title: 'Reverse engineering',
        description: 'Legacy extraction with analysis',
      });
      expect(result.cards[2]).toMatchObject({
        type: 'component',
        title: 'Control Plane',
        description: 'Governance and security',
      });
    });
  });

  describe('followup lines', () => {
    it('collects followup lines into followupQuestions, not cards', () => {
      const dsl = `
===CONTENT===
layout:content-page
title:Test
section|Heading|Summary|Body
followup|Question one?
followup|Question two?
followup|Question three?
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.cards).toHaveLength(1);
      expect(result.cards[0].type).toBe('section');
      expect(result.followupQuestions).toHaveLength(3);
      expect(result.followupQuestions).toEqual([
        'Question one?',
        'Question two?',
        'Question three?',
      ]);
    });

    it('returns undefined followupQuestions when no followup lines exist', () => {
      const dsl = `
===CONTENT===
layout:content-page
title:Test
section|Heading|Summary|Body
===END===
      `;

      const result = parseDSL(dsl);
      expect(result.followupQuestions).toBeUndefined();
    });
  });

  describe('semicolon body text', () => {
    it('preserves semicolons in section body as-is', () => {
      const dsl = `
===CONTENT===
layout:content-page
title:Test
section|Dev Portal|Summary|Portal: Central access;IDE: Code gen;Ops: Monitoring
===END===
      `;

      const result = parseDSL(dsl);
      const section = result.cards[0] as any;
      expect(section.body).toBe('Portal: Central access;IDE: Code gen;Ops: Monitoring');
    });
  });

  describe('mixed legacy + content directives', () => {
    it('parses title and subtitle alongside legacy card types', () => {
      const dsl = `
===CARDS===
layout:1-2
title:Dashboard Title
subtitle:Dashboard Subtitle
stat|Revenue|$4.2M|up|good|Q1 Total|+12%
metric-list|Health Metrics
metric|API Success|99.2%|—|good
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.layout).toBe('1-2');
      expect(result.title).toBe('Dashboard Title');
      expect(result.subtitle).toBe('Dashboard Subtitle');
      expect(result.cards).toHaveLength(2);
      expect(result.cards[0].type).toBe('stat');
      expect(result.cards[1].type).toBe('metric-list');
    });
  });

  describe('edge cases', () => {
    it('handles empty string input', () => {
      const result = parseDSL('');
      expect(result.cards).toEqual([]);
      expect(result.layout).toBeUndefined();
      expect(result.title).toBeUndefined();
    });

    it('handles input with no sentinels', () => {
      const dsl = `
layout:content-page
title:No Sentinels
section|Heading|Summary|Body
      `;

      const result = parseDSL(dsl);
      expect(result.layout).toBe('content-page');
      expect(result.title).toBe('No Sentinels');
      expect(result.cards).toHaveLength(1);
    });

    it('ignores comment lines starting with #', () => {
      const dsl = `
===CONTENT===
layout:content-page
# This is a comment
title:Test
section|Heading|Summary|Body
===END===
      `;

      const result = parseDSL(dsl);
      expect(result.title).toBe('Test');
      expect(result.cards).toHaveLength(1);
    });

    it('handles case-insensitive sentinels', () => {
      const dsl = `
===content===
layout:content-page
title:Case Test
section|H|S|B
===end===
      `;

      const result = parseDSL(dsl);
      expect(result.title).toBe('Case Test');
      expect(result.cards).toHaveLength(1);
    });
  });
});
