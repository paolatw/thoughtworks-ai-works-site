'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { registerSiteFunctions } from '@/site-functions/register';
import { explicitContextFromSearch, resolveContextFromSearch } from '@/lib/urlContext';
import { resolveAgentNavigation } from '@/lib/safeUrl';

interface VoiceSessionProviderProps {
  children: React.ReactNode;
}

const PRODUCT_NAME_BY_CONTEXT = {
  aiworks: 'AI/works',
  agentworks: 'Agent/works',
} as const;

// Safari freezes a page into its back/forward cache (Back/Forward) and cancels
// any image load still in flight at that moment — without retrying on restore.
// Ending a session re-renders the landing screen with brand-new <img> elements
// (logos, footer), and that happens right as the page freezes, so they come back
// as broken alt-text boxes. A cancelled/failed image reports complete === true
// with naturalWidth === 0; re-assigning its src makes the browser fetch it again.
export function reloadBrokenImages(root: ParentNode = document) {
  root.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src');
    if (src && img.complete && img.naturalWidth === 0) {
      img.removeAttribute('src');
      img.setAttribute('src', src);
    }
  });
}

export function VoiceSessionProvider({ children }: VoiceSessionProviderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const disconnect = useVoiceSessionStore((state) => state.disconnect);
  const preWarm = useVoiceSessionStore((state) => state.preWarm);
  const sessionState = useVoiceSessionStore((state) => state.sessionState);
  const agentParticipant = useVoiceSessionStore((state) => state.agentParticipant);
  const activeContext = useVoiceSessionStore((state) => state.activeContext);
  const pushToTalkRef = useRef(false);
  const contextHintSentRef = useRef(false);
  const lastInformedContextRef = useRef<keyof typeof PRODUCT_NAME_BY_CONTEXT | null>(null);

  // Initialize dark theme on mount
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
  }, []);

  // Pre-warm the LiveKit room on page load.
  useEffect(() => {
    preWarm();
  }, [preWarm]);

  // Tell the agent up front which platform is active so it skips the "which
  // platform" clarifying question on the visitor's first turn — either the
  // platform explicitly requested via ?context=aiworks / ?context=agentworks,
  // or the site's default (Agent/works) when no context param is present —
  // see speak/show-llm-system-prompt.md.
  useEffect(() => {
    if (sessionState !== 'connected') {
      contextHintSentRef.current = false;
      lastInformedContextRef.current = null;
      return;
    }
    if (contextHintSentRef.current || !agentParticipant) return;

    contextHintSentRef.current = true;
    const explicitContext = explicitContextFromSearch(window.location.search);
    const initialContext = explicitContext ?? resolveContextFromSearch(window.location.search);
    lastInformedContextRef.current = initialContext;
    const productName = PRODUCT_NAME_BY_CONTEXT[initialContext];
    const message = explicitContext
      ? `The visitor arrived via a direct link to ${productName}. Treat ${productName} as the already-established active product for this conversation — do not ask which platform they want.`
      : `No product was specified in the URL the visitor arrived on. Default to ${productName} as the already-established active product for this conversation — do not ask which platform they want unless the visitor's own words unambiguously indicate the other platform.`;

    useVoiceSessionStore.getState().informAgent(message);
  }, [sessionState, agentParticipant]);

  // The note above is the only "already-established product" signal the agent
  // gets, and it's sent once at connect. Without an update, a later ambiguous
  // follow-up (e.g. "Control Plane" after an AI/works turn) resolves against
  // that stale note — especially when ShowLLM never rendered the earlier turn
  // itself and so has no AI/works decision of its own in history. Re-inform
  // the agent whenever the site's active product changes.
  useEffect(() => {
    if (sessionState !== 'connected' || !contextHintSentRef.current || !activeContext) return;
    if (activeContext === lastInformedContextRef.current) return;

    lastInformedContextRef.current = activeContext;
    const productName = PRODUCT_NAME_BY_CONTEXT[activeContext];
    useVoiceSessionStore.getState().informAgent(
      `The active product is now ${productName}, established by the visitor's previous turn. Treat ${productName} as the already-established active product from here on — this replaces any earlier note about which product is active. Keep answering and rendering scenes about ${productName} for follow-ups that don't unambiguously name the other platform.`
    );
  }, [activeContext, sessionState]);

  // Listen for agent navigation commands
  useEffect(() => {
    const handleAgentNavigate = (event: CustomEvent) => {
      const { page, params } = event.detail ?? {};

      // The target comes from LLM output — only follow allowlisted in-app routes.
      const url = resolveAgentNavigation(page, params);
      if (!url) {
        console.warn('[navigate] Blocked agent navigation to non-allowlisted target');
        return;
      }

      const { sceneActive, clearScene, informAgent } = useVoiceSessionStore.getState();
      if (sceneActive) {
        clearScene();
      }

      router.push(url);
      informAgent(`User navigated to ${url}. The scene has been dismissed.`);
    };

    window.addEventListener('agent-navigate', handleAgentNavigate as EventListener);

    return () => {
      window.removeEventListener('agent-navigate', handleAgentNavigate as EventListener);
    };
  }, [router]);

  // Inform agent when user navigates while scene is active
  useEffect(() => {
    const { sceneActive, clearScene, informAgent, sessionState } = useVoiceSessionStore.getState();

    if (sceneActive && sessionState === 'connected') {
      clearScene();
      informAgent(`User navigated to ${pathname}. The scene has been dismissed.`);
    }
  }, [pathname]);

  // Register site functions on window.__siteFunctions
  useEffect(() => {
    registerSiteFunctions();
  }, []);

  // ── Keyboard shortcuts ──
  // SHIFT+M  → toggle mic mute
  // SHIFT+A  → toggle avatar visibility
  // SHIFT+V  → toggle volume (output mute)
  // SHIFT+S  → toggle chat sidebar
  // SPACE    → push-to-talk (hold to unmute while muted)
  const isTextInputFocused = useCallback(() => {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName.toLowerCase();
    return (
      tag === 'input' ||
      tag === 'textarea' ||
      (el as HTMLElement).isContentEditable
    );
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTextInputFocused()) return;

      const { sessionState, isMuted, toggleMute, toggleVolume, toggleAvatarVisible, toggleChatPanel } =
        useVoiceSessionStore.getState();
      if (sessionState !== 'connected') return;

      // SHIFT + key shortcuts
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        switch (e.key.toUpperCase()) {
          case 'M':
            e.preventDefault();
            toggleMute();
            return;
          case 'A':
            e.preventDefault();
            toggleAvatarVisible();
            return;
          case 'V':
            e.preventDefault();
            toggleVolume();
            return;
          case 'S':
            e.preventDefault();
            toggleChatPanel();
            return;
        }
      }

      // SPACEBAR push-to-talk (only when muted, no modifiers)
      if (e.code === 'Space' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (isMuted && !pushToTalkRef.current) {
          e.preventDefault();
          pushToTalkRef.current = true;
          toggleMute(); // unmute
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && pushToTalkRef.current) {
        e.preventDefault();
        pushToTalkRef.current = false;
        const { sessionState, toggleMute } = useVoiceSessionStore.getState();
        if (sessionState === 'connected') {
          toggleMute(); // re-mute
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isTextInputFocused]);

  // Cleanup on unmount (app close)
  useEffect(() => {
    const handleBeforeUnload = () => {
      disconnect();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [disconnect]);

  // Restore from the back/forward cache: re-fetch images whose load was cancelled
  // while the page froze (see reloadBrokenImages). Run once immediately and once
  // shortly after, to catch images React commits just after the page thaws.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      reloadBrokenImages();
      timer = setTimeout(reloadBrokenImages, 1000);
    };

    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return <>{children}</>;
}
