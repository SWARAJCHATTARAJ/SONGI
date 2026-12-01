import { z } from "zod";

const emptyToUndefined = (value: unknown): unknown => {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
};

const optionalNonEmpty = () =>
  z.preprocess(emptyToUndefined, z.string().trim().min(1).optional());

const defaultNonEmpty = (fallback: string) =>
  z.preprocess(emptyToUndefined, z.string().trim().min(1).default(fallback));

const defaultUrl = (fallback: string) =>
  z.preprocess(emptyToUndefined, z.string().trim().url().default(fallback));

const defaultInt = (fallback: number, min: number, max: number) =>
  z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(min).max(max).default(fallback)
  );

const base64Key32 = () =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .refine(
        (val) => {
          try {
            return Buffer.from(val, "base64").length === 32;
          } catch {
            return false;
          }
        },
        { message: "CREDENTIALS_KEY must be base64 encoding of 32 bytes" }
      )
      .optional()
  );

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().trim().min(1, "DATABASE_URL is required"),
  BETTER_AUTH_SECRET: z
    .string()
    .trim()
    .min(1, "BETTER_AUTH_SECRET is required"),
  BETTER_AUTH_URL: defaultUrl("http://localhost:3000"),
  GITHUB_CLIENT_ID: z.string().trim().min(1, "GITHUB_CLIENT_ID is required"),
  GITHUB_CLIENT_SECRET: z
    .string()
    .trim()
    .min(1, "GITHUB_CLIENT_SECRET is required"),
  TAVILY_API_KEY: optionalNonEmpty(),
  LLM_PROVIDER: z.preprocess(
    emptyToUndefined,
    z.enum(["groq", "openai", "nvidia"]).default("groq")
  ),
  GROQ_API_KEY: optionalNonEmpty(),
  GROQ_MODEL: defaultNonEmpty("llama-3.3-70b-versatile"),
  OPENAI_API_KEY: optionalNonEmpty(),
  OPENAI_MODEL: defaultNonEmpty("gpt-4o-mini"),
  NVIDIA_API_KEY: optionalNonEmpty(),
  NVIDIA_BASE_URL: defaultUrl("https://integrate.api.nvidia.com/v1"),
  NVIDIA_MODEL: defaultNonEmpty("meta/llama-3.3-70b-instruct"),
  EMBEDDING_PROVIDER: z.preprocess(
    emptyToUndefined,
    z.enum(["nvidia", "openai"]).optional()
  ),
  EMBEDDING_MODEL: optionalNonEmpty(),
  EMBEDDING_DIMENSIONS: defaultInt(1024, 128, 3072),
  UPLOAD_MAX_BYTES: defaultInt(5 * 1024 * 1024, 1024, 25 * 1024 * 1024),
  CREDENTIALS_KEY: base64Key32(),
  CRON_SECRET: optionalNonEmpty(),
  RUN_RATE_LIMIT_MAX: defaultInt(20, 1, 1000),
  RUN_RATE_LIMIT_WINDOW_MS: defaultInt(3_600_000, 10_000, 86_400_000),
  HOOK_RATE_LIMIT_MAX: defaultInt(60, 1, 5000),
  HOOK_RATE_LIMIT_WINDOW_MS: defaultInt(3_600_000, 10_000, 86_400_000),
  RUN_MAX_NODE_EXECUTIONS: defaultInt(25, 1, 250),
  RUN_MAX_TOKENS: defaultInt(16_000, 500, 200_000),
  RUN_MAX_WALL_TIME_MS: defaultInt(55_000, 5_000, 300_000),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (typeof window !== "undefined") {
    throw new Error("getEnv() must only be called on the server");
  }
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment variables: ${details}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
