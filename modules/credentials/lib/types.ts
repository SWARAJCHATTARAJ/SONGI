import { z } from "zod";

export const credentialTypeSchema = z.enum([
  "api_key",
  "bearer",
  "basic",
  "slack",
  "smtp",
  "google_sheets",
]);
export type CredentialType = z.infer<typeof credentialTypeSchema>;

export const credentialPayloadSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("api_key"),
    apiKey: z.string().trim().min(1, "API key is required").max(2000),
  }),
  z.object({
    type: z.literal("bearer"),
    token: z.string().trim().min(1, "Token is required").max(2000),
  }),
  z.object({
    type: z.literal("basic"),
    username: z.string().trim().min(1, "Username is required").max(300),
    password: z.string().min(1, "Password is required").max(2000),
  }),
  z.object({
    type: z.literal("slack"),
    mode: z.enum(["bot_token", "webhook"]).default("bot_token"),
    secret: z.string().trim().min(1, "Slack token or webhook URL is required").max(2000),
  }),
  z.object({
    type: z.literal("smtp"),
    host: z.string().trim().min(1, "SMTP host is required").max(255),
    port: z.coerce.number().int().min(1).max(65535).default(587),
    user: z.string().trim().min(1, "SMTP user is required").max(300),
    pass: z.string().min(1, "SMTP password is required").max(2000),
    from: z.string().trim().email("Valid From email is required"),
  }),
  z.object({
    type: z.literal("google_sheets"),
    accessToken: z
      .string()
      .trim()
      .min(1, "Google OAuth access token is required")
      .max(4000),
  }),
]);

export type CredentialPayload = z.infer<typeof credentialPayloadSchema>;

export type MaskedCredentialDto = {
  id: string;
  name: string;
  type: CredentialType;
  maskedHint: string;
  createdAt: string;
  updatedAt: string;
};
