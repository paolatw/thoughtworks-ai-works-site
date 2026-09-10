/**
 * Layout Registry
 *
 * Custom layouts are full-page renderers that replace GridView entirely.
 * They receive the same SceneData (cards, badge, title, etc.) but can
 * arrange content however they want — hero sections, split panes, forms,
 * landing pages, etc.
 *
 * To use a custom layout, the DSL sets LAYOUT|layout:<name>
 * e.g. LAYOUT|layout:hero or LAYOUT|layout:split-detail
 *
 * GridView grid layouts (2x3, 1-2-3, v:2-1, m:hero-sidebar) still work
 * and are handled by GridView as before.
 */

import type { LayoutProps } from './types';
import { HeroLayout } from './HeroLayout';
import { ComponentsOverviewLayout } from './ComponentsOverviewLayout';
import { ComponentDetailLayout } from './ComponentDetailLayout';
import { DetailNoImageLayout } from './DetailNoImageLayout';
// ── Layout Map ──────────────────────────────────────────────────────────────
// Maps layout name → React component. Add new layouts here.
// Names are kebab-case, matched case-insensitively.

export const LAYOUT_MAP: Record<string, React.FC<LayoutProps>> = {
    'hero': HeroLayout,
    'components-overview': ComponentsOverviewLayout,  // Figma 1043-6782 — component grid
    'component-detail': ComponentDetailLayout,        // Figma 1043-6097 — image + feature pills
    'detail-no-image': DetailNoImageLayout,           // Figma 6498-1645 — feature pills, no image (Agent/works only)
};

export type { LayoutProps } from './types';
