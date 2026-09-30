'use client';

import { useEffect } from 'react';
import { explicitContextFromSearch } from '@/lib/urlContext';

const PRODUCT_NAME_BY_CONTEXT = {
  aiworks: 'AI/works',
  agentworks: 'Agent/works',
} as const;

const META_DESCRIPTION_BY_CONTEXT = {
  aiworks:
    "Meet Catherine, your AI guide to Thoughtworks AI/works — explore capabilities, ask questions, and see what's possible.",
  agentworks:
    "Meet Catherine, your AI guide to Thoughtworks Agent/works — explore capabilities, ask questions, and see what's possible.",
} as const;

const TITLE_BY_CONTEXT = {
  aiworks: 'Ask Catherine: Your AI/works™ AI Guide | Thoughtworks',
  agentworks: 'Ask Catherine: Your Agent/works™ AI Guide | Thoughtworks',
} as const;

// layout.tsx's `metadata` export is resolved once at build time (this is a
// static export — output: 'export' — so there's no server request to read
// ?context= from). When a visitor arrives via an explicit ?context= link,
// override the tab title and meta description/OG tags to match. Leave them
// untouched when no context param was given, so the default Agent/works
// metadata baked in at build time stands. In practice only ?context=aiworks
// produces a visible change, since agentworks matches the build-time default.
export function MetadataSync() {
  useEffect(() => {
    const explicitContext = explicitContextFromSearch(window.location.search);
    if (!explicitContext) return;

    const productName = PRODUCT_NAME_BY_CONTEXT[explicitContext];
    const description = META_DESCRIPTION_BY_CONTEXT[explicitContext];

    document.title = TITLE_BY_CONTEXT[explicitContext];
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', `Welcome to ${productName}`);
    document
      .querySelector('meta[property="og:description"]')
      ?.setAttribute('content', `Meet Catherine, your AI guide to Thoughtworks ${productName}.`);
  }, []);

  return null;
}
