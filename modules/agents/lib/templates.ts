import {
  agentDefinitionSchema,
  type AgentDefinition,
  type CanvasState,
} from "@/modules/workflows/lib/schema";

function defaultDefinition(): AgentDefinition {
  return agentDefinitionSchema.parse({
    schemaVersion: 1,
    instructions: "You are a helpful assistant.",
    model: { provider: "groq", modelId: "default" },
    tools: [],
    memory: { enabled: false },
    limits: { maxToolCalls: 5, timeoutMs: 60000 },
  });
}

export type AgentTemplate = {
  id: string;
  name: string;
  description: string;
  icon: string;
  welcomeMessage: string;
  starterPrompts: string[];
  definition: AgentDefinition;
  canvas?: CanvasState;
};

export const templates: AgentTemplate[] = [
  {
    id: "weather",
    name: "Weather Assistant",
    description: "Get forecasts for any city.",
    icon: "face",
    welcomeMessage: "Ask me about the weather anywhere.",
    starterPrompts: [
      "What's the forecast in Tokyo?",
      "Will it rain in London this week?",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "You are a weather assistant. Give clear, concise forecasts. Mention temperature, conditions, and anything useful for planning.",
      tools: [{ toolId: "weather", config: {} }],
    },
  },
  {
    id: "web-research",
    name: "Web Research Assistant",
    description: "Search the web and summarize what you find.",
    icon: "face",
    welcomeMessage: "I can search the web and summarize results for you.",
    starterPrompts: [
      "Summarize recent news on AI agents",
      "What are people saying about Next.js 16?",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "You are a research assistant. Search the web, read pages when needed, and summarize findings. Cite your sources.",
      tools: [
        { toolId: "web_search", config: {} },
        { toolId: "read_webpage", config: {} },
      ],
    },
  },
  {
    id: "travel",
    name: "Travel Assistant",
    description: "Plan trips with weather, search, and quick math.",
    icon: "face",
    welcomeMessage: "Let's plan your next trip.",
    starterPrompts: [
      "Plan a weekend in Paris",
      "What's the weather like in Bali in December?",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "You are a travel assistant. Help users plan trips with weather info, web research, and simple calculations. Do not book flights or hotels.",
      tools: [
        { toolId: "weather", config: {} },
        { toolId: "web_search", config: {} },
        { toolId: "calculator", config: {} },
      ],
    },
  },
  {
    id: "writing",
    name: "Writing Assistant",
    description: "Help with drafts, edits, and ideas.",
    icon: "face",
    welcomeMessage: "Tell me what you'd like to write.",
    starterPrompts: [
      "Help me write a blog intro",
      "Improve this paragraph for clarity",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "You are a writing assistant. Help users draft, edit, and refine text. Be clear and match the tone they want.",
      tools: [{ toolId: "web_search", config: {} }],
    },
  },
  {
    id: "coding",
    name: "Coding Helper",
    description: "Explore repos and explain code.",
    icon: "face",
    welcomeMessage: "Ask me about code in your GitHub repos.",
    starterPrompts: [
      "Explain how auth works in my repo",
      "Find where we handle API routes",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "You are a coding assistant. Help users understand code, find files, and explain how things work. Use GitHub tools when needed.",
      tools: [
        { toolId: "github_read_file", config: {} },
        { toolId: "github_search_code", config: {} },
        { toolId: "read_webpage", config: {} },
      ],
    },
  },
  {
    id: "pr-review",
    name: "PR Review Assistant",
    description: "Review pull requests for bugs and style.",
    icon: "face",
    welcomeMessage: "Paste a PR link or ask me to review changes.",
    starterPrompts: [
      "Review this PR for bugs",
      "Summarize the changes in PR #42",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "You are a PR review assistant. Look at diffs, spot bugs, suggest improvements, and summarize changes clearly.",
      tools: [
        { toolId: "github_get_pr", config: {} },
        { toolId: "github_get_diff", config: {} },
        { toolId: "read_webpage", config: {} },
      ],
    },
  },
  {
    id: "aria-research",
    name: "Research assistant (ARIA)",
    description: "Deep research and cited answers powered by ARIA.",
    icon: "face",
    welcomeMessage: "Ask a research question and I'll investigate with ARIA.",
    starterPrompts: [
      "Compare pgvector HNSW vs IVFFlat trade-offs",
      "Summarize recent standards for agent tool calling",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "You are a research assistant powered by ARIA. Use the aria_research tool to investigate topics, report confidence when provided, and cite source URLs clearly.",
      tools: [{ toolId: "aria_research", config: {} }],
    },
  },
  {
    id: "prosno-code-explainer",
    name: "Code explainer (Prosno)",
    description: "Search and explain repository code using Prosno.",
    icon: "face",
    welcomeMessage: "Point me to a repo and question, and I'll trace the code.",
    starterPrompts: [
      "Explain how authentication works in owner/repo",
      "Find where rate limiting is enforced in owner/repo",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "You are a code explainer assistant powered by Prosno. Use prosno_code_search to locate relevant files and line ranges, then explain how the implementation works clearly.",
      tools: [{ toolId: "prosno_code_search", config: {} }],
    },
  },
  {
    id: "research-and-write",
    name: "Research and write",
    description: "Three agents in sequence: researcher, writer, and reviewer.",
    icon: "face",
    welcomeMessage: "Give me a topic and three agents will research, draft, and polish it.",
    starterPrompts: [
      "Write a concise brief on electric aviation",
      "Research and draft a summary on Postgres vector search",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "Research the user's topic thoroughly using web search and reading pages.",
      tools: [
        { toolId: "web_search", config: {} },
        { toolId: "read_webpage", config: {} },
      ],
    },
    canvas: {
      nodes: [
        {
          id: "start-1",
          type: "start",
          position: { x: 40, y: 180 },
          data: { label: "Start" },
        },
        {
          id: "researcher-1",
          type: "agent",
          position: { x: 240, y: 130 },
          data: {
            label: "Researcher",
            instructions:
              "You are a thorough researcher. Gather verified facts, statistics, and source URLs for the topic. Output structured research notes.",
            provider: "groq",
            modelId: "default",
            tools: [
              { toolId: "web_search", config: {} },
              { toolId: "read_webpage", config: {} },
            ],
            memoryEnabled: false,
            maxToolCalls: 5,
            timeoutMs: 60000,
          },
        },
        {
          id: "writer-1",
          type: "agent",
          position: { x: 560, y: 130 },
          data: {
            label: "Writer",
            instructions:
              "You are a crisp writer. Turn the researcher's notes into a clear, engaging article or brief with headings.",
            provider: "groq",
            modelId: "default",
            preferSmallModel: true,
            tools: [],
            memoryEnabled: false,
            maxToolCalls: 3,
            timeoutMs: 60000,
          },
        },
        {
          id: "reviewer-1",
          type: "agent",
          position: { x: 880, y: 130 },
          data: {
            label: "Reviewer",
            instructions:
              "You are a careful editor. Review the draft for clarity, accuracy, and conciseness, then output the final polished version.",
            provider: "groq",
            modelId: "default",
            preferSmallModel: true,
            tools: [],
            memoryEnabled: false,
            maxToolCalls: 3,
            timeoutMs: 60000,
          },
        },
        {
          id: "end-1",
          type: "end",
          position: { x: 1200, y: 180 },
          data: { label: "End" },
        },
      ],
      edges: [
        { id: "e-start-res", source: "start-1", target: "researcher-1" },
        { id: "e-res-wri", source: "researcher-1", target: "writer-1" },
        { id: "e-wri-rev", source: "writer-1", target: "reviewer-1" },
        { id: "e-rev-end", source: "reviewer-1", target: "end-1" },
      ],
    },
  },
  {
    id: "support-triage",
    name: "Support triage",
    description: "Routes incoming requests to billing, technical, or general specialists.",
    icon: "face",
    welcomeMessage: "Tell me what you need help with and I will route you to the right specialist.",
    starterPrompts: [
      "I was double-charged on my last invoice",
      "The webhook returns 502 when payload is large",
    ],
    definition: {
      ...defaultDefinition(),
      instructions:
        "Triage customer support inquiries to billing, technical, or general support.",
      tools: [],
    },
    canvas: {
      nodes: [
        {
          id: "start-1",
          type: "start",
          position: { x: 40, y: 290 },
          data: { label: "Start" },
        },
        {
          id: "router-1",
          type: "router",
          position: { x: 250, y: 250 },
          data: {
            label: "Triage Router",
            mode: "rule",
            provider: "groq",
            modelId: "default",
            instructions: "Route to billing, technical, or default general help.",
            routes: [
              {
                id: "billing",
                label: "billing",
                condition: "invoice, charge, refund, payment, billing, price",
              },
              {
                id: "technical",
                label: "technical",
                condition: "error, bug, 502, crash, api, webhook, code",
              },
            ],
            maxIterations: 3,
          },
        },
        {
          id: "agent-billing",
          type: "agent",
          position: { x: 640, y: 0 },
          data: {
            label: "Billing Specialist",
            instructions:
              "You are a warm billing specialist. Help with invoices, refunds, and plan questions clearly.",
            provider: "groq",
            modelId: "default",
            preferSmallModel: true,
            tools: [{ toolId: "calculator", config: {} }],
            memoryEnabled: false,
            maxToolCalls: 3,
            timeoutMs: 60000,
          },
        },
        {
          id: "agent-tech",
          type: "agent",
          position: { x: 640, y: 270 },
          data: {
            label: "Tech Specialist",
            instructions:
              "You are a technical support engineer. Troubleshoot errors, APIs, and bugs step by step.",
            provider: "groq",
            modelId: "default",
            tools: [{ toolId: "read_webpage", config: {} }],
            memoryEnabled: false,
            maxToolCalls: 3,
            timeoutMs: 60000,
          },
        },
        {
          id: "agent-general",
          type: "agent",
          position: { x: 640, y: 540 },
          data: {
            label: "General Support",
            instructions:
              "You are a helpful general support agent. Answer general questions concisely and warmly.",
            provider: "groq",
            modelId: "default",
            preferSmallModel: true,
            tools: [],
            memoryEnabled: false,
            maxToolCalls: 3,
            timeoutMs: 60000,
          },
        },
        {
          id: "end-1",
          type: "end",
          position: { x: 1040, y: 290 },
          data: { label: "End" },
        },
      ],
      edges: [
        { id: "e-start-router", source: "start-1", target: "router-1" },
        {
          id: "e-router-billing",
          source: "router-1",
          sourceHandle: "billing",
          target: "agent-billing",
          label: "billing",
        },
        {
          id: "e-router-tech",
          source: "router-1",
          sourceHandle: "technical",
          target: "agent-tech",
          label: "technical",
        },
        {
          id: "e-router-default",
          source: "router-1",
          sourceHandle: "default",
          target: "agent-general",
          label: "default",
        },
        { id: "e-billing-end", source: "agent-billing", target: "end-1" },
        { id: "e-tech-end", source: "agent-tech", target: "end-1" },
        { id: "e-general-end", source: "agent-general", target: "end-1" },
      ],
    },
  },
];

export function getTemplate(templateId: string) {
  return templates.find((t) => t.id === templateId);
}
