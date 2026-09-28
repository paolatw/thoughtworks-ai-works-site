import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockTellAgent = vi.fn();
const mockNavigateSceneBack = vi.fn();
const mockSetPlatformSidebarOpen = vi.fn();

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

// Stub the layout registry so SceneManager can resolve a layout component.
// The stubs forward title/subtitle/badge into the DOM so scene-data tests
// can assert on what SceneManager actually passes down.
vi.mock('@/components/layouts', () => ({
  LAYOUT_MAP: {
    'component-detail': ({ title, subtitle, badge }: any) => (
      <div data-testid="layout-component-detail">
        {title && <span data-testid="scene-title">{title}</span>}
        {subtitle && <span data-testid="scene-subtitle">{subtitle}</span>}
        {badge && <span data-testid="scene-badge">{badge}</span>}
      </div>
    ),
    'components-overview': ({ title }: any) => (
      <div data-testid="layout-components-overview">
        {title && <span data-testid="scene-title">{title}</span>}
      </div>
    ),
    'detail-no-image': ({ title }: any) => (
      <div data-testid="layout-detail-no-image">
        {title && <span data-testid="scene-title">{title}</span>}
      </div>
    ),
  },
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { SceneManager } from './SceneManager';

const mockScene = {
  badge: 'Test Badge',
  title: 'Test Scene',
  subtitle: 'Test subtitle',
  // 'stat' cards coerce to component-detail layout (no component cards → not overview)
  cards: [{ type: 'stat', label: 'Test', value: '100' }],
  layout: 'unsupported-layout',
};

function makeStore(overrides: Record<string, any> = {}) {
  return {
    // SceneManager
    currentScene: mockScene,
    sceneActive: true,
    tellAgent: mockTellAgent,
    skeletonLayout: null,
    isPlatformSidebarOpen: false,
    setPlatformSidebarOpen: mockSetPlatformSidebarOpen,
    sessionState: 'connected',
    // BackNav (renders inside SceneManager)
    navigateSceneBack: mockNavigateSceneBack,
    isMuted: false,
    isVolumeMuted: false,
    stopAvatarSpeech: mockTellAgent,
    // PageFooter (renders inside SceneManager)
    sessionStartTime: null,
    ...overrides,
  };
}

describe('SceneManager', () => {
  beforeEach(() => {
    mockTellAgent.mockClear();
    mockNavigateSceneBack.mockClear();
    mockSetPlatformSidebarOpen.mockClear();
    vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
      selector(makeStore()),
    );
  });

  describe('empty states', () => {
    it('renders nothing when sceneActive is false and there is no current scene', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ sceneActive: false, currentScene: null })),
      );
      const { container } = render(<SceneManager />);
      expect(container.firstChild).toBeNull();
    });
  });

  describe('"Explore the platform" sidebar button', () => {
    it('shows when connected and the sidebar is closed', () => {
      render(<SceneManager />);
      expect(screen.getByText('Explore the platform')).toBeInTheDocument();
    });

    it('does not show when the session is disconnected', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ sessionState: 'disconnected' })),
      );
      render(<SceneManager />);
      expect(screen.queryByText('Explore the platform')).not.toBeInTheDocument();
    });

    it('does not show when the sidebar is already open', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ isPlatformSidebarOpen: true })),
      );
      render(<SceneManager />);
      expect(screen.queryByText('Explore the platform')).not.toBeInTheDocument();
    });

    it('opens the sidebar when clicked', () => {
      render(<SceneManager />);
      fireEvent.click(screen.getByText('Explore the platform'));
      expect(mockSetPlatformSidebarOpen).toHaveBeenCalledWith(true);
    });
  });

  describe('Back navigation', () => {
    it('always shows the Back button when a scene is active', () => {
      render(<SceneManager />);
      expect(screen.getByText('Back')).toBeInTheDocument();
    });

    it('calls navigateSceneBack when Back is clicked', () => {
      render(<SceneManager />);
      fireEvent.click(screen.getByText('Back'));
      expect(mockNavigateSceneBack).toHaveBeenCalled();
    });
  });

  describe('scene data rendering', () => {
    it('passes title and subtitle to the layout component', () => {
      render(<SceneManager />);
      expect(screen.getByTestId('scene-title')).toHaveTextContent('Test Scene');
      expect(screen.getByTestId('scene-subtitle')).toHaveTextContent('Test subtitle');
    });

    it('passes badge to the layout component', () => {
      render(<SceneManager />);
      expect(screen.getByTestId('scene-badge')).toHaveTextContent('Test Badge');
    });

    it('coerces non-component card scenes to the component-detail layout', () => {
      render(<SceneManager />);
      expect(screen.getByTestId('layout-component-detail')).toBeInTheDocument();
    });

    it('coerces scenes with component cards to the components-overview layout', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(
          makeStore({
            currentScene: {
              ...mockScene,
              cards: [{ type: 'component', name: 'Foo', description: 'Bar' }],
            },
          }),
        ),
      );
      render(<SceneManager />);
      expect(screen.getByTestId('layout-components-overview')).toBeInTheDocument();
    });

    it('renders the detail-no-image layout for an agentworks-context scene', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(
          makeStore({
            currentScene: { ...mockScene, layout: 'detail-no-image', context: 'agentworks' },
          }),
        ),
      );
      render(<SceneManager />);
      expect(screen.getByTestId('layout-detail-no-image')).toBeInTheDocument();
    });

    it('coerces detail-no-image to component-detail when context is not agentworks', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(
          makeStore({
            currentScene: { ...mockScene, layout: 'detail-no-image', context: 'aiworks' },
          }),
        ),
      );
      render(<SceneManager />);
      expect(screen.getByTestId('layout-component-detail')).toBeInTheDocument();
    });

    it('coerces detail-no-image to component-detail when context is missing and there is no sticky activeContext to fall back to', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(
          makeStore({
            currentScene: { ...mockScene, layout: 'detail-no-image', context: undefined },
            activeContext: null,
          }),
        ),
      );
      render(<SceneManager />);
      expect(screen.getByTestId('layout-component-detail')).toBeInTheDocument();
    });

    it('renders detail-no-image when the scene omits context but the sticky activeContext is agentworks', () => {
      // A scene's own `context:` line can be dropped by the DSL parser (missing
      // or misspelled) — SceneManager should fall back to the store's sticky
      // activeContext rather than always coercing away the layout.
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(
          makeStore({
            currentScene: { ...mockScene, layout: 'detail-no-image', context: undefined },
            activeContext: 'agentworks',
          }),
        ),
      );
      render(<SceneManager />);
      expect(screen.getByTestId('layout-detail-no-image')).toBeInTheDocument();
    });

    it('substitutes detail-no-image when the model emits components-overview for an agentworks-context scene', () => {
      // Agent/works has no imagery at all — the grid's tiles need one just
      // like component-detail needs a hero image — so it must never render
      // even when the model wrongly emits layout:components-overview for a
      // scene that itself declares context:agentworks.
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(
          makeStore({
            currentScene: {
              ...mockScene,
              layout: 'components-overview',
              context: 'agentworks',
              cards: [{ type: 'component', name: 'Foo', description: 'Bar' }],
            },
          }),
        ),
      );
      render(<SceneManager />);
      expect(screen.getByTestId('layout-detail-no-image')).toBeInTheDocument();
    });

    it('substitutes detail-no-image for a context-free scene (two-product picker / off-topic decline) once the sticky activeContext is agentworks', () => {
      // The two-product picker and off-topic decline scenes never declare
      // their own context (see §0.5 of the prompt). Once Agent/works is the
      // sticky active product, these must still collapse to detail-no-image
      // like any other scene — Agent/works never gets an image-bearing grid,
      // even for a context-free redirect. detail-no-image renders their
      // `component` cards the same way it renders `feature` cards, so no
      // tappable options are lost.
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(
          makeStore({
            currentScene: {
              ...mockScene,
              layout: 'components-overview',
              context: undefined,
              cards: [{ type: 'component', name: 'AI/works', description: 'Build' }],
            },
            activeContext: 'agentworks',
          }),
        ),
      );
      render(<SceneManager />);
      expect(screen.getByTestId('layout-detail-no-image')).toBeInTheDocument();
    });

    it('coerces an unsupported layout to detail-no-image when the resolved context is agentworks', () => {
      // The fallback coercion path (unsupported/malformed layout tags) must
      // also respect agentworks — it must never fall through to
      // component-detail (image) or components-overview (tile grid).
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(
          makeStore({
            currentScene: {
              ...mockScene,
              layout: 'some-legacy-layout',
              context: 'agentworks',
              cards: [{ type: 'component', name: 'Foo', description: 'Bar' }],
            },
          }),
        ),
      );
      render(<SceneManager />);
      expect(screen.getByTestId('layout-detail-no-image')).toBeInTheDocument();
    });
  });

  describe('skeleton state', () => {
    it('shows a skeleton when skeletonLayout is set and no scene is loaded yet', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ skeletonLayout: '2x3', currentScene: null })),
      );
      const { container } = render(<SceneManager />);
      expect(container.querySelector('.animate-skeleton-bounce')).toBeInTheDocument();
    });
  });
});
