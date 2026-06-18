# Mobile "Explore the Platform" Menu - Testing Guide

## What Was Implemented

A collapsible "Explore the platform" menu that appears on mobile devices (viewport ≤ 1024px) when the avatar is connected, positioned directly below the "Back" button in the SceneManager header.

## Files Modified

1. **src/lib/platform-navigation.ts** (NEW)
   - Shared navigation items constant

2. **src/components/voice/SceneManager.tsx**
   - Added mobile menu toggle button
   - Added dropdown with 9 navigation items
   - Only visible when: `isMobile` (whenever a scene is active on mobile)

3. **src/components/shared/CollapsibleSidebar.tsx**
   - Refactored to use shared navigation constants

4. **src/components/voice/SceneManager.test.tsx** (NEW)
   - Comprehensive unit tests for mobile menu functionality

## How to Test Manually

### Prerequisites
The mobile menu will ONLY appear when ALL these conditions are met:
1. ✅ Viewport width ≤ 1024px (mobile/tablet breakpoint)
2. ✅ A scene is active (SceneManager is rendering)

### Testing Steps

1. **Start the development server:**
   ```bash
   npm run dev
   ```

2. **Open the app in your browser:**
   ```
   http://localhost:3000
   ```

3. **Connect to the avatar:**
   - Click "Start conversation" button
   - Accept microphone permissions
   - Wait for connection to establish

4. **Trigger a scene to display:**
   - Ask the avatar a question (voice or text)
   - Wait for the agent to respond with content
   - The SceneManager should render with cards/content

5. **Resize browser to mobile:**
   - Open browser DevTools (F12 or Cmd+Option+I)
   - Toggle device toolbar (Cmd+Shift+M or Ctrl+Shift+M)
   - Select a mobile device preset (e.g., iPhone 14)
   - OR manually resize viewport to ≤ 1024px width

6. **Verify mobile menu appears:**
   - Look below the "Back" button in the header
   - You should see: **"Explore the platform ▼"**
   - Click it to expand the dropdown

7. **Test menu functionality:**
   - Click the menu button → dropdown expands
   - Verify all 9 navigation items are visible:
     - Developer experience
     - Reverse engineering
     - Requirement capture & Enrichment
     - Context Library
     - Capabilities & Industry Solution
     - Components Library
     - Dynamic Spec Development
     - Spec to code Execution
     - Runtime Operations
   - Click any item → should trigger tellAgent() and close menu
   - Click menu button again → dropdown collapses

### Debugging

If you don't see the menu:

**Check viewport size:**
```javascript
// In browser console:
window.innerWidth
// Should be ≤ 1024
```

**Check session state:**
```javascript
// In browser console (check React DevTools or Zustand store):
// Look for sessionState === 'connected'
```

**Check if SceneManager is rendering:**
- Look for `<div class="scene-content">` in the DOM
- If not present, trigger a scene by asking the avatar a question

**Desktop comparison:**
- On desktop (width > 1024px), the mobile menu should NOT appear
- Instead, you should see the sidebar on the left (hidden lg:flex)

## Visual Reference

### Mobile Layout (≤1024px, connected):
```
┌─────────────────────────┐
│ Header                  │
│  ← Back                 │
│  Explore the platform ▼ │ ← This button
│                         │
│  [Dropdown menu when    │
│   expanded]             │
│  • Developer experience │
│  • Reverse engineering  │
│  • ... (7 more items)   │
└─────────────────────────┘
```

### Desktop Layout (>1024px):
```
┌──────────────────────────────┐
│ [Sidebar]  │ Main Content    │
│ (Desktop   │                 │
│  only)     │  Scene...       │
└──────────────────────────────┘
```

## Expected Behavior

✅ **Should appear:**
- On mobile/tablet viewports (≤1024px)
- When a scene is active (SceneManager is rendering)

✅ **Should NOT appear:**
- On desktop viewports (>1024px)
- On the welcome landing page (before any scene is displayed)

✅ **Interactions:**
- Click button → toggle dropdown
- Click navigation item → trigger action + close dropdown
- Chevron icon changes (down → up when open)
