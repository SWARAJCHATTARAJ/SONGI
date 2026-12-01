<div align="center">

# songi.

**Build agents that feel like friends.**

Songi (সঙ্গী) means "friend" in Bengali. Wire up multi-agent workflows on a bold visual canvas, attach tools, and test them live.

![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_7-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-1C3C3C?style=for-the-badge&logo=langchain&logoColor=white)

</div>

## Screenshots

> Add real screenshots captured from your running app under `docs/screenshots/`:
>
> - `docs/screenshots/agents.png` — Colored agent block cards with friend faces (`/agents`)
> - `docs/screenshots/builder.png` — Multi-agent canvas, model settings & streaming chat (`/agents/[id]/builder`)
> - `docs/screenshots/knowledge.png` — Knowledge bases and NVIDIA NIM pgvector upload (`/knowledge`)

## What it does

Songi is a visual multi-agent workflow builder. Every agent has an expressive face (`idle`, `thinking`, `done`, `error`, `sleepy`) and lives on a dark-first, cream-outlined canvas. Behind the scenes, your graph is validated and compiled into a stateful LangGraph workflow.

## Features

- **Multi-agent workflows.** Wire **Start**, **Trigger** (Webhook & Cron schedule), **Agent**, **Router** (rule or LLM structured output), **Supervisor** (with worker agents & max steps), **Parallel + Merge** (concat or LLM summarize), **Bounded Loop**, **For Each** (list iteration up to 50 items), **Standalone Tool**, **Knowledge (RAG)**, **App Nodes** (Slack, Email SMTP with allowlist, Google Sheets, HTTP Request), **Human Approval** (LangGraph `interrupt` + Postgres checkpointer), and **End** nodes.
- **Automation, runs & credentials.** Per-agent webhooks (`/api/hooks/[agentId]/[secret]`), timezone-aware cron triggers (`/api/cron/tick`), persistent per-node Run History (`/agents/[id]/runs`), retries/backoff/error branches, safe `{{ ... }}` expressions, and an AES-256-GCM encrypted `/credentials` vault.
- **Knowledge, memory & publishing.** Neon `pgvector` semantic RAG (`/knowledge`, `.txt`/`.md`/`.pdf` uploads with NVIDIA NIM embeddings, `search_knowledge` tool), selectable agent memory (`none` / `last_n` / `summary` + Clear memory), Draft vs Published workflow versions with restore, and secret-stripped JSON export/import/duplicate.
- **Starter templates.** Includes single-agent templates (Weather, Web Research, Travel, Writing, Coding, PR Review, **Research assistant (ARIA)**, **Code explainer (Prosno)**) plus multi-agent templates (**Research and write** and **Support triage**) that assign smaller models to light agents when available.
- **Dynamic Groq & NVIDIA NIM model setup.** Fetches live chat models from Groq and NVIDIA NIM (with 10-minute cache and static fallback when offline), supports custom model IDs, and includes **Test model** and **Test tool calling** buttons per node with warning chips for unverified or unavailable models.
- **Free-tier resilience & friendly errors.** Per-provider concurrency cap (default `2`), automatic 429 backoff retry, NVIDIA reasoning-field isolation (only final answers appear in chat/history), and friendly 401/404/429/5xx chat messages with one-click Retry.
- **Streaming playground.** Tokens and tool events stream tagged with node ID and name, lighting up active nodes and animating edges on the canvas, auto-titling conversations from the first message, with inline **Approve / Reject** buttons for approval checkpoints.
- **Built-in & optional tools.** Web search (Tavily), weather (Open-Meteo), webpage reader, calculator, read-only GitHub tools, custom HTTP tools, plus optional **ARIA Research** (`aria_research`) and **Prosno Code Search** (`prosno_code_search`).
- **Hardened runtime.** Postgres-backed per-user rate limits (429), per-run caps (max node executions, max tokens, max wall time, `maxDuration = 60`), DNS + redirect-checked SSRF protection, trimmed tool outputs, timing-safe secret checks, `server-only` secret isolation, and strict security headers (`CSP`, `X-Frame-Options`, `Referrer-Policy`).
- **Private by default.** GitHub OAuth (`read:user`, `user:email`), protected routes, and per-user ownership checks on every action and API route.

## Tech stack

| Layer | Tools |
| --- | --- |
| Framework | Next.js 16, React 19, TypeScript |
| UI | Tailwind CSS v4, shadcn/ui, React Flow (xyflow), Hugeicons, Bricolage Grotesque & JetBrains Mono |
| State and data | Zustand, TanStack Query, Zod |
| Auth | Better Auth with GitHub OAuth |
| Database | PostgreSQL (Neon + `pgvector`), Prisma 7 |
| AI | LangChain, LangGraph, Groq & NVIDIA NIM (`ChatOpenAI`-compatible) |
| Tools & Testing | Tavily, Open-Meteo, GitHub REST API, ARIA, Prosno, Vitest |

## Model & embeddings setup

Songi supports **Groq** and **NVIDIA NIM** only:

1. **Chat models:** Set `GROQ_API_KEY` and/or `NVIDIA_API_KEY` in `.env` (or save per-user keys in `/credentials`). Model dropdowns fetch available chat models dynamically from each provider's `/models` endpoint (filtering out audio/TTS/embedding/guard/vision-only models). Optional `GROQ_DEFAULT_MODEL` and `NVIDIA_DEFAULT_MODEL` override the default `"default"` model resolution.
2. **Knowledge embeddings:** Set `NVIDIA_API_KEY`, `EMBEDDINGS_MODEL`, and `EMBEDDINGS_DIMENSIONS=1024` (matching the `vector(1024)` column in Postgres). If `EMBEDDINGS_MODEL` is unset, Knowledge uploads stay disabled with a setup prompt rather than failing.
3. **Optional ARIA & Prosno tools:** Set `ARIA_API_URL` + `ARIA_API_KEY` and/or `PROSNO_API_URL` + `PROSNO_API_KEY` to enable those tools in the builder picker.

## Getting started

You need Node.js 20+, pnpm, a PostgreSQL database with `pgvector` (Neon works well), and a GitHub OAuth app.

```bash
git clone https://github.com/SWARAJCHATTARAJ/SONGI.git
cd SONGI
pnpm install
cp .env.example .env
```

Fill in `.env` (see `.env.example`), then apply migrations and start the dev server:

```bash
pnpm prisma migrate deploy --config prisma7.config.ts
pnpm dev
```

> **Database migration rule:** Prisma cannot describe the `pgvector` HNSW index (`knowledge_chunk_embedding_hnsw_idx`). Always create new migrations with `pnpm prisma migrate dev --create-only --config prisma7.config.ts`, remove any generated `DROP INDEX "knowledge_chunk_embedding_hnsw_idx"` line from the SQL, and apply with `pnpm prisma migrate deploy --config prisma7.config.ts`.

Open [http://localhost:3000](http://localhost:3000).

For GitHub OAuth in development, set the callback URL to:

```
http://localhost:3000/api/auth/callback/github
```

## Deployment

See [DEPLOY.md](./DEPLOY.md) for Vercel deployment, Neon production migrations, production GitHub OAuth app setup, Vercel Cron vs external pinger options, custom domain DNS configuration, and the pre-launch checklist.

## Project structure

```text
app/                 Routes, layouts, error boundaries and API handlers
  api/agents/[agentid]/run/           Rate-limited streaming & resume run endpoint
  api/hooks/[agentId]/[secret]/       Hashed-secret webhook triggers
  api/cron/tick/                      CRON_SECRET scheduled workflow runner
  api/knowledge/[kbId]/documents/     Authenticated pgvector document upload
components/          Shared UI (AgentFace, Logo, StatusScreen, shadcn/ui)
lib/                 Env validation, lazy db client, Better Auth setup
modules/
  agents/            Agent CRUD, templates, sharing, runs history, queries and hooks
  builder/           Canvas, 16 node types, variable picker, publish dialog, model selector
  credentials/       AES-256-GCM vault actions and encrypted resolution
  knowledge/         Chunker, NVIDIA NIM embeddings, pgvector search and upload UI
  playground/        Streaming chat panel, Clear memory, tool traces and approval controls
  runtime/           LLM factory, model discovery, rate/concurrency limiter, LangGraph compiler
  tools/             Search, knowledge, ARIA, Prosno, weather, GitHub, calculator, webpage, HTTP
  workflows/         Zod schemas, safe expressions, cron validator and v1 migration
prisma/              Schema and migrations (including pgvector extension & HNSW index)
```

## Scripts

```bash
pnpm dev           # start the dev server
pnpm build         # production build
pnpm lint          # run ESLint
pnpm test          # run Vitest unit and graph tests
pnpm tsc --noEmit  # typecheck
```

## Author

Built by [Swaraj Chattaraj](https://swarajchattaraj.tech). Find me on [GitHub](https://github.com/SWARAJCHATTARAJ) and [LinkedIn](https://linkedin.com/in/swarajchattaraj).

---

<div align="center">

songi means friend. Go build one.

</div>
