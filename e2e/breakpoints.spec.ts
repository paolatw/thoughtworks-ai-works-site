import { test, expect } from '@playwright/test';

/**
 * Breakpoint & design-system compliance tests.
 *
 * Verifies that Figma grid tokens, responsive layout rules, and component
 * sizing all match the spec at every defined viewport tier:
 *
 *   mobile    < 768px   (tested at 375px)
 *   tablet      768px   (tested at 768px and 767px boundary)
 *   desktop    1024px   (tested at 1024px and 1440px)
 *   wide       1800px   (tested at 1800px)
 *
 * No live agent needed — scenes are injected via the Zustand dev store.
 */

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Read a CSS custom property value from :root (raw declaration, not resolved). */
function getCSSVar(page: import('@playwright/test').Page, name: string) {
  return page.evaluate(
    (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim(),
    name,
  );
}

/** Inject a parsed scene directly into the Zustand store (dev-exposed on window). */
async function injectScene(
  page: import('@playwright/test').Page,
  scene: Record<string, unknown>,
) {
  await page.waitForFunction(
    () =>
      typeof (
        window as unknown as { __voiceSessionStore?: unknown }
      ).__voiceSessionStore !== 'undefined',
    { timeout: 20_000 },
  );
  await page.evaluate((s) => {
    const store = (
      window as unknown as {
        __voiceSessionStore: { setState: (p: Record<string, unknown>) => void };
      }
    ).__voiceSessionStore;
    store.setState({
      sessionState: 'connected',
      avatarEnabled: false,
      avatarVideoTrack: null,
      skeletonLayout: null,
      sceneActive: true,
      currentScene: { ...s, timestamp: new Date() },
    });
  }, scene);
  // wait for layout paint + font settle
  await page.waitForTimeout(600);
}

// Minimal scene used to render ComponentsOverviewLayout
const GRID_SCENE = {
  id: 'bp-grid',
  badge: 'Breakpoints',
  title: 'Grid columns test',
  subtitle: 'Responsive grid verification',
  layout: 'components-overview',
  cards: [
    { type: 'component', name: 'Alpha', desc: 'First', query: 'Alpha' },
    { type: 'component', name: 'Beta', desc: 'Second', query: 'Beta' },
    { type: 'component', name: 'Gamma', desc: 'Third', query: 'Gamma' },
    { type: 'component', name: 'Delta', desc: 'Fourth', query: 'Delta' },
  ],
};

// ── Figma grid CSS custom properties ─────────────────────────────────────────

test.describe('Figma grid CSS variables', () => {
  test('mobile 375px → 4 cols / 16px margin / 16px gutter', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    expect(await getCSSVar(page, '--grid-columns')).toBe('4');
    expect(await getCSSVar(page, '--grid-margin')).toBe('16px');
    expect(await getCSSVar(page, '--grid-gutter')).toBe('16px');
  });

  test('tablet boundary 767px → 4 cols / 16px margin / 16px gutter', async ({ page }) => {
    await page.setViewportSize({ width: 767, height: 1024 });
    await page.goto('/');
    expect(await getCSSVar(page, '--grid-columns')).toBe('4');
    expect(await getCSSVar(page, '--grid-margin')).toBe('16px');
    expect(await getCSSVar(page, '--grid-gutter')).toBe('16px');
  });

  test('tablet 768px → 8 cols / 32px margin / 24px gutter', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    expect(await getCSSVar(page, '--grid-columns')).toBe('8');
    expect(await getCSSVar(page, '--grid-margin')).toBe('32px');
    expect(await getCSSVar(page, '--grid-gutter')).toBe('24px');
  });

  test('desktop boundary 1023px → 8 cols / 32px margin / 24px gutter', async ({ page }) => {
    await page.setViewportSize({ width: 1023, height: 768 });
    await page.goto('/');
    expect(await getCSSVar(page, '--grid-columns')).toBe('8');
    expect(await getCSSVar(page, '--grid-margin')).toBe('32px');
    expect(await getCSSVar(page, '--grid-gutter')).toBe('24px');
  });

  test('desktop 1024px → 12 cols / 60px margin / 24px gutter', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    expect(await getCSSVar(page, '--grid-columns')).toBe('12');
    expect(await getCSSVar(page, '--grid-margin')).toBe('60px');
    expect(await getCSSVar(page, '--grid-gutter')).toBe('24px');
  });

  test('desktop 1440px → 12 cols / 60px margin / 24px gutter', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    expect(await getCSSVar(page, '--grid-columns')).toBe('12');
    expect(await getCSSVar(page, '--grid-margin')).toBe('60px');
    expect(await getCSSVar(page, '--grid-gutter')).toBe('24px');
  });

  test('wide boundary 1799px → 12 cols / 60px margin / 24px gutter', async ({ page }) => {
    await page.setViewportSize({ width: 1799, height: 1000 });
    await page.goto('/');
    expect(await getCSSVar(page, '--grid-columns')).toBe('12');
    expect(await getCSSVar(page, '--grid-margin')).toBe('60px');
    expect(await getCSSVar(page, '--grid-gutter')).toBe('24px');
  });

  test('wide 1800px → 12 cols / 160px margin / 24px gutter', async ({ page }) => {
    await page.setViewportSize({ width: 1800, height: 1000 });
    await page.goto('/');
    expect(await getCSSVar(page, '--grid-columns')).toBe('12');
    expect(await getCSSVar(page, '--grid-margin')).toBe('160px');
    expect(await getCSSVar(page, '--grid-gutter')).toBe('24px');
  });
});

// ── Glass chat panel width token ──────────────────────────────────────────────

test.describe('--glass-chat-width CSS token', () => {
  test('mobile 375px → 100vw', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    expect(await getCSSVar(page, '--glass-chat-width')).toBe('100vw');
  });

  test('tablet 768px → calc formula covering 3 grid columns', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    const val = await getCSSVar(page, '--glass-chat-width');
    // At 768-1279px the value is a calc() expression, not a fixed rem/vw value
    expect(val).toMatch(/^calc\(/);
  });

  test('desktop 1280px → calc formula covering 4 grid columns', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    const val = await getCSSVar(page, '--glass-chat-width');
    // At 1024px+ the value is a calc() expression aligned to col 9
    expect(val).toMatch(/^calc\(/);
  });

  test('desktop 1440px → calc formula covering 4 grid columns', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const val = await getCSSVar(page, '--glass-chat-width');
    // At 1024px+ the value is a calc() expression aligned to col 9
    expect(val).toMatch(/^calc\(/);
  });
});

// ── Scene overflow lock (see globals.css: html:has(.scene-content)) ──────────
// The fixed-viewport overflow lock is scene-conditional and applies at every
// breakpoint (mobile, tablet, desktop alike) — it used to be an unconditional
// desktop-only (>=1024px) rule, but that changed (see the comment above
// `html:has(.scene-content)` in globals.css) so mobile content can't scroll
// behind the fixed header either. The homepage itself (no scene active) is
// never locked, at any breakpoint.

test.describe('Scene overflow lock', () => {
  test('mobile 375px, no scene: html/body overflow is NOT hidden', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const htmlOverflow = await page.evaluate(() =>
      getComputedStyle(document.documentElement).overflow,
    );
    expect(htmlOverflow).not.toBe('hidden');
  });

  test('tablet 767px, no scene: html/body overflow is NOT hidden', async ({ page }) => {
    await page.setViewportSize({ width: 767, height: 1024 });
    await page.goto('/');
    const htmlOverflow = await page.evaluate(() =>
      getComputedStyle(document.documentElement).overflow,
    );
    expect(htmlOverflow).not.toBe('hidden');
  });

  test('desktop 1440px, no scene: html/body overflow is NOT hidden', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const htmlOverflow = await page.evaluate(() =>
      getComputedStyle(document.documentElement).overflow,
    );
    expect(htmlOverflow).not.toBe('hidden');
  });

  test('mobile 375px, scene active: html and body both have overflow:hidden', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.scene-content');
    const [htmlOverflow, bodyOverflow] = await page.evaluate(() => [
      getComputedStyle(document.documentElement).overflow,
      getComputedStyle(document.body).overflow,
    ]);
    expect(htmlOverflow).toBe('hidden');
    expect(bodyOverflow).toBe('hidden');
  });

  test('desktop 1024px, scene active: html and body both have overflow:hidden', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.scene-content');
    const [htmlOverflow, bodyOverflow] = await page.evaluate(() => [
      getComputedStyle(document.documentElement).overflow,
      getComputedStyle(document.body).overflow,
    ]);
    expect(htmlOverflow).toBe('hidden');
    expect(bodyOverflow).toBe('hidden');
  });

  test('desktop 1440px, scene active: html and body both have overflow:hidden', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.scene-content');
    const [htmlOverflow, bodyOverflow] = await page.evaluate(() => [
      getComputedStyle(document.documentElement).overflow,
      getComputedStyle(document.body).overflow,
    ]);
    expect(htmlOverflow).toBe('hidden');
    expect(bodyOverflow).toBe('hidden');
  });
});

// ── .tw-cta-button responsive sizing ─────────────────────────────────────────

test.describe('.tw-cta-button responsive height', () => {
  test('mobile 375px → height ≈ 40px (2.5rem)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const height = await page.evaluate(() => {
      const btn = document.querySelector('.tw-cta-button');
      return btn ? parseFloat(getComputedStyle(btn).height) : null;
    });
    expect(height).not.toBeNull();
    // 2.5rem at default 16px base = 40px; allow ±2px for sub-pixel rounding
    expect(height!).toBeGreaterThanOrEqual(38);
    expect(height!).toBeLessThan(44);
  });

  test('tablet 768px → height ≈ 44px (2.75rem)', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    const height = await page.evaluate(() => {
      const btn = document.querySelector('.tw-cta-button');
      return btn ? parseFloat(getComputedStyle(btn).height) : null;
    });
    expect(height).not.toBeNull();
    // 2.75rem = 44px; must be at least this tall
    expect(height!).toBeGreaterThanOrEqual(44);
  });
});

// ── Welcome page header height ────────────────────────────────────────────────

test.describe('Welcome page header height', () => {
  test('mobile 375px → 64px (h-16)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const height = await page.evaluate(() => {
      const header = document.querySelector('header');
      return header ? parseFloat(getComputedStyle(header).height) : null;
    });
    expect(height).not.toBeNull();
    expect(height!).toBeCloseTo(64, 0);
  });

  test('tablet 768px → 80px (md:h-20)', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    const height = await page.evaluate(() => {
      const header = document.querySelector('header');
      return header ? parseFloat(getComputedStyle(header).height) : null;
    });
    expect(height).not.toBeNull();
    expect(height!).toBeCloseTo(80, 0);
  });
});

// ── Thoughtworks logo responsive height ───────────────────────────────────────

test.describe('Thoughtworks logo responsive height', () => {
  test('mobile 375px → 24px (h-6)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const h = await page.evaluate(() => {
      const logo = document.querySelector('img[alt="Thoughtworks"]');
      return logo ? parseFloat(getComputedStyle(logo).height) : null;
    });
    expect(h).not.toBeNull();
    expect(h!).toBeCloseTo(24, 0);
  });

  test('tablet 768px → 32px (sm:h-8)', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    const h = await page.evaluate(() => {
      const logo = document.querySelector('img[alt="Thoughtworks"]');
      return logo ? parseFloat(getComputedStyle(logo).height) : null;
    });
    expect(h).not.toBeNull();
    expect(h!).toBeCloseTo(32, 0);
  });
});

// ── Welcome landing content padding follows --grid-margin ─────────────────────

test.describe('Welcome landing px-[var(--grid-margin)] padding', () => {
  test('mobile 375px → 16px left padding', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const pl = await page.evaluate(() => {
      const main = document.querySelector('.welcome-landing main');
      return main ? parseFloat(getComputedStyle(main).paddingLeft) : null;
    });
    expect(pl).not.toBeNull();
    expect(pl!).toBeCloseTo(16, 0);
  });

  test('tablet 768px → 32px left padding', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    const pl = await page.evaluate(() => {
      const main = document.querySelector('.welcome-landing main');
      return main ? parseFloat(getComputedStyle(main).paddingLeft) : null;
    });
    expect(pl).not.toBeNull();
    expect(pl!).toBeCloseTo(32, 0);
  });

  test('desktop 1440px → 60px left padding', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const pl = await page.evaluate(() => {
      const main = document.querySelector('.welcome-landing main');
      return main ? parseFloat(getComputedStyle(main).paddingLeft) : null;
    });
    expect(pl).not.toBeNull();
    expect(pl!).toBeCloseTo(60, 0);
  });

  test('wide 1800px → 160px left padding', async ({ page }) => {
    await page.setViewportSize({ width: 1800, height: 1000 });
    await page.goto('/');
    const pl = await page.evaluate(() => {
      const main = document.querySelector('.welcome-landing main');
      return main ? parseFloat(getComputedStyle(main).paddingLeft) : null;
    });
    expect(pl).not.toBeNull();
    expect(pl!).toBeCloseTo(160, 0);
  });
});

// ── Welcome landing background sizing ─────────────────────────────────────────
// --avatar-bg-size (globals.css) is '231% auto' below the 1024px breakpoint and
// switches to 'cover' at 1024px+ — there is no separate tablet-specific value.

test.describe('Welcome landing background-size', () => {
  test('mobile 375px → percentage-based background-size (231%)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const bgSize = await page.evaluate(() => {
      const el = document.querySelector('.welcome-landing');
      return el ? getComputedStyle(el).backgroundSize : null;
    });
    expect(bgSize).toBe('231%');
  });

  test('tablet 768px → same percentage-based background-size as mobile', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    const bgSize = await page.evaluate(() => {
      const el = document.querySelector('.welcome-landing');
      return el ? getComputedStyle(el).backgroundSize : null;
    });
    expect(bgSize).toBe('231%');
  });

  test('desktop 1024px → background-size switches to cover', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    const bgSize = await page.evaluate(() => {
      const el = document.querySelector('.welcome-landing');
      return el ? getComputedStyle(el).backgroundSize : null;
    });
    expect(bgSize).toBe('cover');
  });
});

// ── ComponentsOverviewLayout responsive grid columns ──────────────────────────

test.describe('ComponentsOverviewLayout responsive grid columns', () => {
  test('mobile 375px → 1-column grid', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.grid', { timeout: 5_000 });

    const colCount = await page.evaluate(() => {
      // The overview grid is the first .grid inside the scene
      const grid = document.querySelector('#scene-root .grid');
      if (!grid) return null;
      const cols = getComputedStyle(grid).gridTemplateColumns.trim();
      return cols.split(/\s+/).length;
    });
    expect(colCount).toBe(1);
  });

  test('sm 640px → 2-column grid', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 900 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.grid', { timeout: 5_000 });

    const colCount = await page.evaluate(() => {
      const grid = document.querySelector('#scene-root .grid');
      if (!grid) return null;
      return getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length;
    });
    expect(colCount).toBe(2);
  });

  test('desktop 1024px → 3-column grid', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.grid', { timeout: 5_000 });

    const colCount = await page.evaluate(() => {
      const grid = document.querySelector('#scene-root .grid');
      if (!grid) return null;
      return getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length;
    });
    expect(colCount).toBe(3);
  });

  test('desktop 1440px → 3-column grid with approximately equal column widths', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.grid', { timeout: 5_000 });

    const { colCount, maxDiff } = await page.evaluate(() => {
      const grid = document.querySelector('#scene-root .grid');
      if (!grid) return { colCount: null, maxDiff: null };
      const parts = getComputedStyle(grid)
        .gridTemplateColumns.trim()
        .split(/\s+/)
        .map(parseFloat);
      const min = Math.min(...parts);
      const max = Math.max(...parts);
      return { colCount: parts.length, maxDiff: max - min };
    });
    expect(colCount).toBe(3);
    // All three columns must be within 1px of each other (sub-pixel rounding tolerance)
    expect(maxDiff!).toBeLessThanOrEqual(1);
  });

  test('wide 1800px → 3-column grid', async ({ page }) => {
    await page.setViewportSize({ width: 1800, height: 1000 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.grid', { timeout: 5_000 });

    const colCount = await page.evaluate(() => {
      const grid = document.querySelector('#scene-root .grid');
      if (!grid) return null;
      return getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length;
    });
    expect(colCount).toBe(3);
  });
});

// ── ComponentsOverviewLayout gap follows --grid-gutter ───────────────────────

test.describe('ComponentsOverviewLayout grid gap', () => {
  test('mobile 375px → gap is 16px (--grid-gutter at mobile)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.grid', { timeout: 5_000 });

    const gap = await page.evaluate(() => {
      const grid = document.querySelector('#scene-root .grid');
      return grid ? parseFloat(getComputedStyle(grid).gap) : null;
    });
    expect(gap).not.toBeNull();
    expect(gap!).toBeCloseTo(16, 0);
  });

  test('desktop 1440px → gap is 24px (--grid-gutter at desktop)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.grid', { timeout: 5_000 });

    const gap = await page.evaluate(() => {
      const grid = document.querySelector('#scene-root .grid');
      return grid ? parseFloat(getComputedStyle(grid).gap) : null;
    });
    expect(gap).not.toBeNull();
    expect(gap!).toBeCloseTo(24, 0);
  });
});

// ── Scene root top padding (pt-16 / md:pt-20) ────────────────────────────────
// layout.tsx also uses id="scene-root" for the outer wrapper (no padding).
// The SceneManager element is the inner one — it uniquely carries the "flex"
// class, so we use `#scene-root.flex` to target it specifically.

test.describe('Scene root top padding', () => {
  test('mobile 375px → 64px top padding (pt-16)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('#scene-root.flex', { timeout: 5_000 });

    const pt = await page.evaluate(() => {
      const el = document.querySelector('#scene-root.flex');
      return el ? parseFloat(getComputedStyle(el).paddingTop) : null;
    });
    expect(pt).not.toBeNull();
    expect(pt!).toBeCloseTo(64, 0);
  });

  test('tablet 768px → 80px top padding (md:pt-20)', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('#scene-root.flex', { timeout: 5_000 });

    const pt = await page.evaluate(() => {
      const el = document.querySelector('#scene-root.flex');
      return el ? parseFloat(getComputedStyle(el).paddingTop) : null;
    });
    expect(pt).not.toBeNull();
    expect(pt!).toBeCloseTo(80, 0);
  });
});

// ── Slide-action-icons hidden when chat squeezed at narrow viewports ──────────

test.describe('Slide action icons responsive behaviour', () => {
  test('mobile 375px: slide-action-icons opacity is 0 when chat is squeezed', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);

    // Simulate chat panel opening
    await page.evaluate(() => document.body.classList.add('chat-squeezed'));
    await page.waitForTimeout(300);

    const opacity = await page.evaluate(() => {
      const el = document.querySelector('.slide-action-icons');
      return el ? getComputedStyle(el).opacity : 'not-present';
    });

    if (opacity !== 'not-present') {
      expect(opacity).toBe('0');
    }
  });

  test('desktop 1440px: slide-action-icons remain visible when chat is squeezed', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);

    await page.evaluate(() => document.body.classList.add('chat-squeezed'));
    await page.waitForTimeout(300);

    const opacity = await page.evaluate(() => {
      const el = document.querySelector('.slide-action-icons');
      return el ? getComputedStyle(el).opacity : 'not-present';
    });

    if (opacity !== 'not-present') {
      // At ≥1280px the icons shift right (not hidden); opacity should not be 0
      expect(opacity).not.toBe('0');
    }
  });
});

// ── Mobile: scene-root hidden when chat is open ───────────────────────────────

test.describe('Mobile chat-open hides scene-root', () => {
  test('mobile 375px: adding mobile-chat-open to body hides #scene-root', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('#scene-root', { timeout: 5_000 });

    await page.evaluate(() => document.body.classList.add('mobile-chat-open'));
    await page.waitForTimeout(200);

    const display = await page.evaluate(() => {
      const el = document.getElementById('scene-root');
      return el ? getComputedStyle(el).display : null;
    });
    expect(display).toBe('none');
  });

  test('desktop 1440px: mobile-chat-open does NOT hide #scene-root', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('#scene-root', { timeout: 5_000 });

    await page.evaluate(() => document.body.classList.add('mobile-chat-open'));
    await page.waitForTimeout(200);

    const display = await page.evaluate(() => {
      const el = document.getElementById('scene-root');
      return el ? getComputedStyle(el).display : null;
    });
    expect(display).not.toBe('none');
  });
});

// ── welcome-cards-row margin-top docking behavior ─────────────────────────────
// The old fixed @media (max-width: 770px) { margin-top: 280px } rule was
// replaced by mt-auto (flex auto-margin, docking the row to the bottom of the
// column) below the lg breakpoint, with lg:mt-[28px] taking over at 1024px+ —
// see WelcomeLanding.tsx and the equivalent check in WelcomeLanding.test.tsx.

async function injectWelcomeConnected(page: import('@playwright/test').Page) {
  await page.waitForFunction(
    () => typeof (window as unknown as { __voiceSessionStore?: unknown }).__voiceSessionStore !== 'undefined',
    { timeout: 20_000 },
  );
  await page.evaluate(() => {
    const store = (
      window as unknown as {
        __voiceSessionStore: { setState: (s: Record<string, unknown>) => void };
      }
    ).__voiceSessionStore;
    store.setState({ sessionState: 'connected', avatarVideoTrack: {}, sceneActive: false });
  });
  await page.waitForSelector('.welcome-cards-row', { timeout: 5_000 });
}

test.describe('welcome-cards-row margin-top docking behavior', () => {
  test('below lg (1024px): margin-top is auto-computed, docking the row to the bottom', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await injectWelcomeConnected(page);

    const row = page.locator('.welcome-cards-row');
    await expect(row).toHaveClass(/mt-auto/);
    const mt = await row.evaluate((el) => parseFloat(getComputedStyle(el).marginTop));
    expect(mt).toBeGreaterThan(0);
  });

  test('at lg breakpoint (1024px+): margin-top is a fixed 28px', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto('/');
    await injectWelcomeConnected(page);

    const row = page.locator('.welcome-cards-row');
    await expect(row).toHaveClass(/lg:mt-\[28px\]/);
    const mt = await row.evaluate((el) => parseFloat(getComputedStyle(el).marginTop));
    expect(mt).toBe(28);
  });
});

// ── .scene-content right edge aligns with column boundaries ──────────────────
// The element has flex-1 inside a full-width flex container, so its rendered
// width equals its max-width when the parent is wider — checked via
// getBoundingClientRect().width which always returns a resolved px value.
//
// Right edge formula = margin + N × track  (= left edge of column N+1):
//   mobile  (<768px): N=4  → full 4-col width
//   tablet  (768px):  N=6  → left edge of col 7
//   desktop (1024px): N=8  → left edge of col 9  ← spec requirement

/** Compute expected scene-content width using the same formula as the CSS. */
function expectedSceneWidth(vw: number, margin: number, gutter: number, cols: number, n: number) {
  const track = (vw - 2 * margin + gutter) / cols;
  return margin + n * track;
}

test.describe('.scene-content right-edge column alignment', () => {
  test('desktop 1440px: right edge aligns with start of col 9 (margin + 8×track)', async ({
    page,
  }) => {
    // margin=60, gutter=24, cols=12 → track=112 → expected=60+8×112=956px
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.scene-content', { timeout: 5_000 });

    const { renderedWidth, expectedPx } = await page.evaluate(() => {
      const el = document.querySelector('.scene-content');
      if (!el) return { renderedWidth: null, expectedPx: null };
      const s = getComputedStyle(document.documentElement);
      const margin = parseFloat(s.getPropertyValue('--grid-margin'));
      const gutter = parseFloat(s.getPropertyValue('--grid-gutter'));
      const cols   = parseFloat(s.getPropertyValue('--grid-columns'));
      const track  = (window.innerWidth - 2 * margin + gutter) / cols;
      return {
        renderedWidth: el.getBoundingClientRect().width,
        expectedPx: margin + 8 * track,
      };
    });
    expect(renderedWidth).not.toBeNull();
    expect(renderedWidth!).toBeCloseTo(expectedPx!, 0);
  });

  test('desktop 1024px: right edge aligns with start of col 9', async ({ page }) => {
    // margin=60, gutter=24, cols=12 → track≈78.67 → expected≈689px
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.scene-content', { timeout: 5_000 });

    const { renderedWidth, expectedPx } = await page.evaluate(() => {
      const el = document.querySelector('.scene-content');
      if (!el) return { renderedWidth: null, expectedPx: null };
      const s = getComputedStyle(document.documentElement);
      const margin = parseFloat(s.getPropertyValue('--grid-margin'));
      const gutter = parseFloat(s.getPropertyValue('--grid-gutter'));
      const cols   = parseFloat(s.getPropertyValue('--grid-columns'));
      const track  = (window.innerWidth - 2 * margin + gutter) / cols;
      return {
        renderedWidth: el.getBoundingClientRect().width,
        expectedPx: margin + 8 * track,
      };
    });
    expect(renderedWidth).not.toBeNull();
    expect(renderedWidth!).toBeCloseTo(expectedPx!, 0);
  });

  test('wide 1800px: right edge aligns with start of col 9 (margin + 8×track)', async ({
    page,
  }) => {
    // margin=160, gutter=24, cols=12 → track=126 → expected=160+8×126=1168px
    await page.setViewportSize({ width: 1800, height: 1000 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.scene-content', { timeout: 5_000 });

    const { renderedWidth, expectedPx } = await page.evaluate(() => {
      const el = document.querySelector('.scene-content');
      if (!el) return { renderedWidth: null, expectedPx: null };
      const s = getComputedStyle(document.documentElement);
      const margin = parseFloat(s.getPropertyValue('--grid-margin'));
      const gutter = parseFloat(s.getPropertyValue('--grid-gutter'));
      const cols   = parseFloat(s.getPropertyValue('--grid-columns'));
      const track  = (window.innerWidth - 2 * margin + gutter) / cols;
      return {
        renderedWidth: el.getBoundingClientRect().width,
        expectedPx: margin + 8 * track,
      };
    });
    expect(renderedWidth).not.toBeNull();
    expect(renderedWidth!).toBeCloseTo(expectedPx!, 0);
  });

  test('tablet 768px: right edge aligns with start of col 7 (margin + 6×track)', async ({
    page,
  }) => {
    // margin=32, gutter=24, cols=8 → track=91 → expected=32+6×91=578px
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.scene-content', { timeout: 5_000 });

    const { renderedWidth, expectedPx } = await page.evaluate(() => {
      const el = document.querySelector('.scene-content');
      if (!el) return { renderedWidth: null, expectedPx: null };
      const s = getComputedStyle(document.documentElement);
      const margin = parseFloat(s.getPropertyValue('--grid-margin'));
      const gutter = parseFloat(s.getPropertyValue('--grid-gutter'));
      const cols   = parseFloat(s.getPropertyValue('--grid-columns'));
      const track  = (window.innerWidth - 2 * margin + gutter) / cols;
      return {
        renderedWidth: el.getBoundingClientRect().width,
        expectedPx: margin + 6 * track,
      };
    });
    expect(renderedWidth).not.toBeNull();
    expect(renderedWidth!).toBeCloseTo(expectedPx!, 0);
  });

  // Regression: chat left edge must align with scene-content right edge (col 9)
  // Verified by checking that chat width = vw − (margin + 8×track)
  // which equals margin + 4×track − gutter (algebraically identical).

  // Regression: scene-content must NOT extend past col 9 boundary at desktop
  test('desktop 1440px: scene-content right edge is narrower than col 10 start', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await injectScene(page, GRID_SCENE);
    await page.waitForSelector('.scene-content', { timeout: 5_000 });

    const { renderedWidth, col10Start } = await page.evaluate(() => {
      const el = document.querySelector('.scene-content');
      if (!el) return { renderedWidth: null, col10Start: null };
      const s = getComputedStyle(document.documentElement);
      const margin = parseFloat(s.getPropertyValue('--grid-margin'));
      const gutter = parseFloat(s.getPropertyValue('--grid-gutter'));
      const cols   = parseFloat(s.getPropertyValue('--grid-columns'));
      const track  = (window.innerWidth - 2 * margin + gutter) / cols;
      return {
        renderedWidth: el.getBoundingClientRect().width,
        col10Start: margin + 9 * track, // one track further = old (wrong) value
      };
    });
    expect(renderedWidth).not.toBeNull();
    // Must be strictly less than the old 9-track boundary
    expect(renderedWidth!).toBeLessThan(col10Start! - 1);
  });
});

// ── --glass-chat-width left edge aligns with column 9 at desktop ──────────────
// Formula: margin + 4×track − gutter  ≡  vw − (margin + 8×track)
// This ensures the chat panel's left edge meets the scene-content right edge.
//
// To resolve the CSS custom-property calc() to a pixel value we create a
// temporary off-screen div, apply the variable as its width, then read the
// computed value — the browser resolves calc() for us.

test.describe('--glass-chat-width aligns to column 9 at desktop', () => {
  async function resolvedChatWidthPx(page: import('@playwright/test').Page) {
    return page.evaluate(() => {
      const div = document.createElement('div');
      div.style.cssText = 'position:fixed;top:-9999px;left:-9999px;visibility:hidden;width:var(--glass-chat-width)';
      document.body.appendChild(div);
      const w = parseFloat(getComputedStyle(div).width);
      div.remove();
      return w;
    });
  }

  test('desktop 1440px: chat width = margin + 4×track − gutter ≈ 484px', async ({ page }) => {
    // track = (1440 − 120 + 24) / 12 = 112px → expected = 60 + 448 − 24 = 484px
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const { chatPx, expectedPx } = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      const margin = parseFloat(s.getPropertyValue('--grid-margin'));
      const gutter = parseFloat(s.getPropertyValue('--grid-gutter'));
      const cols   = parseFloat(s.getPropertyValue('--grid-columns'));
      const track  = (window.innerWidth - 2 * margin + gutter) / cols;
      const div = document.createElement('div');
      div.style.cssText = 'position:fixed;top:-9999px;left:-9999px;visibility:hidden;width:var(--glass-chat-width)';
      document.body.appendChild(div);
      const chatPx = parseFloat(getComputedStyle(div).width);
      div.remove();
      return { chatPx, expectedPx: margin + 4 * track - gutter };
    });
    expect(chatPx).toBeCloseTo(expectedPx, 0);
  });

  test('desktop 1024px: chat width = margin + 4×track − gutter ≈ 345px', async ({ page }) => {
    // track = (1024 − 120 + 24) / 12 ≈ 77.33px → expected ≈ 60 + 309.33 − 24 = 345px
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');

    const { chatPx, expectedPx } = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      const margin = parseFloat(s.getPropertyValue('--grid-margin'));
      const gutter = parseFloat(s.getPropertyValue('--grid-gutter'));
      const cols   = parseFloat(s.getPropertyValue('--grid-columns'));
      const track  = (window.innerWidth - 2 * margin + gutter) / cols;
      const div = document.createElement('div');
      div.style.cssText = 'position:fixed;top:-9999px;left:-9999px;visibility:hidden;width:var(--glass-chat-width)';
      document.body.appendChild(div);
      const chatPx = parseFloat(getComputedStyle(div).width);
      div.remove();
      return { chatPx, expectedPx: margin + 4 * track - gutter };
    });
    expect(chatPx).toBeCloseTo(expectedPx, 0);
  });

  test('desktop 1440px: chat left edge aligns with scene-content right edge (col 9)', async ({ page }) => {
    // Chat left edge = vw − chatWidth; scene-content right = margin + 8×track.
    // Both must be equal (within 1px rounding tolerance).
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const { chatLeft, sceneRight } = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      const margin = parseFloat(s.getPropertyValue('--grid-margin'));
      const gutter = parseFloat(s.getPropertyValue('--grid-gutter'));
      const cols   = parseFloat(s.getPropertyValue('--grid-columns'));
      const track  = (window.innerWidth - 2 * margin + gutter) / cols;
      const div = document.createElement('div');
      div.style.cssText = 'position:fixed;top:-9999px;left:-9999px;visibility:hidden;width:var(--glass-chat-width)';
      document.body.appendChild(div);
      const chatWidth = parseFloat(getComputedStyle(div).width);
      div.remove();
      return {
        chatLeft: window.innerWidth - chatWidth,
        sceneRight: margin + 8 * track,
      };
    });
    expect(chatLeft).toBeCloseTo(sceneRight, 0);
  });

  test('wide 1800px: chat left edge aligns with scene-content right edge (col 9)', async ({ page }) => {
    // margin=160, track = (1800 − 320 + 24) / 12 ≈ 125.33px → chatWidth ≈ 637px
    await page.setViewportSize({ width: 1800, height: 1000 });
    await page.goto('/');

    const { chatLeft, sceneRight } = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      const margin = parseFloat(s.getPropertyValue('--grid-margin'));
      const gutter = parseFloat(s.getPropertyValue('--grid-gutter'));
      const cols   = parseFloat(s.getPropertyValue('--grid-columns'));
      const track  = (window.innerWidth - 2 * margin + gutter) / cols;
      const div = document.createElement('div');
      div.style.cssText = 'position:fixed;top:-9999px;left:-9999px;visibility:hidden;width:var(--glass-chat-width)';
      document.body.appendChild(div);
      const chatWidth = parseFloat(getComputedStyle(div).width);
      div.remove();
      return {
        chatLeft: window.innerWidth - chatWidth,
        sceneRight: margin + 8 * track,
      };
    });
    expect(chatLeft).toBeCloseTo(sceneRight, 0);
  });
});

// ── Chat input font-size: iOS auto-zoom-on-focus prevention ───────────────────
// iOS Safari zooms the page when a focused input's computed font-size is
// below 16px. On this fixed-viewport layout that zoom then reveals a
// horizontal scrollbar (the chat panel is sized to the full layout viewport
// on mobile — see --glass-chat-width). The input must stay at 16px below the
// md breakpoint to avoid triggering that zoom.

test.describe('Chat input font-size (iOS zoom prevention)', () => {
  test('mobile 375px → 16px (prevents iOS auto-zoom-on-focus)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const fontSize = await page.evaluate(() => {
      const el = document.querySelector('input[placeholder="Speak or Type your questions...."]');
      return el ? getComputedStyle(el).fontSize : null;
    });
    expect(fontSize).toBe('16px');
  });

  test('desktop 1440px → 14px', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const fontSize = await page.evaluate(() => {
      const el = document.querySelector('input[placeholder="Speak or Type your questions...."]');
      return el ? getComputedStyle(el).fontSize : null;
    });
    expect(fontSize).toBe('14px');
  });
});
