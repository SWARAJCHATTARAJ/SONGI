import {
  BotIcon,
  CalculatorIcon,
  CloudIcon,
  CodeIcon,
  GitPullRequestIcon,
  GithubIcon,
  Globe02Icon,
  Link01Icon,
  Search01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

export const TOOL_ICON_MAP: Record<string, IconSvgElement> = {
  web_search: Search01Icon,
  read_webpage: Globe02Icon,
  weather: CloudIcon,
  calculator: CalculatorIcon,
  github_read_file: CodeIcon,
  github_search_code: GithubIcon,
  github_get_pr: GitPullRequestIcon,
  github_get_diff: CodeIcon,
  custom_http: Link01Icon,
};

export const AGENT_ICON_MAP: Record<string, IconSvgElement> = {
  bot: BotIcon,
  sparkles: SparklesIcon,
  search: Search01Icon,
  weather: CloudIcon,
  code: CodeIcon,
  github: GithubIcon,
};

export function getToolIcon(toolId: string): IconSvgElement {
  return TOOL_ICON_MAP[toolId] ?? SparklesIcon;
}
