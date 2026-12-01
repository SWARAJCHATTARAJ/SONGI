export type ToolCategory = "search" | "utility" | "github" | "custom";

export type ToolCatalogItem = {
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  requiresGithubConfig?: boolean;
  requiresEnvHint?: string;
};

export const TOOLS_CATALOG: ToolCatalogItem[] = [
  {
    id: "web_search",
    name: "Web Search",
    description: "Search the web via Tavily for up-to-date information.",
    category: "search",
  },
  {
    id: "read_webpage",
    name: "Read Webpage",
    description: "Fetch and extract readable text from a URL.",
    category: "search",
  },
  {
    id: "weather",
    name: "Weather Forecast",
    description: "Look up current conditions and multi-day forecasts via Open-Meteo.",
    category: "utility",
  },
  {
    id: "calculator",
    name: "Calculator",
    description: "Evaluate arithmetic expressions accurately.",
    category: "utility",
  },
  {
    id: "search_knowledge",
    name: "Search Knowledge",
    description: "Search your uploaded Knowledge Base documents (RAG).",
    category: "search",
  },
  {
    id: "aria_research",
    name: "ARIA Research",
    description: "Run structured research with cited sources via ARIA.",
    category: "search",
    requiresEnvHint: "Set ARIA_API_URL and ARIA_API_KEY in .env to enable.",
  },
  {
    id: "prosno_code_search",
    name: "Prosno Code Search",
    description: "Search and explain code across repositories via Prosno.",
    category: "search",
    requiresEnvHint: "Set PROSNO_API_URL and PROSNO_API_KEY in .env to enable.",
  },
  {
    id: "github_read_file",
    name: "GitHub: Read File",
    description: "Read a file from a GitHub repository.",
    category: "github",
    requiresGithubConfig: true,
  },
  {
    id: "github_search_code",
    name: "GitHub: Search Code",
    description: "Search code across a GitHub repository.",
    category: "github",
    requiresGithubConfig: true,
  },
  {
    id: "github_get_pr",
    name: "GitHub: Get Pull Request",
    description: "Fetch pull request metadata, status, and summary.",
    category: "github",
    requiresGithubConfig: true,
  },
  {
    id: "github_get_diff",
    name: "GitHub: Get PR Diff",
    description: "Fetch changed files and patches for a pull request.",
    category: "github",
    requiresGithubConfig: true,
  },
  {
    id: "custom_http",
    name: "Custom HTTP Tool",
    description: "Call a user-defined GET or POST JSON API endpoint.",
    category: "custom",
  },
];

export function getToolCatalogItem(toolId: string): ToolCatalogItem | undefined {
  return TOOLS_CATALOG.find((item) => item.id === toolId);
}
