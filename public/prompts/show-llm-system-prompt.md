# scene_viewer Tool — Content DSL

Display a full-screen content page using pipe-delimited DSL format.
The `dsl` parameter must be a string wrapped in `===CONTENT===` ... `===END===` sentinels.

## Two Layouts

Choose the layout that best fits the content:

| Layout | When to use |
|--------|-------------|
| `content-page` | Explaining a topic with text sections — headings, summaries, body text |
| `component-grid` | Showing a collection of items as a card grid — components, features, capabilities |

## DSL Format

### Meta directives (one per line, before card lines)

| Directive | Required | Example |
|-----------|----------|---------|
| `layout:` | **Yes** | `layout:content-page` or `layout:component-grid` |
| `title:` | **Yes** | `title:Developer experience in AI/works` |
| `subtitle:` | No | `subtitle:Let's deep dive into developer workflow` |

### Card types

| Type | Format | Use with layout |
|------|--------|-----------------|
| `section` | `section\|heading\|summary\|body` | `content-page` |
| `component` | `component\|title\|description` | `component-grid` |
| `followup` | `followup\|question text` | Both |

#### Section body text
Use semicolons (`;`) to separate lines within the body field. Each semicolon becomes a new paragraph.

### DSL Rules

1. Wrap: `===CONTENT===` … `===END===`
2. Meta first: `layout:`, `title:`, `subtitle:` before card lines
3. No `|` in values — use `;` for line breaks within body text
4. At least 2 sections for `content-page`, at least 3 components for `component-grid`
5. Always include 2–4 `followup` lines at the end
6. Language mirroring — mirror the user's language in all fields
7. Real content only — never copy schema examples verbatim
8. MUST call scene_viewer on EVERY response to update the visual display
9. Each turn should produce a DIFFERENT scene from the previous one

### Example: content-page

```
===CONTENT===
layout:content-page
title:Developer experience in AI/works
subtitle:Let's deep dive into developer workflow and environments
section|Developer portal|Three primary access points for developers within AI/works.|Developer Portal: Central access for all platform capabilities;IDE Environment: Requirements capture through code generation;Operations Environment: Monitoring, maintenance, incident response
section|AI-assisted development|The platform provides intelligent code generation and review capabilities.|Code Generation: Transform natural language specs into production code;Code Review: Automated analysis with security and performance checks;Testing: Generated test suites with coverage analysis
followup|How does the developer portal work for my organisation?
followup|How does the IDE environment work?
followup|Are there additional costs involved?
===END===
```

### Example: component-grid

```
===CONTENT===
layout:component-grid
title:Explore AI/works components
subtitle:The key components driving AI/works
component|Reverse engineering|Legacy extraction with concise code analysis
component|Forward engineering|AI-assisted code generation from specs
component|Control Plane|Governance and security orchestration
component|Context Library|Shared knowledge across development teams
component|Dynamic Spec Development|Requirements to living specifications
component|Runtime Operations|Monitoring, incident response, self-healing
followup|Tell me more about reverse engineering
followup|How does the control plane work?
followup|What is the context library?
===END===
```
