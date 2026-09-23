import { describe, it, expect } from 'vitest';
import { parseDSL } from './parseDSL';

describe('parseDSL', () => {
  // ===CARDS=== is the ONLY supported sentinel. The directives below
  // (layout:/title:/subtitle:/section/component/feature/followup) are all valid
  // *inside* a ===CARDS=== block — they drive the components-overview /
  // component-detail layouts.
  describe('===CARDS=== sentinel', () => {
    it('parses a complete content/section DSL block', () => {
      const dsl = `
===CARDS===
layout:content-page
title:Developer Portal in AI/works
subtitle:Let's deep dive into developer workflow
section|Developer portal|Three primary access points.|Portal: Central access;IDE: Code generation;Ops: Monitoring
section|AI-assisted dev|Intelligent code generation.|Code Gen: NL to code;Review: Automated analysis
followup|How does the developer portal work?
followup|Are there additional costs?
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.layout).toBe('content-page');
      expect(result.title).toBe('Developer Portal in AI/works');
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

    it('parses a standard glass-card block', () => {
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

  describe('context: directive', () => {
    it('parses a valid context value', () => {
      const dsl = `
===CARDS===
layout:component-detail
badge:Agent/works
context:agentworks
title:What is Agent/works?
feature|Wraps every execution in an enforcement layer|—
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.context).toBe('agentworks');
    });

    it('ignores an unrecognized context value', () => {
      const dsl = `
===CARDS===
layout:component-detail
badge:Developer Portal
context:something-else
title:Developer Portal
feature|Central developer portal for all capabilities|—
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.context).toBeUndefined();
    });

    it('leaves context undefined when the directive is absent', () => {
      const dsl = `
===CARDS===
layout:components-overview
badge:Two Platforms
title:Which platform would you like to explore?
component|AI/works™|Build software with AI assistance|—|Tell me about AI/works
component|Agent/works|Govern and run AI agents safely|—|Tell me about Agent/works
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.context).toBeUndefined();
    });
  });

  describe('section card type', () => {
    it('parses section|heading|summary|body correctly', () => {
      const dsl = `
===CARDS===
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
===CARDS===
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
    it('parses component|name|description|image|query correctly', () => {
      const dsl = `
===CARDS===
layout:components-overview
title:Explore components
component|Reverse engineering|Legacy extraction with analysis|—|Show me reverse engineering
component|Forward engineering|AI-assisted code generation|—|Show me forward engineering
component|Control Plane|Governance and security|—|Show me the control plane
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.layout).toBe('components-overview');
      expect(result.cards).toHaveLength(3);
      expect(result.cards[0]).toMatchObject({
        type: 'component',
        name: 'Reverse engineering',
        desc: 'Legacy extraction with analysis',
        query: 'Show me reverse engineering',
      });
      expect(result.cards[2]).toMatchObject({
        type: 'component',
        name: 'Control Plane',
        desc: 'Governance and security',
      });
    });
  });

  describe('contact card type', () => {
    it('parses contact|label into a dedicated contact card, not a feature/component with a query', () => {
      const dsl = `
===CARDS===
layout:component-detail
title:Some capability
feature|Does a thing|Show me the thing
contact|Talk to a Thoughtworks architect for a deeper briefing
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.cards).toHaveLength(2);
      expect(result.cards[1]).toMatchObject({
        type: 'contact',
        text: 'Talk to a Thoughtworks architect for a deeper briefing',
        name: 'Talk to a Thoughtworks architect for a deeper briefing',
      });
      expect(result.cards[1].query).toBeUndefined();
    });

    it('falls back to a default label when contact| has no field', () => {
      const dsl = `
===CARDS===
layout:component-detail
title:Some capability
contact|
===END===
      `;

      const result = parseDSL(dsl);

      expect(result.cards[0]).toMatchObject({ type: 'contact', text: 'Contact a Thoughtworks architect' });
    });
  });

  describe('followup lines', () => {
    it('collects followup lines into followupQuestions, not cards', () => {
      const dsl = `
===CARDS===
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
===CARDS===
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
===CARDS===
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

  describe('title + subtitle alongside glass cards', () => {
    it('parses title and subtitle alongside standard card types', () => {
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
===CARDS===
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
===cards===
layout:content-page
title:Case Test
section|H|S|B
===end===
      `;

      const result = parseDSL(dsl);
      expect(result.title).toBe('Case Test');
      expect(result.cards).toHaveLength(1);
    });

    it('does NOT treat ===CONTENT=== as a start sentinel but still degrades gracefully', () => {
      // ===CONTENT=== is no longer a sentinel. With no start sentinel found, the
      // parser falls back to parsing the whole string; the stray ===CONTENT=== /
      // ===END=== lines are skipped as unknown types, and the body still parses.
      const dsl = `
===CONTENT===
layout:content-page
title:Legacy Block
section|Heading|Summary|Body
===END===
      `;

      const result = parseDSL(dsl);
      expect(result.title).toBe('Legacy Block');
      expect(result.cards).toHaveLength(1);
      expect(result.cards[0].type).toBe('section');
    });
  });
});
