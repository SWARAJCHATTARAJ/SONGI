# Songi

Draw a team of AI agents, press run, and watch them pass the work around.

*Songi (সঙ্গী) is Bengali for "companion" or "friend". These friends read your documents, call your APIs and ask permission before doing anything drastic, if you put an approval node there. The ball is in your court.*

[![CI](https://github.com/SWARAJCHATTARAJ/SONGI/actions/workflows/ci.yml/badge.svg)](https://github.com/SWARAJCHATTARAJ/SONGI/actions/workflows/ci.yml)

![A support request being routed to the billing agent on the canvas, with its reply in the chat panel](public/screenshots/builder.png)

Above: someone was charged twice. The router sent them to the billing agent and not to the tech agent, who would have suggested restarting the invoice.

## Why this exists

A single prompt is fine until the job has steps. Then you want one agent to research, another to write, a third to say "no, do it again", and you want to know which of them made that up.

Songi puts those steps on a canvas. Every run records what each node received, what it said, how long it took and how many tokens it spent, so the blame lands on the right box.

## What you can do with it

Start from a template, wire nodes by hand, or type a sentence and let Songi draft the workflow for you to argue with.

| If you want to | Use |
| --- | --- |
| Send different questions to different agents | Router or Supervisor |
| Ask several agents at once and combine the answers | Parallel and Merge |
| Try again, but not forever | Loop, which has a hard limit |
| Do the same thing to every item in a list | For Each, up to 50 items |
| Stop before something regrettable happens | Human Approval |
| Answer from your own files | Knowledge (text, Markdown, PDF) |
| Tell the outside world | Slack, Email, Google Sheets or HTTP |

Workflows run from the chat panel, a secret webhook URL or a cron schedule. You can publish versions, roll back to an older one when your "small improvement" wasn't, and export agents as JSON with the credentials stripped out.

On a keyboard there is a command palette (`Ctrl/⌘ K`), undo, redo and a tidy button for canvases that look like dropped spaghetti. On a phone you get bottom navigation and one pane at a time, so you can check on your agents from somewhere you shouldn't be working.

| Your agents | What they did |
| --- | --- |
| ![List of agents](public/screenshots/agents.png) | ![Run history with a per-node timeline](public/screenshots/runs.png) |

## Under the hood

```mermaid
flowchart LR
  A[Canvas] -->|save| B[Validation]
  B --> C[LangGraph compiler]
  C --> D[Agents, routers, tools]
  D -->|server-sent events| E[Chat and canvas]
  D <--> F[(Postgres + pgvector)]
  D --> G[Groq or NVIDIA NIM]
  H[Webhook or cron] --> C
```

Next.js 16, React 19, TypeScript, Tailwind CSS v4, React Flow, Zustand, TanStack Query, Zod, Better Auth, Prisma 7, LangGraph and PostgreSQL with pgvector.

## Trust issues, handled

Language models are enthusiastic and URLs are sometimes hostile, so:

- Saved credentials are encrypted with AES-256-GCM and never sent back to the browser.
- Outbound requests are checked against private network addresses, including after redirects.
- Every action checks who you are and whether the thing is yours.
- Runs are rate limited (20 an hour by default) and capped on steps, tokens and time. An agent stuck in a loop gets cut off before your bill notices.

## Run it locally

You need Node.js 20 or newer, pnpm, PostgreSQL with `pgvector` ([Neon](https://neon.tech) works well), a [Groq](https://console.groq.com) or NVIDIA NIM API key, and a GitHub OAuth app whose callback URL is `http://localhost:3000/api/auth/callback/github`.

```bash
git clone https://github.com/SWARAJCHATTARAJ/SONGI.git
cd SONGI
pnpm install
cp .env.example .env
```

Fill in `.env`. The comments in it explain each value. Then:

```bash
pnpm prisma migrate deploy --config prisma7.config.ts
pnpm dev
```

Open [localhost:3000](http://localhost:3000) and make a friend.

`pnpm test`, `pnpm lint`, `pnpm tsc --noEmit` and `pnpm build` do what you expect. To put it on the internet, follow [DEPLOY.md](./DEPLOY.md).

## Things that will bite you

**Migrations.** Prisma can't describe the pgvector HNSW index, so it helpfully offers to delete it. Create migrations with `--create-only`, remove any `DROP INDEX "knowledge_chunk_embedding_hnsw_idx"` line, then run `migrate deploy`.

**Knowledge uploads greyed out?** Set `NVIDIA_API_KEY` and `EMBEDDINGS_MODEL`. The embedding size has to be 1024.

**Your API keys, other people's prompts.** Anyone who can sign in with GitHub can run agents on the keys in your `.env`. The limit is per user, with no overall cap, so think about that before sharing the link widely.

## Where things live

```text
app/          pages and API routes
components/   shared interface pieces
lib/          env, database, auth
modules/      one folder per feature
prisma/       schema and migrations
```

## Who made this

[Swaraj Chattaraj](https://swarajchattaraj.tech), who now has more AI friends than is strictly reasonable. Also on [GitHub](https://github.com/SWARAJCHATTARAJ) and [LinkedIn](https://linkedin.com/in/swarajchattaraj).

[MIT licensed](./LICENSE). Take it, break it, fix it, tell me about it.
