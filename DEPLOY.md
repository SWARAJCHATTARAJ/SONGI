# Deploying Songi to Vercel + Custom Domain

This guide covers deploying **Songi** to **Vercel** with a **Neon PostgreSQL** production database, a dedicated **production GitHub OAuth app**, and your **custom domain**.

---

## 1. Create a Neon Production Database & Enable `pgvector`

1. Open [Neon Console](https://console.neon.tech) and create a dedicated production project or branch (`main` / `prod`), separate from local development.
2. Copy the pooled PostgreSQL connection string (must include `?sslmode=require`).
3. Apply all Prisma migrations to the production database before or during your first deploy (migration `20261201140631_add_knowledge_and_versions` enables `pgvector` automatically on Neon via `CREATE EXTENSION IF NOT EXISTS vector`):

```bash
DATABASE_URL="postgresql://..." pnpm prisma migrate deploy --config prisma7.config.ts
```

> Note: Ensure the Neon Postgres role running migrations has permission to create extensions (`CREATE EXTENSION IF NOT EXISTS vector`). `package.json` runs `prisma generate` automatically on `postinstall`, so Vercel generates the Prisma Client during `pnpm install`.

---

## 2. Create a Second GitHub OAuth App (Production)

GitHub OAuth apps only allow a single callback URL, so keep your local OAuth app (`http://localhost:3000/api/auth/callback/github`) separate from production.

1. Go to **GitHub -> Settings -> Developer settings -> OAuth Apps -> New OAuth App**.
2. Fill in:
   - **Application name:** `Songi` (or `Songi Production`)
   - **Homepage URL:** `https://your-domain.com`
   - **Authorization callback URL:** `https://your-domain.com/api/auth/callback/github`
3. Generate a **Client Secret** and save both `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.
4. Songi requests only `read:user` and `user:email` scopes.

---

## 3. Import the Project into Vercel

1. Go to [Vercel Dashboard](https://vercel.com/new) and import `https://github.com/SWARAJCHATTARAJ/SONGI.git`.
2. Framework preset: **Next.js**.
3. Build settings (defaults work automatically):
   - **Install Command:** `pnpm install`
   - **Build Command:** `pnpm build` (runs `next build`)
   - **Node.js Version:** `20.x` or `22.x`

---

## 4. Configure Production Environment Variables

In **Vercel -> Project Settings -> Environment Variables**, add the following scoped to **Production**:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon production Postgres URL (`?sslmode=require`) |
| `BETTER_AUTH_SECRET` | New random secret (`openssl rand -base64 32`) — do not reuse dev |
| `BETTER_AUTH_URL` | `https://your-domain.com` (exact HTTPS origin, no trailing slash) |
| `GITHUB_CLIENT_ID` | Production GitHub OAuth app Client ID |
| `GITHUB_CLIENT_SECRET` | Production GitHub OAuth app Client Secret |
| `LLM_PROVIDER` | `groq` (or `nvidia` / `openai`) |
| `GROQ_API_KEY` | Your Groq API key |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` (optional override) |
| `NVIDIA_API_KEY` | Your NVIDIA NIM API key |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` |
| `NVIDIA_MODEL` | `meta/llama-3.3-70b-instruct` (optional override) |
| `OPENAI_API_KEY` | Optional if using OpenAI chat or embeddings |
| `EMBEDDING_PROVIDER` | `nvidia` or `openai` (for pgvector Knowledge RAG) |
| `EMBEDDING_MODEL` | `nvidia/nv-embedqa-e5-v5` or `text-embedding-3-small` |
| `EMBEDDING_DIMENSIONS` | `1024` (matches `vector(1024)` migration column) |
| `UPLOAD_MAX_BYTES` | `5242880` (5 MB upload cap per document) |
| `CREDENTIALS_KEY` | Base64-encoded 32-byte AES-256-GCM master key (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`) |
| `CRON_SECRET` | Bearer secret used by Vercel Cron (`openssl rand -base64 32`) |
| `TAVILY_API_KEY` | Your Tavily API key (for `web_search`) |
| `RUN_RATE_LIMIT_MAX` | `20` (runs per user per window) |
| `RUN_RATE_LIMIT_WINDOW_MS` | `3600000` (1 hour in ms) |
| `HOOK_RATE_LIMIT_MAX` | `60` (webhook triggers per agent per window) |
| `HOOK_RATE_LIMIT_WINDOW_MS` | `3600000` |
| `RUN_MAX_NODE_EXECUTIONS` | `25` |
| `RUN_MAX_TOKENS` | `16000` |
| `RUN_MAX_WALL_TIME_MS` | `55000` |

> Tip: For **Preview** deployments, use your dev/staging database and avoid pointing Preview builds at your production Neon database.

### Vercel Cron Setup

Songi includes `vercel.json` scheduling `GET /api/cron/tick` once daily (`0 9 * * *`, compatible with both Hobby and Pro). On Vercel Pro, you can change `schedule` in `vercel.json` to `* * * * *` or `*/5 * * * *` for minute-level scheduled triggers. Vercel automatically sends `Authorization: Bearer $CRON_SECRET` when invoking scheduled routes.

---

## 5. Attach Your Custom Domain & DNS Records

1. In **Vercel -> Project Settings -> Domains**, click **Add** and enter your domain (e.g., `songi.yourdomain.com` or `yourdomain.com`).
2. Add the DNS records Vercel provides at your DNS registrar (Cloudflare, Namecheap, Route 53, etc.):
   - **Apex domain (`yourdomain.com`):** `A` record `@` -> `76.76.21.21` (or Vercel-assigned Anycast IP).
   - **Subdomain (`songi.yourdomain.com` or `www`):** `CNAME` record `songi` -> `cname.vercel-dns.com`.
3. Wait for SSL certificate provisioning to show **Valid Configuration** in Vercel.
4. Confirm `BETTER_AUTH_URL` and your production GitHub OAuth callback URL match this exact domain (`https://...`), then trigger a **Redeploy** if you changed env vars after the initial build.

---

## 6. Pre-Launch Checklist

- [ ] `pnpm prisma migrate deploy --config prisma7.config.ts` ran against the Neon production DB (`workflow_checkpoint`, `workflow_checkpoint_write`, `rate_limit_bucket` tables exist).
- [ ] `BETTER_AUTH_SECRET` is unique in production and >= 32 characters.
- [ ] `BETTER_AUTH_URL` matches the live HTTPS custom domain with no trailing slash.
- [ ] Production GitHub OAuth app callback is `https://<domain>/api/auth/callback/github`.
- [ ] HTTPS custom domain resolves with valid TLS and security headers (`Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy`).
- [ ] Sign in with GitHub, create a multi-agent workflow, run chat with Groq/NVIDIA keys, test Approval pause/resume, and verify 429 rate-limit feedback.
