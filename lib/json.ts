import type { Prisma } from "@/lib/generated/prisma/client";

/** Strips undefined and class instances so Prisma accepts the value as JSON. */
export function toJsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
