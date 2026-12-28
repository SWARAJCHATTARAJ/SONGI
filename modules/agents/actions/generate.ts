"use server";

import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, type ActionResult } from "@/lib/action-result";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { toJsonValue } from "@/lib/json";
import { getSessionUserId } from "@/lib/session";
import {
  buildCanvasFromSpec,
  parseWorkflowSpec,
  WORKFLOW_SYSTEM_PROMPT,
  type WorkflowSpec,
} from "@/modules/builder/lib/generate-workflow";
import { canvasStateToDefinition } from "@/modules/builder/lib/serialize";
import { resolveRuntimeModel } from "@/modules/runtime/lib/list-models";
import { classifyLlmError } from "@/modules/runtime/lib/llm-errors";
import { createChatModel } from "@/modules/runtime/lib/llm-factory";
import { withProviderExecution } from "@/modules/runtime/lib/provider-limiter";
import { checkUserRunRateLimit } from "@/modules/runtime/lib/rate-limit";
import { extractTextContent } from "@/modules/runtime/lib/run-agent-node";

const promptSchema = z
  .string()
  .trim()
  .min(10, "Describe what you want in a sentence or two.")
  .max(1000);

export async function generateAgentAction(
  rawPrompt: string
): Promise<ActionResult<{ id: string }>> {
  const userId = await getSessionUserId();
  if (!userId) {
    return fail("UNAUTHORIZED", "Unauthorized");
  }

  const prompt = promptSchema.safeParse(rawPrompt);
  if (!prompt.success) {
    return fail("VALIDATION", prompt.error.issues[0]?.message ?? "Invalid description");
  }

  const rate = await checkUserRunRateLimit(userId);
  if (!rate.allowed) {
    return fail("RATE_LIMITED", "Run rate limit reached. Try again later.");
  }

  try {
    const provider = getEnv().LLM_PROVIDER;
    const { modelId } = await resolveRuntimeModel({ provider, modelId: "default" });
    const model = createChatModel({ provider, modelId, temperature: 0.3 });
    const signal = AbortSignal.timeout(45_000);

    let spec: WorkflowSpec | undefined;
    // Models occasionally return malformed JSON; one more try usually fixes it.
    for (let attempt = 0; attempt < 2 && !spec; attempt += 1) {
      const reply = await withProviderExecution(
        provider,
        () =>
          model.invoke(
            [
              new SystemMessage(WORKFLOW_SYSTEM_PROMPT),
              new HumanMessage(prompt.data),
            ],
            { signal }
          ),
        { signal }
      );
      try {
        spec = parseWorkflowSpec(extractTextContent(reply.content));
      } catch (error) {
        console.error("Unreadable workflow spec", error);
      }
    }

    if (!spec) {
      return fail("INTERNAL", "Could not design that workflow. Try describing it differently.");
    }

    const canvas = buildCanvasFromSpec(spec);
    const created = await prisma.agent.create({
      data: {
        userId,
        name: spec.name,
        description: spec.description,
        icon: "face",
        welcomeMessage: spec.welcomeMessage,
        starterPrompts: spec.starterPrompts,
        draftDefinition: toJsonValue(canvasStateToDefinition(canvas)),
        canvas: toJsonValue(canvas),
      },
      select: { id: true },
    });

    revalidatePath("/agents");
    return { ok: true, data: created };
  } catch (error) {
    console.error("Workflow generation failed", error);
    return fail("INTERNAL", classifyLlmError(error).userMessage);
  }
}
