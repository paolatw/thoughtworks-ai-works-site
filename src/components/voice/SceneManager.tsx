'use client';

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { LAYOUT_MAP } from '@/components/layouts';
import { BackNav } from '@/components/voice/BackNav';
import { PageFooter } from '@/components/shared/PageFooter';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useScrollThumb } from '@/hooks/useScrollThumb';
import { useMinHeightFloor } from '@/hooks/useMinHeightFloor';

/**
 * SceneManager — Renders the current scene as the main page content.
 *
 * This is NOT an overlay. The scene IS the page content (minus the chat sidebar).
 * When no scene is active, this renders nothing and the static page content shows.
 * When a scene is set, it replaces the main content area.
 * When the session disconnects, the last scene remains visible.
 * There is no close button — scenes persist until replaced.
 *
 * Layout resolution — ONLY THESE LAYOUTS ARE ALLOWED:
 *   - layout:components-overview → tappable component grid (Layout A)
 *   - layout:component-detail    → big image + feature pills (Layout B,
 *     AI/works only — see SUBSTITUTE_LAYOUT_FOR_CONTEXT below)
 *   - layout:detail-no-image     → feature pills, no image (Agent/works only —
 *     see CONTEXT_ONLY_LAYOUTS below)
 * The legacy glass-card GridView ("Layout C") is intentionally NOT rendered.
 * If the model emits `component-detail` OR `components-overview` for a scene
 * that itself declares `context:agentworks`, it is substituted with
 * `detail-no-image` — once Agent/works is the resolved active product, it
 * never renders an image (component-detail) or a tile grid
 * (components-overview), even for a single named capability or a "set of
 * things" answer (see SUBSTITUTE_LAYOUT_FOR_CONTEXT). This substitution keys
 * off the scene's OWN declared context, not the sticky activeContext fallback
 * used elsewhere in this file — the two-product picker and off-topic decline
 * scenes render `components-overview` without declaring any context (see
 * §0.5 of the prompt) and must keep rendering as a grid even when the sticky
 * context happens to be agentworks.
 * If the model emits any other unsupported layout (or glass cards), we
 * coerce the scene to one of the default layouts based on context and card
 * types present (see below).
 */

// Allowlist: the only layouts that may ever render.
const ALLOWED_LAYOUTS = new Set(['components-overview', 'component-detail', 'detail-no-image']);

// `detail-no-image` drops the AI/works component detail page image column, so
// it exists to render Agent/works scenes that don't focus on one component —
// enforced here too (not just in the prompt) so a mis-tagged scene can never
// render it for AI/works.
const CONTEXT_ONLY_LAYOUTS: Record<string, string> = {
  'detail-no-image': 'agentworks',
};

// Agent/works has no imagery at all, so it never gets an image-bearing
// layout, even for a single named capability (component-detail) or a "set of
// things" answer (components-overview) — enforced here too (not just in the
// prompt) so a model that still emits either for Agent/works can never render
// one for it. Both substitutions apply only when the SCENE ITSELF declares
// context:agentworks (see customLayout below) — never via the sticky
// activeContext fallback, so the context-free two-product picker/decline
// scenes are unaffected.
const SUBSTITUTE_LAYOUT_FOR_CONTEXT: Record<string, Record<string, string>> = {
  'component-detail': { agentworks: 'detail-no-image' },
  'components-overview': { agentworks: 'detail-no-image' },
};

export function SceneManager() {
  const currentScene = useVoiceSessionStore((s) => s.currentScene);
  const activeContext = useVoiceSessionStore((s) => s.activeContext);
  const sceneActive = useVoiceSessionStore((s) => s.sceneActive);
  const tellAgent = useVoiceSessionStore((s) => s.tellAgent);
  const skeletonLayout = useVoiceSessionStore((s) => s.skeletonLayout);
  const isPlatformSidebarOpen = useVoiceSessionStore((s) => s.isPlatformSidebarOpen);
  const setPlatformSidebarOpen = useVoiceSessionStore((s) => s.setPlatformSidebarOpen);
  const sessionState = useVoiceSessionStore((s) => s.sessionState);

  // A scene doesn't always carry its own `context` — the model can omit the
  // `context:` DSL line, or misspell it, which parseDSL silently drops to
  // undefined (see [avatar-context] logs in voice-session-store.ts). Fall
  // back to the store's sticky activeContext (set by the last scene that DID
  // declare one) so a single dropped tag doesn't wrongly disable a
  // context-gated layout or the per-context placeholders in the layouts
  // themselves.
  const effectiveContext = currentScene?.context ?? activeContext ?? undefined;

  const handleAction = useCallback(
    (phrase: string) => {
      tellAgent(phrase);
    },
    [tellAgent],
  );

  // Resolve to ONE of the three allowed layouts (components-overview /
  // component-detail / detail-no-image). The glass-card GridView is never
  // used. If the model sends an unsupported layout (or glass cards), we
  // coerce: an agentworks scene always becomes detail-no-image; otherwise a
  // scene that contains `component` cards becomes the overview grid (Layout
  // A), anything else becomes component-detail (Layout B).
  const customLayout = useMemo(() => {
    const raw = currentScene?.layout;
    const parsedName = (raw ?? '').replace(/^layout:/i, '').toLowerCase().trim();
    // `components-overview` only substitutes when the SCENE ITSELF declares
    // context:agentworks — not via the sticky activeContext fallback, so the
    // context-free two-product picker/decline scenes (which never declare a
    // context) keep rendering as a grid regardless of the sticky context.
    const declaredContext = currentScene?.context;
    const substitute =
      parsedName === 'components-overview'
        ? SUBSTITUTE_LAYOUT_FOR_CONTEXT[parsedName]?.[declaredContext ?? '']
        : effectiveContext
          ? SUBSTITUTE_LAYOUT_FOR_CONTEXT[parsedName]?.[effectiveContext]
          : undefined;
    const name = substitute ?? parsedName;
    const requiredContext = CONTEXT_ONLY_LAYOUTS[name];
    const contextAllowed = !requiredContext || effectiveContext === requiredContext;

    if (ALLOWED_LAYOUTS.has(name) && contextAllowed && LAYOUT_MAP[name]) {
      return LAYOUT_MAP[name];
    }

    if (requiredContext && !contextAllowed) {
      console.warn(
        `[avatar-context] layout "${name}" requires context:${requiredContext} — got`,
        effectiveContext ?? '(none)',
        '— coercing to a default layout instead',
      );
    }

    // Coerce any unsupported layout/glass-card scene (or a context-restricted
    // layout used for the wrong context): agentworks always falls back to
    // detail-no-image (never the image layout or the tile grid); otherwise a
    // scene with `component` cards → the overview grid, else → detail.
    const hasComponentCards = (currentScene?.cards ?? []).some(
      (c) => c.type === 'component',
    );
    const coerced =
      effectiveContext === 'agentworks'
        ? 'detail-no-image'
        : hasComponentCards
          ? 'components-overview'
          : 'component-detail';
    return LAYOUT_MAP[coerced];
  }, [currentScene?.layout, currentScene?.cards, currentScene?.context, effectiveContext]);

  const mainScrollRef = useRef<HTMLDivElement>(null);
  const thumb = useScrollThumb(mainScrollRef, [currentScene, skeletonLayout]);

  // Text-only scenes get a narrower content column (5 grid columns) so the
  // page-level scroll thumb above sits right next to the cards instead of
  // far to the right of a full-width column — see .detail-no-image-content.
  const isNoImageLayout = customLayout === LAYOUT_MAP['detail-no-image'];

  // Keeps .scene-content from shrinking when PageFooter's delayed CTA row
  // grows — without this, flex-1 would let that sibling's growth steal space
  // from the scene content above it. See useMinHeightFloor.
  const sceneContentRef = useRef<HTMLDivElement>(null);
  const sceneContentMinHeight = useMinHeightFloor(sceneContentRef);

  // .scene-content + PageFooter share this scroll region, bounded below
  // BackNav — so when the frozen .scene-content height above plus a grown
  // PageFooter exceed the space available, THIS box scrolls (clipped at its
  // own edge), never the page. BackNav sits outside/above it entirely, so
  // scrolled content can never visually pass behind it.
  const scrollWrapperRef = useRef<HTMLDivElement>(null);
  const scrollWrapperThumb = useScrollThumb(scrollWrapperRef, [currentScene, skeletonLayout]);

  // The general scroll thumb only shows while the user is actively scrolling
  // this region (e.g. once the CTA row growth makes it scrollable) — it
  // hides again shortly after they stop, rather than sitting on screen the
  // whole time content happens to overflow.
  const [isScrollWrapperActive, setIsScrollWrapperActive] = useState(false);
  useEffect(() => {
    const el = scrollWrapperRef.current;
    if (!el) return;
    let hideTimer: ReturnType<typeof setTimeout>;
    const handleScroll = () => {
      setIsScrollWrapperActive(true);
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => setIsScrollWrapperActive(false), 1000);
    };
    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', handleScroll);
      clearTimeout(hideTimer);
    };
  }, []);

  // Nothing to show — let static page content through
  if (!sceneActive && !currentScene) return null;
  if (!currentScene && !skeletonLayout) return null;

  return (
    <div
      id="scene-root"
      className="relative flex flex-col w-full h-full min-h-0 pt-16 md:pt-20 text-white"
    >
      {/* BackNav sits outside scene-content so it never shifts when the sidebar opens */}
      <BackNav className="relative z-[80] px-[var(--grid-margin)] pt-3 pb-4 shrink-0" />

      {/* Scrollable region below BackNav — see scrollWrapperRef comment above */}
      <div
        ref={scrollWrapperRef}
        className="relative flex flex-col flex-1 min-h-0 overflow-y-auto scrollbar-hide"
      >
        {/* Content area — column width controlled by .scene-content in globals.css */}
        <div
          ref={sceneContentRef}
          className={`scene-content flex flex-col flex-1 min-h-0 pl-[var(--grid-margin)] transition-all duration-300 ease-in-out ${
            isPlatformSidebarOpen ? 'lg:pl-[calc(317px+var(--grid-gutter))]' : ''
          }${isNoImageLayout ? ' detail-no-image-content' : ''}`}
          style={sceneContentMinHeight ? { minHeight: sceneContentMinHeight } : undefined}
        >

        {/* Mobile "Explore the platform" tab — inline in flow, not fixed */}
        {sessionState === 'connected' && !isPlatformSidebarOpen && (
          <button
            onClick={() => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (window as any).adobeDataLayer?.push({
                event: 'link click',
                content: {
                  eventAction: currentScene?.title ?? 'Scene',
                  eventCategory: 'Platform Sidebar',
                  eventDestination: '',
                  eventLabel: 'Explore the platform',
                },
              });
              setPlatformSidebarOpen(true);
            }}
            className="lg:hidden flex items-center justify-between gap-[8px] bg-ocean rounded-br-[6px] px-[12px] h-[43px] w-[236px] shrink-0 hover:bg-[#003347] transition-colors relative z-10"
          >
            <span className="font-body font-bold text-[18px] text-white tracking-[0.198px] whitespace-nowrap">
              Explore the platform
            </span>
            <div className="rotate-90 shrink-0">
              <svg width="8.4" height="14" viewBox="0 0 8.4 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M5.35135 6.9945L0 1.55067L1.52432 0L8.4 6.9945L1.52432 14L0 12.4493L5.35135 7.0055V6.9945Z" fill="white" />
              </svg>
            </div>
          </button>
        )}

        <main className="relative z-10 flex-1 min-h-0">
          <div ref={mainScrollRef} className="h-full overflow-y-auto scrollbar-hide pt-4 lg:pt-0 pr-[22px]">
            {skeletonLayout ? (
              <SceneSkeleton layout={skeletonLayout} />
            ) : currentScene ? (
              <Suspense
                fallback={
                  <div className="animate-pulse h-full bg-white/5 rounded-xl" />
                }
              >
                {(() => {
                  const LayoutComponent = customLayout;
                  return (
                    <LayoutComponent
                      cards={currentScene.cards || []}
                      badge={currentScene.badge}
                      layout={currentScene.layout}
                      maxRows={currentScene.maxRows}
                      title={currentScene.title}
                      subtitle={currentScene.subtitle}
                      image={currentScene.image}
                      followupQuestions={currentScene.followupQuestions}
                      context={effectiveContext}
                    />
                  );
                })()}
              </Suspense>
            ) : (
              <div className="flex items-center justify-center h-full text-white/40 font-data">
                Awaiting data...
              </div>
            )}
          </div>
          {thumb.visible && (
            <div
              aria-hidden
              className="absolute right-1 w-2 rounded-[12px] bg-[#002c38] border-[0.5px] border-solid border-white pointer-events-none"
              style={{ top: thumb.top, height: thumb.height }}
            />
          )}
        </main>

        {/* Scene data footer (footerLeft / footerRight from DSL) */}
        {(currentScene?.footerLeft || currentScene?.footerRight) && (
          <footer className="relative z-10 flex items-center justify-between pr-[var(--grid-margin)] py-3 text-xs text-white/40 shrink-0 font-data">
            <span>{currentScene.footerLeft || ''}</span>
            <span>{currentScene.footerRight || ''}</span>
          </footer>
        )}
        </div>

        {/* PageFooter — inside the same scroll region as .scene-content, so its
            delayed CTA row growing never shrinks the scene content above it */}
        <PageFooter variant="minimal" topGap="large" />

        {scrollWrapperThumb.visible && isScrollWrapperActive && (
          <div
            aria-hidden
            className="absolute right-1 w-2 rounded-[12px] bg-[#002c38] border-[0.5px] border-solid border-white pointer-events-none"
            style={{ top: scrollWrapperThumb.top, height: scrollWrapperThumb.height }}
          />
        )}
      </div>
    </div>
  );
}

const DEFAULT_SKELETON_ROWS = [1, 2];
const MAX_SKELETON_ROWS = 3;
const MAX_SKELETON_COLUMNS = 3;

function clampSkeletonCount(value: number) {
  return Math.min(Math.max(value, 1), MAX_SKELETON_COLUMNS);
}

/**
 * Resolve a skeleton layout string into a validated list of per-row column
 * counts. The `layout` originates from the LLM-generated scene DSL, so it can
 * be ANY string ("2x3", "1-2-3", "v:2-1", "grid", "", undefined-ish). Every
 * branch validates and clamps before producing a count — an unvalidated value
 * reaching `Array(n)` below throws `RangeError: Invalid array length` when n is
 * NaN, negative, fractional, or huge, which crashes the whole scene render.
 */
function parseSkeletonRows(layout: string) {
  const normalized = (layout ?? '').trim().toLowerCase();

  // "CxR" grid — e.g. "2x3"
  const gridMatch = normalized.match(/^(\d+)x(\d+)$/);
  if (gridMatch) {
    const colCount = Number.parseInt(gridMatch[1], 10);
    const rowCount = Number.parseInt(gridMatch[2], 10);
    if (Number.isInteger(colCount) && Number.isInteger(rowCount) && rowCount > 0) {
      return Array.from({ length: Math.min(rowCount, MAX_SKELETON_ROWS) }, () =>
        clampSkeletonCount(colCount),
      );
    }
  }

  // Hybrid rows — e.g. "1-2-3"
  if (/^\d+(?:-\d+)*$/.test(normalized)) {
    return normalized
      .split('-')
      .slice(0, MAX_SKELETON_ROWS)
      .map((count) => clampSkeletonCount(Number.parseInt(count, 10)));
  }

  // Vertical columns — e.g. "v:2-1"
  if (/^v:\d+(?:-\d+)*$/.test(normalized)) {
    const colCount = normalized.slice(2).split('-').length;
    return [clampSkeletonCount(colCount)];
  }

  // Anything else (mosaic names, "layout:x", free text, empty) → safe default
  return DEFAULT_SKELETON_ROWS;
}

/** Skeleton loading grid — shows shimmer cards matching the layout */
function SceneSkeleton({ layout }: { layout: string }) {
  const rows = parseSkeletonRows(layout);

  return (
    <div className="h-full flex flex-col gap-3">
      {rows.map((colCount, rowIdx) => (
        <div
          key={rowIdx}
          className="flex-1 grid gap-3"
          style={{ gridTemplateColumns: `repeat(${colCount}, 1fr)` }}
        >
          {Array(colCount)
            .fill(0)
            .map((_, colIdx) => {
              const delay = `${(rowIdx * colCount + colIdx) * 120}ms`;
              return (
                <div
                  key={colIdx}
                  className="rounded-xl animate-skeleton-bounce skeleton-shimmer-bg"
                  style={{
                    minHeight: rowIdx === 0 ? '60px' : '120px',
                    animationDelay: delay,
                  }}
                >
                  <div className="p-4 space-y-3">
                    <div
                      className="h-3 rounded-full w-1/3"
                      style={{ background: 'rgba(255,255,255,0.12)', animationDelay: delay }}
                    />
                    <div
                      className="h-2 rounded-full w-2/3"
                      style={{ background: 'rgba(255,255,255,0.08)', animationDelay: `calc(${delay} + 80ms)` }}
                    />
                    {rowIdx > 0 && (
                      <>
                        <div
                          className="h-2 rounded-full w-1/2"
                          style={{ background: 'rgba(255,255,255,0.06)', animationDelay: `calc(${delay} + 160ms)` }}
                        />
                        <div
                          className="h-8 rounded-lg w-full mt-2"
                          style={{ background: 'rgba(255,255,255,0.05)', animationDelay: `calc(${delay} + 240ms)` }}
                        />
                      </>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      ))}
    </div>
  );
}
