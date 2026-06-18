import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockTellAgent = vi.fn();
const mockNavigateSceneBack = vi.fn();

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/hooks/useIsMobile', () => ({
  useIsMobile: vi.fn(),
}));

vi.mock('@/components/cards/GridView', () => ({
  default: () => <div data-testid="grid-view">GridView</div>,
}));

vi.mock('@/components/layouts', () => ({
  LAYOUT_MAP: {},
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { useIsMobile } from '@/hooks/useIsMobile';
import { SceneManager } from './SceneManager';

describe('SceneManager', () => {
  const mockScene = {
    badge: 'Test Badge',
    title: 'Test Scene',
    subtitle: 'Test subtitle',
    cards: [
      { type: 'stat', label: 'Test', value: '100' },
    ],
    layout: '2x2',
  };

  beforeEach(() => {
    mockTellAgent.mockClear();
    mockNavigateSceneBack.mockClear();
    vi.mocked(useIsMobile).mockReturnValue(false);
    vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => {
      const store = {
        currentScene: mockScene,
        sceneActive: true,
        navigateSceneBack: mockNavigateSceneBack,
        sceneHistory: [mockScene, mockScene],
        tellAgent: mockTellAgent,
        avatarVideoTrack: null,
        avatarEnabled: false,
        avatarVisible: false,
        skeletonLayout: null,
        sessionState: 'connected',
      };
      return selector(store);
    });
  });

  describe('Mobile "Explore the platform" menu', () => {
    it('renders the mobile menu button when on mobile and connected', () => {
      vi.mocked(useIsMobile).mockReturnValue(true);

      render(<SceneManager />);

      expect(screen.getByText('Explore the platform')).toBeInTheDocument();
    });

    it('does not render the mobile menu on desktop', () => {
      vi.mocked(useIsMobile).mockReturnValue(false);

      render(<SceneManager />);

      expect(screen.queryByText('Explore the platform')).not.toBeInTheDocument();
    });

    it('does not render the mobile menu when disconnected', () => {
      vi.mocked(useIsMobile).mockReturnValue(true);
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => {
        const store = {
          currentScene: mockScene,
          sceneActive: true,
          navigateSceneBack: mockNavigateSceneBack,
          sceneHistory: [mockScene, mockScene],
          tellAgent: mockTellAgent,
          avatarVideoTrack: null,
          avatarEnabled: false,
          avatarVisible: false,
          skeletonLayout: null,
          sessionState: 'disconnected',
        };
        return selector(store);
      });

      render(<SceneManager />);

      expect(screen.queryByText('Explore the platform')).not.toBeInTheDocument();
    });

    it('expands dropdown when menu button is clicked', () => {
      vi.mocked(useIsMobile).mockReturnValue(true);

      render(<SceneManager />);

      const menuButton = screen.getByText('Explore the platform');
      fireEvent.click(menuButton);

      // Check that navigation items are visible
      expect(screen.getByText('Developer experience')).toBeInTheDocument();
      expect(screen.getByText('Reverse engineering')).toBeInTheDocument();
      expect(screen.getByText('Context Library')).toBeInTheDocument();
    });

    it('calls tellAgent when a navigation item is clicked', () => {
      vi.mocked(useIsMobile).mockReturnValue(true);

      render(<SceneManager />);

      // Open menu
      fireEvent.click(screen.getByText('Explore the platform'));

      // Click navigation item
      fireEvent.click(screen.getByText('Developer experience'));

      expect(mockTellAgent).toHaveBeenCalledWith('Show me about the developer experience');
    });

    it('closes the menu after selecting an item', () => {
      vi.mocked(useIsMobile).mockReturnValue(true);

      render(<SceneManager />);

      // Open menu
      fireEvent.click(screen.getByText('Explore the platform'));
      expect(screen.getByText('Developer experience')).toBeInTheDocument();

      // Click navigation item
      fireEvent.click(screen.getByText('Developer experience'));

      // Menu should be closed (navigation items hidden)
      expect(screen.queryByText('Reverse engineering')).not.toBeInTheDocument();
    });

    it('toggles chevron icon when opening/closing menu', () => {
      vi.mocked(useIsMobile).mockReturnValue(true);

      const { container } = render(<SceneManager />);

      const menuButton = screen.getByText('Explore the platform');
      
      // Initially should show ChevronDown
      expect(container.querySelector('svg')).toBeInTheDocument();

      // Click to open
      fireEvent.click(menuButton);
      
      // Should show navigation items
      expect(screen.getByText('Developer experience')).toBeInTheDocument();

      // Click to close
      fireEvent.click(menuButton);
      
      // Navigation items should be hidden
      expect(screen.queryByText('Developer experience')).not.toBeInTheDocument();
    });

    it('renders all 9 platform navigation items', () => {
      vi.mocked(useIsMobile).mockReturnValue(true);

      render(<SceneManager />);

      // Open menu
      fireEvent.click(screen.getByText('Explore the platform'));

      // Check all 9 items are present
      expect(screen.getByText('Developer experience')).toBeInTheDocument();
      expect(screen.getByText('Reverse engineering')).toBeInTheDocument();
      expect(screen.getByText('Requirement capture & Enrichment')).toBeInTheDocument();
      expect(screen.getByText('Context Library')).toBeInTheDocument();
      expect(screen.getByText('Capabilities & Industry Solution')).toBeInTheDocument();
      expect(screen.getByText('Components Library')).toBeInTheDocument();
      expect(screen.getByText('Dynamic Spec Development')).toBeInTheDocument();
      expect(screen.getByText('Spec to code Execution')).toBeInTheDocument();
      expect(screen.getByText('Runtime Operations')).toBeInTheDocument();
    });
  });

  describe('Scene rendering', () => {
    it('renders scene title and subtitle', () => {
      render(<SceneManager />);

      expect(screen.getByText('Test Scene')).toBeInTheDocument();
      expect(screen.getByText('Test subtitle')).toBeInTheDocument();
    });

    it('renders Back button when history exists', () => {
      render(<SceneManager />);

      expect(screen.getByText('Back')).toBeInTheDocument();
    });

    it('calls navigateSceneBack when Back button is clicked', () => {
      render(<SceneManager />);

      fireEvent.click(screen.getByText('Back'));
      expect(mockNavigateSceneBack).toHaveBeenCalled();
    });

    it('renders badge when present', () => {
      render(<SceneManager />);

      expect(screen.getByText('Test Badge')).toBeInTheDocument();
    });
  });
});
