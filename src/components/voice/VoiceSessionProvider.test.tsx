import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render } from '@testing-library/react';

const store = {
  disconnect: vi.fn(),
  preWarm: vi.fn(),
  sessionState: 'idle',
  agentParticipant: null,
  activeContext: null,
  sceneActive: false,
};

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: Object.assign(
    vi.fn((selector: (s: typeof store) => unknown) => selector(store)),
    { getState: () => store },
  ),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/',
}));

vi.mock('@/site-functions/register', () => ({
  registerSiteFunctions: vi.fn(),
}));

import { VoiceSessionProvider, reloadBrokenImages } from './VoiceSessionProvider';

// jsdom never loads images, so model the browser states by hand: a load that was
// cancelled/failed reports complete === true with naturalWidth === 0.
function makeImg(src: string, { complete, naturalWidth }: { complete: boolean; naturalWidth: number }) {
  const img = document.createElement('img');
  img.setAttribute('src', src);
  Object.defineProperty(img, 'complete', { value: complete, configurable: true });
  Object.defineProperty(img, 'naturalWidth', { value: naturalWidth, configurable: true });
  document.body.appendChild(img);
  return img;
}

function spyOnSrcWrites(img: HTMLImageElement) {
  const setAttr = vi.spyOn(img, 'setAttribute');
  const removeAttr = vi.spyOn(img, 'removeAttribute');
  return { setAttr, removeAttr };
}

function pageshow(persisted: boolean) {
  window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
}

describe('reloadBrokenImages', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('re-assigns src on an image whose load was cancelled (complete, zero width)', () => {
    const broken = makeImg('/images/logos/aiworks.png', { complete: true, naturalWidth: 0 });
    const { setAttr, removeAttr } = spyOnSrcWrites(broken);

    reloadBrokenImages();

    expect(removeAttr).toHaveBeenCalledWith('src');
    expect(setAttr).toHaveBeenCalledWith('src', '/images/logos/aiworks.png');
  });

  it('leaves healthy images and still-loading images alone', () => {
    const healthy = makeImg('/a.png', { complete: true, naturalWidth: 120 });
    const loading = makeImg('/b.png', { complete: false, naturalWidth: 0 });
    const healthySpy = spyOnSrcWrites(healthy);
    const loadingSpy = spyOnSrcWrites(loading);

    reloadBrokenImages();

    expect(healthySpy.setAttr).not.toHaveBeenCalled();
    expect(loadingSpy.setAttr).not.toHaveBeenCalled();
  });

  it('skips an <img> with no src attribute', () => {
    const img = document.createElement('img');
    Object.defineProperty(img, 'complete', { value: true });
    Object.defineProperty(img, 'naturalWidth', { value: 0 });
    document.body.appendChild(img);
    const { setAttr } = spyOnSrcWrites(img);

    reloadBrokenImages();

    expect(setAttr).not.toHaveBeenCalled();
  });
});

describe('VoiceSessionProvider — restore from the back/forward cache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('reloads broken images on a persisted pageshow, now and again shortly after', () => {
    render(<VoiceSessionProvider><div /></VoiceSessionProvider>);
    const broken = makeImg('/images/logos/agentworks.png', { complete: true, naturalWidth: 0 });
    const { setAttr } = spyOnSrcWrites(broken);

    act(() => pageshow(true));
    expect(setAttr).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(setAttr).toHaveBeenCalledTimes(2);
  });

  it('ignores a normal (non-bfcache) pageshow', () => {
    render(<VoiceSessionProvider><div /></VoiceSessionProvider>);
    const broken = makeImg('/images/logos/agentworks.png', { complete: true, naturalWidth: 0 });
    const { setAttr } = spyOnSrcWrites(broken);

    act(() => {
      pageshow(false);
      vi.advanceTimersByTime(2000);
    });
    expect(setAttr).not.toHaveBeenCalled();
  });

  it('stops listening and cancels the delayed pass on unmount', () => {
    const { unmount } = render(<VoiceSessionProvider><div /></VoiceSessionProvider>);
    const broken = makeImg('/images/logos/agentworks.png', { complete: true, naturalWidth: 0 });
    const { setAttr } = spyOnSrcWrites(broken);

    act(() => pageshow(true));
    unmount();
    act(() => {
      vi.advanceTimersByTime(2000);
      pageshow(true);
    });

    expect(setAttr).toHaveBeenCalledTimes(1); // only the immediate pass before unmount
  });
});
