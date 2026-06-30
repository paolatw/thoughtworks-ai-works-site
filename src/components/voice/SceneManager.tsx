'use client';

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import GridView from '@/components/cards/GridView';
import { LAYOUT_MAP } from '@/components/layouts';
import { BackNav } from '@/components/voice/BackNav';
import { Suspense, useCallback, useMemo } from 'react';

/**
 * SceneManager — Renders the current scene as the main page content.
 *
 * This is NOT an overlay. The scene IS the page content (minus the chat sidebar).
 * When no scene is active, this renders nothing and the static page content shows.
 * When a scene is set, it replaces the main content area.
 * When the session disconnects, the last scene remains visible.
 * There is no close button — scenes persist until replaced.
 *
 * Layout resolution:
 *   - LAYOUT|layout:<name>  → resolves to a custom layout from LAYOUT_MAP
 *   - LAYOUT|2x3, LAYOUT|1-2-3, etc. → standard GridView grid layouts
 *   - No LAYOUT directive → GridView with auto-layout
 */
export function SceneManager() {
  const currentScene = useVoiceSessionStore((s) => s.currentScene);
  const sceneActive = useVoiceSessionStore((s) => s.sceneActive);
  const tellAgent = useVoiceSessionStore((s) => s.tellAgent);
  const skeletonLayout = useVoiceSessionStore((s) => s.skeletonLayout);


  const handleAction = useCallback(
    (phrase: string) => {
      tellAgent(phrase);
    },
    [tellAgent],
  );

  // Resolve custom layout: LAYOUT|layout:<name> → LAYOUT_MAP lookup
  const customLayout = useMemo(() => {
    const raw = currentScene?.layout;
    if (!raw) return null;
    // Accept both the prefixed form ("layout:<name>") and the bare name
    // ("<name>"). parseDSL strips the "layout:" prefix, while RPC/cards paths
    // may keep it — normalize both so custom layouts resolve in every case.
    const name = raw.replace(/^layout:/i, '').toLowerCase().trim();
    return LAYOUT_MAP[name] || null;
  }, [currentScene?.layout]);


  // Nothing to show — let static page content through
  if (!sceneActive && !currentScene) return null;
  if (!currentScene && !skeletonLayout) return null;

  return (
    <div
      id="scene-root"
      className="relative flex flex-col w-full h-full min-h-0 pt-16 md:pt-20 lg:pl-12 text-white lg:max-w-[68%] xl:max-w-[60%]"
    >
      {/* Avatar video is rendered once, full-viewport, by BackgroundLayer (z-index -1).
          SceneManager intentionally does NOT render its own avatar layer to avoid
          the video showing twice. */}

      {/* Persistent Back control — same behaviour across every layout:
          navigates to the previous scene, or shows the "Before you go" modal
          when there is nothing to go back to. */}
      <BackNav className="relative z-10 pl-5 pr-4 sm:pr-6 md:pr-10 pt-3 pb-4 shrink-0" />

      {/* Title area — skipped for custom layouts, which render their own title/subtitle.
          Content below the nav keeps a consistent 50px left padding (see <main> too). */}
      {!customLayout && (currentScene?.title || currentScene?.subtitle) && (
        <div className="relative z-10 pl-[50px] pr-6 pb-4 shrink-0">
          {currentScene?.title && (
            <h1 className="text-2xl font-bold tracking-tight font-hero">
              {currentScene.title}
            </h1>
          )}
          {currentScene?.subtitle && (
            <p className="text-sm text-white/60 mt-1 font-voice">
              {currentScene.subtitle}
            </p>
          )}
        </div>
      )}

      {/* Main content — Custom Layout, GridView, or Skeleton.
          Keeps the same 50px left padding as the nav/title so all scene content aligns. */}
      <main className="relative z-10 flex-1 pl-[50px] pr-6 pb-4 overflow-auto min-h-0">
        {skeletonLayout ? (
          <SceneSkeleton layout={skeletonLayout} />
        ) : customLayout && currentScene ? (
          /* Custom layout: full control over rendering */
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
                />
              );
            })()}
          </Suspense>
        ) : currentScene?.cards && currentScene.cards.length > 0 ? (
          /* Standard GridView: grid/mosaic/vertical layouts */
          <Suspense
            fallback={
              <div className="animate-pulse h-full bg-white/5 rounded-xl" />
            }
          >
            <GridView
              badge={currentScene.badge}
              layout={currentScene.layout}
              cards={currentScene.cards}
              maxRows={currentScene.maxRows}
            />
          </Suspense>
        ) : (
          <div className="flex items-center justify-center h-full text-white/40 font-data">
            Awaiting data...
          </div>
        )}
      </main>

      {/* Footer */}
      {(currentScene?.footerLeft || currentScene?.footerRight) && (
        <footer className="relative z-10 flex items-center justify-between pl-[50px] pr-6 py-3 text-xs text-white/40 shrink-0 font-data">
          <span>{currentScene.footerLeft || ''}</span>
          <span>{currentScene.footerRight || ''}</span>
        </footer>
      )}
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
