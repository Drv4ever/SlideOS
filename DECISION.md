# SlideOS: Architectural Decisions, System Design & Implementation Guide

This document captures the technical architecture, design philosophy, decision trade-offs, and interview talking points for **SlideOS** — detailing both the **zero-friction guest-first architecture** and the **differentiated, 100% free Agentic AI Presentation Operating System ("SlideOS Copilot" & "Pitch Doctor")**.

---

# 1. What We Built & Overview

### 1.1 Executive Summary
SlideOS is a full-stack, AI-powered presentation engineering platform. Unlike standard presentation tools (Gamma, Tome, Beautiful.ai) that perform one-shot black-box generation and leave users stranded in a manual editor, SlideOS combines:
1. **Instant Deck Generation**: Plain-language prompt to fully designed deck (Groq LLM with deterministic JSON mode & layout constraints, Unsplash image integration, automatic fallback engine).
2. **The "Cursor for Slides" In-Canvas Copilot**: An interactive AI sidecar agent embedded directly in the canvas that inspects active slide state and executes multi-step edits (changing layout archetypes, sharpening copy into punchy action titles, adding roadmap milestones, generating speaker notes) via structured tool calling.
3. **Optimistic Auto-Apply with 1-Click Undo**: Agent modifications apply directly to the slide canvas in real-time with an instant toast notification, fully wired into `useUndoHistory` (`Ctrl+Z`) so every agent action is instantaneously reversible.
4. **Autonomous "Pitch Doctor & Deck Auditor"**: A multi-dimensional presentation critic that scores deck quality across Narrative Flow, Visual Diversity, and Text Density, generating persona-driven feedback (VC Investor Lens, Executive Lens) and 1-click autonomous fixes.
5. **100% Free & Zero-Friction Architecture**: Runs entirely on Groq's generous free tier (`openai/gpt-oss-120b` / `llama-3.3-70b-versatile`), with built-in keyless fallbacks and 1-click support for local offline LLMs via Ollama (`http://localhost:11434`). No credit cards, subscriptions, or API paywalls are required.
6. **Dual Editing Surfaces & Export Engine**:
   - **Outline Editor (`/preview`)**: Rapid heading and bullet point adjustments, slide reordering, single-slide and deck-wide AI remixing.
   - **Visual Canvas Editor (`/presentation-view`)**: Free-form layout inspector, live design engine, typography controls, slide notes, custom image generation/upload.
   - **PPTX & PDF Export**: Native vector shapes, shrink-to-fit typography, and curated color palettes rendered via `pptxgenjs` with 100% layout fidelity to web view.

---

# 2. Engineering Approach

### 2.1 Core Paradigms
- **In-Canvas Agent Tool Calling**: The backend agent does not merely return text; it emits structured actions (`change_layout`, `update_slide`, `insert_slide`, `delete_slide`, `reorder_slide`, `generate_speaker_notes`) mapped to the 12 SlideOS layout archetypes.
- **Optimistic State Updates with Undo Integration**: When tool actions arrive, the frontend dispatches mutations directly to the slides array using `useUndoHistory`. This provides zero-latency feedback while ensuring safety.
- **Single Source of Truth Design Engine (`designedLayouts.js`)**: All rendering surfaces (Outline, Visual Canvas, Copilot preview, Present overlay, and PPTX export) consume canonical role descriptions derived from slide models.
- **Defensive Multi-Tier Fallback Engine**: If external LLM APIs experience rate limits or downtime, SlideOS transitions to intelligent rule-based fallbacks or local models so users are never blocked.

---

# 3. Decision Log ("Why This, Not That")

### 3.1. Theme Design Systems vs Static Color Palettes (Lattice/Open Slide Inspired)
- **Decision**: Elevate themes from static palette/font objects into full **Theme Design Systems & Recipes** paired with a 3-slide live runnable demo deck and an in-editor Design Studio (`DesignPanel.jsx` + `ThemePreviewDialog.jsx`).
- **Why**: Conventional presentation tools treat themes as flat color/font swatches. When users switch to dark or editorial themes, cards often retain generic gray boxes or unreadable text. In SlideOS, every theme now defines dual-mode palettes (Light & Dark), custom card styling (radii, borders, surface tints), decorative motifs, and canonical live demo slides (`title-slide`, `modern` cards, `quote`).
- **Trade-Off**:
  - *Pros*: Executive-grade visual polish across all 12 themes; users preview live rendered 16:9 slides before committing; instant Light $\leftrightarrow$ Dark mode switch; 100% parity with PPTX export.
  - *Cons*: Slight increase in theme configuration size. Mitigated by `resolveTheme()` which automatically provides safe defaults for legacy decks.

### 3.2. Agent Interaction: In-Canvas Copilot with Tool Calling vs Generic Chatbot
- **Decision**: Embed an interactive Copilot sidebar directly inside `PresentationView.jsx` equipped with structured tool-calling capabilities.
- **Why**: Traditional slide tools either lack AI after the initial generation or provide a disconnected chat bubble that cannot touch the canvas. SlideOS Copilot has full contextual awareness of the active slide index, theme, and full slide graph, allowing users to issue surgical editing instructions (*"Turn slide 3 into a timeline roadmap"*).
- **Alternatives Evaluated**:
  - *Standard Chat Window*: Emits plain text suggestions that the user must manually copy-paste into slides. High cognitive load. Rejected.
  - *Full-Deck Re-generation Only*: Re-running generation wipes manual user customizations. Rejected.

### 3.3. Execution Feedback: Optimistic Auto-Apply + Ctrl+Z Undo vs Modal Diff Confirmation
- **Decision**: Auto-apply agent changes immediately to the canvas while triggering a toast notification indicating `Ctrl+Z to undo`.
- **Why**: In modern developer tools (e.g. Cursor, modern IDEs), intrusive modal dialogs that require users to inspect and approve every minor edit create immense friction. Because SlideOS has a robust bounded undo stack (`useUndoHistory`), optimistic application is instant, delightful, and completely safe.
- **Alternatives Evaluated**:
  - *Mandatory Side-by-Side Diff Modals*: Slows down rapid iterative presentation design. Rejected.

### 3.4. AI Engine Cost Model: 100% Free Groq / Ollama Tier vs Paid Closed APIs
- **Decision**: Power the agent using Groq's high-speed free tier with a 1-click option to connect to local Ollama models or custom endpoints.
- **Why**: Eliminates monetary barriers for end users and developers. Presentation generation and real-time editing should not cost \$20/month. Groq delivers sub-second inference speeds (critical for responsive in-canvas agent interactions) at zero cost.
- **Alternatives Evaluated**:
  - *OpenAI GPT-4o Direct*: High token costs per slide generation ($0.05–$0.15/deck) and 4x–8x higher latency. Rejected.

### 3.5. Deck Evaluation: Autonomous Heuristic & Persona Auditor vs Generic Text Feedback
- **Decision**: Built the "Pitch Doctor" service that combines deterministic metric calculations (layout diversity index, text density penalties, narrative pacing checks) with simulated persona reviews (VC Investor, Executive).
- **Why**: Presentations fail for predictable reasons: visual monotony (too many bullet lists in a row), text overload (>5 bullets), and lack of outcome-driven titles. Combining heuristics with 1-click fix actions provides measurable quality improvements.

### 3.6. Dynamic CORS Origin Resolution & Multi-Port Local Development
- **Decision**: Implemented dynamic regex-based origin matching (`/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/`) with preflight OPTIONS handling in Express and Vite server proxying, replacing hardcoded single-origin lists.
- **Why**: Modern multi-project local environments frequently experience port conflicts (e.g. port 5173 occupied by another project causes Vite to bind to 5174 or 5175). Hardcoded `origin: ["http://localhost:5173"]` causes browsers to block API requests on preflight with opaque `TypeError: Failed to fetch`.
- **Alternatives Evaluated**:
  - *Wildcard Origin (`*`)*: Browser security specifications prohibit wildcard origins when `credentials: true` (cookies/auth headers) is enabled. Rejected.
  - *Manual static port enumeration*: Inflexible and breaks whenever developer ports fluctuate. Dynamic loopback regex safely resolves all local ports while strictly enforcing production domains (`slide-os.vercel.app`, `CLIENT_URL`).

### 3.7. Agent Orchestration: Lightweight Native Tool-Calling vs LangGraph / LangChain
- **Decision**: Built a native, zero-dependency Node.js tool-calling agent runtime (`agent.service.js` + `agentTools.js`) instead of importing LangGraph or LangChain.
- **Why**:
  1. **Latency & Sub-Second Responsiveness**: LangGraph introduces significant execution overhead (graph state serializations, intermediate node reducers, checkpointing). For an interactive in-canvas Copilot, users expect instant feedback (300ms–800ms). Groq's raw LPU endpoint combined with direct JSON mode delivers sub-second turnarounds that heavy graph frameworks bottleneck.
  2. **Zero Dependency Bloat & Supply Chain Safety**: LangChain/LangGraph in Node.js pulls in hundreds of transitive npm dependencies (increasing bundle size, installation friction, cold-start latency, and vulnerability surfaces). Our native implementation requires zero extra packages and uses native ES Modules `fetch`.
  3. **Strict Domain-Specific JSON Schema**: SlideOS has 12 concrete layout archetypes (`stat-grid`, `timeline`, `comparison`, etc.) and surgical mutation operations (`change_layout`, `update_slide`, `insert_slide`, `delete_slide`, `generate_speaker_notes`). A purpose-built prompt contract directly generates the exact action delta array consumed by React's `useUndoHistory`.
  4. **Bulletproof Fallback Engine**: If Groq's API is unreachable, rate-limited, or unparseable, native logic seamlessly falls back to a deterministic semantic keyword matcher or local Ollama without throwing unhandled graph runtime exceptions.
- **Alternatives Evaluated**:
  - *LangGraph (`@langchain/langgraph`)*: Designed primarily for Python multi-agent cycles with complex branching states. The JS port is heavy, adds debugging opacity, and over-engineers what is fundamentally an interactive ReAct tool-dispatch loop. Rejected.
  - *CrewAI / AutoGen*: Python-only multi-agent orchestration frameworks requiring separate Python microservices and high token consumption. Rejected for this monorepo architecture.

---

### 3.8. Landing Page Architecture: Stageshow Faux-Product Mechanics vs Generic "AI Slop" Templates
- **Decision**: Architected the landing page around the **Stageshow Paradigm** — utilizing an authentic application frame (`StageshowHeroStage.jsx`), a live 16:9 interactive slide canvas with real metrics, interactive theme/layout switchers, and an interactive Bento Grid (`StageshowBentoGrid.jsx`) showcasing real engine capabilities (layout morphing, vector PPTX generation, drag-to-reorder sorting).
- **Why**: Most AI products rely on generic "AI slop": excessive pastel/purple gradient blobs, fake stock sparkles, and abstract geometric shapes that communicate zero tangible utility. Stageshow principles emphasize high-craft product truth:
  1. **Authentic Application Chrome**: Displays macOS window controls, breadcrumb deck titles, slide counts (`01 / 03`), and live autosave badges.
  2. **Tangible Interactive Controls**: Visitors can click through slide thumbnails, switch themes live (`Cosmos`, `Sunset`, `Emerald`), and test layout morphing (`Stat Grid` <-> `Two-Column` <-> `Highlight`) directly on the landing page before typing a prompt.
  3. **Strict Dark Theme Aesthetic**: Preserved the `#1a1a1a` / dark slate engineering foundation with a subtle radial-masked dot matrix grid rather than blinding white cards or blurry neon washes.
- **Alternatives Evaluated**:
  - *Standard Marketing Template / Stock Illustrations*: Generic illustrations that make the app look like an unverified prototype. Rejected.
  - *Video Embeds / Heavy GIFs*: Increases page weight by megabytes, causes layout shifting, and lacks tactile interactive responsiveness. Rejected in favor of lightweight declarative React/Framer-Motion components.

---

### 3.9. Motion Architecture & Anti-Buzzword Visual Restraint
- **Decision**: Replaced all generic AI sparkle/star iconography and meta-marketing phrases with hardware-style technical indicators (pulsing status dots, OpenXML pipeline badges) and implemented a 3D scroll-linked perspective motion system (`useScroll`, `useTransform`, `transformPerspective: 1200px`) paired with spring physics on card interactions.
- **Why**:
  1. **Elimination of "AI Slop" Stereotypes**: Ubiquitous star/sparkle icons have become synonymous with low-effort generative wrappers. Technical credibility is earned through tangible product capabilities (OpenXML compliance, mathematical line-height balancing, deterministic typography), not sparkle decorations.
  2. **Tactile 3D Scroll Physics**: Rather than passive element fade-ins, the Hero Studio Stage tilts subtly on the 3D X-axis (`rotateX(14deg)`) as the user scrolls, creating realistic physical depth akin to high-end hardware demonstrations.
  3. **Real-Time Scroll Progress Tracking**: A top-anchored gradient progress rail provides instantaneous visual feedback on viewport depth without impeding page rendering performance.

---

### 3.10. Research-Driven Landing Page Redesign (`components/landing/*`)
- **Decision**: Redesigned `LandingPage.jsx` around modular editorial sections (`LandingNavbar`, `HeroSection`, `ProductShowcaseSection`, `FeaturesBentoSection`, `TemplatesShowcaseSection`, `WorkflowAndCredibilitySection`, `FinalCtaAndFooter`) featuring a single interactive product centerpiece in the Hero powered by `computeSlideLayout` + `SlideStage` (`LiveSlideCanvas.jsx`).
- **Why** (synthesized from Pixlpin shipped-product research across Notion, Linear, Cursor, Height, Clay, and Spline):
  1. **One Main Interface Centerpiece, Clean Editorial Lower Sections**: The Hero Studio Stage renders live 16:9 `SlideStage` slides alongside the synced Outline view so visitors experience the real SlideOS workspace once without repetitive screenshot clutter in downstream sections (`#product` hairline layout index, `#capabilities` 12-theme typography switcher, and `#templates` typographic starter cards).
  2. **Cohesive Editorial Typography & Dark Studio Discipline**: Paired `Instrument Serif` display titles with its companion `Instrument Sans` UI/body family, preserved `#1a1a1a` (`--background`), `#212121` (`--card`), and `#f97316` orange primary accents, and removed AI sparkle/star badges, cursive display gimmicks, purple/cyan gradient washes, ambient blur orbs, and unverified placeholder metrics/quotes.
  3. **Live Workspace Entry Points**: The Hero prompt composer (`slideos_pending_prompt`), "Edit in Studio" button, and clickable templates all route directly into `/create` or `/preview` with `savePresentation()` guest fallback.
- **Alternatives Evaluated**:
  - *Embedding slide mockups in every landing section*: Rejected as visually repetitive; consolidated into the single Hero Studio Stage.
  - *Inventing placeholder customer logos or revenue stats*: Rejected in favor of verifiable product commitments (`Guest-First`, `12 + 7` themes/templates, `1:1` OpenXML parity) and a concise FAQ accordion.

### 3.11. Choreographed Cursor Product Walkthrough (`StudioWalkthroughStage.tsx`)
- **Decision**: Replaced the static Hero studio block inside `#studio-preview` with a choreographed interactive product demo powered by a vendored Stage runtime (`stageshow-kit` at `frontend/src/components/stageshow-kit`) and `StudioWalkthroughStage.tsx`, retaining the real `LiveSlideCanvas` (`SlideStage` + `computeSlideLayout`) engine underneath.
- **Why**: Static product chrome forces visitors to click around before grasping how prompt input, slide generation, and the in-canvas AI Copilot work together. Choreographing an automated cursor loop — typing `"Q4 Product & Platform Roadmap"`, clicking `Generate`, inspecting the generated deck on `Terra Dark`, toggling `SlideOS Copilot`, and watching it restructure Slide 02 from `stat-grid` into a `modern` 2x2 card layout — conveys the full workflow in under 12 seconds without external video/GIF assets.
- **Responsive & Motion Craft**:
  - Configured `<Stage>` with a dedicated `compact` breakpoint (`below: 640`, `width: 360`, `height: 496`) so mobile `390px` viewports display a cropped single-column composer and slide + Copilot drawer without shrinking desktop typography.
  - Preserved `<motion.div>` scroll-linked entrance (`useScroll`, `useSpring`, `useTransform`) around `#studio-preview`, with `poster` pinned to the settled Copilot-applied frame for zero-jump reduced-motion support.

---

# 4. System Architecture & Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Editor as PresentationView (Canvas)
    participant Copilot as SlideOS Copilot (Sheet UI)
    participant Backend as Express Agent Route (/api/agent/chat)
    participant Groq as Groq LLM (Free LPU / Tool Mode)
    participant History as useUndoHistory Stack

    User->>Copilot: "Convert slide 3 to a timeline with 3 milestones"
    Copilot->>Backend: POST /api/agent/chat { deck, activeIndex: 2, prompt }
    Backend->>Groq: Chat Completion with AGENT_SYSTEM_PROMPT + Deck Context
    Groq-->>Backend: JSON { thought, reply, actions: [change_layout, update_slide] }
    Backend-->>Copilot: Return structured action payload
    Copilot->>Editor: Dispatch actions to canvas
    Editor->>History: Push updated slides to undo stack
    Editor-->>User: Instant visual update + Toast: "Copilot applied edits — Ctrl+Z to undo"
```

```mermaid
flowchart TD
    subgraph UI ["Frontend (React 18 + shadcn UI)"]
        Canvas["Design Canvas & SlideStage"]
        CopilotSheet["SlideOS Copilot (Sheet + ScrollArea + Badges)"]
        PitchDoctorDialog["Pitch Doctor Modal (Score + Personas + 1-Click Fixes)"]
        ModelSettingsDialog["AI Engine Settings (Groq Free / Ollama / Custom)"]
        UndoStack["useUndoHistory (Bounded Stack)"]
    end

    subgraph Backend ["Backend API (Node.js + Express)"]
        AgentController["Agent Controller (/api/agent)"]
        AgentService["agent.service.js (Context Builder & Parser)"]
        AuditService["audit.service.js (Diversity, Density & Flow)"]
        GroqAdapter["Groq API Client (openai/gpt-oss-120b)"]
        FallbackAgent["Deterministic Smart Fallback Agent"]
    end

    CopilotSheet <-->|Chat & Action Payload| AgentController
    PitchDoctorDialog <-->|Deck Audit & 1-Click Fixes| AgentController
    AgentController --> AgentService
    AgentController --> AuditService
    AgentService --> GroqAdapter
    GroqAdapter -.->|On Failure / No Key| FallbackAgent
    CopilotSheet -->|Optimistic Mutations| Canvas
    Canvas <-->|State Snapshot| UndoStack
    ModelSettingsDialog -->|Store Provider Config| CopilotSheet
```

---

# 5. How to Explain in an Interview

### 5.1. The 60-Second Elevator Pitch
> *"SlideOS is an Agentic AI Presentation Operating System designed to eliminate the blank canvas problem without locking users into rigid, un-editable slide templates. While existing AI presentation tools are single-shot prompt-and-dump generators, SlideOS introduces an In-Canvas AI Copilot that acts like Cursor for slides: it sits beside the visual canvas, maintains context of the active slide and deck structure, and executes surgical multi-step layout mutations, copy enhancements, and speaker note drafting via structured tool calling. It runs on a 100% free architecture utilizing Groq's sub-second LPU inference with instant rollback via our custom undo history hook, plus an autonomous Pitch Doctor that audits presentations through investor and executive lenses."*

### 5.2. STAR Framework Example
- **Situation**: Most generative AI tools leave users stranded after the initial generation. If slide 3 is too dense or slide 5 needs a timeline format, users are forced into manual formatting or full-deck re-prompts that wipe their edits.
- **Task**: Build an interactive, in-canvas AI agent that allows users to iteratively command edits to specific slides or the entire deck in natural language, while keeping latency sub-second and cloud infrastructure costs at zero.
- **Action**:
  - Engineered an in-canvas Copilot using shadcn UI components (`Sheet`, `ScrollArea`, `Badge`) wired to an agent runtime.
  - Implemented a unified tool-calling protocol on the backend that translates user intents into deterministic deck mutations (`change_layout`, `update_slide`, `insert_slide`, `generate_speaker_notes`).
  - Integrated mutations directly into the React `useUndoHistory` pipeline, ensuring optimistic canvas updates with 1-click `Ctrl+Z` reversibility.
  - Implemented the "Pitch Doctor" audit engine to score narrative flow, layout entropy, and density, providing 1-click fixes for repetitive layouts and passive titles.
- **Result**: Users can restyle, reorganize, and refine full presentations in seconds without touching manual formatting tools. Achieved sub-second agent response times and \$0 server cost by leveraging Groq's free LPU tier with graceful local Ollama fallbacks.

### 5.3. Key Engineering Challenges Overcome
1. **Deterministic Structured Tool Output**: LLMs can hallucinate non-existent layouts or omit required parameters. We mitigated this by injecting strict archetype definitions (`agentTools.js`) and building a defensive parser that extracts JSON even from fenced or conversational LLM outputs, falling back to a deterministic semantic handler if external APIs fail.
2. **State Synchronization and Non-Destructive Mutations**: Ensuring agent actions never corrupt existing visual elements or lose custom typography overrides. The action dispatcher applies surgical deltas to slide roles while preserving stable React keys and layout overrides.
3. **Zero-Latency In-Canvas Experience**: Using optimistic state dispatch so users see the canvas update immediately when the agent finishes planning, rather than waiting for server round-trips or blocking modals.
4. **Cross-Origin Dev Resilience & Multi-Port Handshakes**: Local multi-repo setups cause port contention (e.g. Vite running on port 5174 instead of 5173). Hardcoded CORS origins triggered browser preflight blocks with ambiguous `Failed to fetch` errors. Implemented dynamic loopback regex origin resolution with explicit OPTIONS preflight handling and non-blocking toast notifications.

### 5.4. Anticipated Technical Questions & Model Answers

**Q: "Why did you choose optimistic auto-apply over an interactive side-by-side diff review modal?"**
> *Answer*:
> *"Slide decks are highly visual documents. A text-based diff modal forces the user to mentally translate JSON changes into visual layouts. By optimistically applying changes directly to the live `DesignCanvas`, the user immediately sees the visual impact (e.g. a stat grid or timeline layout) in real-time. Because every action is pushed to `useUndoHistory`, the user can hit `Ctrl+Z` to immediately revert if they don't like the result. This delivers a fluid, frictionless editing experience identical to modern AI-assisted IDEs."*

**Q: "How do you ensure the agent never exceeds rate limits on the free tier?"**
> *Answer*:
> *"First, we bound the deck context injected into the agent prompt, condensing slides into compact role summaries rather than raw DOM/element trees. Second, the agent controller defaults to high-throughput open models on Groq's free tier, backed by a deterministic local fallback that parses intent keywords (e.g., 'timeline', 'punchy', 'speaker notes') and applies layout transforms locally if network limits are reached. Users can also switch to local Ollama with zero internet dependency."*

**Q: "Why did you build custom tool-calling orchestration instead of using LangGraph or LangChain?"**
> *Answer*:
> *"LangGraph is an excellent tool for complex multi-agent simulations or long-running Python research graphs with cyclical human-in-the-loop state machines. However, for an interactive in-canvas productivity tool like SlideOS, LangGraph would have been significant architectural bloat. It would introduce 150+ transitive dependencies into our lightweight Node.js backend, increase memory footprint, and add 200–400ms of graph serialization latency on top of Groq's 300ms inference. By building a purpose-built ReAct/tool orchestrator with native Node.js `fetch` and strict SlideOS schema contracts, we achieved sub-second latency, zero cold-start delay, 100% deterministic fallback handling, and zero third-party vendor lock-in."*

---

# 6. PDF-to-Deck Ingestion, Hybrid OCR & Visual Mimicry Architecture

### 6.1. Decision: Browser-Assisted PDF Parsing (`pdfjs-dist`) + Multimodal Vision OCR (`llama-4-scout`) vs Server-Side Native Binaries
- **Decision**: Parse PDFs directly in the browser using `pdfjs-dist` and native HTML5 `<canvas>`, sending only compressed scanned page JPEGs and extracted figure crops to `POST /api/pdf/analyze` (powered by Groq's `meta-llama/llama-4-scout-17b-16e-instruct`), with `tesseract.js` WASM as an offline/zero-key fallback.
- **Why**:
  1. **Zero Native OS Dependencies**: Server-side PDF rendering and OCR typically require `poppler-utils`, `cairo`/`node-canvas`, or `tesseract-ocr` C++ binaries that break across Windows, Docker, and serverless hosts. Running `pdfjs-dist` in the browser leverages the user's native `<canvas>` with zero native server packages.
  2. **Bandwidth & Speed**: Digital text pages are extracted locally in milliseconds (`getTextContent()`), so only pages with `<40` digital characters or embedded image XObjects are rendered and sent for Vision OCR / figure analysis.
  3. **Superior Scanned OCR**: Multimodal Vision (`llama-4-scout`) reads multi-column layouts, headings, and tables significantly more accurately than raw OCR while analyzing embedded visuals in the same step.

### 6.2. Decision: Autonomous Visual Mimicry & Stock Fallback (No Manual Mode Toggle)
- **Decision**: For embedded PDF images (`FIG-1`..`FIG-N`), Groq Vision generates a structured `kind`, `caption`, `extractedData[]`, and a clean `mimicPrompt` (avoiding garbled diffusion text). Rather than burdening users with an image-mode toggle, the deck-generation LLM acts as an autonomous visual director per slide: setting `sourceFigureId` when a PDF visual should be recreated via Pollinations Flux (`1536x864`, harmonized with the client's chosen theme) or setting `sourceFigureId: null` with a specific `imageKeyword` whenever Unsplash stock photography is required. Chart `extractedData` feeds native SlideOS `stat-grid` / `big-stat` layouts.
- **Flow**:
```mermaid
flowchart LR
    PDF["Attached PDF"] --> Client["pdfProcessor.js (pdfjs-dist)"]
    Client -->|"Digital Text"| Merge["Document Digest"]
    Client -->|"Scanned Pages + Cropped Figures"| Vision["POST /api/pdf/analyze (Groq Vision)"]
    Vision -.->|"Offline Fallback"| Tess["tesseract.js WASM"]
    Vision --> Merge
    Tess --> Merge
    Merge --> Gen["POST /api/generate (groq.service.js)"]
    Gen -->|"Autonomous Per-Slide Visual Choice"| ImgRes{"sourceFigureId set?"}
    ImgRes -->|"Yes (Mimic PDF Visual)"| Flux["Pollinations Flux (16:9, Theme-Matched)"]
    ImgRes -->|"No (Stock Required)"| Unsplash["Unsplash Stock Photo"]
```

---

# 7. Multi-Provider PC-Account AI Runtime & Full-Control Copilot Studio

### 7.1. Decision: Official Headless CLI Invocation (`agy`, `codex`, `claude`) + Optional `slideos-bridge` vs Token Harvesting
- **Decision**: Auto-detect and invoke official user-authenticated CLI binaries (`agy -p`, `codex exec`, `claude -p`) and local Ollama (`127.0.0.1:11434`) via `backend/src/services/llm/` when running locally, or via an optional standalone local companion server (`bridge/server.js` listening strictly on `127.0.0.1:11435`) when accessing a hosted frontend.
- **Why**:
  1. **Zero Credential Scraping**: SlideOS never reads, copies, or spoofs private OS keyrings, `~/.codex/auth.json`, or desktop session cookies. Each official CLI manages its own user-approved login session and quota.
  2. **Process & Command-Length Safety**: Windows npm `.cmd` shims are unwrapped to Node entrypoints (`shell: false`), large Codex/Claude prompts pipe via `stdin` to avoid `cmd.exe` 8,191-character command limits, and `AbortSignal` kills active child process trees cleanly on user cancel.
  3. **Production Server Guardrail**: Remote multi-tenant deployments block server-side CLI spawning (`NODE_ENV === "production"` unless `ENABLE_LOCAL_CLI_PROVIDERS=true`), requiring `slideos-bridge` with Chrome Private Network Access headers and a per-launch `X-SlideOS-Bridge-Token` pairing token for non-localhost origins.

### 7.2. Decision: Unified `llmRouter.service.js` Across All AI Surfaces & Full Chat Control
- **Decision**: Route Deck Generation, Deck/Slide Remix, Copilot Chat, AI Pitch Doctor (`auditDeckWithAI`), and Vision capability checks (`pdfVision.service.js`) through a single `invokeLLM` router while upgrading `SlideAgentSidebar.jsx` with full user chat control.
- **Key Upgrades**:
  - **Real-Time SSE Step Streaming**: Emits live `status`, `thought`, `tool_start`, `tool_result`, `chunk`, `proposal`, and `done` events wired to `AbortController`.
  - **Execution Modes**: Users can toggle between **Auto-Apply** (`Ctrl+Z` undoable) and **Approve First** (`CopilotActionPreview` diff cards with per-action selection).
  - **Full Thread Control**: Multi-thread chat persistence per deck (`Presentation.copilotThreads` isolated from `/share/:id` public views, plus `localStorage`), **Stop**, **Regenerate**, **Edit & Resend**, **Copy**, **Clear**, slide scope targeting (`Active` / `All` / `Range`), and custom instructions.
  - **Expanded Canvas Tools**: Added `set_column_titles`, `update_theme`, `regenerate_image`, `batch_update_slides`, and `generate_all_speaker_notes`.

---

## 8. Multimodal Image Attachments (`Ctrl+V` Paste, Drag-and-Drop, Upload) & Slide Placement (2026-12)

### 8.1. Problem & User Goals
Users wanted to paste (`Ctrl+V` screenshots), drag-and-drop, or attach image files directly inside both the **SlideOS Copilot** (`SlideAgentSidebar`) and the **Deck Generator** (`/create`), allowing every supported AI engine to understand visual context (charts, UI mockups, whiteboard photos) **and** optionally place attached user images directly onto slides.

### 8.2. Architectural Decisions ("Why This, Not That")
- **Client-Side Canvas Resize + Two-Tier Payloads (`imageAttachment.js`)**:
  - **Decision**: Resize/compress attached PNG/JPG/WebP/GIF images client-side (`maxDim = 1280px`, `MAX_CHAT_IMAGES = 3`, `MAX_RAW_IMAGE_BYTES = 15 MB`) alongside a compact `180px` `thumbDataUrl`. Keep full-resolution `dataUrl` in an in-memory cache (`attachmentCacheRef`) for live vision requests and slide placement, while `stripHeavyImagePayloads()` removes full `dataUrl` strings before persisting `localStorage` or `Presentation.copilotThreads`.
  - **Why**: Sending 3–4 MB uncompressed screenshots breaks `localStorage` (~5 MB quota) and hits LLM HTTP/Express limits; generating `180px` thumbnails keeps chat thread persistence lightweight without losing visual history in chat bubbles.
- **Cross-Provider Multimodal Adapter Layer (`httpAdapters.js`, `cliAdapters.js`, `llmRouter.service.js`)**:
  - **Decision**: Map message `attachments` uniformly across every SlideOS AI provider:
    - **OpenAI / Gemini / Ollama / Custom OpenAI-compatible**: Converts user messages with attachments into multimodal `content: [{ type: "text" }, { type: "image_url" }]`.
    - **Groq Free**: Auto-switches text-only models (such as `openai/gpt-oss-120b` or `llama-3.3-70b-versatile`) to `qwen/qwen3.8-27b` (falling back to `meta-llama/llama-4-scout-17b-16e-instruct`) whenever images are present, retrying without `response_format` if strict JSON mode rejects multimodal input.
    - **Anthropic Messages API**: Parses `dataUrl` via `parseDataUrl()` into native `{ type: "image", source: { type: "base64", media_type, data } }` blocks.
    - **Codex CLI**: Writes temporary image files and passes `-i <filePath>` flags to `codex exec`.
    - **Claude Code CLI**: Switches to `--input-format stream-json --output-format json` streaming Anthropic base64 `image` blocks over `stdin`.
    - **Antigravity CLI (`agy`)**: Writes temporary image files and grants workspace read access with `--add-dir <tempDir>`.
    - **Text-Only Fallback**: If a non-Groq HTTP endpoint rejects multimodal `image_url` (`400`/`422`), `llmRouter.service.js` invokes a configured vision fallback (`describeImagesForTextFallback`) or passes explicit image metadata so generation degrades gracefully instead of hard-failing.
- **Two-Way Slide Placement (`attach_image_to_slide` & `sourceAttachmentId`)**:
  - **Decision**: Assign stable `attachmentId` values to every uploaded/pasted/dropped image, expose them in backend registries (`attachmentRegistry` in `agent.service.js`, `images` map in `generate.controller.js` + `providerService.js`), and add the `attach_image_to_slide` Copilot tool (and `sourceAttachmentId` field in `/generate`).
  - **Why**: Rather than forcing the LLM to echo megabyte-long base64 strings inside JSON tool calls (which corrupts structured outputs and bloats token counts), the LLM simply cites `attachmentId` and SlideOS resolves the real image client-side/controller-side into `slide.image` (`source: "user-attachment"`), with full `Ctrl+Z` undo/redo support.

---

## 9. Underleaf-Parity Local-Agent Copilot Architecture (ACP, `slideos-mcp`, Native Resume, & Per-Turn Diff Review)

### 9.1. Problem & Motivation
Previously, invoking local coding CLIs (`agy`, `codex`, `claude`, `opencode`) from `SlideOS Copilot` relied on stateless one-shot CLI invocations (`cliAdapters.js`) inside a backend JSON ReAct loop (`agent.service.js`). That caused three structural limitations:
1. **No Real Tool Protocol or Incremental Live Edits**: Every internal ReAct step re-serialized the last 16 chat turns + deck context into a giant prompt and spawned a fresh CLI process, delaying edits until the whole loop finished.
2. **Shallow Discovery & No Self-Service Setup**: `agy --version` could not tell whether a user was signed in, Codex reasoning efforts (`models_cache.json` `supported_reasoning_levels`) were ignored, and users had to copy terminal commands manually without live install or OAuth links.
3. **No Queueing, Resumption, or Per-Turn Diff Review**: Sending follow-ups while busy was blocked, native CLI threads (`--resume` / `exec resume` / ACP `session/load`) were unused, and edits lacked slide-by-slide diff review with selective rollback.

### 9.2. Architectural Decisions ("Why This, Not That")
- **True ACP (`@agentclientprotocol/sdk`) + Native `stream-json`/`--resume` + `slideos-mcp` (`@modelcontextprotocol/sdk`)**:
  - **Decision**: Built `backend/src/services/local-agent/` (`localAgentHost.js`, `acpClient.js`, `cliAgentRunner.js`, `modelsDiscovery.js`, `setupRunner.js`, `sessionRegistry.js`) paired with a standalone stdio MCP server (`backend/src/mcp/slideosMcpServer.js`) and `/api/local-agent` + `slideos-bridge` `/v1/local-agent` NDJSON endpoints.
  - **Why**:
    - `antigravity` (`agy acp`) and non-Windows `opencode` (`opencode acp`) speak the Agent Client Protocol (`ndJsonStream`, `session/new`, `session/load`, `session/set_config_option`, `session/update`), enabling accurate `-32000` auth detection, grouped model/effort discovery, and strict permission boundaries (auto-allowing ONLY `slideos_*` MCP tools while rejecting shell/disk permissions). On Windows (`opencode-ai` v1.18.x where `opencode acp` stalls in `session/new`), discovery uses fast `opencode models` + `auth list`, execution runs cleanly via `opencode run --pure --format json` with `OPENCODE_CONFIG_CONTENT` scoped to `slideos` MCP, `agy acp` discovery falls back to `agy models` under load, and `resolveUserHome`/`buildAgentChildEnv` prioritize Windows `USERPROFILE` so tools find `~/.codex`, `~/.claude`, and `~/.local/share/opencode` reliably even when `HOME` points to `SPB_Data`.
    - `claude` (`--output-format stream-json --strict-mcp-config --tools "" --allowedTools mcp__slideos --resume`) and `codex` (`exec [resume] --json -c sandbox_mode="read-only"`) keep conversation memory natively across turns instead of re-stuffing history.
    - `slideos-mcp` mutates `LocalAgentSession` over a loopback-only (`127.0.0.1`) ephemeral HTTP IPC endpoint authenticated by per-run bearer tokens, enforcing optimistic `expectedRevision` checks and pushing `{ type: "slide-ops", ops }` directly onto the live NDJSON stream as each tool executes.
- **Local-First Copilot Scope, Coalesced Discovery, & Clear Offline Recovery**:
  - **Decision**: Focused `SlideAgentSidebar` (`frontend/src/features/local-agent/AgentTab.jsx`) exclusively on the 4 user PC agents (`Claude`, `Codex`, `Antigravity`, `OpenCode`) with single-scan shared discovery passed into `AgentOnboarding` / `AgentSetupList` (no duplicate scans or infinite `"unknown"` spinners when the local backend/bridge is down), explicit `Retry Scan` + `slideos-bridge` recovery, and per-agent/per-model switches in `AgentSettingsDialog.jsx`, while preserving Groq / BYOK / Ollama in `CustomModelDialog.jsx` for `/create` Deck Generation and `PitchDoctorModal.jsx`.
- **Zustand Queue Store, `SlideBridge`, & Selective Per-Turn Rollback (`useLocalAgentStore`, `turnChanges.js`, `TurnReviewRow.jsx`)**:
  - **Decision**: Decoupled `PresentationView.jsx` via `slideBridge.js`, adopted Zustand (`localAgentStore.js`) with FIFO message queueing (edit/remove/pause-on-Stop/resume), automatic stale-`resume` recovery via `replayContext()`, and `diffSlides()` / `planSlideUndo()` so each turn shows proportional `+added / ~edited / -removed` ticks, expandable field diffs, click-to-jump slide navigation, and selective Undo (leaving slides manually edited after the turn intact).

### 9.3. Updated Local-Agent Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Tab as AgentTab / Store (Zustand)
    participant Bridge as slideBridge (PresentationView)
    participant Route as /api/local-agent or slideos-bridge
    participant Runner as acpClient / cliAgentRunner
    participant MCP as slideos-mcp (stdio)

    User->>Tab: Send prompt (or queue follow-up while busy)
    Tab->>Bridge: Snapshot slidesBefore + active deck state
    Tab->>Route: POST /runs (NDJSON stream)
    Route->>Runner: Start ACP session or Claude/Codex with --resume
    Runner-->>Route: { type: "session", id }
    Runner->>MCP: Tool call (slideos_audit_deck / slideos_apply_edits)
    MCP->>Route: Loopback IPC (Bearer token + expectedRevision)
    Route-->>Tab: Live { type: "slide-ops", ops } + { type: "tool" }
    Tab->>Bridge: Apply slide-ops immediately to canvas
    Runner-->>Route: { type: "text" } & { type: "done", ok: true }
    Tab->>Tab: diffSlides(slidesBefore, slidesAfter) -> TurnReviewRow (Diff / Jump / Undo / Accept)
```



