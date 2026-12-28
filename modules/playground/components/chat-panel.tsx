"use client";

import { useEffect, useRef, useState } from "react";
import {
  Add01Icon,
  AlertCircleIcon,
  ArrowRight01Icon,
  CheckmarkBadge01Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  RefreshIcon,
  SentIcon,
} from "@hugeicons/core-free-icons";
import { AgentFace, getAgentTone } from "@/components/agent-face";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageGroup,
} from "@/components/ui/message";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  useAgentConversations,
  useClearConversationMemory,
  useCreateConversation,
  useDeleteConversation,
} from "@/modules/agents/hooks/use-agents";
import { agentQueryKeys } from "@/modules/agents/lib/query-keys";
import type { AgentDto, MessageDto } from "@/modules/agents/lib/serializers";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { CopyButton } from "@/modules/playground/components/copy-button";
import { Markdown } from "@/modules/playground/components/markdown";
import {
  RunHttpError,
  streamAgentRun,
} from "@/modules/playground/lib/stream-client";
import type {
  MessageNodeSegment,
  ToolEvent,
} from "@/modules/workflows/lib/schema";
import { useQueryClient } from "@tanstack/react-query";

type PendingApprovalState = {
  conversationId: string;
  threadId: string;
  nodeId: string;
  label: string;
  prompt: string;
};

function ToolEventsTrace({ events }: { events: ToolEvent[] }) {
  if (events.length === 0) return null;

  return (
    <div className="mb-1 flex flex-col gap-2">
      {events.map((ev) => (
        <Collapsible
          key={ev.id}
          className="rounded-control border-2 border-dashed border-mint bg-card px-3 py-2"
        >
          <CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
            <div className="flex min-w-0 items-center gap-2">
              <AppIcon
                icon={ArrowRight01Icon}
                className="size-3.5 shrink-0 text-mint transition-transform group-aria-expanded:rotate-90"
              />
              {ev.status === "running" ? (
                <Spinner className="size-3.5 text-lemon" />
              ) : ev.status === "error" ? (
                <AppIcon
                  icon={AlertCircleIcon}
                  className="size-3.5 text-destructive"
                />
              ) : (
                <AppIcon
                  icon={CheckmarkCircle02Icon}
                  className="size-3.5 text-mint"
                />
              )}
              <span className="truncate font-mono text-xs font-medium text-foreground">
                {ev.toolName}
              </span>
              {ev.nodeName && (
                <Badge variant="outline" className="h-4 px-1.5 text-[9px]">
                  {ev.nodeName}
                </Badge>
              )}
              {ev.durationMs !== undefined && (
                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                  {ev.durationMs}ms
                </span>
              )}
            </div>

            <Badge
              variant={
                ev.status === "error"
                  ? "destructive"
                  : ev.status === "running"
                    ? "lemon"
                    : "mint"
              }
              className="h-5 px-2 text-[10px]"
            >
              {ev.status === "error"
                ? "Failed"
                : ev.status === "running"
                  ? "Running"
                  : "Done"}
            </Badge>
          </CollapsibleTrigger>

          <CollapsibleContent className="pt-2">
            <div className="flex flex-col gap-1.5 border-t-2 border-dashed border-mint/40 pt-2 text-xs">
              {ev.input !== undefined && (
                <div>
                  <span className="font-mono text-[11px] font-bold text-foreground">
                    input:{" "}
                  </span>
                  <code className="break-all font-mono text-[11px] text-muted-foreground">
                    {JSON.stringify(ev.input)}
                  </code>
                </div>
              )}
              {ev.output && (
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-control border-2 border-outline bg-background p-2 font-mono text-[11px] text-foreground">
                  {ev.output}
                </pre>
              )}
              {ev.error && (
                <p className="font-mono text-[11px] text-destructive">
                  {ev.error}
                </p>
              )}
            </div>
          </CollapsibleContent>
        </Collapsible>
      ))}
    </div>
  );
}

function NodeSegmentsList({
  segments,
  fallbackContent,
}: {
  segments?: MessageNodeSegment[];
  fallbackContent: string;
}) {
  if (segments && segments.length > 0) {
    return (
      <div className="flex flex-col gap-2.5">
        {segments.map((seg, idx) => (
          <div key={`${seg.nodeId}-${idx}`} className="flex flex-col gap-1">
            <Badge
              variant="tangerine"
              className="self-start text-[10px]"
            >
              {seg.nodeName}
            </Badge>
            <Bubble variant="cream" align="start">
              <BubbleContent>
                <Markdown>{seg.content}</Markdown>
              </BubbleContent>
            </Bubble>
          </div>
        ))}
      </div>
    );
  }

  return (
    <Bubble variant="cream" align="start">
      <BubbleContent>
        <Markdown>{fallbackContent}</Markdown>
      </BubbleContent>
    </Bubble>
  );
}

export function ChatPanel({
  agent,
  hasUnsavedChanges,
}: {
  agent: AgentDto;
  hasUnsavedChanges: boolean;
}) {
  const queryClient = useQueryClient();
  const setRunVisualState = useCanvasStore((s) => s.setRunVisualState);
  const runFaceState = useCanvasStore((s) => s.runFaceState);
  const faceResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: conversations = [], isLoading } = useAgentConversations(
    agent.id
  );
  const createConversation = useCreateConversation(agent.id);
  const deleteConversation = useDeleteConversation(agent.id);
  const clearMemory = useClearConversationMemory(agent.id);

  const [selectedConversationId, setSelectedConversationId] = useState<
    string | undefined
  >(undefined);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [pendingUserMessage, setPendingUserMessage] = useState<string | null>(
    null
  );
  const [streamingSegments, setStreamingSegments] = useState<
    MessageNodeSegment[]
  >([]);
  const [streamingTools, setStreamingTools] = useState<ToolEvent[]>([]);
  const [activeNodeLabel, setActiveNodeLabel] = useState<string | null>(null);
  const [pendingApproval, setPendingApproval] =
    useState<PendingApprovalState | null>(null);
  const [rateLimitNotice, setRateLimitNotice] = useState<string | null>(null);
  const [chatErrorNotice, setChatErrorNotice] = useState<{
    message: string;
    retryable: boolean;
    retryOpts?: {
      message?: string;
      conversationId?: string;
      resume?: { threadId: string; approved: boolean };
    };
  } | null>(null);

  useEffect(() => {
    return () => {
      if (faceResetTimerRef.current) {
        clearTimeout(faceResetTimerRef.current);
      }
    };
  }, []);

  const activeConversation =
    conversations.find((c) => c.id === selectedConversationId) ??
    conversations[0];
  const messages: MessageDto[] = activeConversation?.messages ?? [];

  // Derive persisted pending approval if the latest assistant message requested one and wasn't followed by a user decision yet
  const lastMsg = messages.at(-1);
  const persistedApproval: PendingApprovalState | null =
    !pendingApproval &&
    !isStreaming &&
    lastMsg?.role === "assistant" &&
    lastMsg.metadata?.pendingApproval &&
    !lastMsg.metadata.pendingApproval.resolved &&
    activeConversation
      ? {
          conversationId: activeConversation.id,
          threadId: lastMsg.metadata.pendingApproval.threadId,
          nodeId: lastMsg.metadata.pendingApproval.nodeId,
          label: lastMsg.metadata.pendingApproval.label,
          prompt: lastMsg.metadata.pendingApproval.prompt,
        }
      : null;

  const displayedApproval = pendingApproval ?? persistedApproval;

  function appendTokenSegment(nodeId: string, nodeName: string, delta: string) {
    setStreamingSegments((prev) => {
      const last = prev.at(-1);
      if (last && last.nodeId === nodeId) {
        return [
          ...prev.slice(0, -1),
          { ...last, content: last.content + delta },
        ];
      }
      return [...prev, { nodeId, nodeName, content: delta }];
    });
  }

  const abortRef = useRef<AbortController | null>(null);

  async function executeStream(opts: {
    message?: string;
    conversationId?: string;
    resume?: { threadId: string; approved: boolean };
  }) {
    if (faceResetTimerRef.current) {
      clearTimeout(faceResetTimerRef.current);
    }

    setIsStreaming(true);
    setPendingUserMessage(
      opts.resume
        ? opts.resume.approved
          ? "Approved"
          : "Rejected"
        : (opts.message ?? null)
    );
    setStreamingSegments([]);
    setStreamingTools([]);
    setActiveNodeLabel(null);
    setPendingApproval(null);
    setRateLimitNotice(null);
    setChatErrorNotice(null);
    setRunVisualState({
      isRunActive: true,
      activeNodeId: null,
      runFaceState: "thinking",
    });

    let sawError = false;
    let sawInterrupt = false;
    const abortController = new AbortController();
    abortRef.current = abortController;

    try {
      await streamAgentRun({
        agentId: agent.id,
        message: opts.message,
        conversationId: opts.conversationId,
        resume: opts.resume,
        signal: abortController.signal,
        onEvent: (event) => {
          if (event.type === "meta") {
            setSelectedConversationId(event.conversationId);
          } else if (event.type === "node_start") {
            setActiveNodeLabel(event.label);
            setRunVisualState({ activeNodeId: event.nodeId });
          } else if (event.type === "token") {
            appendTokenSegment(event.nodeId, event.nodeName, event.delta);
          } else if (event.type === "tool_start") {
            setStreamingTools((prev) => [...prev, event.event]);
          } else if (event.type === "tool_end") {
            setStreamingTools((prev) =>
              prev.map((item) =>
                item.id === event.event.id ? event.event : item
              )
            );
          } else if (event.type === "interrupt") {
            sawInterrupt = true;
            setPendingApproval({
              conversationId: event.conversationId,
              threadId: event.threadId,
              nodeId: event.nodeId,
              label: event.label,
              prompt: event.prompt,
            });
          } else if (event.type === "error") {
            sawError = true;
            setChatErrorNotice({
              message: event.error,
              retryable: Boolean(event.retryable),
              retryOpts: opts,
            });
            toast.add({
              title: "Run failed",
              description: event.error,
              type: "error",
            });
          } else if (event.type === "done") {
            setSelectedConversationId(event.conversationId);
          }
        },
      });
    } catch (error) {
      if (abortController.signal.aborted) return;
      sawError = true;
      if (error instanceof RunHttpError && error.status === 429) {
        setRateLimitNotice(error.message);
        toast.add({
          title: "Slow down a moment",
          description: error.message,
          type: "warning",
        });
      } else {
        const msg =
          error instanceof Error
            ? error.message
            : "Could not stream response.";
        const retryable =
          error instanceof RunHttpError
            ? error.status >= 500 || error.status === 429
            : true;
        setChatErrorNotice({ message: msg, retryable, retryOpts: opts });
        toast.add({
          title: "Chat error",
          description: msg,
          type: "error",
        });
      }
    } finally {
      setIsStreaming(false);
      setPendingUserMessage(null);
      setStreamingSegments([]);
      setStreamingTools([]);
      setActiveNodeLabel(null);
      setRunVisualState({
        isRunActive: false,
        activeNodeId: null,
        runFaceState: sawError ? "error" : sawInterrupt ? "idle" : "done",
      });
      if (!sawInterrupt) {
        faceResetTimerRef.current = setTimeout(
          () => {
            setRunVisualState({ runFaceState: "idle" });
          },
          sawError ? 2500 : 1000
        );
      }
      await queryClient.invalidateQueries({
        queryKey: agentQueryKeys.conversations(agent.id),
      });
    }
  }

  async function handleSend(text?: string) {
    const prompt = (text ?? input).trim();
    if (!prompt || isStreaming) return;

    if (hasUnsavedChanges) {
      toast.add({
        title: "Unsaved workflow edits",
        description: "Save first so the chat uses your latest changes.",
        type: "warning",
      });
    }

    setInput("");
    await executeStream({
      message: prompt,
      conversationId: activeConversation?.id,
    });
  }

  async function handleApprovalDecision(approved: boolean) {
    if (!displayedApproval || isStreaming) return;
    await executeStream({
      conversationId: displayedApproval.conversationId,
      resume: {
        threadId: displayedApproval.threadId,
        approved,
      },
    });
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center justify-between gap-2 border-b-[3px] border-outline bg-panel px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Select
            value={activeConversation?.id ?? ""}
            onValueChange={(val) => {
              if (val) setSelectedConversationId(val);
            }}
          >
            <SelectTrigger size="sm" className="w-full max-w-56 text-xs">
              <SelectValue placeholder="New conversation">
                {activeConversation
                  ? activeConversation.title || "New conversation"
                  : "New conversation"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {conversations.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.title || "Conversation"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={isStreaming || createConversation.isPending}
            onClick={async () => {
              const created = await createConversation.mutateAsync();
              setSelectedConversationId(created.id);
            }}
            aria-label="New conversation"
          >
            <AppIcon icon={Add01Icon} className="size-4" />
          </Button>
          {activeConversation && (
            <>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={isStreaming || clearMemory.isPending}
                onClick={async () => {
                  await clearMemory.mutateAsync(activeConversation.id);
                  toast.add({
                    title: "Memory cleared",
                    description: "Conversation messages and checkpoints wiped.",
                    type: "success",
                  });
                }}
                title="Clear conversation memory"
              >
                <AppIcon icon={RefreshIcon} className="size-3.5" />
                Clear memory
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={isStreaming || deleteConversation.isPending}
                onClick={async () => {
                  await deleteConversation.mutateAsync(activeConversation.id);
                  setSelectedConversationId(undefined);
                }}
                aria-label="Delete conversation"
              >
                <AppIcon icon={Delete02Icon} className="size-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Spinner />
          </div>
        ) : messages.length === 0 && !pendingUserMessage ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <AgentFace
              tone={getAgentTone(agent.id)}
              state={runFaceState}
              size={64}
            />
            <div className="max-w-xs space-y-1">
              <p className="font-heading text-base font-extrabold tracking-tight">
                {agent.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {agent.welcomeMessage || "Send a message to test this agent."}
              </p>
            </div>
            {agent.starterPrompts.length > 0 && (
              <div className="flex max-w-sm flex-wrap justify-center gap-2">
                {agent.starterPrompts.map((prompt) => (
                  <Button
                    key={prompt}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto whitespace-normal py-1.5 text-left text-xs"
                    onClick={() => void handleSend(prompt)}
                  >
                    {prompt}
                  </Button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <MessageGroup className="gap-4">
            {messages.map((msg) => (
              <Message
                key={msg.id}
                align={msg.role === "user" ? "end" : "start"}
              >
                {msg.role === "assistant" && (
                  <MessageAvatar className="border-2 border-outline bg-tangerine p-0.5">
                    <AgentFace tone="tangerine" size={28} />
                  </MessageAvatar>
                )}
                <MessageContent>
                  {msg.role === "assistant" && (
                    <ToolEventsTrace events={msg.toolEvents} />
                  )}
                  {msg.role === "user" ? (
                    <Bubble variant="default" align="end">
                      <BubbleContent className="whitespace-pre-wrap">
                        {msg.content}
                      </BubbleContent>
                    </Bubble>
                  ) : (
                    <>
                      <NodeSegmentsList
                        segments={msg.metadata?.nodeSegments}
                        fallbackContent={msg.content}
                      />
                      <CopyButton text={msg.content} />
                    </>
                  )}
                </MessageContent>
              </Message>
            ))}

            {pendingUserMessage && (
              <Message align="end">
                <MessageContent>
                  <Bubble variant="default" align="end">
                    <BubbleContent className="whitespace-pre-wrap">
                      {pendingUserMessage}
                    </BubbleContent>
                  </Bubble>
                </MessageContent>
              </Message>
            )}

            {isStreaming && (
              <Message align="start">
                <MessageAvatar className="border-2 border-outline bg-tangerine p-0.5">
                  <AgentFace tone="tangerine" state="thinking" size={28} />
                </MessageAvatar>
                <MessageContent>
                  <ToolEventsTrace events={streamingTools} />
                  {streamingSegments.length > 0 ? (
                    <NodeSegmentsList
                      segments={streamingSegments}
                      fallbackContent=""
                    />
                  ) : (
                    <Bubble variant="cream" align="start">
                      <BubbleContent className="whitespace-pre-wrap">
                        <span className="inline-flex items-center gap-2 font-mono text-xs text-ink-dark">
                          <Spinner className="size-3.5" />
                          {activeNodeLabel
                            ? `Running ${activeNodeLabel}...`
                            : "Thinking..."}
                        </span>
                      </BubbleContent>
                    </Bubble>
                  )}
                </MessageContent>
              </Message>
            )}

            {displayedApproval && (
              <div className="rounded-card border-2 border-outline bg-lemon p-3.5 text-ink-dark shadow-hard-sm">
                <div className="flex items-center gap-2">
                  <AppIcon icon={CheckmarkBadge01Icon} className="size-4" />
                  <p className="font-heading text-sm font-extrabold">
                    {displayedApproval.label}
                  </p>
                </div>
                <p className="mt-1 text-xs font-medium">
                  {displayedApproval.prompt}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    type="button"
                    variant="mint"
                    size="sm"
                    disabled={isStreaming}
                    onClick={() => void handleApprovalDecision(true)}
                  >
                    Approve
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={isStreaming}
                    onClick={() => void handleApprovalDecision(false)}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            )}

            {rateLimitNotice && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-card border-2 border-outline bg-tangerine p-3 text-xs font-medium text-ink-dark shadow-hard-sm"
              >
                <AppIcon
                  icon={AlertCircleIcon}
                  className="mt-0.5 size-4 shrink-0"
                />
                <div className="flex flex-1 flex-col gap-1">
                  <span className="font-heading font-extrabold">
                    Run limit reached
                  </span>
                  <span>{rateLimitNotice}</span>
                </div>
              </div>
            )}

            {chatErrorNotice && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-card border-2 border-outline bg-destructive/20 p-3 text-xs font-medium text-foreground shadow-hard-sm"
              >
                <div className="flex min-w-0 items-start gap-2">
                  <AppIcon
                    icon={AlertCircleIcon}
                    className="mt-0.5 size-4 shrink-0 text-destructive"
                  />
                  <div className="min-w-0 space-y-1">
                    <p className="font-heading font-extrabold">
                      Could not complete request
                    </p>
                    <p className="break-words">{chatErrorNotice.message}</p>
                  </div>
                </div>
                {chatErrorNotice.retryable && chatErrorNotice.retryOpts && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={isStreaming}
                    onClick={() => {
                      const last = chatErrorNotice.retryOpts;
                      if (last) void executeStream(last);
                    }}
                    className="shrink-0"
                  >
                    <AppIcon icon={RefreshIcon} className="size-3" />
                    Retry
                  </Button>
                )}
              </div>
            )}
          </MessageGroup>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="border-t-[3px] border-outline bg-panel p-3"
      >
        <div className="flex items-end gap-2">
          <Textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={
              displayedApproval
                ? "Approve or reject above to continue..."
                : "Say hi to your agent..."
            }
            disabled={isStreaming || Boolean(displayedApproval)}
            className="min-h-11 resize-none text-sm"
          />
          {isStreaming && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => abortRef.current?.abort()}
            >
              Stop
            </Button>
          )}
          <Button
            type="submit"
            variant="tangerine"
            size="icon-lg"
            disabled={
              isStreaming || !input.trim() || Boolean(displayedApproval)
            }
            aria-label="Send message"
          >
            {isStreaming ? (
              <Spinner className="size-4" />
            ) : (
              <AppIcon icon={SentIcon} className="size-4" />
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
