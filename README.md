<div align="center">

# songi.

**Build AI agents on a canvas. Chat with them in seconds.**

Songi (সঙ্গী) means "friend" in Bengali. Drag nodes, wire up tools, and get an agent that actually does things.

![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_7-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-1C3C3C?style=for-the-badge&logo=langchain&logoColor=white)

</div>

<!-- Add a screenshot or GIF of the canvas here:
<p align="center"><img src="./docs/demo.gif" width="800" alt="Songi canvas demo" /></p>
-->

## What it does

Songi is a visual agent builder. You lay out a workflow on a canvas, pick the tools your agent can use, and test it in a streaming chat panel. Behind the canvas, your graph is compiled into a LangGraph workflow and run on the model you choose.

## Features

- **Visual builder.** Start, Agent and End nodes on a React Flow canvas. Connect them, save, reload, and the layout comes back exactly as you left it.
- **Streaming playground.** Tokens stream in as they are generated, and every tool call shows up in the chat so you can see what the agent did.
- **Built-in tools.** Web search (Tavily), weather (Open-Meteo), GitHub file reading, a calculator, a webpage reader, and custom HTTP tools you define yourself.
- **Pick your model.** Groq by default. OpenAI and NVIDIA NIM work through the same factory, switched with one env variable.
- **Graph validation.** Orphan nodes, missing entry points and unwanted cycles are caught before an agent runs.
- **Private by default.** GitHub sign in, protected routes, and every agent and conversation is scoped to its owner.
- **Safe tools.** Typed inputs, request timeouts, trimmed outputs, and SSRF protection on the webpage reader.

## Tech stack

| Layer | Tools |
| --- | --- |
| Framework | Next.js 16, React 19, TypeScript |
| UI | Tailwind CSS v4, shadcn/ui, React Flow (xyflow), Hugeicons |
| State and data | Zustand, TanStack Query, Zod |
| Auth | Better Auth with GitHub OAuth |
| Database | PostgreSQL (Neon), Prisma 7 |
| AI | LangChain, LangGraph, Groq / OpenAI / NVIDIA NIM |
| Tools | Tavily, Open-Meteo, GitHub REST API |

## Getting started

You need Node.js 20+, pnpm, a PostgreSQL database (Neon works well) and a GitHub OAuth app.

```bash
git clone https://github.com/SWARAJCHATTARAJ/songi.git
cd songi
pnpm install
cp .env.example .env
```

Fill in `.env` (see below), then set up the database and start the app:

```bash
pnpm prisma generate
pnpm prisma migrate dev
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Yes | Long random string |
| `BETTER_AUTH_URL` | Yes | `http://localhost:3000` in development |
| `GITHUB_CLIENT_ID` | Yes | From your GitHub OAuth app |
| `GITHUB_CLIENT_SECRET` | Yes | From your GitHub OAuth app |
| `LLM_PROVIDER` | Yes | `groq`, `openai` or `nvidia` |
| `GROQ_API_KEY` | If using Groq | Default provider |
| `OPENAI_API_KEY` | If using OpenAI | |
| `NVIDIA_API_KEY` | If using NVIDIA NIM | Uses the OpenAI-compatible endpoint |
| `TAVILY_API_KEY` | For web search | Free tier at tavily.com |

For GitHub OAuth, set the callback URL to:

```
http://localhost:3000/api/auth/callback/github
```

## Project structure

```
app/                 Routes, layouts and API handlers
  api/agents/[agentid]/run/   Streaming run endpoint
components/          Shared UI (shadcn/ui and app components)
lib/                 Env validation, db client, auth setup
modules/
  agents/            Agent CRUD, queries and hooks
  builder/           Canvas, node components and Zustand store
  playground/        Chat panel and stream client
  runtime/           LLM factory, graph validation, LangGraph compile and run
  tools/             Search, weather, GitHub, calculator, webpage, custom HTTP
  workflows/         Zod schemas for definitions and canvas state
prisma/              Schema and migrations
```

## Scripts

```bash
pnpm dev        # start the dev server
pnpm build      # production build
pnpm lint       # run ESLint
pnpm prisma migrate dev   # apply migrations
```

## Roadmap

- [ ] Rate limiting on the run endpoint
- [ ] Agent templates
- [ ] Share and publish agents
- [ ] More built-in tools
- [ ] Conversation history search

## Contributing

Issues and pull requests are welcome. Run `pnpm lint` and `pnpm build` before you open one.

## Author

Built by [Swaraj Chattaraj](https://swarajchattaraj.tech). Find me on [GitHub](https://github.com/SWARAJCHATTARAJ) and [LinkedIn](https://linkedin.com/in/swarajchattaraj).

---

<div align="center">

songi means friend. Go build one.

</div>
