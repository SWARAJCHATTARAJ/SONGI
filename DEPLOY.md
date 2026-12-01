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

> **pgvector & HNSW index note:** Ensure the Neon Postgres role running migrations has permission to create extensions (`CREATE EXTENSION IF NOT EXISTS vector`). Prisma cannot represent the `knowledge_chunk_embedding_hnsw_idx` HNSW index in `schema.prisma`, so if you ever author a new migration locally:
> 1. Run `pnpm prisma migrate dev --create-only --config prisma7.config.ts` (never run `migrate dev` without `--create-only`).
> 2. Open the generated `migration.sql` and delete any `DROP INDEX "knowledge_chunk_embedding_hnsw_idx"` line.
> 3. Apply it with `pnpm prisma migrate deploy --config prisma7.config.ts`.
>
> `package.json` runs `prisma generate` automatically on `postinstall`, so Vercel generates the Prisma Client during `pnpm install`.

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

In **Vercel -> Project Settings -> Environment Variables**, generate fresh production secrets (never reuse development keys) and add the following scoped to **Production**:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon production Postgres URL (`?sslmode=require`) |
| `BETTER_AUTH_SECRET` | Fresh 32+ char secret (`openssl rand -base64 32`) — never reuse dev |
| `BETTER_AUTH_URL` | `https://your-domain.com` (exact HTTPS origin, no trailing slash) |
| `GITHUB_CLIENT_ID` | Production GitHub OAuth app Client ID |
| `GITHUB_CLIENT_SECRET` | Production GitHub OAuth app Client Secret |
| `LLM_PROVIDER` | `groq` or `nvidia` (default `groq`) |
| `GROQ_API_KEY` | Your Groq API key |
| `GROQ_DEFAULT_MODEL` | Optional default Groq model (if unset, uses first model returned by Groq) |
| `NVIDIA_API_KEY` | Your NVIDIA NIM API key |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` |
| `NVIDIA_DEFAULT_MODEL` | Optional default NVIDIA NIM model (e.g. `moonshotai/kimi-k3.1-pro`) |
| `PROVIDER_CONCURRENCY_LIMIT` | `2` (per-provider concurrent LLM requests cap) |
| `EMBEDDINGS_MODEL` | NVIDIA NIM embedding model id (required to enable Knowledge uploads) |
| `EMBEDDINGS_DIMENSIONS` | `1024` (must match `vector(1024)` migration column) |
| `UPLOAD_MAX_BYTES` | `5242880` (5 MB upload cap per document) |
| `CREDENTIALS_KEY` | Fresh Base64-encoded 32-byte AES-256-GCM key (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`) |
| `CRON_SECRET` | Fresh Bearer secret for `/api/cron/tick` (`openssl rand -base64 32`) |
| `TAVILY_API_KEY` | Your Tavily API key (for `web_search`) |
| `ARIA_API_URL` | Optional ARIA endpoint URL |
| `ARIA_API_KEY` | Optional ARIA `X-API-Key` |
| `PROSNO_API_URL` | Optional Prosno endpoint URL |
| `PROSNO_API_KEY` | Optional Prosno `X-API-Key` |
| `RUN_RATE_LIMIT_MAX` | `20` (runs per user per window) |
| `RUN_RATE_LIMIT_WINDOW_MS` | `3600000` (1 hour in ms) |
| `HOOK_RATE_LIMIT_MAX` | `60` (webhook triggers per agent per window) |
| `HOOK_RATE_LIMIT_WINDOW_MS` | `3600000` |
| `RUN_MAX_NODE_EXECUTIONS` | `25` |
| `RUN_MAX_TOKENS` | `16000` |
| `RUN_MAX_WALL_TIME_MS` | `55000` |

> Tip: For **Preview** deployments, use your dev/staging database and avoid pointing Preview builds at your production Neon database.

### Vercel Cron vs External Pinger Setup

`vercel.json` schedules `GET /api/cron/tick` once daily at `09:00 UTC` (`"0 9 * * *"`), which complies with Vercel's **Hobby (free)** plan limit of one cron invocation per day. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically.

If you need **minute-level or 5-minute** scheduled agent triggers without upgrading to Vercel Pro:

- Keep `"0 9 * * *"` in `vercel.json` (or remove the Vercel cron entry if unused), and
- Configure an external scheduler (such as GitHub Actions `schedule`, `cron-job.org`, Upstash QStash, or UptimeRobot) to call:

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" "https://your-domain.com/api/cron/tick"
```

Every call verifies `CRON_SECRET` with `crypto.timingSafeEqual` and advances due schedules atomically.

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

- [ ] `pnpm prisma migrate deploy --config prisma7.config.ts` ran against the Neon production DB (`workflow_checkpoint`, `workflow_checkpoint_write`, `rate_limit_bucket`, and `knowledge_chunk_embedding_hnsw_idx` exist).
- [ ] `BETTER_AUTH_SECRET`, `CREDENTIALS_KEY`, and `CRON_SECRET` are newly generated for production and never shared with dev.
- [ ] `BETTER_AUTH_URL` matches the live HTTPS custom domain with no trailing slash.
- [ ] Production GitHub OAuth app callback is `https://<domain>/api/auth/callback/github`.
- [ ] HTTPS custom domain resolves with valid TLS and security headers (`Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy`).
- [ ] Sign in with GitHub, verify Groq & NVIDIA NIM model dropdowns + Test model / Test tool calling, run a multi-agent workflow, upload a Knowledge document (once `EMBEDDINGS_MODEL` is set), and verify webhook + 429 rate-limit feedback.
