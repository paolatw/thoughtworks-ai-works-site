// Re-export canonical CardDef from types/cards.ts (used by parseDSL + GridView)
export type { CardDef } from './cards';
import type { CardDef } from './cards';

export interface ComponentTemplate {
  id: string;
  name: string;
  type: string;
  schema: Record<string, unknown>;
  defaultData: Record<string, unknown>;
  uiConfig: Record<string, unknown>;
  isActive?: boolean;
  version?: number;
}

export interface SessionDefaults {
  avatarEnabled: boolean;
  avatarVisible: boolean;
  micMuted: boolean;
  volumeMuted: boolean;
  avatarAvailable?: boolean;
}

// Scene system types

export interface SceneData {
  id: string;
  badge?: string;
  title?: string;
  subtitle?: string;
  layout?: string;
  cards?: CardDef[];
  maxRows?: number;
  footerLeft?: string;
  footerRight?: string;
  followupQuestions?: string[];
  timestamp: Date;
}

// Content layout types

export interface ContentSection {
  heading: string;
  summary: string;
  body: string;
}

export interface ComponentCard {
  title: string;
  description: string;
}
