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

> Add your screenshots under `docs/screenshots/` after running locally:
>
> - `docs/screenshots/agents.png` — Colored agent block cards with friend faces
> - `docs/screenshots/builder.png` — Multi-agent canvas with live edge dots & chat panel
> - `docs/screenshots/approval.png` — Human approval pause/resume in chat

## What it does

Songi is a visual multi-agent workflow builder. Every agent has an expressive face (`idle`, `thinking`, `done`, `error`, `sleepy`) and lives on a dark-first, cream-outlined canvas. Behind the scenes, your graph is validated and compiled into a stateful LangGraph workflow.

## Features

- **Multi-agent workflows.** Wire **Start**, **Trigger** (Webhook & Cron schedule), **Agent**, **Router** (rule or LLM structured output), **Supervisor** (with worker agents & max steps), **Parallel + Merge** (concat or LLM summarize), **Bounded Loop**, **For Each** (list iteration up to 50 items), **Standalone Tool**, **Knowledge (RAG)**, **App Nodes** (Slack, Email SMTP with allowlist, Google Sheets, HTTP Request), **Human Approval** (LangGraph `interrupt` + Postgres checkpointer), and **End** nodes.
- **Automation, runs & credentials.** Per-agent webhooks (`/api/hooks/[agentId]/[secret]`), timezone-aware cron triggers (`/api/cron/tick`), persistent per-node Run History (`/agents/[id]/runs`), retries/backoff/error branches, safe `{{ ... }}` expressions, and an AES-256-GCM encrypted `/credentials` vault.
- **Knowledge, memory & publishing.** Neon `pgvector` semantic RAG (`/knowledge`, `.txt`/`.md`/`.pdf` uploads, `search_knowledge` tool), selectable agent memory (`none` / `last_n` / `summary` + Clear memory), Draft vs Published workflow versions with restore, and secret-stripped JSON export/import/duplicate.
- **Starter templates.** Includes single-agent templates plus **Research and write** (Researcher -> Writer -> Reviewer) and **Support triage** (Router -> specialist agents).
- **Per-node model selection.** Mix Groq, NVIDIA NIM, and OpenAI models per node, with UI warnings when a model lacks tool-calling support.
- **Streaming playground.** Tokens and tool events stream tagged with node ID and name, lighting up active nodes and animating edges on the canvas, with inline **Approve / Reject** buttons for approval checkpoints.
- **Built-in tools.** Web search (Tavily), weather (Open-Meteo), webpage reader, calculator, read-only GitHub tools, and custom HTTP tools.
- **Hardened runtime.** Postgres-backed per-user rate limits (429), per-run caps (max node executions, max tokens, max wall time, `maxDuration = 60`), DNS + redirect-checked SSRF protection, trimmed tool outputs, and strict security headers (`CSP`, `X-Frame-Options`, `Referrer-Policy`).
- **Private by default.** GitHub OAuth (`read:user`, `user:email`), protected routes, and per-user ownership checks on every action and API route.

## Tech stack

| Layer | Tools |
| --- | --- |
| Framework | Next.js 16, React 19, TypeScript |
| UI | Tailwind CSS v4, shadcn/ui, React Flow (xyflow), Hugeicons, Bricolage Grotesque & JetBrains Mono |
| State and data | Zustand, TanStack Query, Zod |
| Auth | Better Auth with GitHub OAuth |
| Database | PostgreSQL (Neon), Prisma 7 |
| AI | LangChain, LangGraph, Groq / NVIDIA NIM / OpenAI |
| Tools & Testing | Tavily, Open-Meteo, GitHub REST API, Vitest |

## Getting started

You need Node.js 20+, pnpm, a PostgreSQL database (Neon works well), and a GitHub OAuth app.

```bash
git clone https://github.com/SWARAJCHATTARAJ/SONGI.git
cd SONGI
pnpm install
cp .env.example .env
```

Fill in `.env` (see `.env.example`), then apply migrations and start the dev server:

```bash
pnpm prisma migrate dev --config prisma7.config.ts
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

For GitHub OAuth in development, set the callback URL to:

```
http://localhost:3000/api/auth/callback/github
```

## Deployment

See [DEPLOY.md](./DEPLOY.md) for Vercel deployment, Neon production migrations, production GitHub OAuth app setup, custom domain DNS configuration, and the pre-launch checklist.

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
  builder/           Canvas, 16 node types, variable picker, publish dialog, settings
  credentials/       AES-256-GCM vault actions and encrypted resolution
  knowledge/         Chunker, embeddings factory, pgvector search and upload UI
  playground/        Streaming chat panel, Clear memory, tool traces and approval controls
  runtime/           LLM factory, graph validation, LangGraph compile, checkpointer, rate limiter
  tools/             Search, knowledge, weather, GitHub, calculator, webpage, HTTP + SSRF guard
  workflows/         Zod schemas, safe expressions, cron validator and v1 migration
prisma/              Schema and migrations (including pgvector extension)
```

## Scripts

```bash
pnpm dev        # start the dev server
pnpm build      # production build
pnpm lint       # run ESLint
pnpm test       # run Vitest unit and graph tests
pnpm tsc --noEmit  # typecheck
```

## Author

Built by [Swaraj Chattaraj](https://swarajchattaraj.tech). Find me on [GitHub](https://github.com/SWARAJCHATTARAJ) and [LinkedIn](https://linkedin.com/in/swarajchattaraj).

---

<div align="center">

songi means friend. Go build one.

</div>
