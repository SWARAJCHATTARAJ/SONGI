import type { StructuredToolInterface } from "@langchain/core/tools";
import { parseCustomToolConfig } from "@/modules/builder/lib/custom-tool";
import type { AgentToolRef, GithubConfig } from "@/modules/workflows/lib/schema";
import { createGithubTools } from "@/modules/tools/github";
import { createAriaResearchTool } from "./aria-research";
import { createCalculatorTool } from "./calculator";
import { createCustomHttpTool } from "./custom-http";
import { createProsnoCodeSearchTool } from "./prosno-code-search";
import { createReadWebpageTool } from "./read-webpage";
import { createSearchKnowledgeTool } from "./search-knowledge";
import { createWeatherTool } from "./weather";
import { createWebSearchTool } from "./web-search";

export function buildToolsForAgent(
  toolRefs: AgentToolRef[],
  context: {
    userId: string;
    githubConfig?: GithubConfig;
  }
): StructuredToolInterface[] {
  const tools: StructuredToolInterface[] = [];
  const seenIds = new Set<string>();
  const githubIds: string[] = [];

  for (const ref of toolRefs) {
    if (ref.toolId === "custom_http") {
      const parsed = parseCustomToolConfig(ref.config);
      tools.push(createCustomHttpTool(parsed));
      continue;
    }

    if (seenIds.has(ref.toolId)) continue;
    seenIds.add(ref.toolId);

    switch (ref.toolId) {
      case "web_search":
        tools.push(createWebSearchTool());
        break;
      case "read_webpage":
        tools.push(createReadWebpageTool());
        break;
      case "weather":
        tools.push(createWeatherTool());
        break;
      case "calculator":
        tools.push(createCalculatorTool());
        break;
      case "aria_research":
        tools.push(createAriaResearchTool());
        break;
      case "prosno_code_search":
        tools.push(createProsnoCodeSearchTool());
        break;
      case "search_knowledge": {
        const kbId =
          typeof ref.config?.kbId === "string" ? ref.config.kbId : undefined;
        tools.push(
          createSearchKnowledgeTool({
            userId: context.userId,
            defaultKbId: kbId,
          })
        );
        break;
      }
      case "github_read_file":
      case "github_search_code":
      case "github_get_pr":
      case "github_get_diff":
        githubIds.push(ref.toolId);
        break;
    }
  }

  if (githubIds.length > 0) {
    tools.push(...createGithubTools(githubIds, context));
  }

  return tools;
}
