<div align="center">

<img src="./Logo.png" alt="NexAI Logo" width="96" />

# NexAI

**AI-Powered Personal & Developer Workspace**

Streaming AI Chat · Interactive Mock Interview Arena · RAG Knowledge Library · AI Image Generation · Prompt Vault · Admin Quota Telemetry

<p>
  <a href="https://nex-ai-sand.vercel.app"><strong>Live Demo</strong></a> ·
  <a href="./docs/wiki/00-Home.md"><strong>Technical Wiki</strong></a> ·
  <a href="./docs/api.md"><strong>API Reference</strong></a> ·
  <a href="./docs/PRD.md"><strong>PRD</strong></a>
</p>

![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=0A0C10)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?style=flat-square&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_8-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-%40google%2Fgenai-4285F4?style=flat-square&logo=googlegemini&logoColor=white)
![Pinecone](https://img.shields.io/badge/Vector_RAG-Pinecone-000000?style=flat-square)
![PWA](https://img.shields.io/badge/PWA-Installable-8B5CF6?style=flat-square)

</div>

---

## Overview

NexAI brings everyday AI workflows into one unified, responsive workspace instead of scattering them across separate chat tabs, note apps, snippet folders, and interview prep sites.

Its core focus is **practical, end-to-end AI workflows** — led by a real-time **AI Chat** workspace and an interactive **Mock Interview Arena**, supported by a semantic **Knowledge Library (RAG)**, **AI Image Generation**, a reusable **Prompt Vault & Slash Skills** system, **Project Workspaces**, **Long-Term Memory**, and an **Admin Quota Telemetry** dashboard. It also includes built-in **token-metered credit billing** as a standard platform feature for usage tracking and optional recharge flows.

---

## Key Features

### Headline Experiences

- **AI Chat Workspace (`/chat`, `/chat/:chatId`)**
  - Real-time SSE token streaming (`fetch` + `ReadableStream`) with generation abort, model selection (Gemini Flash / Pro via env config), and thinking/reasoning traces.
  - Tool-augmented replies (web search, URL extraction, workspace search, memory lookup), file/library attachments, syntax-highlighted Markdown code blocks (Prism) with one-click copy, and live **Mermaid** diagram rendering.
  - Hands-free voice dictation (Web Speech API) and audio readout.
- **AI Mock Interview Arena (`/interview`)**
  - Interactive technical and viva defense simulator with role, seniority, difficulty, and topic setup.
  - Live `VoiceRipple` visualizer, collapsible transcript drawer, and multi-tier voice output (**Microsoft Edge Neural TTS** via `msedge-tts`, optional **Gemini TTS**, and browser Web Speech fallback).
  - Automated 0–100 competency scorecard (category breakdown, strengths, areas to improve, recommended topics) archived directly into the Knowledge Library.

### Core Workspace & Knowledge Features

- **Consolidated Knowledge Library & Semantic RAG (`/library`)**
  - Unified tabbed hub covering links (extracted via `cheerio`), Markdown notes, uploaded files, AI-drafted structured documents (PDF export via pure-JS `pdf-lib`), generated images, and archived interview scorecards.
  - Follows a **Suggest → Review → Confirm** flow so AI-generated titles, summaries, tags, and document sections are never saved without user approval.
  - Vector embeddings via Gemini embedding models stored in **Pinecone** (with an automatic local cosine-similarity fallback), scoped strictly per `userId`.
- **AI Image Generation (in Chat & Library)**
  - Multi-provider free-tier-first pipeline: **Cloudflare Workers AI** (`@cf/black-forest-labs/flux-2-klein-4b`) primary, optional **NVIDIA NIM** fallback, and optional opt-in **Gemini** image model.
  - Generated images are saved to cloud storage (**ImageKit** / **Cloudinary** REST APIs with local disk fallback) and browsable inside the Library's Images tab.
- **Prompt Vault, Slash Skills & Automations**
  - Reusable `{{variable}}` prompt templates with live parameter extraction, preview modal, tagging, favorites, and one-click saving from or insertion into chat messages.
  - Slash/mention skill triggers (`/` & `@`) inside chat and a background 60-second schedule runner with connected app management on the server.
- **Project Workspaces (`/projects`, `/projects/:projectId`)**
  - Dedicated AI rooms with persistent custom instructions, uploaded local reference files (up to 2 MB text quota per project, 50k chars per source injected as grounded context), and isolated conversation histories.
- **Long-Term Memory Engine**
  - Extracts, updates, recalls, and temporally supersedes user facts across conversations using semantic embeddings (supporting English and Hindi/Hinglish patterns).
- **Unified Hybrid Search & Command Palette (`/search`, `Ctrl/Cmd+K`)**
  - Cross-collection hybrid search (MongoDB text/regex + vector similarity) across Library items, Prompts, and Chats with instant keyboard navigation.
- **ER Schema / Data Modeling Modules**
  - Codebase includes Eraser-style ER DSL tooling, linting, seed generation, and schema API routes (`/api/schemas`). _(Currently `/schema` redirects to `/chat` in the active router while the workspace UI is streamlined.)_

### Platform, Governance & Standard Billing

- **Admin Quota Telemetry (`/admin`, role-gated)**
  - Real-time KPIs (users, tokens consumed, mock revenue, error count, request latency), Flash vs. Pro usage charts (**Recharts**), recent transactions, and error logs.
  - Live **Gemini API Quota Telemetry** (daily RPD / RPM / TPM tracking) with a runtime **Dual-Mode Billing Toggle** (`quota_free` vs. `credit_strict`) configurable without restarting the server.
- **Token-Metered Billing & Wallet (`/wallet`)** _(standard built-in feature)_
  - Tracks real Gemini token usage (`credits = ceil(totalTokens / 100)`) atomically with `UsageLog` entries and optional recharge flows via **Razorpay Test Mode** (direct Orders REST API, HMAC-SHA256 verification, raw-body webhook handler, and idempotent transaction ledger).
- **Auth, Security & Themeable PWA**
  - Dual-token JWT auth (in-memory access token + `httpOnly` refresh cookie), **Google OAuth**, `zod` validation, `helmet`, CORS allowlist, rate limiting, and `userId` isolation across queries and vectors.
  - Custom SCSS Modules design system using semantic CSS tokens only — dark theme default with full light theme support, `100dvh` mobile-responsive layout, and installable **PWA** via `vite-plugin-pwa` (Workbox offline caching).

---

## Tech Stack

| Layer                 | Technologies                                                                                                                                                                                                                                                  |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Client**            | React 18, Vite 6, React Router 7, Zustand 5, SCSS Modules (semantic design tokens), Axios, Lucide Icons, Recharts, `react-markdown`, `remark-gfm`, Prism.js, Mermaid, `@react-oauth/google`, `vite-plugin-pwa`                                                |
| **Server**            | Node.js `>=20` (ESM), Express 4, Mongoose 8 (MongoDB), Zod 3, JWT (`jsonwebtoken`), `bcryptjs`, `google-auth-library`, Helmet, CORS, `express-rate-limit`, `cookie-parser`, Pino / `pino-http`                                                                |
| **AI & Retrieval**    | Google Gemini (`@google/genai` — Flash / Pro / Embeddings / optional TTS & Image), Pinecone (`@pinecone-database/pinecone`) with local cosine fallback, Cloudflare Workers AI & NVIDIA NIM (image generation REST APIs), `msedge-tts`, browser Web Speech API |
| **Docs & Files**      | `pdf-lib` (pure-JS PDF generation), `cheerio` (link extraction), ImageKit / Cloudinary REST APIs (with local disk fallback)                                                                                                                                   |
| **Billing**           | Razorpay Test Mode REST API + HMAC-SHA256 webhook verification (raw body)                                                                                                                                                                                     |
| **Testing & Tooling** | Vitest, Supertest, React Testing Library, jsdom, ESLint 9, Prettier 3, Nodemon, Concurrently                                                                                                                                                                  |
| **Deployment**        | Vercel (client SPA, `client/vercel.json`) · Render (server web service, `render.yaml`)                                                                                                                                                                        |

---

## Architecture

```mermaid
flowchart TB
    subgraph Client["Client SPA — React 18 + Vite 6 + PWA"]
        UI["Pages & Features (Chat, Interview, Library, Projects, Prompts, Wallet, Admin)"]
        State["Zustand Stores & Axios (401 Refresh Queue) + Fetch SSE Reader"]
    end

    subgraph Server["Server API — Node.js + Express 4"]
        MW["Helmet -> CORS -> Cookies -> Raw Webhook Parser -> JSON -> Pino"]
        Pipe["route -> validate (Zod) -> auth -> [requireRole] -> [creditCheck] -> controller"]
        Core["Agents (Chat, Interview, DocGen, Tagging, Schema) & Services"]
    end

    subgraph External["Persistence & External Providers"]
        Mongo["MongoDB Atlas (Mongoose)"]
        Vec["Pinecone Vector DB / Local Fallback"]
        Gemini["Google Gemini API"]
        Media["Cloudflare Workers AI / NVIDIA NIM / Edge TTS / ImageKit / Cloudinary"]
        Pay["Razorpay Test Mode (Orders + Webhook)"]
    end

    UI --> State -->|"REST & SSE"| MW --> Pipe --> Core
    Core --> Mongo
    Core --> Vec
    Core --> Gemini
    Core --> Media
    Pay -->|"Raw HMAC Webhook"| MW
    Core --> Pay
```

---

## Repository Structure

```text
NexAI/
├── client/                  # React 18 + Vite 6 SPA & PWA
│   ├── public/              # App icons & PWA assets
│   ├── vercel.json          # SPA rewrite rules for Vercel
│   ├── vite.config.js       # Path aliases, proxy, and Workbox PWA config
│   └── src/
│       ├── pages/           # Chat, Interview, Library, Project, Prompts, Search, Wallet, Settings, Admin, Auth
│       ├── features/        # Domain UI modules (chat, interview, library, images, memory, projects, prompts, skills, wallet, admin, command-palette, ...)
│       ├── components/      # Reusable UI primitives & shared widgets
│       ├── layouts/         # AppLayout (collapsible sidebar + topbar) & AuthLayout
│       ├── router/          # ProtectedRoute, AdminRoute, lazy route table
│       ├── store/           # Zustand domain stores
│       ├── lib/             # Axios API client, SSE stream reader, helpers
│       ├── hooks/           # Speech recognition & reusable hooks
│       └── styles/          # SCSS semantic tokens, dark/light themes, mixins
├── server/                  # Node.js >=20 + Express 4 API (ESM)
│   ├── .env.example
│   ├── src/
│   │   ├── app.js           # Express app & middleware pipeline
│   │   ├── server.js        # HTTP bootstrap & startup hooks
│   │   ├── config/          # Zod-validated env, DB, Gemini, Pinecone, server-side plans
│   │   ├── models/          # 17 Mongoose model files
│   │   ├── routes/          # 20 route modules under /api (+ /health & /api/webhooks)
│   │   ├── controllers/     # Thin HTTP controllers
│   │   ├── services/        # 24 domain services (AI, RAG, TTS, images, storage, PDF, billing, schedules, ...)
│   │   ├── agents/          # AI agents & prompt templates
│   │   ├── middleware/      # Auth, RBAC, creditCheck, validation, logging, error handling
│   │   ├── validators/      # Zod schemas
│   │   ├── utils/           # ApiError, asyncHandler, SSE helpers, logger
│   │   └── scripts/         # Admin seeding & interview evaluation scripts
│   └── tests/               # 23 Vitest + Supertest server test suites
├── docs/                    # PRD, BUILD_GUIDE, API reference, decisions, viva prep, 15-page wiki
├── render.yaml              # Render free-tier backend blueprint
└── package.json             # npm workspaces root scripts
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20.0.0` (`.nvmrc` targets `20`)
- **npm** `>= 10.0.0`
- **MongoDB** (local instance or MongoDB Atlas connection string)
- **Google Gemini API key** (for live chat, embeddings, summaries, documents, and interviews)

### Local Setup

1. **Clone and install dependencies:**

   ```bash
   git clone https://github.com/shivamgarade/NexAI.git
   cd NexAI
   npm install
   ```

2. **Configure environment variables:**

   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```

   Fill in the required values in `server/.env` (see the table below). On Windows PowerShell, use `Copy-Item` instead of `cp`.

3. **(Optional) Seed an admin user:**

   After setting `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env`:

   ```bash
   npm run seed:admin --workspace=server
   ```

4. **Start development servers:**

   ```bash
   npm run dev
   ```

   - **Client:** `http://localhost:5173`
   - **Server:** `http://localhost:5000`
   - **Health check:** `http://localhost:5000/api/health` (or `/health`)

### Available Scripts

| Command                                 | Description                                                          |
| :-------------------------------------- | :------------------------------------------------------------------- |
| `npm run dev`                           | Run client and server concurrently                                   |
| `npm run build`                         | Production build for `client`                                        |
| `npm run lint`                          | Run ESLint across `server` and `client`                              |
| `npm run format`                        | Format JS, JSX, SCSS, JSON, and MD with Prettier                     |
| `npm run test`                          | Run Vitest suites across `server` (23 files) and `client` (62 files) |
| `npm run seed:admin --workspace=server` | Create/update the initial admin account                              |

---

## Environment Variables

See [`server/.env.example`](./server/.env.example) and [`client/.env.example`](./client/.env.example) for the complete annotated templates. Never commit `.env` files or secrets.

### Server (`server/.env`)

| Category              | Variables                                                                                                                                                                  | Notes                                                                                   |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| **Core (Required)**   | `NODE_ENV`, `PORT`, `CLIENT_URL`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`                                                                                 | Validated with Zod at startup (`MONGODB_URI_TEST` used for tests)                       |
| **Google Gemini**     | `GEMINI_API_KEY`, `GEMINI_FLASH_MODEL`, `GEMINI_PRO_MODEL`, `GEMINI_EMBED_MODEL`, `GEMINI_INTERVIEW_GRADER_MODEL`, `GEMINI_TTS_MODEL`, `GEMINI_IMAGE_MODEL`                | Model names come strictly from env variables                                            |
| **Auth**              | `GOOGLE_CLIENT_ID`                                                                                                                                                         | Optional — enables Google Sign-In                                                       |
| **Vector RAG**        | `PINECONE_API_KEY`, `PINECONE_INDEX`                                                                                                                                       | Optional — falls back to local cosine similarity if unset                               |
| **Image Generation**  | `IMAGE_PROVIDER`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_IMAGE_MODEL`, `CLOUDFLARE_DAILY_NEURON_LIMIT`, `NVIDIA_API_KEY`, `NVIDIA_IMAGE_MODEL`       | Free-tier Cloudflare Workers AI primary; NVIDIA NIM optional fallback                   |
| **File Storage**      | `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_UPLOAD_PRESET` | Optional — falls back to local disk uploads if unset                                    |
| **Billing & Credits** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `CREDITS_PER_100_TOKENS`, `CREDIT_ENFORCEMENT_MODE`, `STARTER_CREDITS`                                | `CREDIT_ENFORCEMENT_MODE` defaults to `quota_free`; switchable at runtime from `/admin` |
| **Admin Seed**        | `ADMIN_EMAIL`, `ADMIN_PASSWORD`                                                                                                                                            | Used by `npm run seed:admin --workspace=server`                                         |

### Client (`client/.env`)

| Variable                | Default      | Notes                                 |
| :---------------------- | :----------- | :------------------------------------ |
| `VITE_API_URL`          | `/api`       | Backend API base URL                  |
| `VITE_GOOGLE_CLIENT_ID` | _(optional)_ | Enables Google OAuth button           |
| `VITE_RAZORPAY_KEY_ID`  | _(optional)_ | Public test key for Razorpay Checkout |

---

## Deployment

- **Frontend (Vercel):** Deploy the `client/` directory with [`client/vercel.json`](./client/vercel.json) SPA rewrites and configure `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`, and `VITE_RAZORPAY_KEY_ID`. Live demo: [https://nex-ai-sand.vercel.app](https://nex-ai-sand.vercel.app).
- **Backend (Render):** Blueprint provided in [`render.yaml`](./render.yaml) (`rootDir: server`, `healthCheckPath: /health`). Note that Render's free tier has a ~30–60s cold start after idle periods.

---

## Documentation

| Document                                      | Description                                               |
| :-------------------------------------------- | :-------------------------------------------------------- |
| [Technical Wiki](./docs/wiki/00-Home.md)      | 15-page beginner-to-advanced engineering deep dive        |
| [API Reference](./docs/api.md)                | Endpoint contracts, auth requirements, and SSE payloads   |
| [PRD](./docs/PRD.md)                          | Product requirements, scope, and phased roadmap           |
| [Build Guide](./docs/BUILD_GUIDE.md)          | Folder conventions, design tokens, and architecture rules |
| [Architecture Decisions](./docs/decisions.md) | ADR log for design and engineering trade-offs             |
| [Viva Prep](./docs/viva-prep.md)              | Academic defense Q&A and key talking points               |

---

## Note on Routing

- `/documents`, `/skills`, `/prompts`, `/automations`, and `/images` consolidate into tabbed views under `/library?tab=...`.
- `/schema` currently redirects to `/chat` in the active frontend router while backend schema routes and DSL modules remain in the repository.
