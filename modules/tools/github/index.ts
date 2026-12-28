import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import { trimToolOutput } from "@/modules/tools/lib/safe-fetch";
import type { GithubConfig } from "@/modules/workflows/lib/schema";
import { githubFetchJson, githubFetchText } from "./client";
import { getUserGithubToken } from "./token";

function resolveRepo(
  owner: string | undefined,
  repo: string | undefined,
  defaults?: GithubConfig
): { owner: string; repo: string } | { error: string } {
  const resolvedOwner = (owner ?? defaults?.owner ?? "").trim();
  const resolvedRepo = (repo ?? defaults?.repo ?? "").trim();

  if (!resolvedOwner || !resolvedRepo) {
    return {
      error:
        "GitHub owner and repo are required. Pass them in the tool input or set defaults in the agent's GitHub settings.",
    };
  }

  return { owner: resolvedOwner, repo: resolvedRepo };
}

type GithubContentResponse = {
  type?: string;
  content?: string;
  encoding?: string;
  size?: number;
  name?: string;
  path?: string;
  message?: string;
};

type GithubDirectoryEntry = {
  name: string;
  path: string;
  type: string;
};

type GithubSearchResponse = {
  total_count?: number;
  items?: Array<{
    name: string;
    path: string;
    html_url: string;
  }>;
};

type GithubPrResponse = {
  number: number;
  title: string;
  state: string;
  body: string | null;
  html_url: string;
  user?: { login?: string };
  base?: { ref?: string };
  head?: { ref?: string };
  changed_files?: number;
  additions?: number;
  deletions?: number;
};

const readFileSchema = z.object({
  owner: z.string().trim().optional(),
  repo: z.string().trim().optional(),
  path: z.string().trim().min(1, "File path is required"),
  ref: z.string().trim().optional(),
});

const searchCodeSchema = z.object({
  owner: z.string().trim().optional(),
  repo: z.string().trim().optional(),
  query: z.string().trim().min(1, "Search query is required").max(200),
});

const getPrSchema = z.object({
  owner: z.string().trim().optional(),
  repo: z.string().trim().optional(),
  prNumber: z.number().int().positive().optional(),
});

export function createGithubTools(
  toolIds: string[],
  context: { userId: string; githubConfig?: GithubConfig }
): StructuredToolInterface[] {
  const getToken = () => getUserGithubToken(context.userId);
  const tools: StructuredToolInterface[] = [];

  if (toolIds.includes("github_read_file")) {
    tools.push(
      tool(
        async ({ owner, repo, path, ref }) => {
          const resolved = resolveRepo(owner, repo, context.githubConfig);
          if ("error" in resolved) return resolved.error;

          const token = await getToken();
          const encodedPath = path
            .split("/")
            .map((part) => encodeURIComponent(part))
            .join("/");
          const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";

          const res = await githubFetchJson<
            GithubContentResponse | GithubDirectoryEntry[]
          >(
            `/repos/${encodeURIComponent(resolved.owner)}/${encodeURIComponent(
              resolved.repo
            )}/contents/${encodedPath}${query}`,
            { token }
          );

          if (!res.ok) return res.error;

          if (Array.isArray(res.data)) {
            const listing = res.data
              .slice(0, 50)
              .map((entry) => `- [${entry.type}] ${entry.path}`)
              .join("\n");
            return trimToolOutput(`Directory ${path}:\n${listing}`);
          }

          if (res.data.encoding === "base64" && res.data.content) {
            const decoded = Buffer.from(
              res.data.content.replace(/\n/g, ""),
              "base64"
            ).toString("utf-8");
            return trimToolOutput(
              `File: ${resolved.owner}/${resolved.repo}/${path}\n\n${decoded}`
            );
          }

          return `Unable to decode content for ${path}.`;
        },
        {
          name: "github_read_file",
          description:
            "Read a file or list a directory from a GitHub repository.",
          schema: readFileSchema,
        }
      )
    );
  }

  if (toolIds.includes("github_search_code")) {
    tools.push(
      tool(
        async ({ owner, repo, query }) => {
          const resolved = resolveRepo(owner, repo, context.githubConfig);
          if ("error" in resolved) return resolved.error;

          const token = await getToken();
          const q = `${query} repo:${resolved.owner}/${resolved.repo}`;
          const res = await githubFetchJson<GithubSearchResponse>(
            `/search/code?q=${encodeURIComponent(q)}&per_page=10`,
            { token }
          );

          if (!res.ok) return res.error;

          const items = res.data.items ?? [];
          if (items.length === 0) {
            return `No code matches found for "${query}" in ${resolved.owner}/${resolved.repo}.`;
          }

          const lines = items.map(
            (item, idx) => `${idx + 1}. ${item.path} (${item.html_url})`
          );
          return trimToolOutput(
            `Found ${res.data.total_count ?? items.length} results:\n${lines.join("\n")}`
          );
        },
        {
          name: "github_search_code",
          description: "Search for code in a GitHub repository.",
          schema: searchCodeSchema,
        }
      )
    );
  }

  if (toolIds.includes("github_get_pr")) {
    tools.push(
      tool(
        async ({ owner, repo, prNumber }) => {
          const resolved = resolveRepo(owner, repo, context.githubConfig);
          if ("error" in resolved) return resolved.error;

          const prNum =
            prNumber ?? Number(context.githubConfig?.defaultPrNumber || "");
          if (!Number.isInteger(prNum) || prNum <= 0) {
            return "A valid positive pull request number is required.";
          }

          const token = await getToken();
          const res = await githubFetchJson<GithubPrResponse>(
            `/repos/${encodeURIComponent(resolved.owner)}/${encodeURIComponent(
              resolved.repo
            )}/pulls/${prNum}`,
            { token }
          );

          if (!res.ok) return res.error;

          const pr = res.data;
          return trimToolOutput(
            [
              `PR #${pr.number}: ${pr.title}`,
              `State: ${pr.state} | Author: ${pr.user?.login ?? "unknown"}`,
              `Branch: ${pr.head?.ref ?? "?"} -> ${pr.base?.ref ?? "?"}`,
              `Changes: ${pr.changed_files ?? 0} files (+${pr.additions ?? 0} / -${pr.deletions ?? 0})`,
              `URL: ${pr.html_url}`,
              "",
              pr.body ? `Description:\n${pr.body}` : "No description.",
            ].join("\n")
          );
        },
        {
          name: "github_get_pr",
          description: "Fetch metadata and description for a GitHub pull request.",
          schema: getPrSchema,
        }
      )
    );
  }

  if (toolIds.includes("github_get_diff")) {
    tools.push(
      tool(
        async ({ owner, repo, prNumber }) => {
          const resolved = resolveRepo(owner, repo, context.githubConfig);
          if ("error" in resolved) return resolved.error;

          const prNum =
            prNumber ?? Number(context.githubConfig?.defaultPrNumber || "");
          if (!Number.isInteger(prNum) || prNum <= 0) {
            return "A valid positive pull request number is required.";
          }

          const token = await getToken();
          const res = await githubFetchText(
            `/repos/${encodeURIComponent(resolved.owner)}/${encodeURIComponent(
              resolved.repo
            )}/pulls/${prNum}`,
            {
              token,
              accept: "application/vnd.github.v3.diff",
            }
          );

          if (!res.ok) return res.error;
          return trimToolOutput(res.text);
        },
        {
          name: "github_get_diff",
          description: "Fetch the unified diff of a GitHub pull request.",
          schema: getPrSchema,
        }
      )
    );
  }

  return tools;
}
