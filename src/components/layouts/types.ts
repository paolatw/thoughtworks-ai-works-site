import type { CardDef } from '@/types/cards';

/**
 * LayoutProps — The contract every custom layout component must accept.
 *
 * A layout receives ALL the scene data and renders the full content area.
 * It can use the cards array however it wants (or ignore it entirely and
 * use custom fields via the `meta` bag).
 *
 * Layouts replace GridView — they are NOT cards inside a grid.
 */
export interface LayoutProps {
    cards: CardDef[];
    badge?: string;
    layout?: string;
    maxRows?: number;
    title?: string;
    subtitle?: string;
    followupQuestions?: string[];
    meta?: Record<string, string>;
}
