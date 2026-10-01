# Thoughtworks AI/works Site

A single-page, voice-first interactive experience for the Thoughtworks AI/works platform. Visitors connect to a live AI avatar ("Catherine") that answers questions about the platform's capabilities, driven by a voice agent that renders structured content cards in real time.

---

## How It Works

The app is built on three interlocking layers:

### 1. Voice Session (LiveKit + Mobeus)
`VoiceSessionProvider` pre-warms a LiveKit WebRTC room on page load (no mic permission yet). When the user clicks **Start conversation**, the room is activated, the Mobeus platform dispatches the AI agent, and the avatar video stream begins.

The Mobeus configuration lives in `tele.yaml` and controls:
- The LLM (GPT-4o), voice (ElevenLabs), STT (Deepgram), and VAD (Silero)
- The avatar (LiveAvatar)
- The knowledge base (`ai-works-knowledge-base`)
- System prompt file references (`prompts/`)

### 2. Scene Rendering (DSL → Layouts)
The AI agent generates pipe-delimited text wrapped in `===CARDS=== … ===END===` sentinels and sends it over a LiveKit data channel (`ui-engine:scene`). `parseDSL.ts` converts this into a `SceneData` object, which `SceneManager` uses to pick and render one of two certified layouts:

| Layout | Description |
|---|---|
| `components-overview` | Tile grid of clickable component thumbnails |
| `component-detail` | Hero image + feature pill buttons + follow-up carousel |

The prompt files in `prompts/` are the primary content lever — editing them changes what the agent says and renders without any code changes.

### 3. Conversation Persistence (Backend)
On connect, the frontend exchanges the session ID for a short-lived signed JWT (`GET /session-token`, 12-minute expiry). On disconnect — or page close via `fetch` with `keepalive: true` — it POSTs the session transcript to `POST /conversations` using that token as a `Bearer` header. The signing secret (`SESSION_TOKEN_SECRET`) lives only in GCP Secret Manager and is never embedded in the client bundle.

---

## Architecture

```
  ┌──────────────────────────────────────────────────────────────────────┐
  │                    Mobeus Platform  (app.mobeus.ai)                   │
  │                                                                        │
  │   ┌──────────────┐  ┌────────────────┐  ┌────────────────────────┐   │
  │   │  GPT-4o      │  │  ElevenLabs    │  │  Deepgram  (STT)       │   │
  │   │  (LLM)       │  │  (TTS voice)   │  └────────────────────────┘   │
  │   └──────────────┘  └────────────────┘                               │
  │                                                                        │
  │   ShowLLM agent  ·  SpeakLLM agent  ·  Avatar Worker (LiveAvatar)     │
  │   Knowledge Base  (ai-works-knowledge-base)                            │
  │                                                                        │
  │   tele.yaml  ◄─────── Git push (config auto-registered on deploy)     │
  │   System prompts ◄──── fetched from Frontend static files at runtime  │
  └───────────────────────────────┬────────────────────────────────────────┘
                                  │  LiveKit  WebRTC
                                  │
                                  │  ①  Session activate  (HTTP POST)
                                  │  ②  Avatar video stream       ──────►
                                  │  ③  Mic audio                 ◄──────
                                  │  ④  DSL scene  (data channel) ──────►
                                  │  ⑤  RPC calls  (setScene, navigate,
                                  │                 callSiteFunction)  ──►
                                  │
  ┌───────────────────────────────▼────────────────────────────────────────┐
  │                   Frontend  (Cloud Run / nginx)                         │
  │                   Next.js · Static Export                               │
  │                                                                         │
  │   VoiceSessionProvider  ──►  voice-session-store  (Zustand)             │
  │   SceneManager  ──►  parseDSL  ──►  ComponentsOverviewLayout            │
  │                                └──►  ComponentDetailLayout              │
  │   WelcomeLanding · ControlBar · ChatPanel · BackgroundLayer             │
  └───────────────────────────────┬────────────────────────────────────────┘
                                  │  GET  /session-token  (on connect → short-lived JWT)
                                  │  POST /conversations  (on disconnect, Authorization: Bearer <jwt>)
  ┌───────────────────────────────▼────────────────────────────────────────┐
  │                   Backend  (Cloud Run)                                  │
  │                   Node.js / Express                                     │
  │                   GET /session-token  ·  POST /conversations            │
  └───────────────────────────────┬────────────────────────────────────────┘
                                  │  Firestore SDK
  ┌───────────────────────────────▼────────────────────────────────────────┐
  │                   Firestore  (GCP)                                      │
  │                   conversations collection  ·  6-month TTL per document │
  └────────────────────────────────────────────────────────────────────────┘
```

**Data flow summary:**

| # | From | To | What |
|---|---|---|---|
| ① | Frontend | Mobeus | HTTP POST to activate session and dispatch agent |
| ② | Mobeus | Frontend | Avatar video stream over LiveKit WebRTC |
| ③ | Frontend | Mobeus | Microphone audio over LiveKit WebRTC |
| ④ | Mobeus | Frontend | DSL-encoded scene cards over LiveKit data channel (`ui-engine:scene`) |
| ⑤ | Mobeus | Frontend | RPC calls to control UI (`setScene`, `navigate`, `callSiteFunction`) |
| ⑥ | Frontend | Backend | `GET /session-token` on connect — returns a short-lived JWT (12 min) tied to the session ID |
| ⑦ | Frontend | Backend | `POST /conversations` on disconnect — session transcript, authenticated via `Authorization: Bearer <jwt>` |
| ⑧ | Backend | Firestore | Transcript written with a 6-month TTL |

---

## Project Structure

```
thoughtworks-ai-works-site/
├── public/
│   └── images/              # Static assets (avatar, icons, logos, component thumbnails)
│
├── prompts/                 # Kept outside public/ so they are not served by the static export
│   ├── show-llm-system-prompt.md   # Visual agent instructions + DSL rules + KB grounding
│   └── speak-llm-system-prompt.md  # Voice agent instructions
│
├── kb-sources/              # Raw KB source docs (not served); read only by e2e/hallucination-check.spec.ts
│
├── src/
│   ├── app/
│   │   ├── layout.tsx       # Root layout — wraps app in providers, mounts persistent UI layers
│   │   ├── page.tsx         # Single route — renders <WelcomeLanding/>
│   │   └── globals.css      # Tailwind v4 + full design system (CSS variables, grid tokens)
│   ├── components/
│   │   ├── layouts/         # Scene layout components (HeroLayout, ComponentsOverviewLayout, ComponentDetailLayout)
│   │   ├── shared/          # PageFooter
│   │   ├── ui/              # shadcn-style primitives (button, badge, card, SmartImage, …)
│   │   ├── voice/           # All session-aware components:
│   │   │   ├── WelcomeLanding.tsx      # Pre/post-connect hero page
│   │   │   ├── VoiceSessionProvider.tsx # Keyboard shortcuts, router events, lifecycle
│   │   │   ├── SceneManager.tsx        # Renders the AI-driven scene
│   │   │   ├── ControlBar.tsx          # Fixed header (mic, volume, chat, end)
│   │   │   ├── ChatPanel.tsx           # Slide-in transcript panel
│   │   │   ├── BackgroundLayer.tsx     # Avatar video background
│   │   │   ├── PlatformSidebar.tsx     # "Explore the platform" sidebar
│   │   │   ├── BeforeYouGoModal.tsx
│   │   │   ├── SessionTimeoutModal.tsx  # 10-minute hard timeout
│   │   │   ├── MarketoContactForm.tsx
│   │   │   └── ToolCallIndicator.tsx
│   │   └── dev/
│   │       └── GridOverlay.tsx         # Dev-only column grid overlay
│   ├── data/
│   │   └── certifiedLayoutRecipes.ts   # Maps recipe names → layout codes (SSOT)
│   ├── hooks/
│   │   └── useIsMobile.ts
│   ├── lib/
│   │   ├── utils.ts                    # cn(), assetPath(), BASE_PATH
│   │   ├── observability.ts            # Browser debug logging (window.observability = true)
│   │   └── stores/
│   │       └── voice-session-store.ts  # Zustand store — entire LiveKit session state
│   ├── site-functions/
│   │   ├── register.ts                 # Manifest + window.__siteFunctions registration
│   │   └── setTheme.ts                 # Switches CSS theme via data-theme attribute
│   ├── types/
│   │   ├── index.ts                    # ComponentTemplate, SceneData, SessionDefaults
│   │   └── cards.ts                    # CardDef type
│   └── utils/
│       ├── parseDSL.ts                 # Pipe-delimited DSL parser (core scene engine)
│       ├── informTele.ts               # Sends feedback to the agent via data channel
│       └── soundGenerator.ts           # UI sound effects
│
├── backend/                            # Standalone Node/Express conversation persistence service
│   └── src/
│       ├── app.ts                      # GET /session-token · POST /conversations — JWT-authenticated conversation persistence
│       └── firestore.ts               # Firestore client
│
├── e2e/                                # Playwright end-to-end tests
├── tele.yaml                           # Mobeus platform configuration (agent, voice, LLM, avatar)
├── env.template                        # Canonical environment variable reference
└── next.config.ts                      # Next.js config (static export, base path)
```

---

## Dependencies

### Runtime

| Package | Purpose |
|---|---|
| `next` ^15.3 | Framework (static export mode) |
| `react` / `react-dom` ^19 | UI |
| `livekit-client` ^2.17 | WebRTC voice/video session |
| `zustand` ^5 | Global session state |
| `motion` ^12 | Animations |
| `firebase` ^12 | Firestore (backend) |
| `@radix-ui/react-slot` | UI primitive |
| `lucide-react`, `@remixicon/react` | Icons |
| `class-variance-authority`, `clsx`, `tailwind-merge` | Utility styling |

### Dev

| Package | Purpose |
|---|---|
| `typescript` ^5.6 | Type checking |
| `tailwindcss` ^4 | Styling (PostCSS plugin) |
| `vitest` ^4 | Unit tests |
| `playwright` ^1.61 | E2E tests |
| `@testing-library/react` ^16 | Component tests |
| `eslint` ^10 | Linting |

---

## Environment Variables

Copy `env.template` to `.env.local` and fill in the values:

```bash
cp env.template .env.local
```

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_WIDGET_HOST` | Yes | Mobeus platform host (`https://app.mobeus.ai`) |
| `NEXT_PUBLIC_WIDGET_API_KEY` | Yes | Mobeus API key — baked into the static build |
| `NEXT_PUBLIC_CONVERSATION_API_URL` | Local only | Backend Cloud Run URL. Hardcoded in `next.config.ts` for Mobeus/preprod builds; override via `.env.local` for local dev |
| `NEXT_PUBLIC_ONETRUST_DOMAIN_SCRIPT` | Yes | OneTrust cookie banner UUID |
| `NEXT_PUBLIC_BASE_PATH` | No | Base path prefix for sub-directory deployments |

All `NEXT_PUBLIC_*` variables are embedded at build time and cannot be changed at runtime.

**Backend-only environment variables** (set in GCP Secret Manager, never in the frontend):

| Variable | Description |
|---|---|
| `SESSION_TOKEN_SECRET` | HMAC-SHA256 signing key for session JWTs. Stored as `session-token-secret` in GCP Secret Manager and injected into Cloud Run at deploy time via `--update-secrets`. |

---

## Getting Started

### Prerequisites
- Node.js 20+
- npm or yarn

### Install dependencies

```bash
npm install
```

### Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Run with local Mobeus agent

```bash
npm run tele-local
```

### Build for production (static export)

```bash
npm run build
```

Output is written to `out/`. Serve it with any static file server or the included nginx/Docker setup.

---

## Testing

### Unit tests

```bash
npm test
```

### E2E tests (Playwright)

```bash
npx playwright test
```

---

## Debugging

Enable verbose observability logging in the browser console:

```js
window.observability = true
```

This enables color-coded logs for all cross-boundary events: RPC calls, data channel messages, state transitions, speech transcription, and lifecycle events.

---

## Deployment

### Frontend deployment

The frontend is a Next.js static export served by the **Mobeus** platform. Deploying is a git push:

```bash
git push origin main
```

Mobeus watches the repo, builds the static export (`npm run build`), and serves it via their CDN. No Docker image or Cloud Run service is involved for the frontend.

### Backend deployment

Cloud Build (`backend/cloudbuild.yaml`) only builds and pushes the Docker image. The Cloud Run deploy is a separate manual step requiring `roles/run.developer` on the GCP project (paola, pia, ahmet, diana):

```bash
# 1. Build and push image
gcloud builds submit backend/ --config=backend/cloudbuild.yaml --project=<PROJECT_ID>

# 2. Deploy to Cloud Run
gcloud run deploy ai-works-conversation-api \
  --image=gcr.io/<PROJECT_ID>/ai-works-conversation-api:latest \
  --region=us-central1 \
  --platform=managed \
  --allow-unauthenticated \
  --service-account=ai-works-conversation@<PROJECT_ID>.iam.gserviceaccount.com \
  --update-secrets=SESSION_TOKEN_SECRET=session-token-secret:latest \
  --project=<PROJECT_ID>
```

`SESSION_TOKEN_SECRET` is read from GCP Secret Manager at deploy time — it is never passed as a plain value.

The Mobeus platform watches `tele.yaml` on every Git push and auto-registers any changes to the agent configuration, site functions, and component registry.
