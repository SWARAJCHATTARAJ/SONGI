import { fetchWithTimeout } from "@/modules/tools/lib/safe-fetch";

const GITHUB_API_BASE = "https://api.github.com";

export type GithubRequestOptions = {
  token?: string | null;
  accept?: string;
  timeoutMs?: number;
};

export async function githubFetchText(
  path: string,
  options: GithubRequestOptions = {}
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const url = `${GITHUB_API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    Accept: options.accept ?? "application/vnd.github+json",
    "User-Agent": "SongiAgentBuilder/1.0",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  try {
    const res = await fetchWithTimeout(
      url,
      { headers },
      options.timeoutMs ?? 10000
    );

    const text = await res.text();

    if (!res.ok) {
      if (res.status === 401) {
        return {
          ok: false,
          error: "GitHub authentication failed (401). Please sign in again with GitHub.",
        };
      }
      if (res.status === 403) {
        return {
          ok: false,
          error:
            "GitHub API access forbidden or rate-limited (403). Sign in with GitHub or check repository permissions.",
        };
      }
      if (res.status === 404) {
        return {
          ok: false,
          error: `GitHub resource not found (404): ${path}`,
        };
      }
      return {
        ok: false,
        error: `GitHub API error (${res.status}): ${text.slice(0, 250)}`,
      };
    }

    return { ok: true, text };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "GitHub request failed";
    return { ok: false, error: `GitHub error: ${message}` };
  }
}

export async function githubFetchJson<T>(
  path: string,
  options: GithubRequestOptions = {}
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const result = await githubFetchText(path, options);
  if (!result.ok) {
    return result;
  }
  try {
    return { ok: true, data: JSON.parse(result.text) as T };
  } catch {
    return { ok: false, error: "Invalid JSON response from GitHub API." };
  }
}
