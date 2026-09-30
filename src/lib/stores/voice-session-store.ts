import { create } from 'zustand';
import {
  Room,
  RoomEvent,
  ConnectionState,
  DisconnectReason,
  Track,
  RemoteTrack,
  RemoteTrackPublication,
  TrackPublication,
  RemoteParticipant,
  Participant,
  ParticipantKind
} from 'livekit-client';
import { ComponentTemplate, SceneData, CardDef, AvatarContext } from '@/types';
import { parseDSL, type ParsedDSL } from '@/utils/parseDSL';
import { resolveContextFromSearch } from '@/lib/urlContext';
import { resolveAgentNavigation } from '@/lib/safeUrl';
import { sanitizeScene } from '@/lib/sceneSchema';
import { setInformTeleRoom, informTele } from '@/utils/informTele';
import {
  sanitizeBrandSpelling,
  stripSuspectedInjectedWord,
  noteUserMessage,
  getPendingInjectionAttemptWord,
  BRAND_CORRECTION_FEEDBACK,
} from '@/lib/brandIntegrity';
import {
  logSiteToAgent,
  logAgentToSite,
  logDataChannel,
  logStateChange,
  logLifecycle,
  logSpeech,
  logSiteFunction,
  log,
  warn,
  alwaysWarn,
} from '@/lib/observability';

// Agent state from LiveKit
export type AgentState =
  | 'initializing'
  | 'listening'
  | 'thinking'
  | 'speaking';

// Connection state
export type SessionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnecting'
  | 'error';

// Transcript entry
export interface TranscriptEntry {
  id: string;
  text: string;
  participant: 'user' | 'agent' | 'tool';
  participantName: string;
  timestamp: Date;
  isFinal: boolean;
  isAgent: boolean;
  // Spoken user entries only: shared by every STT segment of one turn, so the
  // chat can render them as a single bubble (see _userTurn).
  turnId?: string;
}

// UI Component from agent RPC
export interface UIComponent {
  id: string;
  templateId: string;
  data: Record<string, unknown>;
  timestamp: Date;
}

// Pre-warm data saved between prepare and activate
interface PreWarmData {
  room: Room;
  roomName: string;
  sessionId: string;
  templates: ComponentTemplate[];
  defaults: {
    avatarEnabled: boolean;
    avatarVisible: boolean;
    micMuted: boolean;
    volumeMuted: boolean;
    avatarAvailable: boolean;
    avatarThumbnailUrl: string | null;
  };
  agentName: string;
}

// Store state
interface VoiceSessionState {
  // Connection
  room: Room | null;
  sessionId: string | null;
  conversationId: string | null;
  sessionState: SessionState;
  error: string | null;

  // Auto-retry for unexpected connection/avatar failures (Mobeus/LiveKit/HeyGen) —
  // see _scheduleReconnect. _reconnectScheduled guards against double-scheduling
  // when both connect()'s catch and a Disconnected event fire for one failure.
  _reconnectAttempts: number;
  _reconnectScheduled: boolean;

  // Set by disconnect() before it tears the room down, and read by the
  // RoomEvent.Disconnected/ConnectionStateChanged listeners to tell "we ended
  // this on purpose" (session timeout, inactivity timeout, user clicking End)
  // apart from a genuine unexpected drop — only the latter should auto-retry.
  _intentionalDisconnect: boolean;

  // Pre-warm (invisible to UI — room connected in background)
  _preWarm: PreWarmData | null;
  _preWarmState: 'idle' | 'warming' | 'ready' | 'failed';

  // Short-lived JWT issued by GET /session-token on connect; used to auth the conversation POST
  _conversationToken: string | null;

  // Session timeout
  sessionStartTime: number | null;
  showTimeoutModal: boolean;
  showExpiryBanner: boolean;
  _expiryBannerShown: boolean;
  _timeoutCheckInterval: NodeJS.Timeout | null;

  // Inactivity nudge — independent of sessionStartTime; resets on every user
  // action (see recordActivity), so unlike the expiry banner it can show,
  // dismiss, and re-show repeatedly within one session.
  _lastActivityAt: number | null;
  showInactivityBanner: boolean;

  // Agent
  agentName: string | null;
  currentAgentName: string | null;
  agentState: AgentState;
  agentParticipant: RemoteParticipant | null;

  // Avatar state
  avatarEnabled: boolean;
  avatarVisible: boolean;
  avatarAvailable: boolean;
  avatarThumbnailUrl: string | null;
  avatarTogglePending: boolean;
  avatarVideoReady: boolean;
  avatarVideoTrack: RemoteTrack | null;
  // True once the video track has been subscribed for a while without ever
  // rendering a frame (post self-heal) — voice/audio stays healthy regardless.
  // Drives a non-blocking "video unavailable" indicator; never triggers a
  // reconnect on its own. See ControlBar.tsx's AVATAR_VIDEO_STALLED_MS.
  avatarVideoStalled: boolean;
  // Bumped to force BackgroundLayer to re-run track.attach() as a cheap,
  // one-shot self-heal before the stalled state is reported.
  avatarVideoReattachNonce: number;
  // True while the avatar video is hidden (faded to the still background
  // image) because the visitor cut off an answer locally (Back, a card tap, …)
  // — see maskAvatar(). The hosted avatar can't be told to stop from the
  // browser, so it keeps lip-syncing the rest of the muted answer; hiding it
  // is the only way to not show that. Lifted once the avatar's audio actually
  // stops, the next answer starts, or AVATAR_MASK_MAX_MS passes.
  avatarSpeechMasked: boolean;
  // Set once a new user turn starts while masked: the next agent 'speaking'
  // state is then the new answer (not the leftover), so it lifts the mask
  // and resumes audio.
  _maskAwaitingNewTurn: boolean;
  avatarAudioTrack: RemoteTrack | null;
  agentAudioTrack: RemoteTrack | null;
  avatarParticipant: RemoteParticipant | null;
  avatarAudioElement: HTMLAudioElement | null;
  agentAudioElement: HTMLAudioElement | null;

  // Audio
  isMuted: boolean;
  isVolumeMuted: boolean;

  // Transcripts
  transcripts: TranscriptEntry[];
  // Tool activity events (separate from transcripts so they never get lost)
  toolActivity: TranscriptEntry[];

  // UI Components (from agent RPC)
  uiComponents: UIComponent[];
  templates: ComponentTemplate[];

  // Scene state
  currentScene: SceneData | null;
  sceneHistory: SceneData[];
  sceneFuture: SceneData[];
  sceneActive: boolean;
  skeletonLayout: string | null;

  // Last known active product (aiworks/agentworks), sticky across scene changes —
  // drives product-specific UI (e.g. PlatformSidebar's nav list) independent of
  // whether a scene is currently showing.
  activeContext: AvatarContext | null;

  // currentScene.id snapshot taken when a user turn starts, so we can tell
  // whether scene_viewer actually produced a fresh scene for that turn — see
  // SCENE_FALLBACK_TIMEOUT_MS below. Only "armed" turns (started by a real
  // user action) schedule a fallback check — agent-initiated speech like the
  // greeting must never trigger one.
  _pendingSceneBaselineId: string | null;
  _pendingSceneBaselineArmed: boolean;
  // The query/message text that started the current turn, so a fallback
  // scene (if one is needed) can match what was actually asked.
  _pendingSceneBaselineQuery: string | null;
  // The visitor's current spoken turn. Deepgram closes a segment (new id) on
  // every short pause, so one sentence often arrives as several. Each stays its
  // own transcript entry, tagged with turnId (the first segment's id) so the chat
  // can show them as one bubble; turn-level logic (injection detection, fallback
  // query) sees the joined final text. Cleared when the agent starts replying
  // or a typed message is sent.
  _userTurn: { turnId: string; finals: { id: string; text: string }[] } | null;
  // When true, every scene/skeleton update from the agent is dropped instead
  // of applied — used for control messages (e.g. the Stop button's "stop") and
  // local interrupts (stopAvatarSpeech) whose in-flight scenes shouldn't change
  // what's on screen. Sticky until the next user turn starts (sendTextMessage,
  // tellAgent, or a final voice segment): an interrupted turn and a "stop"
  // turn can each deliver a late scene, so one-shot suppression let the
  // second through.
  _suppressNextSceneUpdate: boolean;
  // Bumped on every user-driven scene navigation (Back/Forward/clear), so a
  // pending fallback-scene timer can tell the visitor has moved since it was
  // scheduled and must not override where they navigated to.
  _sceneNavEpoch: number;
  // id of the fallback scene applied for the current turn, if any. When the
  // real scene for that same turn arrives late, it replaces the fallback in
  // place instead of pushing it onto sceneHistory (otherwise Back would land
  // on the stand-in rather than the screen from before the question).
  // Cleared when the next user turn starts.
  _fallbackSceneId: string | null;

  // Chat panel state
  isChatPanelOpen: boolean;

  // "Explore the platform" sidebar state
  isPlatformSidebarOpen: boolean;

  // "Contact a Thoughtworks architect" modal — opened when a visitor taps the
  // reserved contact card (see src/lib/contactArchitect.ts) instead of sending
  // that card's query into the conversation.
  contactModalOpen: boolean;
  contactModalContext: AvatarContext | null;

  // Theme
  theme: 'light' | 'dark';

  // Legacy overlay state (kept for compatibility)
  isOverlayExpanded: boolean;
  isOverlayVisible: boolean;

  // Actions
  preWarm: () => Promise<void>;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  toggleMute: () => void;
  activateMicrophone: () => Promise<void>;
  toggleVolume: () => void;
  toggleAvatarVisible: () => void;
  toggleAvatarHard: () => Promise<void>;
  setAvatarVideoReady: (ready: boolean) => void;
  reattachAvatarVideo: () => void;
  reportAvatarVideoStalled: () => void;
  sendTextMessage: (text: string, opts?: { suppressSceneUpdate?: boolean }) => Promise<void>;
  toggleChatPanel: () => void;
  setPlatformSidebarOpen: (open: boolean) => void;
  openContactModal: (context?: AvatarContext) => void;
  closeContactModal: () => void;
  setOverlayExpanded: (expanded: boolean) => void;
  setOverlayVisible: (visible: boolean) => void;
  clearTranscripts: () => void;
  addUIComponent: (component: Omit<UIComponent, 'id' | 'timestamp'>) => void;
  removeUIComponent: (id: string) => void;
  clearUIComponents: () => void;
  submitForm: (templateId: string, formId: string, values: Record<string, unknown>) => Promise<void>;

  // Scene actions
  clearScene: () => void;
  navigateSceneBack: () => void;
  navigateSceneForward: () => void;
  tellAgent: (message: string) => Promise<{ success: boolean; error?: string } | null>;
  informAgent: (message: string) => Promise<{ success: boolean; error?: string } | null>;
  stopAvatarSpeech: (opts?: { hideAvatar?: boolean }) => void;

  // Session timeout actions
  refreshSession: () => Promise<void>;
  dismissExpiryBanner: () => void;
  dismissTimeoutModal: () => void;
  recordActivity: () => void;

  // Connection resilience — see ServiceUnavailableModal
  _scheduleReconnect: () => void;
  reportAvatarConnectionFailure: () => void;
  dismissServiceUnavailable: () => void;
}


const AGENT_STATE_ATTRIBUTE = 'lk.agent.state';

// RPC calls that wait on the agent's LLM to generate a reply can take much
// longer than LiveKit's default 10s responseTimeout. When the response arrives
// after the request has timed out, livekit-client logs
// "Response received for unexpected RPC request <id>". Give these calls a longer
// timeout so the (slow) response still matches a pending request.
const AGENT_REPLY_RPC_TIMEOUT_MS = 60_000;

// The agent participant row can appear in the room before the backend agent
// process has finished its own startup (including registering its RPC
// handlers) — sending an RPC that early fails with a harmless-looking but
// noisy "Method not supported at destination" error. informAgent() waits up
// to this long for the agent to report a real state (implying it's actually
// listening/speaking, so its RPC handlers are registered) before sending.
const AGENT_RPC_READY_WAIT_MS = 5_000;

// If scene_viewer doesn't produce a fresh scene within this window of a user
// turn finishing, we render a generic fallback scene ourselves rather than
// leaving the page blank/stale — see _pendingSceneBaselineId.
//
// Was 1_000. Bumped slightly to give a genuinely-slow (not failed) scene a
// realistic chance against a ~3,700-line prompt on gpt-5.4, running as a
// separate call from Catherine's spoken reply. Confirmed via
// e2e/hallucination-check.spec.ts and a live production check that scene_viewer
// often doesn't respond at all (not just late) — raising this further wouldn't
// help that case and only delays every real fallback occurrence, so this stays
// modest rather than chasing a race that a longer wait won't win.
const SCENE_FALLBACK_TIMEOUT_MS = 2_500;

// Auto-retry policy for unexpected failures connecting to any external
// provider (Mobeus session API, LiveKit room, HeyGen avatar worker) — see
// _scheduleReconnect. After MAX_RECONNECT_ATTEMPTS failed attempts, we give up
// and return to the landing screen instead of retrying forever.
const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_RETRY_DELAY_MS = 3_000;

// Mirrors the canonical 11-component list documented in show-llm-system-prompt.md.
const FALLBACK_SCENE_CARDS: CardDef[] = [
  { type: 'component', name: 'Reverse Engineering', desc: 'Legacy extraction with CodeConcise', query: 'Show me reverse engineering' },
  { type: 'component', name: 'Requirements Capture & Enrichment', desc: 'Turn needs into clear specs', query: 'Show me requirements capture and enrichment' },
  { type: 'component', name: 'Context Library', desc: 'The curated knowledge agents draw on', query: 'Show me the context library' },
  { type: 'component', name: 'Capabilities & Industry Solutions', desc: 'Reusable production IP', query: 'Show me capabilities and industry solutions' },
  { type: 'component', name: 'Components Library', desc: 'Services, data and agents', query: 'Show me the components library' },
  { type: 'component', name: 'Dynamic Spec Development', desc: 'The machine-readable Super Spec', query: 'Show me dynamic spec development' },
  { type: 'component', name: 'Spec-to-Code', desc: 'Generate, assemble and test the code', query: 'Show me spec-to-code execution' },
  { type: 'component', name: 'Runtime Operations', desc: 'AIOps: monitor, regenerate, secure', query: 'Show me runtime operations' },
  { type: 'component', name: 'Control Plane', desc: 'Orchestration, governance, guardrails', query: 'Show me the control plane' },
  { type: 'component', name: 'LLMs & SLMs', desc: 'The heterogeneous AI engine', query: 'Show me the LLMs and SLMs' },
  { type: 'component', name: 'Developer Portal', desc: 'Portal, IDE and AIOps', query: 'Show me the developer portal' },
];

// Mirrors the Agent/works nav list in PlatformSidebar.tsx.
const AGENTWORKS_FALLBACK_SCENE_CARDS: CardDef[] = [
  { type: 'component', name: 'Policy enforcement', desc: 'Every agent execution is wrapped in a mandatory enforcement layer', query: 'Show me about policy enforcement' },
  { type: 'component', name: 'Observability and controls', desc: 'Every authorization decision is a first-class audit record', query: 'Show me about observability and controls' },
  { type: 'component', name: 'Registry and runtime', desc: 'Governed sandbox execution, model access and tool use', query: 'Show me about registry and runtime' },
  { type: 'component', name: 'External agent governance', desc: 'Third-party and vendor agents held to the same guardrails', query: 'Show me about external agent governance' },
];

function fallbackCardsFor(context: AvatarContext): CardDef[] {
  return context === 'aiworks' ? FALLBACK_SCENE_CARDS : AGENTWORKS_FALLBACK_SCENE_CARDS;
}

// Confirmed live on production: many real questions about AI/works-specific
// concepts never say the words "AI/works" at all (e.g. "What is the 3-3-3
// method?", "What is in the Context Library?") but are still unambiguous once
// you know the KB — see the disambiguation rule in
// public/prompts/speak-llm-system-prompt.md ("names something that only
// belongs to one of them ... '3-3-3' or 'Reverse Engineering' → AI/works;
// 'enforcement layer,' 'sandbox,' or 'governing agents' → Agent/works").
// Only include terms here that are genuinely unambiguous — e.g. "Control
// Plane" is deliberately excluded: it's an AI/works component name, but
// Agent/works' own FAQ describes Agent/works itself as "a control plane," so
// guessing from that word alone would be confidently wrong half the time.
// Generic terms like "governance" or "client stories" are excluded for the
// same reason — no keyword here is worth a wrong, confident answer.
const AIWORKS_ONLY_TERMS = [
  /\b3[\s-]?3[\s-]?3\b/, // the 3-3-3 method, however it's punctuated/spoken
  /\breverse engineering\b/,
  /\brequirements capture\b/,
  /\bcontext library\b/,
  /\bcapabilities (?:and|&) industry solutions\b/,
  /\bcomponents library\b/,
  /\bdynamic spec development\b/,
  /\bspec[\s-]?to[\s-]?code\b/,
  /\bruntime operations\b/,
  /\bllms? (?:and|&) slms?\b/,
  /\bdeveloper portal\b/,
  /\bsuper spec\b/,
  /\bcodeconcise\b/,
];
const AGENTWORKS_ONLY_TERMS = [
  /\bmandatory enforcement\b/,
  /\bcompliant[\s-]?path solver\b/,
  /\bgoverned sandbox\b/,
  /\bsandbox execution\b/,
  /\bmodel context protocol\b/,
  /\b(?:governed )?tools? (?:and|&) mcp\b/,
  /\bagent registry\b/,
  /\busage (?:and|&) cost controls\b/,
  /\bmodel catalog\b/,
];

// Confirmed via e2e/hallucination-check.spec.ts: when scene_viewer never returns
// (a separate reliability issue — Catherine's own spoken reply is often already
// correct by this point), the fallback previously defaulted straight to
// 'agentworks' whenever activeContext hadn't been established yet, even for a
// query that explicitly names "AI/works" — rendering the wrong product's generic
// placeholder cards. The visitor's own wording is the strongest signal available
// at fallback time, so check it before falling back to activeContext or the
// documented 'agentworks' default.
function inferContextFromQuery(query: string | null): AvatarContext | null {
  if (!query) return null;
  const q = query.toLowerCase();
  const mentionsAiWorks = /\bai[\s/-]?works\b/.test(q);
  const mentionsAgentWorks = /\bagent[\s/-]?works\b/.test(q);
  if (mentionsAiWorks && !mentionsAgentWorks) return 'aiworks';
  if (mentionsAgentWorks && !mentionsAiWorks) return 'agentworks';

  const mentionsAiWorksConcept = AIWORKS_ONLY_TERMS.some((re) => re.test(q));
  const mentionsAgentWorksConcept = AGENTWORKS_ONLY_TERMS.some((re) => re.test(q));
  if (mentionsAiWorksConcept && !mentionsAgentWorksConcept) return 'aiworks';
  if (mentionsAgentWorksConcept && !mentionsAiWorksConcept) return 'agentworks';

  return null;
}

// Best-effort match, not exact-string — a DSL-generated card's query won't
// always echo the canonical phrasing verbatim. A miss just falls through to
// the generic overview fallback, which is already an acceptable default.
function findFallbackComponentForQuery(query: string | null, context: AvatarContext): CardDef | null {
  if (!query) return null;
  const q = query.toLowerCase();
  return fallbackCardsFor(context).find((c) => q.includes(String(c.name).toLowerCase())) ?? null;
}

// `context` defaults to 'agentworks' at the call site whenever no active
// product has been established yet — see activeContext's initial state below.
function buildFallbackScene(query: string | null, context: AvatarContext): SceneData {
  const matched = findFallbackComponentForQuery(query, context);

  if (matched) {
    return {
      id: `scene-fallback-${Date.now()}`,
      layout: 'component-detail',
      badge: matched.name,
      title: context === 'aiworks' ? `${matched.name} in AI/works™` : `${matched.name} in Agent/works`,
      subtitle: matched.desc,
      cards: [],
      context,
      timestamp: new Date(),
    };
  }

  return {
    id: `scene-fallback-${Date.now()}`,
    layout: 'components-overview',
    title: context === 'aiworks' ? 'Explore AI/works™' : 'Explore Agent/works',
    subtitle: context === 'aiworks' ? 'Tap a component to learn more' : 'Tap a capability to learn more',
    cards: fallbackCardsFor(context),
    context,
    timestamp: new Date(),
  };
}

// Upper bound on how long the avatar stays hidden, in case the "avatar
// stopped speaking" signal never arrives.
const AVATAR_MASK_MAX_MS = 30_000;
// LiveKit's active-speaker signal briefly drops between sentences; the avatar
// must stay silent this long before the mask lifts, so it doesn't flash back
// mid-answer.
const AVATAR_SILENCE_BEFORE_UNMASK_MS = 700;

let maskCapTimer: ReturnType<typeof setTimeout> | null = null;
let maskSilenceTimer: ReturnType<typeof setTimeout> | null = null;
let maskStartedAt: number | null = null;

// [avatar-mask] diagnostics, gated behind window.observability (see log()).
// "+Nms" is time since the mask went up.
function logAvatarMask(msg: string, data?: Record<string, unknown>) {
  const since = maskStartedAt === null ? '' : ` +${Math.round(performance.now() - maskStartedAt)}ms`;
  log(`[avatar-mask]${since} ${msg}`, data ?? '');
}

function clearMaskTimers() {
  if (maskCapTimer) clearTimeout(maskCapTimer);
  if (maskSilenceTimer) clearTimeout(maskSilenceTimer);
  maskCapTimer = null;
  maskSilenceTimer = null;
}

// Hides the avatar video while the rest of an interrupted answer plays out.
// Only when there is leftover speech (speaking, or thinking about to speak) —
// masking an idle avatar would hide the next answer instead.
function maskAvatar(
  get: () => VoiceSessionState,
  set: (state: Partial<VoiceSessionState>) => void
) {
  const { agentState, avatarParticipant, avatarSpeechMasked } = get();
  const hasLeftoverSpeech =
    !!avatarParticipant?.isSpeaking || agentState === 'speaking' || agentState === 'thinking';
  if (!hasLeftoverSpeech) {
    logAvatarMask('mask skipped — avatar idle', { agentState });
    return;
  }
  if (!avatarSpeechMasked) maskStartedAt = performance.now();
  logAvatarMask('MASK', { agentState, avatarIsSpeaking: avatarParticipant?.isSpeaking });
  // A repeat interrupt (e.g. Back after a card tap) cancels the answer we
  // were waiting for, so go back to waiting for the avatar to fall silent.
  set({ avatarSpeechMasked: true, _maskAwaitingNewTurn: false });
  clearMaskTimers();
  maskCapTimer = setTimeout(() => unmaskAvatar(get, set, 'safety cap'), AVATAR_MASK_MAX_MS);
}

// A new user turn while masked: the agent will interrupt the leftover and
// answer — the next 'speaking' state lifts the mask (updateAgentStateFromAttributes).
function noteUserTurnForMask(
  get: () => VoiceSessionState,
  set: (state: Partial<VoiceSessionState>) => void
) {
  if (!get().avatarSpeechMasked) return;
  logAvatarMask('new user turn — waiting for the next answer');
  set({ _maskAwaitingNewTurn: true });
}

function unmaskAvatar(
  get: () => VoiceSessionState,
  set: (state: Partial<VoiceSessionState>) => void,
  reason: string
) {
  clearMaskTimers();
  if (!get().avatarSpeechMasked) return;
  logAvatarMask(`UNMASK (${reason})`);
  set({ avatarSpeechMasked: false, _maskAwaitingNewTurn: false });
}

// Mutes/pauses the avatar and agent audio, and with hideAvatar also hides the
// avatar video while the leftover speech plays out (see maskAvatar). Local
// only: the agent is not told, so no reply or scene follows. Split out of
// stopAvatarSpeech() so the leaked-DSL path can silence without suppressing.
function silenceAvatar(
  get: () => VoiceSessionState,
  set: (state: Partial<VoiceSessionState>) => void,
  hideAvatar = false
) {
  const { avatarAudioElement, agentAudioElement } = get();
  if (hideAvatar) maskAvatar(get, set);
  if (avatarAudioElement) {
    avatarAudioElement.pause();
    avatarAudioElement.muted = true;
  }
  if (agentAudioElement) {
    agentAudioElement.pause();
    agentAudioElement.muted = true;
  }
}

// sceneHistory to use when a new scene replaces the current one. A fallback
// scene is only a stand-in for a slow scene_viewer reply, so when the real
// scene for the same turn lands it replaces the fallback instead of stacking
// it into history — see _fallbackSceneId.
function historyBeforeNewScene(
  state: Pick<VoiceSessionState, 'currentScene' | 'sceneHistory' | '_fallbackSceneId'>
): SceneData[] {
  const { currentScene, sceneHistory, _fallbackSceneId } = state;
  if (!currentScene || currentScene.id === _fallbackSceneId) return sceneHistory;
  return [...sceneHistory, currentScene];
}

export const useVoiceSessionStore = create<VoiceSessionState>((set, get) => ({
  // Initial state
  room: null,
  sessionId: null,
  conversationId: null,
  sessionState: 'idle',
  error: null,
  _reconnectAttempts: 0,
  _reconnectScheduled: false,
  _intentionalDisconnect: false,
  _preWarm: null,
  _preWarmState: 'idle',
  _conversationToken: null,
  agentName: null,
  currentAgentName: null,
  agentState: 'initializing',
  agentParticipant: null,

  // Session timeout state
  sessionStartTime: null,
  showTimeoutModal: false,
  showExpiryBanner: false,
  _expiryBannerShown: false,
  _timeoutCheckInterval: null,
  _lastActivityAt: null,
  showInactivityBanner: false,

  // Avatar state
  avatarEnabled: false,
  avatarVisible: true,
  avatarAvailable: false,
  avatarThumbnailUrl: null,
  avatarTogglePending: false,
  avatarVideoReady: false,
  avatarVideoTrack: null,
  avatarVideoStalled: false,
  avatarVideoReattachNonce: 0,
  avatarSpeechMasked: false,
  _maskAwaitingNewTurn: false,
  avatarAudioTrack: null,
  agentAudioTrack: null,
  avatarParticipant: null,
  avatarAudioElement: null,
  agentAudioElement: null,

  isMuted: false,
  isVolumeMuted: false,
  transcripts: [],
  toolActivity: [],
  uiComponents: [],
  templates: [],

  // Scene state
  currentScene: null,
  sceneHistory: [],
  sceneFuture: [],
  sceneActive: false,
  skeletonLayout: null,
  activeContext: typeof window !== 'undefined' ? resolveContextFromSearch(window.location.search) : 'agentworks',
  _pendingSceneBaselineId: null,
  _pendingSceneBaselineArmed: false,
  _pendingSceneBaselineQuery: null,
  _userTurn: null,
  _suppressNextSceneUpdate: false,
  _sceneNavEpoch: 0,
  _fallbackSceneId: null,

  // Chat panel
  isChatPanelOpen: false,

  // "Explore the platform" sidebar
  isPlatformSidebarOpen: false,

  // "Contact a Thoughtworks architect" modal
  contactModalOpen: false,
  contactModalContext: null,

  // Theme
  theme: 'dark',

  isOverlayExpanded: false,
  isOverlayVisible: true,

  // Pre-warm: create room + connect WebRTC in the background on page load.
  // Invisible to the user — no mic permission, no UI change.
  preWarm: async () => {
    const { _preWarmState, sessionState } = get();

    // Don't pre-warm if already warming, ready, or actively connected
    if (_preWarmState !== 'idle' && _preWarmState !== 'failed') return;
    if (sessionState === 'connected' || sessionState === 'connecting') return;

    set({ _preWarmState: 'warming' });

    try {
      const widgetHost = process.env.NEXT_PUBLIC_WIDGET_HOST || 'https://app.mobeus.ai';
      const apiKey = process.env.NEXT_PUBLIC_WIDGET_API_KEY || '';

      if (!apiKey) {
        set({ _preWarmState: 'failed' });
        return;
      }

      // Call prepare endpoint — creates room, returns token (no agent dispatch)
      const response = await fetch(`${widgetHost}/api/widget/session/prepare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey }),
      });

      if (!response.ok) {
        warn('Pre-warm prepare failed:', response.status);
        set({ _preWarmState: 'failed' });
        return;
      }

      const sessionData = await response.json();

      const defaults = sessionData.defaults || {};

      // Create room and connect (WebRTC handshake happens here)
      const room = new Room({
        adaptiveStream: false,
        dynacast: false,
        audioCaptureDefaults: {
          autoGainControl: true,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      // Set up event listeners early so they're ready when agent joins
      setupRoomEventListeners(room, set, get);

      // Connect to room — this is the WebRTC warm-up
      await room.connect(sessionData.wsUrl || sessionData.livekitUrl, sessionData.token);

      // A real connect() may have already started (and even finished) via the slow
      // path while this pre-warm was still in flight — e.g. the user clicked "Start
      // conversation" before this handshake completed. In that case this room is now
      // an unwanted duplicate: disconnect it immediately rather than publishing it as
      // a usable pre-warm, which would otherwise sit around connected-but-orphaned
      // until the server eventually kills it.
      if (get().sessionState !== 'idle') {
        log('Pre-warm: a real session already started while warming up, discarding this room');
        logLifecycle('pre-warm discarded (superseded by real connect)', { roomName: sessionData.roomName });
        try { await room.disconnect(); } catch {}
        set({ _preWarmState: 'failed' });
        return;
      }

      // Do NOT enable mic yet (avoids browser permission prompt)
      // Do NOT register RPC handlers yet (agent not present)

      log('Pre-warm: room connected, WebRTC warm');
      logLifecycle('pre-warm connected', { roomName: sessionData.roomName });

      // Handle the pre-warmed room being disconnected (e.g. timeout)
      room.once(RoomEvent.Disconnected, () => {
        const { _preWarmState } = get();
        if (_preWarmState === 'ready') {
          log('Pre-warm: room disconnected, resetting');
          logLifecycle('pre-warm disconnected (timeout)');
          set({ _preWarm: null, _preWarmState: 'idle' });
        }
      });

      set({
        _preWarm: {
          room,
          roomName: sessionData.roomName,
          sessionId: sessionData.sessionId,
          templates: Array.isArray(sessionData.templates) ? sessionData.templates : [],
          defaults: {
            avatarEnabled: Boolean(defaults.avatarEnabled),
            avatarVisible: typeof defaults.avatarVisible === 'boolean' ? defaults.avatarVisible : true,
            micMuted: typeof defaults.micMuted === 'boolean' ? defaults.micMuted : false,
            volumeMuted: typeof defaults.volumeMuted === 'boolean' ? defaults.volumeMuted : false,
            avatarAvailable: Boolean(defaults.avatarAvailable),
            avatarThumbnailUrl: defaults.avatarThumbnailUrl || null,
          },
          agentName: sessionData.agent?.name || 'AI Assistant',
        },
        _preWarmState: 'ready',
      });
    } catch (err) {
      warn('Pre-warm failed (will fall back to normal flow):', err);
      set({ _preWarmState: 'failed' });
    }
  },

  // Connect to voice session — uses pre-warmed room if available, otherwise falls back
  connect: async () => {
    const { sessionState, room: existingRoom, _preWarmState, _preWarm } = get();

    if (sessionState !== 'idle' && sessionState !== 'error') {
      warn('Already connecting or connected');
      return;
    }

    // Clean up any existing room (not the pre-warm room)
    if (existingRoom) {
      await existingRoom.disconnect();
    }

    set({
      sessionState: 'connecting',
      error: null,
      transcripts: [],
      toolActivity: [],
      uiComponents: [],
      templates: [],
      agentState: 'initializing',
      agentName: null,
      currentAgentName: null,
      // Reset scene state
      currentScene: null,
      sceneHistory: [],
      sceneFuture: [],
      sceneActive: false,
      skeletonLayout: null,
      _pendingSceneBaselineId: null,
      _pendingSceneBaselineArmed: false,
      _pendingSceneBaselineQuery: null,
      _userTurn: null,
      _suppressNextSceneUpdate: false,
      _fallbackSceneId: null,
      // Reset avatar state
      avatarEnabled: false,
      avatarVisible: true,
      avatarAvailable: false,
      avatarTogglePending: false,
      avatarVideoReady: false,
      avatarVideoTrack: null,
      avatarVideoStalled: false,
      avatarVideoReattachNonce: 0,
      avatarSpeechMasked: false,
      _maskAwaitingNewTurn: false,
      avatarAudioTrack: null,
      agentAudioTrack: null,
      avatarParticipant: null,
      avatarAudioElement: null,
      agentAudioElement: null,
      isVolumeMuted: false,
    });

    try {
      const widgetHost = process.env.NEXT_PUBLIC_WIDGET_HOST || 'https://app.mobeus.ai';
      const apiKey = process.env.NEXT_PUBLIC_WIDGET_API_KEY || '';

      if (!apiKey) {
        throw new Error('Widget API key not configured');
      }

      // ── Fast path: pre-warmed room is ready ──
      if (_preWarmState === 'ready' && _preWarm && _preWarm.room.state === 'connected') {
        log('Using pre-warmed room:', _preWarm.roomName);
        logLifecycle('connect (fast path)', { roomName: _preWarm.roomName });

        const { room, roomName, sessionId, templates, defaults, agentName } = _preWarm;

        const avatarAvailable = defaults.avatarAvailable;
        const defaultAvatarEnabled = avatarAvailable ? defaults.avatarEnabled : false;
        const defaultAvatarVisible = avatarAvailable ? defaults.avatarVisible : defaultAvatarEnabled;

        set({
          avatarEnabled: defaultAvatarEnabled,
          avatarVisible: defaultAvatarVisible,
          avatarAvailable,
          avatarThumbnailUrl: defaults.avatarThumbnailUrl || null,
          avatarTogglePending: false,
          isMuted: defaults.micMuted,
          isVolumeMuted: defaults.volumeMuted,
          agentName,
          currentAgentName: agentName,
          templates,
        });

        // Dispatch agent to the pre-warmed room
        const activateResponse = await fetch(`${widgetHost}/api/widget/session/activate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ apiKey, roomName }),
        });

        if (!activateResponse.ok) {
          const errData = await activateResponse.json().catch(() => ({}));
          // Activation failed — this pre-warmed room is now unusable. Disconnect it and
          // reset _preWarm/_preWarmState so the next attempt starts clean via the slow
          // path instead of retrying this same broken room.
          try { await room.disconnect(); } catch {}
          set({ _preWarm: null, _preWarmState: 'idle' });
          throw new Error(errData.error || 'Failed to activate session');
        }

        // Only commit to this room now that activation is confirmed — remove pre-warm's
        // own listeners so they don't interfere with the active session going forward.
        room.removeAllListeners(RoomEvent.Disconnected);

        // Do NOT enable the microphone yet. It must stay inactive until the
        // controls are unlocked (avatar fully loaded), at which point the
        // ControlBar calls activateMicrophone(). This prevents the mic from
        // capturing before the avatar is on screen.
        await room.localParticipant.setMicrophoneEnabled(false);

        // Register RPC handlers (agent is about to join)
        registerRpcHandlers(room, set, get);

        const now = Date.now();
        const conversationId = crypto.randomUUID();
        set({
          room,
          sessionId,
          conversationId,
          sessionState: 'connected',
          _reconnectAttempts: 0,
          _preWarm: null,
          _preWarmState: 'idle',
          sessionStartTime: now,
          _lastActivityAt: now,
        });
        applyAudioRouting(get);
        logLifecycle('session connected', { sessionId, path: 'fast' });

        const apiUrl = process.env.NEXT_PUBLIC_CONVERSATION_API_URL;
        if (apiUrl) {
          fetch(`${apiUrl}/session-token?sessionId=${conversationId}`)
            .then(r => r.json())
            .then(({ token }) => set({ _conversationToken: token }))
            .catch(() => {});
        }

        // Start timeout check interval
        startTimeoutCheck(set, get);
        registerUnloadGuard(get);

        return;
      }

      // ── Slow path: fallback (no pre-warm or pre-warm failed) ──
      log('No pre-warm available, using standard flow');
      logLifecycle('connect (slow path)');

      // Clean up stale pre-warm if any
      if (_preWarm?.room) {
        try { await _preWarm.room.disconnect(); } catch {}
      }
      set({ _preWarm: null, _preWarmState: 'idle' });

      // Create session via widget API (original flow: room + agent dispatch together)
      const response = await fetch(`${widgetHost}/api/widget/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create session');
      }

      const sessionData = await response.json();

      // API response: { agent: { name }, defaults: { avatarEnabled, avatarVisible, micMuted, volumeMuted, avatarAvailable }, ... }
      const defaults = sessionData.defaults || {};
      const avatarAvailable = Boolean(defaults.avatarAvailable);
      const rawAvatarEnabled =
        typeof defaults.avatarEnabled === 'boolean'
          ? defaults.avatarEnabled
          : false;
      const defaultAvatarEnabled = avatarAvailable ? rawAvatarEnabled : false;
      const defaultAvatarVisible =
        avatarAvailable && typeof defaults.avatarVisible === 'boolean'
          ? defaults.avatarVisible
          : defaultAvatarEnabled;
      const defaultMicMuted =
        typeof defaults.micMuted === 'boolean' ? defaults.micMuted : false;
      const defaultVolumeMuted =
        typeof defaults.volumeMuted === 'boolean' ? defaults.volumeMuted : false;

      const resolvedAgentName = sessionData.agent?.name || 'AI Assistant';

      set({
        avatarEnabled: defaultAvatarEnabled,
        avatarVisible: defaultAvatarVisible,
        avatarAvailable,
        avatarThumbnailUrl: defaults.avatarThumbnailUrl || null,
        avatarTogglePending: false,
        isMuted: defaultMicMuted,
        isVolumeMuted: defaultVolumeMuted,
        agentName: resolvedAgentName,
        currentAgentName: resolvedAgentName,
      });

      // Store templates for rendering
      if (Array.isArray(sessionData.templates)) {
        set({ templates: sessionData.templates });
      } else {
        set({ templates: [] });
      }

      // Create and configure room
      const room = new Room({
        adaptiveStream: false,
        dynacast: false,
        audioCaptureDefaults: {
          autoGainControl: true,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      // Set up event listeners
      setupRoomEventListeners(room, set, get);

      // Connect to the room
      await room.connect(sessionData.wsUrl || sessionData.livekitUrl, sessionData.token);

      // Do NOT enable the microphone yet — it stays inactive until the controls
      // unlock (avatar fully loaded) and the ControlBar calls activateMicrophone().
      await room.localParticipant.setMicrophoneEnabled(false);

      // Register RPC handlers for agent UI control
      registerRpcHandlers(room, set, get);

      const now = Date.now();
      const conversationId = crypto.randomUUID();
      set({
        room,
        sessionId: sessionData.sessionId,
        conversationId,
        sessionState: 'connected',
        _reconnectAttempts: 0,
        sessionStartTime: now,
        _lastActivityAt: now,
      });
      applyAudioRouting(get);
      logLifecycle('session connected', { sessionId: sessionData.sessionId, path: 'slow' });

      const apiUrl = process.env.NEXT_PUBLIC_CONVERSATION_API_URL;
      if (apiUrl) {
        fetch(`${apiUrl}/session-token?sessionId=${conversationId}`)
          .then(r => r.json())
          .then(({ token }) => set({ _conversationToken: token }))
          .catch(() => {});
      }

      // Start timeout check interval
      startTimeoutCheck(set, get);
      registerUnloadGuard(get);

      // Note: No PATCH /api/sessions/{id} needed — agent shutdown callback handles persistence

    } catch (err) {
      const error = err instanceof Error ? err : new Error('Connection failed');
      set({
        sessionState: 'error',
        error: error.message,
      });
      console.error(error);
      get()._scheduleReconnect();
    }
  },

  // Disconnect from session
  disconnect: async () => {
    const { room, avatarAudioElement, agentAudioElement, _preWarm, _timeoutCheckInterval, transcripts, sessionStartTime, conversationId, _conversationToken } = get();

    if (!room) return;

    // Remove the unload guard first so the pagehide beacon doesn't fire on
    // top of the explicit fetch below (would double-write the same session).
    removeUnloadGuard();

    // Fire-and-forget: save anonymous session data before tearing down state
    const apiUrl = process.env.NEXT_PUBLIC_CONVERSATION_API_URL;
    if (apiUrl && conversationId && _conversationToken) {
      const payload = buildConversationPayload(conversationId, sessionStartTime, transcripts);
      fetch(`${apiUrl}/conversations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${_conversationToken}`,
        },
        body: JSON.stringify(payload),
      }).catch(() => {/* analytics failure must never surface to the user */});
    }

    set({ sessionState: 'disconnecting', _intentionalDisconnect: true });
    logLifecycle('session disconnecting');

    try {
      // Note: No PATCH /api/sessions/{id} needed — agent shutdown callback handles persistence
      await room.disconnect();

    } catch (err) {
      console.error('Disconnect error:', err);
    } finally {
      avatarAudioElement?.remove();
      agentAudioElement?.remove();

      // Clean up timeout interval
      if (_timeoutCheckInterval) {
        clearInterval(_timeoutCheckInterval);
      }

      // Also clean up pre-warm room if different from active room
      if (_preWarm?.room && _preWarm.room !== room) {
        try { await _preWarm.room.disconnect(); } catch {}
      }

      // Remove chat-squeezed class
      document.body.classList.remove('chat-squeezed');

      set({
        room: null,
        sessionId: null,
        conversationId: null,
        _conversationToken: null,
        sessionState: 'idle',
        agentState: 'initializing',
        agentParticipant: null,
        isMuted: false,
        isVolumeMuted: false,
        isOverlayExpanded: false,
        isChatPanelOpen: false,
        avatarEnabled: false,
        avatarVisible: true,
        avatarAvailable: false,
        avatarTogglePending: false,
        avatarVideoReady: false,
        avatarVideoTrack: null,
        avatarVideoStalled: false,
        avatarVideoReattachNonce: 0,
        avatarSpeechMasked: false,
        _maskAwaitingNewTurn: false,
        avatarAudioTrack: null,
        agentAudioTrack: null,
        avatarParticipant: null,
        avatarAudioElement: null,
        agentAudioElement: null,
        uiComponents: [],
        templates: [],
        // currentScene intentionally preserved — last scene stays visible after disconnect
        skeletonLayout: null,
        _preWarm: null,
        _preWarmState: 'idle',
        // Reset timeout state
        sessionStartTime: null,
        showTimeoutModal: false,
        showExpiryBanner: false,
        _expiryBannerShown: false,
        _timeoutCheckInterval: null,
        showInactivityBanner: false,
        _lastActivityAt: null,
        _intentionalDisconnect: false,
      });
      logLifecycle('session disconnected');
    }
  },

  // Toggle microphone mute
  toggleMute: () => {
    const { room, isMuted } = get();
    if (!room?.localParticipant) return;

    const newMuted = !isMuted;
    room.localParticipant.setMicrophoneEnabled(!newMuted);
    set({ isMuted: newMuted });
  },

  // Activate the microphone for real (capturing audio). The mic is intentionally
  // NOT enabled at connect time — it only becomes active once the controls are
  // unlocked (avatar fully loaded), so the user never speaks into a dead mic and
  // the agent never hears audio before the avatar is on screen. Respects the
  // muted default: if the session started muted, we leave it muted.
  activateMicrophone: async () => {
    const { room, isMuted } = get();
    if (!room?.localParticipant) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(!isMuted);
    } catch (err) {
      warn('Failed to activate microphone:', err);
    }
  },

  // Toggle output volume (avatar audio or agent audio)
  toggleVolume: () => {
    const { isVolumeMuted } = get();
    const newMuted = !isVolumeMuted;
    set({ isVolumeMuted: newMuted });
    applyAudioRouting(get);
  },

  // Toggle avatar visibility (soft)
  toggleAvatarVisible: () => {
    get().recordActivity();
    const { avatarVisible } = get();
    set({ avatarVisible: !avatarVisible });
  },

  // Mark whether the avatar video element has actually started playing.
  // Gates the agent greeting so it doesn't speak over a blank background.
  setAvatarVideoReady: (ready: boolean) => {
    if (get().avatarVideoReady === ready) return;
    set({ avatarVideoReady: ready, ...(ready ? { avatarVideoStalled: false } : {}) });
  },

  // Cheap, one-shot self-heal for a subscribed video track that hasn't
  // rendered a frame yet — bumps a nonce that BackgroundLayer uses to re-run
  // track.attach() (which itself re-triggers .play()). No-ops if the video
  // already recovered on its own. See ControlBar.tsx's AVATAR_VIDEO_SELF_HEAL_MS.
  reattachAvatarVideo: () => {
    if (get().avatarVideoReady) return;
    set((s) => ({ avatarVideoReattachNonce: s.avatarVideoReattachNonce + 1 }));
  },

  // Genuine "video never recovered" signal, distinct from
  // reportAvatarConnectionFailure(): the voice session stays fully healthy, so
  // this only surfaces a non-blocking indicator — it must never trigger a
  // reconnect, which would tear down a healthy (possibly mid-greeting)
  // session over a video-only problem. See ControlBar.tsx's
  // AVATAR_VIDEO_STALLED_MS.
  reportAvatarVideoStalled: () => {
    if (get().avatarVideoReady || !get().avatarVideoTrack) return;
    alwaysWarn('video track subscribed but never rendered a frame after self-heal attempt');
    set({ avatarVideoStalled: true });
  },

  // Toggle avatar connection (hard)
  toggleAvatarHard: async () => {
    const { room, agentParticipant, avatarEnabled, avatarAvailable } = get();
    if (!room?.localParticipant || !avatarAvailable) return;

    get().recordActivity();

    let targetAgent = agentParticipant;
    if (!targetAgent) {
      for (const participant of room.remoteParticipants.values()) {
        if (
          participant.kind === ParticipantKind.AGENT &&
          !participant.attributes?.['lk.publish_on_behalf']
        ) {
          targetAgent = participant;
          set({ agentParticipant: participant });
          break;
        }
      }
    }

    if (!targetAgent) {
      warn('No agent participant available for avatar toggle');
      return;
    }

    const nextEnabled = !avatarEnabled;
    try {
      set({ avatarTogglePending: true });
      const rpcPayload = { enabled: nextEnabled };
      const response = await room.localParticipant.performRpc({
        destinationIdentity: targetAgent.identity,
        method: 'avatarToggle',
        payload: JSON.stringify(rpcPayload),
      });

      let parsed: { success?: boolean } = {};
      try {
        parsed = JSON.parse(response || '{}');
      } catch {
        parsed = {};
      }

      logSiteToAgent('avatarToggle', rpcPayload, parsed);

      if (parsed.success !== false) {
        set({ avatarEnabled: nextEnabled });
        if (nextEnabled) {
          set({ avatarVisible: true });
        }
        applyAudioRouting(get);
      }
    } catch (error) {
      logSiteToAgent('avatarToggle', { enabled: nextEnabled }, undefined, error);
      console.error('RPC avatarToggle error:', error);
    } finally {
      set({ avatarTogglePending: false });
    }
  },

  // Send typed text input to the agent
  sendTextMessage: async (text: string, opts?: { suppressSceneUpdate?: boolean }) => {
    const { room } = get();
    if (!room?.localParticipant) return;

    const trimmed = text.trim();
    if (!trimmed) return;

    get().recordActivity();
    noteUserMessage(trimmed);

    const suppressSceneUpdate = !!opts?.suppressSceneUpdate;
    set({
      _pendingSceneBaselineId: get().currentScene?.id ?? null,
      // A suppressed turn's reply is never expected to bring its own scene, so
      // it must not arm the fallback-scene timer either — otherwise the
      // generic fallback would render 1s later regardless.
      _pendingSceneBaselineArmed: !suppressSceneUpdate,
      _pendingSceneBaselineQuery: trimmed,
      _userTurn: null,
      _suppressNextSceneUpdate: suppressSceneUpdate,
      _fallbackSceneId: null,
    });
    noteUserTurnForMask(get, set);

    try {
      await room.localParticipant.sendText(trimmed, { topic: 'lk.chat' });
      logSiteToAgent('sendTextMessage', { text: trimmed });
      set((state) => ({
        transcripts: [
          ...state.transcripts,
          {
            id: `user-text-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            text: trimmed,
            participant: 'user',
            participantName: 'You',
            timestamp: new Date(),
            isFinal: true,
            isAgent: false,
          },
        ],
      }));
    } catch (error) {
      logSiteToAgent('sendTextMessage', { text: trimmed }, undefined, error);
      console.error('Failed to send text input:', error);
    }
  },

  // Chat panel toggle
  toggleChatPanel: () => {
    const { isChatPanelOpen } = get();
    const next = !isChatPanelOpen;
    set({ isChatPanelOpen: next });
    // Toggle squeeze class on body for layout shift
    if (next) {
      document.body.classList.add('chat-squeezed');
    } else {
      document.body.classList.remove('chat-squeezed');
    }
  },

  // "Explore the platform" sidebar toggle
  setPlatformSidebarOpen: (open) => set({ isPlatformSidebarOpen: open }),

  // "Contact a Thoughtworks architect" modal — closes the chat panel so the
  // modal isn't sharing the screen with (or squeezed by) an open chat.
  openContactModal: (context) => {
    set({ contactModalOpen: true, contactModalContext: context ?? null, isChatPanelOpen: false });
    document.body.classList.remove('chat-squeezed');
  },
  closeContactModal: () => set({ contactModalOpen: false }),

  // Overlay controls (legacy)
  setOverlayExpanded: (expanded) => set({ isOverlayExpanded: expanded }),
  setOverlayVisible: (visible) => set({ isOverlayVisible: visible }),

  // Transcript management
  clearTranscripts: () => set({ transcripts: [] }),

  // UI Component management (for agent RPC)
  addUIComponent: (component) => {
    const newComponent: UIComponent = {
      ...component,
      id: `ui-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
    };
    set((state) => ({
      uiComponents: [...state.uiComponents, newComponent],
    }));
  },

  removeUIComponent: (id) => {
    set((state) => ({
      uiComponents: state.uiComponents.filter((c) => c.id !== id),
    }));
  },

  clearUIComponents: () => set({ uiComponents: [] }),

  submitForm: async (templateId, formId, values) => {
    const { room, agentParticipant } = get();
    if (!room?.localParticipant || !agentParticipant) return;

    get().recordActivity();

    const rpcPayload = { templateId, formId, values };
    try {
      const response = await room.localParticipant.performRpc({
        destinationIdentity: agentParticipant.identity,
        method: 'formSubmit',
        payload: JSON.stringify(rpcPayload),
      });
      logSiteToAgent('formSubmit', rpcPayload, response);
    } catch (error) {
      logSiteToAgent('formSubmit', rpcPayload, undefined, error);
      console.error('RPC formSubmit error:', error);
    }
  },

  // Scene actions
  clearScene: () => {
    set((s) => ({ sceneActive: false, currentScene: null, _sceneNavEpoch: s._sceneNavEpoch + 1 }));
  },

  navigateSceneBack: () => {
    get().recordActivity();
    const { sceneHistory, currentScene, sceneFuture, activeContext } = get();
    if (sceneHistory.length > 0) {
      const newHistory = [...sceneHistory];
      const previous = newHistory.pop()!;
      const newFuture = currentScene ? [currentScene, ...sceneFuture] : sceneFuture;
      set({
        currentScene: previous,
        sceneHistory: newHistory,
        sceneFuture: newFuture,
        sceneActive: true,
        activeContext: previous.context ?? activeContext,
        _sceneNavEpoch: get()._sceneNavEpoch + 1,
      });
    } else {
      set({ sceneActive: false, currentScene: null, sceneHistory: [], sceneFuture: [], _sceneNavEpoch: get()._sceneNavEpoch + 1 });
    }
  },

  navigateSceneForward: () => {
    get().recordActivity();
    const { sceneFuture, currentScene, sceneHistory, activeContext } = get();
    if (sceneFuture.length > 0) {
      const [next, ...rest] = sceneFuture;
      const newHistory = currentScene ? [...sceneHistory, currentScene] : sceneHistory;
      set({
        currentScene: next,
        sceneHistory: newHistory,
        sceneFuture: rest,
        sceneActive: true,
        activeContext: next.context ?? activeContext,
        _sceneNavEpoch: get()._sceneNavEpoch + 1,
      });
    }
  },

  tellAgent: async (message: string) => {
    const { room } = get();
    const agentParticipant = resolveAgentParticipant(get, set);
    if (!room?.localParticipant || !agentParticipant) {
      warn('tellAgent: no agent participant available — message not sent:', message);
      return null;
    }

    const trimmed = message.trim();
    if (!trimmed) return null;

    get().recordActivity();

    set({
      _pendingSceneBaselineId: get().currentScene?.id ?? null,
      _pendingSceneBaselineArmed: true,
      _pendingSceneBaselineQuery: trimmed,
      _suppressNextSceneUpdate: false,
      _fallbackSceneId: null,
    });
    noteUserTurnForMask(get, set);

    try {
      // Add to transcripts as user message (visible)
      set((state) => ({
        transcripts: [
          ...state.transcripts,
          {
            id: `tell-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            text: trimmed,
            participant: 'user' as const,
            participantName: 'You',
            timestamp: new Date(),
            isFinal: true,
            isAgent: false,
          },
        ],
      }));

      // Send RPC to agent and return parsed response.
      // Use a longer responseTimeout because the agent's reply depends on the
      // LLM and can exceed LiveKit's 10s default (which would otherwise cause
      // "Response received for unexpected RPC request" when the late reply lands).
      const response = await room.localParticipant.performRpc({
        destinationIdentity: agentParticipant.identity,
        method: 'tellAgent',
        payload: JSON.stringify({ message: trimmed }),
        responseTimeout: AGENT_REPLY_RPC_TIMEOUT_MS,
      });
      const parsed = JSON.parse(response) as { success: boolean; error?: string };
      logSiteToAgent('tellAgent', { message: trimmed }, parsed);

      return parsed;
    } catch (error) {
      logSiteToAgent('tellAgent', { message: trimmed }, undefined, error);
      console.error('tellAgent error:', error);
      return { success: false, error: String(error) };
    }
  },

  informAgent: async (message: string) => {
    const { room } = get();
    const agentParticipant = resolveAgentParticipant(get, set);
    if (!room?.localParticipant || !agentParticipant) {
      warn('informAgent: no agent participant available — message not sent:', message);
      return null;
    }

    await waitForAgentReady(get, AGENT_RPC_READY_WAIT_MS);

    try {
      // NOT added to transcripts (invisible context).
      // Longer responseTimeout: the agent's reply is LLM-bound and can exceed
      // LiveKit's 10s default, which would otherwise trigger
      // "Response received for unexpected RPC request" when the late reply lands.
      const response = await room.localParticipant.performRpc({
        destinationIdentity: agentParticipant.identity,
        method: 'informAgent',
        payload: JSON.stringify({ message }),
        responseTimeout: AGENT_REPLY_RPC_TIMEOUT_MS,
      });

      const parsed = JSON.parse(response) as { success: boolean; error?: string };
      logSiteToAgent('informAgent', { message }, parsed);
      return parsed;
    } catch (error) {
      logSiteToAgent('informAgent', { message }, undefined, error);
      console.error('informAgent error:', error);
      return { success: false, error: String(error) };
    }
  },

  // Silences the avatar/agent audio immediately (e.g. when the user taps a
  // card mid-answer, or navigates scene history). Playback resumes
  // automatically once the agent starts speaking again — see
  // updateAgentStateFromAttributes. Also arms _suppressNextSceneUpdate, so if
  // the interrupted turn's scene_viewer call is still in flight, a late scene
  // update can't override whatever's on screen when this is called — callers
  // that immediately follow up with sendTextMessage() reset this normally.
  //
  // hideAvatar: only for interrupts that send nothing to the agent (Back),
  // where the avatar would otherwise keep silently lip-syncing the rest of
  // the answer. Card taps must not pass it — their follow-up message really
  // interrupts the agent, and hiding the video there reads as the stream
  // dropping out.
  stopAvatarSpeech: (opts) => {
    set({ _suppressNextSceneUpdate: true });
    silenceAvatar(get, set, !!opts?.hideAvatar);
  },

  // Session timeout actions
  refreshSession: async () => {
    const { disconnect, connect } = get();
    log('Refreshing session due to timeout');
    logLifecycle('session refresh triggered');
    
    set({ showTimeoutModal: false, showExpiryBanner: false });

    // Disconnect current session and create a new one
    await disconnect();
    await connect();
  },

  dismissExpiryBanner: () => {
    set({ showExpiryBanner: false });
  },

  // Closing the timeout modal (vs. "Start new session") must not start a new
  // conversation — it just returns to the homepage, same as End Conversation's
  // disconnect() + clearScene() (the session itself is already torn down by
  // the time this modal is shown).
  dismissTimeoutModal: () => {
    set({ showTimeoutModal: false, sceneActive: false, currentScene: null });
  },

  recordActivity: () => {
    set({ _lastActivityAt: Date.now(), showInactivityBanner: false });
  },

  // Auto-retry after an unexpected failure connecting to (or staying connected
  // to) Mobeus, LiveKit, or the HeyGen avatar worker. Called right after
  // sessionState is set to 'error'. Retries up to MAX_RECONNECT_ATTEMPTS times,
  // a few seconds apart, then gives up and returns to the landing screen.
  _scheduleReconnect: () => {
    if (get()._reconnectScheduled) return;

    const attempts = get()._reconnectAttempts + 1;
    if (attempts > MAX_RECONNECT_ATTEMPTS) {
      warn('Giving up after max reconnect attempts, returning to landing screen');
      set({ sessionState: 'idle', error: null, _reconnectAttempts: 0 });
      return;
    }

    set({ _reconnectAttempts: attempts, _reconnectScheduled: true });
    setTimeout(() => {
      set({ _reconnectScheduled: false });
      const { sessionState, disconnect, connect } = get();
      // Only proceed if still in the failed state — the user may have
      // dismissed the popup (or a different attempt already succeeded).
      if (sessionState !== 'error') return;
      void (async () => {
        await disconnect();
        await connect();
      })();
    }, RECONNECT_RETRY_DELAY_MS);
  },

  reportAvatarConnectionFailure: () => {
    warn('Avatar worker failed to connect within fallback window');
    set({ sessionState: 'error', error: 'Avatar failed to connect' });
    get()._scheduleReconnect();
  },

  dismissServiceUnavailable: () => {
    set({ sessionState: 'idle', error: null, _reconnectAttempts: 0, _reconnectScheduled: false });
  },
}));

// Brand-integrity backstop (see src/lib/brandIntegrity.ts) applied to every text
// field a scene can carry — badge/title/subtitle plus each card's free-text
// fields. Mutates `scene` in place and returns whether anything was corrected,
// so the caller can nudge the agent via informTele. Shared by both the DSL path
// (via sceneDataFromParsedDsl below) and the legacy JSON scene path.
function sanitizeSceneBrandMentions(scene: { badge?: string; title?: string; subtitle?: string; cards: CardDef[] }): boolean {
  const suspectedWord = getPendingInjectionAttemptWord();
  let changed = false;

  const clean = (value: string | undefined): string | undefined => {
    if (!value) return value;
    const spellingFixed = sanitizeBrandSpelling(value);
    let result = spellingFixed.text;
    if (spellingFixed.changed) changed = true;
    if (suspectedWord) {
      const stripped = stripSuspectedInjectedWord(result, suspectedWord);
      result = stripped.text;
      if (stripped.changed) changed = true;
    }
    return result;
  };

  scene.badge = clean(scene.badge);
  scene.title = clean(scene.title);
  scene.subtitle = clean(scene.subtitle);

  const TEXT_FIELDS = ['name', 'desc', 'text', 'heading', 'summary', 'body'] as const;
  for (const card of scene.cards) {
    for (const field of TEXT_FIELDS) {
      const value = card[field];
      if (typeof value === 'string') {
        card[field] = clean(value);
      }
    }
  }

  return changed;
}

function sceneDataFromParsedDsl(
  parsed: ParsedDSL,
  opts?: { id?: string; footerLeft?: string; footerRight?: string },
): SceneData {
  if (sanitizeSceneBrandMentions(parsed)) {
    informTele(BRAND_CORRECTION_FEEDBACK);
  }
  return sanitizeScene({
    id: opts?.id || `scene-${Date.now()}`,
    badge: parsed.badge,
    title: parsed.title,
    subtitle: parsed.subtitle,
    image: parsed.image,
    layout: parsed.layout,
    cards: parsed.cards,
    followupQuestions: parsed.followupQuestions,
    context: parsed.context,
    footerLeft: opts?.footerLeft,
    footerRight: opts?.footerRight,
    timestamp: new Date(),
  });
}

// ShowLLM is supposed to render scenes by calling an external `scene_viewer`
// tool (never by writing DSL as plain text) — see public/prompts/show-llm-system-prompt.md.
// When the model's tool-call fails, it sometimes narrates the call it meant to make as
// literal text instead, either wrapped as `{ "dsl": "===CARDS===..." }` or bare. Neither
// shape ever reaches the ui-engine:scene/setScene channels, so nothing renders and the
// raw payload leaks into the visible chat. Detect and recover from it client-side.
const DSL_JSON_LEAK_RE = /\{\s*"dsl"\s*:/;
const DSL_BARE_LEAK_RE = /={3}\s*CARDS\s*={3}/i;

function recoverLeakedSceneDsl(text: string): { cleanText: string; dsl: string | null } {
  const jsonMatch = DSL_JSON_LEAK_RE.exec(text);
  if (jsonMatch) {
    const cleanText = text.slice(0, jsonMatch.index).replace(/[-–—]+\s*$/, '').trim();
    const jsonSlice = text.slice(jsonMatch.index);
    try {
      const parsed = JSON.parse(jsonSlice);
      if (typeof parsed.dsl === 'string') return { cleanText, dsl: parsed.dsl };
    } catch {
      // Fall back to extracting just the "dsl" string value, in case the JSON
      // is malformed/truncated (e.g. the model's output got cut off mid-object).
      const valueMatch = /"dsl"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(jsonSlice);
      if (valueMatch) {
        try {
          return { cleanText, dsl: JSON.parse(`"${valueMatch[1]}"`) };
        } catch {
          // Give up recovering the DSL, but still return the cleaned text.
        }
      }
    }
    return { cleanText, dsl: null };
  }

  const bareMatch = DSL_BARE_LEAK_RE.exec(text);
  if (bareMatch) {
    return { cleanText: text.slice(0, bareMatch.index).trim(), dsl: text.slice(bareMatch.index) };
  }

  return { cleanText: text, dsl: null };
}

function applyAudioRouting(get: () => VoiceSessionState) {
  const {
    avatarEnabled,
    isVolumeMuted,
    avatarAudioElement,
    agentAudioElement,
  } = get();

  const useAvatarAudio = avatarEnabled && !!avatarAudioElement;

  if (agentAudioElement) {
    agentAudioElement.muted = isVolumeMuted || useAvatarAudio;
  }

  if (avatarAudioElement) {
    avatarAudioElement.muted = isVolumeMuted || !useAvatarAudio;
  }
}

// Helper: wait until the backend agent has moved past 'initializing' (or the
// session ends) before resolving, so RPCs to it don't race ahead of its own
// startup. Always resolves after maxWaitMs so a message is never dropped
// forever if the agent's state attribute never arrives.
function waitForAgentReady(get: () => VoiceSessionState, maxWaitMs: number): Promise<void> {
  return new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      const { agentState, sessionState } = get();
      if (agentState !== 'initializing' || sessionState !== 'connected') {
        resolve();
        return;
      }
      if (Date.now() - start >= maxWaitMs) {
        warn('Agent still initializing after max wait; sending RPC anyway');
        resolve();
        return;
      }
      setTimeout(check, 100);
    };
    check();
  });
}

// Resolve the agent participant, falling back to a room scan when the cached
// reference is missing (e.g. the agent joined before listeners attached, or the
// reference was cleared). Mirrors the lookup in toggleAvatarHard so tellAgent /
// informAgent never silently drop a message while the agent is actually present.
function resolveAgentParticipant(
  get: () => VoiceSessionState,
  set: (state: Partial<VoiceSessionState> | ((state: VoiceSessionState) => Partial<VoiceSessionState>)) => void,
): RemoteParticipant | null {
  const { agentParticipant, room } = get();
  if (agentParticipant) return agentParticipant;
  if (!room) return null;
  for (const participant of room.remoteParticipants.values()) {
    if (
      participant.kind === ParticipantKind.AGENT &&
      !participant.attributes?.['lk.publish_on_behalf']
    ) {
      set({ agentParticipant: participant });
      return participant;
    }
  }
  return null;
}

// Helper: Set up room event listeners
export function setupRoomEventListeners(
  room: Room,
  set: (state: Partial<VoiceSessionState> | ((state: VoiceSessionState) => Partial<VoiceSessionState>)) => void,
  get: () => VoiceSessionState
) {
  // Wire up informTele room reference for data channel feedback
  setInformTeleRoom(room);

  // Connection state changes
  room.on(RoomEvent.ConnectionStateChanged, (connectionState: ConnectionState) => {
    log('Connection state:', connectionState);
    logLifecycle('ConnectionStateChanged', { state: connectionState });
    if (connectionState === ConnectionState.Disconnected) {
      // Ignore events from a room that isn't (or is no longer) the active session —
      // e.g. a superseded pre-warm room, or a room we're in the middle of replacing.
      // Without this guard, a stale room's disconnect can stomp on a healthy active
      // session's state and trigger a spurious retry.
      if (get().room !== room) {
        logLifecycle('ConnectionStateChanged (stale room, ignored)');
        return;
      }
      const { avatarAudioElement, agentAudioElement, sessionState: currentSessionState, _intentionalDisconnect } = get();
      // disconnect() sets _intentionalDisconnect before calling room.disconnect()
      // — if that's not set here, the room dropped unexpectedly (network loss,
      // provider outage, etc.) rather than because we chose to end the session.
      const wasIntentional = _intentionalDisconnect || currentSessionState === 'disconnecting';
      avatarAudioElement?.remove();
      agentAudioElement?.remove();
      document.body.classList.remove('chat-squeezed');
      setInformTeleRoom(null);
      // Note: currentScene is NOT cleared on disconnect — last scene persists on the page
      set({
        sessionState: wasIntentional ? 'idle' : 'error',
        error: wasIntentional ? null : 'Connection lost unexpectedly',
        agentState: 'initializing',
        agentParticipant: null,
        room: null,
        avatarEnabled: false,
        avatarVisible: true,
        avatarAvailable: false,
        avatarTogglePending: false,
        avatarVideoReady: false,
        avatarVideoTrack: null,
        avatarVideoStalled: false,
        avatarVideoReattachNonce: 0,
        avatarSpeechMasked: false,
        _maskAwaitingNewTurn: false,
        avatarAudioTrack: null,
        agentAudioTrack: null,
        avatarParticipant: null,
        avatarAudioElement: null,
        agentAudioElement: null,
        isMuted: false,
        isVolumeMuted: false,
        isChatPanelOpen: false,
        uiComponents: [],
        templates: [],
        // currentScene intentionally preserved — last scene persists on the page
        sceneHistory: [],
        sceneFuture: [],
        skeletonLayout: null,
      });
      if (!wasIntentional) {
        get()._scheduleReconnect();
      }
    }
  });

  // Track subscriptions (for agent/avatar audio and video)
  room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, publication: RemoteTrackPublication, participant: RemoteParticipant) => {
    log('Track subscribed:', track.kind, 'from', participant.identity);
    logLifecycle('TrackSubscribed', { kind: track.kind, participant: participant.identity, isAvatar: !!participant.attributes?.['lk.publish_on_behalf'] });

    const publishOnBehalf = participant.attributes?.['lk.publish_on_behalf'];

    if (publishOnBehalf) {
      log('Avatar worker track received:', track.kind);

      if (track.kind === Track.Kind.Video) {
        // New video track — not "ready" until the <video> element starts playing.
        set({
          avatarVideoTrack: track,
          avatarVideoReady: false,
          avatarVideoStalled: false,
          avatarVideoReattachNonce: 0,
          avatarSpeechMasked: false,
          _maskAwaitingNewTurn: false,
          avatarParticipant: participant,
        });
      } else if (track.kind === Track.Kind.Audio) {
        const audioElement = track.attach() as HTMLAudioElement;
        audioElement.id = `audio-avatar-${participant.identity}`;
        audioElement.autoplay = true;
        audioElement.muted = get().isVolumeMuted;
        document.body.appendChild(audioElement);
        audioElement.play().catch((e) => warn('Avatar audio autoplay blocked:', e));
        set({ avatarAudioTrack: track, avatarAudioElement: audioElement });
        applyAudioRouting(get);
      }
    } else if (track.kind === Track.Kind.Audio) {
      if (participant.kind === ParticipantKind.AGENT) {
        const audioElement = track.attach() as HTMLAudioElement;
        audioElement.id = `audio-agent-${participant.identity}`;
        audioElement.autoplay = true;
        audioElement.muted = get().isVolumeMuted;
        document.body.appendChild(audioElement);
        audioElement.play().catch((e) => warn('Agent audio autoplay blocked:', e));
        set({ agentAudioTrack: track, agentAudioElement: audioElement });
        applyAudioRouting(get);
      }
    }
  });

  room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, publication: RemoteTrackPublication, participant: RemoteParticipant) => {
    log('Track unsubscribed:', track.kind);
    logLifecycle('TrackUnsubscribed', { kind: track.kind, participant: participant.identity });

    if (track.kind === Track.Kind.Audio) {
      const avatarElementId = `audio-avatar-${participant.identity}`;
      const agentElementId = `audio-agent-${participant.identity}`;
      document.getElementById(avatarElementId)?.remove();
      document.getElementById(agentElementId)?.remove();
    }

    const publishOnBehalf = participant.attributes?.['lk.publish_on_behalf'];
    if (publishOnBehalf) {
      if (track.kind === Track.Kind.Video) {
        set({ avatarVideoTrack: null, avatarVideoReady: false, avatarVideoStalled: false, avatarVideoReattachNonce: 0, avatarSpeechMasked: false, _maskAwaitingNewTurn: false });
      } else if (track.kind === Track.Kind.Audio) {
        set({ avatarAudioTrack: null, avatarAudioElement: null });
        applyAudioRouting(get);
      }
    } else if (track.kind === Track.Kind.Audio && participant.kind === ParticipantKind.AGENT) {
      set({ agentAudioTrack: null, agentAudioElement: null });
      applyAudioRouting(get);
    }

    track.detach();
  });

  // Avatar video muted/unmuted at the WebRTC transport layer (bandwidth
  // backoff, HeyGen-side encoder pause, etc.) — the track stays subscribed
  // (avatarVideoTrack non-null) throughout, so without this listener a mute
  // is invisible: audio keeps flowing and nothing else notices the video has
  // gone dark. Flipping avatarVideoReady back to false here both logs
  // immediately and re-arms ControlBar.tsx's video-health watchdog.
  room.on(RoomEvent.TrackMuted, (publication: TrackPublication, participant: Participant) => {
    logLifecycle('TrackMuted', { kind: publication.kind, participant: participant.identity });
    const publishOnBehalf = participant.attributes?.['lk.publish_on_behalf'];
    if (publishOnBehalf && publication.kind === Track.Kind.Video) {
      alwaysWarn('avatar video track muted at transport layer — HeyGen worker likely paused encoding', {
        participant: participant.identity,
      });
      set({ avatarVideoReady: false });
    }
  });

  room.on(RoomEvent.TrackUnmuted, (publication: TrackPublication, participant: Participant) => {
    logLifecycle('TrackUnmuted', { kind: publication.kind, participant: participant.identity });
  });

  // Participant connected
  room.on(RoomEvent.ParticipantConnected, (participant: RemoteParticipant) => {
    log('Participant connected:', participant.identity, 'kind:', participant.kind);
    logLifecycle('ParticipantConnected', { identity: participant.identity, kind: participant.kind, isAvatar: !!participant.attributes?.['lk.publish_on_behalf'] });

    const publishOnBehalf = participant.attributes?.['lk.publish_on_behalf'];
    if (publishOnBehalf) {
      log('Avatar worker connected');
      set({ avatarParticipant: participant });
      return;
    }

    if (participant.kind === ParticipantKind.AGENT) {
      set({ agentParticipant: participant });
      updateAgentStateFromAttributes(participant, set, get);

      participant.on('attributesChanged', (changedAttributes) => {
        if (AGENT_STATE_ATTRIBUTE in changedAttributes) {
          updateAgentStateFromAttributes(participant, set, get);
        }
      });

    }
  });

  // Participant disconnected
  room.on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
    log('Participant disconnected:', participant.identity);
    logLifecycle('ParticipantDisconnected', { identity: participant.identity });

    const state = get();
    if (state.avatarParticipant?.identity === participant.identity) {
      set({
        avatarParticipant: null,
        avatarVideoTrack: null,
        avatarVideoReady: false,
        avatarVideoStalled: false,
        avatarVideoReattachNonce: 0,
        avatarSpeechMasked: false,
        _maskAwaitingNewTurn: false,
        avatarAudioTrack: null,
        avatarAudioElement: null,
      });
      applyAudioRouting(get);
    }
  });

  // Participant attribute changes (agent state updates)
  // When the avatar's audio (and so its lips) actually starts/stops, as
  // measured by the LiveKit server — the signal that lifts avatarSpeechMasked
  // once the leftover of an interrupted answer has played out.
  let avatarWasSpeaking = false;
  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    const avatarIdentity = get().avatarParticipant?.identity;
    if (get().avatarSpeechMasked) {
      // Diagnostic: shows whether the avatar's speaking signal ever reaches us,
      // and under which identity (a mismatch would leave the mask up until the cap).
      logAvatarMask('active speakers', {
        speakers: speakers.map((p) => p.identity),
        avatarIdentity,
        agentIdentity: get().agentParticipant?.identity,
      });
    }
    const avatarSpeaking = !!avatarIdentity && speakers.some((p) => p.identity === avatarIdentity);
    if (avatarSpeaking === avatarWasSpeaking) return;
    avatarWasSpeaking = avatarSpeaking;
    if (!get().avatarSpeechMasked) return;
    logAvatarMask(`avatar speaking ${avatarSpeaking ? 'START' : 'STOP'}`, { agentState: get().agentState });
    if (maskSilenceTimer) clearTimeout(maskSilenceTimer);
    maskSilenceTimer = avatarSpeaking
      ? null
      : setTimeout(() => unmaskAvatar(get, set, 'avatar fell silent'), AVATAR_SILENCE_BEFORE_UNMASK_MS);
  });

  room.on(RoomEvent.ParticipantAttributesChanged, (changedAttributes, participant) => {
    const { agentParticipant } = get();
    if (
      participant.kind === ParticipantKind.AGENT ||
      participant.identity === agentParticipant?.identity
    ) {
      if (participant.attributes?.['lk.publish_on_behalf']) {
        return;
      }
      if (AGENT_STATE_ATTRIBUTE in changedAttributes) {
        updateAgentStateFromAttributes(participant, set, get);
      }
    }
  });

  // Transcription received
  room.on(RoomEvent.TranscriptionReceived, (segments, participant, publication) => {
    const { agentParticipant } = get();

    for (const segment of segments) {
      const isAgent =
        participant?.kind === ParticipantKind.AGENT ||
        participant?.identity === agentParticipant?.identity;

      let text = segment.text;
      let turnId: string | undefined;
      let recoveredScene: SceneData | null = null;

      if (isAgent) {
        // The agent is answering, so the visitor's next speech starts a new turn.
        if (get()._userTurn) set({ _userTurn: null });

        const { cleanText, dsl } = recoverLeakedSceneDsl(text);
        if (dsl !== null) {
          text = cleanText;
          // Cut audio off as soon as the leak starts (segments stream in near
          // real-time with playback) instead of waiting for the full raw DSL
          // block to finish being spoken. Silence only — suppression is armed
          // below once the recovered scene is applied, so it isn't blocked by
          // its own leak.
          silenceAvatar(get, set);
          if (segment.final) {
            try {
              const parsed = parseDSL(dsl);
              if (parsed.cards.length > 0 || parsed.layout) {
                recoveredScene = sceneDataFromParsedDsl(parsed);
                warn('Recovered scene_viewer DSL that leaked into transcript text', { segmentId: segment.id });
              }
            } catch (err) {
              console.error('Failed to parse leaked scene_viewer DSL from transcript:', err);
            }
          }
        }
      } else {
        // User speech — counts as activity as soon as it starts, not just once final.
        get().recordActivity();

        const turn = get()._userTurn ?? { turnId: segment.id, finals: [] };
        const finals = !segment.final
          ? turn.finals
          : turn.finals.some((s) => s.id === segment.id)
            ? turn.finals.map((s) => (s.id === segment.id ? { id: s.id, text: segment.text } : s))
            : [...turn.finals, { id: segment.id, text: segment.text }];
        set({ _userTurn: { turnId: turn.turnId, finals } });
        turnId = turn.turnId;

        if (segment.final) {
          const turnText = finals.map((s) => s.text.trim()).filter(Boolean).join(' ');
          noteUserMessage(turnText);
          // A new question just came in via voice — snapshot the scene as it
          // stands at the start of the turn so we can tell whether scene_viewer
          // produces a fresh one.
          set({
            _pendingSceneBaselineId: turn.finals.length === 0 ? get().currentScene?.id ?? null : get()._pendingSceneBaselineId,
            _pendingSceneBaselineArmed: true,
            _pendingSceneBaselineQuery: turnText,
            _suppressNextSceneUpdate: false,
            _fallbackSceneId: null,
          });
          noteUserTurnForMask(get, set);
        }
      }

      // Brand-integrity backstop (see src/lib/brandIntegrity.ts): fixes known brand-
      // spelling drift outright, and additionally strips a word the visitor was just
      // caught (via noteUserMessage above) asking Catherine to insert every time she
      // mentions the product — see that file's module doc for why this never touches
      // ordinary agent text that didn't follow a real injection attempt.
      if (isAgent) {
        const spellingFixed = sanitizeBrandSpelling(text);
        text = spellingFixed.text;
        let corrected = spellingFixed.changed;
        const suspectedWord = getPendingInjectionAttemptWord();
        if (suspectedWord) {
          const stripped = stripSuspectedInjectedWord(text, suspectedWord);
          text = stripped.text;
          corrected = corrected || stripped.changed;
        }
        if (corrected) informTele(BRAND_CORRECTION_FEEDBACK);
      }

      const participantName = participant?.name || participant?.identity || 'Unknown';
      const entry: TranscriptEntry = {
        id: segment.id,
        text,
        participant: isAgent ? 'agent' : 'user',
        participantName,
        timestamp: new Date(),
        isFinal: segment.final,
        isAgent,
        ...(turnId && { turnId }),
      };

      logSpeech(isAgent ? 'agent' : 'user', text, segment.final, { id: segment.id, participantName });

      set((state) => {
        const existingIndex = state.transcripts.findIndex((t) => t.id === segment.id);
        const transcripts = existingIndex >= 0
          ? state.transcripts.map((t, i) => (i === existingIndex ? entry : t))
          : [...state.transcripts, entry];

        // A suppressed turn (the visitor interrupted/navigated) keeps its
        // scene off screen, recovered or not.
        if (!recoveredScene || state._suppressNextSceneUpdate) return { transcripts };

        return {
          transcripts,
          // The recovered scene *is* this turn's scene — drop scene_viewer's
          // duplicate if it lands late (what stopAvatarSpeech() used to arm here).
          _suppressNextSceneUpdate: true,
          currentScene: recoveredScene,
          skeletonLayout: null,
          sceneActive: true,
          sceneHistory: historyBeforeNewScene(state),
          sceneFuture: [],
          activeContext: recoveredScene.context ?? state.activeContext,
        };
      });

      if (isAgent && segment.final && get()._pendingSceneBaselineArmed) {
        const baselineId = get()._pendingSceneBaselineId;
        const baselineQuery = get()._pendingSceneBaselineQuery;
        const navEpoch = get()._sceneNavEpoch;
        set({ _pendingSceneBaselineArmed: false });
        setTimeout(() => {
          const { currentScene, _sceneNavEpoch, _suppressNextSceneUpdate } = get();
          // The visitor navigated (e.g. Back to the very scene this turn
          // started on) or interrupted since this was scheduled — the id
          // check alone would mistake that for "no scene arrived".
          if (_sceneNavEpoch !== navEpoch || _suppressNextSceneUpdate) return;
          if ((currentScene?.id ?? null) !== baselineId) return;
          warn('No scene_viewer response received in time; applying fallback scene', { segmentId: segment.id });
          set((state) => {
            const resolvedContext = inferContextFromQuery(baselineQuery) ?? state.activeContext ?? 'agentworks';
            const fallbackScene = buildFallbackScene(baselineQuery, resolvedContext);
            return {
              currentScene: fallbackScene,
              _fallbackSceneId: fallbackScene.id,
              skeletonLayout: null,
              sceneActive: true,
              sceneHistory: historyBeforeNewScene(state),
              sceneFuture: [],
              // Every real scene-setting path persists its resolved context into
              // activeContext (see sceneDataFromParsedDsl callers below) so a later
              // ambiguous query correctly inherits it — this fallback path was the
              // one place that didn't, so an AI/works answer shown via fallback
              // left activeContext silently stuck on its prior value (often the
              // 'agentworks' default), and the next ambiguous fallback would guess
              // wrong even though the visitor had just been shown AI/works content.
              activeContext: resolvedContext,
            };
          });
        }, SCENE_FALLBACK_TIMEOUT_MS);
      }
    }
  });

  // Disconnection
  room.on(RoomEvent.Disconnected, (reason) => {
    // See the matching guard in ConnectionStateChanged above — ignore events from a
    // room that isn't (or is no longer) the active session.
    if (get().room !== room) {
      logLifecycle('RoomDisconnected (stale room, ignored)');
      return;
    }
    // LiveKit's authoritative reason for the drop (e.g. ROOM_DELETED, SERVER_SHUTDOWN,
    // PARTICIPANT_REMOVED) — surfaced so an unexpected disconnect is diagnosable from the
    // console/error state alone, instead of requiring backend log access to explain.
    const reasonName = reason !== undefined ? DisconnectReason[reason] : 'UNKNOWN';
    logLifecycle('RoomDisconnected', { reason: reasonName });
    const { avatarAudioElement, agentAudioElement, sessionState: currentSessionState, _intentionalDisconnect } = get();
    // See the matching comment in ConnectionStateChanged above.
    const wasIntentional = _intentionalDisconnect || currentSessionState === 'disconnecting';
    avatarAudioElement?.remove();
    agentAudioElement?.remove();
    document.body.classList.remove('chat-squeezed');
    set({
      sessionState: wasIntentional ? 'idle' : 'error',
      error: wasIntentional ? null : `Connection lost unexpectedly (${reasonName})`,
      agentState: 'initializing',
      agentParticipant: null,
      room: null,
      avatarEnabled: false,
      avatarVisible: true,
      avatarAvailable: false,
      avatarTogglePending: false,
      avatarVideoReady: false,
      avatarVideoTrack: null,
      avatarVideoStalled: false,
      avatarVideoReattachNonce: 0,
      avatarSpeechMasked: false,
      _maskAwaitingNewTurn: false,
      avatarAudioTrack: null,
      agentAudioTrack: null,
      avatarParticipant: null,
      avatarAudioElement: null,
      agentAudioElement: null,
      isMuted: false,
      isVolumeMuted: false,
      isChatPanelOpen: false,
      uiComponents: [],
      templates: [],
      // currentScene intentionally preserved — last scene stays visible after disconnect
      skeletonLayout: null,
    });
    if (!wasIntentional) {
      get()._scheduleReconnect();
    }
  });

  // DataReceived: handle UI Engine scene data (skeleton + full scene)
  room.on(RoomEvent.DataReceived, (payload: Uint8Array, participant: RemoteParticipant | undefined, kind: unknown, topic: string | undefined) => {
    if (topic !== 'ui-engine:scene') return;


    try {
      const message = JSON.parse(new TextDecoder().decode(payload));
      logDataChannel('ui-engine:scene', message);

      if (message.type === 'skeleton') {
        if (get()._suppressNextSceneUpdate) return;
        set({
          skeletonLayout: message.layout || message.skeleton || null,
          sceneActive: true,
        });
      } else if (message.type === 'scene') {
        if (get()._suppressNextSceneUpdate) return;

        let sceneData: SceneData;

        if (message.dsl && typeof message.dsl === 'string') {
          // New DSL path — parse pipe-delimited format
          const parsed = parseDSL(message.dsl);
          sceneData = sceneDataFromParsedDsl(parsed, {
            id: message.id,
            footerLeft: message.footerLeft,
            footerRight: message.footerRight,
          });
        } else {
          // Legacy JSON path (backward compat during migration)
          const legacyScene = { badge: message.badge, title: message.title, subtitle: message.subtitle, cards: message.cards || [] };
          if (sanitizeSceneBrandMentions(legacyScene)) {
            informTele(BRAND_CORRECTION_FEEDBACK);
          }
          sceneData = sanitizeScene({
            id: message.id || `scene-${Date.now()}`,
            badge: legacyScene.badge,
            title: legacyScene.title,
            subtitle: legacyScene.subtitle,
            layout: message.layout,
            cards: legacyScene.cards,
            maxRows: message.maxRows,
            context: (message.context === 'aiworks' || message.context === 'agentworks') ? message.context : undefined,
            footerLeft: message.footerLeft,
            footerRight: message.footerRight,
            timestamp: new Date(),
          });
        }

        set((state) => ({
          currentScene: sceneData,
          skeletonLayout: null,
          sceneActive: true,
          sceneHistory: historyBeforeNewScene(state),
          sceneFuture: [],
          activeContext: sceneData.context ?? state.activeContext,
        }));
      }
    } catch (err) {
      console.error('Error parsing ui-engine:scene data:', err);
    }
  });

  // DataReceived: handle tool-activity events from SpeakLLM / ShowLLM
  // Stored in a SEPARATE toolActivity array so transcript operations never clear them.
  room.on(RoomEvent.DataReceived, (payload: Uint8Array, _participant: RemoteParticipant | undefined, _kind: unknown, topic: string | undefined) => {
    if (topic !== 'tool-activity') return;
    try {
      const event = JSON.parse(new TextDecoder().decode(payload));
      logDataChannel('tool-activity', event);
      const entry: TranscriptEntry = {
        id: `tool-${event.source}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        text: JSON.stringify({ _source: event.source, tool: event.tool, ...event.data }),
        participant: 'tool',
        participantName: event.tool || 'unknown',
        timestamp: new Date(event.timestamp ? event.timestamp * 1000 : Date.now()),
        isFinal: true,
        isAgent: false,
      };
      set((state) => ({ toolActivity: [...state.toolActivity, entry] }));
    } catch (err) {
      console.error('Error parsing tool-activity data:', err);
    }
  });

  // Check for existing agent participants
  for (const participant of room.remoteParticipants.values()) {
    if (participant.attributes?.['lk.publish_on_behalf']) {
      set({ avatarParticipant: participant });
      continue;
    }

    if (participant.kind === ParticipantKind.AGENT) {
      set({ agentParticipant: participant });
      updateAgentStateFromAttributes(participant, set, get);

      participant.on('attributesChanged', (changedAttributes) => {
        if (AGENT_STATE_ATTRIBUTE in changedAttributes) {
          updateAgentStateFromAttributes(participant, set, get);
        }
      });
    }
  }
}

// Helper: Update agent state from participant attributes
function updateAgentStateFromAttributes(
  participant: Participant,
  set: (state: Partial<VoiceSessionState>) => void,
  get?: () => VoiceSessionState
) {
  const stateAttr = participant.attributes[AGENT_STATE_ATTRIBUTE];
  if (stateAttr) {
    const prev = get?.().agentState;
    if (prev !== stateAttr) {
      logStateChange('agentState', prev ?? 'unknown', stateAttr);
      if (get?.().avatarSpeechMasked) logAvatarMask(`agentState ${prev ?? 'unknown'} → ${stateAttr}`);
    }
    set({ agentState: stateAttr as AgentState });

    // Never lift the mask on 'listening': the agent reports that as soon as
    // it has sent the answer, while the avatar is still lip-syncing its
    // buffered tail. Only the *next* answer (after a new user turn) does.
    if (stateAttr === 'speaking' && prev !== stateAttr && get?.()._maskAwaitingNewTurn) {
      unmaskAvatar(get, set, 'next answer started');
    }

    // Resume playback if it was paused by stopAvatarSpeech() for a card/pill
    // tap — but not while still masked: that's the leftover of an answer the
    // visitor walked away from (e.g. Back while the agent was thinking).
    if (stateAttr === 'speaking' && get && !get().avatarSpeechMasked) {
      const { avatarAudioElement, agentAudioElement } = get();
      if (avatarAudioElement?.paused) avatarAudioElement.play().catch(() => {});
      if (agentAudioElement?.paused) agentAudioElement.play().catch(() => {});
      applyAudioRouting(get);
    }
  }
}

// Helper: Register RPC handlers for agent UI control
export function registerRpcHandlers(
  room: Room,
  set: (state: Partial<VoiceSessionState> | ((state: VoiceSessionState) => Partial<VoiceSessionState>)) => void,
  get: () => VoiceSessionState
) {
  const localParticipant = room.localParticipant;

  // Handler: Navigate to page (client-side navigation)
  localParticipant.registerRpcMethod('navigate', async (data) => {
    try {
      const payload = JSON.parse(data.payload);
      log('RPC: navigate', payload);

      // The target is LLM output — refuse anything that isn't an allowlisted
      // in-app route (VoiceSessionProvider re-checks before router.push).
      if (!resolveAgentNavigation(payload?.page, payload?.params)) {
        const response = { success: false, error: 'Navigation target not allowed' };
        logAgentToSite('navigate', payload, response);
        return JSON.stringify(response);
      }

      // Use Next.js router for client-side navigation (preserves connection)
      window.dispatchEvent(
        new CustomEvent('agent-navigate', { detail: payload })
      );

      const response = { success: true };
      logAgentToSite('navigate', payload, response);
      return JSON.stringify(response);
    } catch (error) {
      logAgentToSite('navigate', data.payload, undefined, error);
      console.error('RPC navigate error:', error);
      return JSON.stringify({ success: false, error: String(error) });
    }
  });

  // Handler: Set full-screen scene
  localParticipant.registerRpcMethod('setScene', async (data) => {
    try {
      const payload = JSON.parse(data.payload);
      log('RPC: setScene', payload);

      if (get()._suppressNextSceneUpdate) {
        const response = { success: true };
        logAgentToSite('setScene', payload, response);
        return JSON.stringify(response);
      }

      const sceneData: SceneData = sanitizeScene({
        id: payload.id || `scene-${Date.now()}`,
        badge: payload.badge,
        title: payload.title,
        subtitle: payload.subtitle,
        layout: payload.layout,
        cards: payload.cards || [],
        maxRows: payload.maxRows,
        context: (payload.context === 'aiworks' || payload.context === 'agentworks') ? payload.context : undefined,
        footerLeft: payload.footerLeft,
        footerRight: payload.footerRight,
        timestamp: new Date(),
      });

      set((state) => ({
        currentScene: sceneData,
        sceneActive: true,
        sceneHistory: historyBeforeNewScene(state),
        sceneFuture: [],
        activeContext: sceneData.context ?? state.activeContext,
      }));

      const response = { success: true };
      logAgentToSite('setScene', payload, response);
      return JSON.stringify(response);
    } catch (error) {
      logAgentToSite('setScene', data.payload, undefined, error);
      console.error('RPC setScene error:', error);
      return JSON.stringify({ success: false, error: String(error) });
    }
  });

  // Handler: Clear scene (return to static page)
  localParticipant.registerRpcMethod('clearScene', async () => {
    log('RPC: clearScene');
    set({ sceneActive: false, currentScene: null });
    const response = { success: true };
    logAgentToSite('clearScene', null, response);
    return JSON.stringify(response);
  });

  // Handler: Call site function
  localParticipant.registerRpcMethod('callSiteFunction', async (data) => {
    let fnName = 'unknown';
    let fnArgs: unknown;
    try {
      const payload = JSON.parse(data.payload);
      fnName = payload.name;
      fnArgs = payload.args;
      log('RPC: callSiteFunction', fnName, fnArgs);
      logAgentToSite('callSiteFunction', payload);

      const fn = (window as any).__siteFunctions?.[fnName];
      if (!fn) {
        const errorResponse = { success: false, error: `Unknown site function: ${fnName}` };
        logSiteFunction(fnName, fnArgs, undefined, errorResponse.error);
        return JSON.stringify(errorResponse);
      }

      const result = await fn(fnArgs);
      logSiteFunction(fnName, fnArgs, result);
      return JSON.stringify({ success: true, result });
    } catch (error) {
      logSiteFunction(fnName, fnArgs, undefined, error);
      logAgentToSite('callSiteFunction', { name: fnName, args: fnArgs }, undefined, error);
      console.error('RPC callSiteFunction error:', error);
      return JSON.stringify({ success: false, error: String(error) });
    }
  });
}

// Helper: Wait until the avatar video is ready (playing) before resolving.
// Resolves immediately if no avatar is enabled, and always resolves after maxWaitMs
// so a stalled avatar can never block the greeting forever.
function waitForAvatarReady(get: () => VoiceSessionState, maxWaitMs: number): Promise<void> {
  return new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      const { avatarEnabled, avatarVisible, avatarVideoReady, sessionState } = get();
      // Nothing to wait for (no avatar / hidden), already playing, or session ended → proceed.
      if (!avatarEnabled || !avatarVisible || avatarVideoReady || sessionState !== 'connected') {
        resolve();
        return;
      }
      if (Date.now() - start >= maxWaitMs) {
        warn('Avatar video not ready after max wait; greeting anyway');
        resolve();
        return;
      }
      setTimeout(check, 100);
    };
    check();
  });
}



// Helper: Start timeout check interval
// Hard 10-minute timeout - session expires regardless of activity
function startTimeoutCheck(
  set: (state: Partial<VoiceSessionState> | ((state: VoiceSessionState) => Partial<VoiceSessionState>)) => void,
  get: () => VoiceSessionState
) {
  const TIMEOUT_TIME = 10 * 60 * 1000; // 10 minutes
  const EXPIRY_WARNING_TIME = 8 * 60 * 1000; // 8 minutes - show expiry banner with 2:00 countdown
  const INACTIVITY_WARNING_TIME = 3 * 60 * 1000; // 3 minutes idle - show "still there?" banner with 1:30 countdown
  const INACTIVITY_TIMEOUT_TIME = 4.5 * 60 * 1000; // 4:30 idle - force session end
  const CHECK_INTERVAL = 1000; // Check every second, so banner countdowns tick precisely

  // Clear any existing interval
  const { _timeoutCheckInterval } = get();
  if (_timeoutCheckInterval) {
    clearInterval(_timeoutCheckInterval);
  }

  const interval = setInterval(() => {
    const { sessionStartTime, sessionState, _expiryBannerShown, refreshSession } = get();

    if (sessionState !== 'connected' || !sessionStartTime) {
      return;
    }

    const now = Date.now();
    const elapsed = now - sessionStartTime;

    if (elapsed >= TIMEOUT_TIME) {
      // 10 minutes reached - show modal (user must click to refresh)
      log('Session timeout reached (10 minutes), showing modal');
      logLifecycle('session timeout reached', { elapsed });

      // Stop the interval - no more checks needed until user refreshes
      clearInterval(interval);
      set({ _timeoutCheckInterval: null });

      // Always tear the room down now, regardless of agentState — leaving it
      // live while showing the "session has ended" modal let LiveKit close it
      // later on its own, which the app then misread as an unexpected failure
      // and auto-retried. Surface the modal only once teardown completes, so
      // disconnect()'s own state reset (which sets showTimeoutModal back to
      // false) doesn't hide it.
      get().disconnect().finally(() => {
        // contactModalOpen: false — the "start a new session" modal takes over;
        // it can't coexist with the contact form sharing the same z-[9999] overlay.
        set({ showTimeoutModal: true, showExpiryBanner: false, showInactivityBanner: false, contactModalOpen: false });
      });
      return;
    }

    if (elapsed >= EXPIRY_WARNING_TIME) {
      // 8 minutes reached - show the "session will end in 2:00" banner.
      // _expiryBannerShown (separate from showExpiryBanner) latches so that
      // dismissing the banner via the close button doesn't bring it back.
      // The session-length banner takes priority over the inactivity nudge
      // below, so once we're past this mark we always return here instead of
      // falling through to the inactivity check.
      if (!_expiryBannerShown) {
        log('Session expiry warning reached (8 minutes), showing banner');
        logLifecycle('session expiry banner shown', { elapsed });
        set({ showExpiryBanner: true, _expiryBannerShown: true, showInactivityBanner: false });
      }
      return;
    }

    // Inactivity nudge - independent of total session length. _lastActivityAt
    // resets on every user action (see recordActivity()), so unlike the
    // expiry banner above this can show, get dismissed, and re-show
    // repeatedly within the same session.
    const { _lastActivityAt } = get();
    if (!_lastActivityAt) return;

    const idleFor = now - _lastActivityAt;

    if (idleFor >= INACTIVITY_TIMEOUT_TIME) {
      // 4 minutes idle - force the session to end, same path as the hard
      // session-length cutoff above.
      log('Inactivity timeout reached (4:30 idle), showing modal');
      logLifecycle('inactivity timeout reached', { idleFor });

      clearInterval(interval);
      set({ _timeoutCheckInterval: null, showInactivityBanner: false });

      // Always tear the room down now — see the matching comment on the
      // session-length cutoff above for why this can't be skipped.
      get().disconnect().finally(() => {
        set({ showTimeoutModal: true, contactModalOpen: false });
      });
    } else if (idleFor >= INACTIVITY_WARNING_TIME) {
      set({ showInactivityBanner: true });
    }
  }, CHECK_INTERVAL);

  set({ _timeoutCheckInterval: interval });
}

// ── Conversation payload ──────────────────────────────────────────────────────

function buildConversationPayload(
  conversationId: string,
  sessionStartTime: number | null,
  transcripts: TranscriptEntry[],
) {
  const finalTranscripts = transcripts
    .filter(t => t.isFinal && t.participant !== 'tool')
    .map(t => ({ text: t.text, participant: t.participant, timestamp: t.timestamp.getTime() }));

  return {
    sessionId: conversationId,
    startedAt: sessionStartTime,
    endedAt: Date.now(),
    turnCount: finalTranscripts.filter(t => t.participant === 'agent').length,
    transcripts: finalTranscripts,
  };
}

// ── Unload guard ─────────────────────────────────────────────────────────────
// Persists conversation data when the user closes the tab or navigates away
// without explicitly clicking "end conversation". Uses fetch with keepalive:true
// which the browser queues and sends even during page unload — the modern,
// body-safe alternative to sendBeacon (sendBeacon + Blob drops the body in
// some browsers). The guard is removed when disconnect() is called explicitly
// so the same session is never written twice.

let _pagehideHandler: (() => void) | null = null;

function registerUnloadGuard(get: () => VoiceSessionState) {
  removeUnloadGuard();
  _pagehideHandler = () => {
    const { conversationId, transcripts, sessionStartTime, sessionState, _conversationToken } = get();
    const apiUrl = process.env.NEXT_PUBLIC_CONVERSATION_API_URL;
    if (!apiUrl || !conversationId || !_conversationToken || sessionState !== 'connected') return;

    const payload = buildConversationPayload(conversationId, sessionStartTime, transcripts);
    fetch(`${apiUrl}/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${_conversationToken}`,
      },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  };
  window.addEventListener('pagehide', _pagehideHandler);
}

function removeUnloadGuard() {
  if (_pagehideHandler) {
    window.removeEventListener('pagehide', _pagehideHandler);
    _pagehideHandler = null;
  }
}

// ── E2E test utility ────────────────────────────────────────────────────────
// Expose the store and helpers on window in non-production builds so that
// Playwright tests can drive session state without a real LiveKit / HeyGen
// connection and can call the real startTimeoutCheck() rather than replicating
// its logic inside the test.
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  (window as any).__voiceSessionStore = useVoiceSessionStore;

  // Wraps the real startTimeoutCheck() so tests can invoke it after manually
  // putting the store into a connected state, ensuring the real implementation
  // (not a test-side replica) is what triggers showTimeoutModal.
  (window as any).__startSessionTimeoutCheck = () => {
    startTimeoutCheck(
      useVoiceSessionStore.setState,
      useVoiceSessionStore.getState
    );
  };
}
