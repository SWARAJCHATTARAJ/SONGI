"use client";

import { useEffect, useRef, useState } from "react";
import {
  Add01Icon,
  AlertCircleIcon,
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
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
  useCreateConversation,
  useDeleteConversation,
} from "@/modules/agents/hooks/use-agents";
import { agentQueryKeys } from "@/modules/agents/lib/query-keys";
import type { AgentDto, MessageDto } from "@/modules/agents/lib/serializers";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { streamAgentRun } from "@/modules/playground/lib/stream-client";
import type { ToolEvent } from "@/modules/workflows/lib/schema";
import { useQueryClient } from "@tanstack/react-query";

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
              className="h-5 -rotate-2 px-2 text-[10px]"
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

  const [selectedConversationId, setSelectedConversationId] = useState<
    string | undefined
  >(undefined);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [pendingUserMessage, setPendingUserMessage] = useState<string | null>(
    null
  );
  const [streamingContent, setStreamingContent] = useState("");
  const [streamingTools, setStreamingTools] = useState<ToolEvent[]>([]);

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

    if (faceResetTimerRef.current) {
      clearTimeout(faceResetTimerRef.current);
    }

    setInput("");
    setIsStreaming(true);
    setPendingUserMessage(prompt);
    setStreamingContent("");
    setStreamingTools([]);
    setRunVisualState({
      isRunActive: true,
      activeNodeId: null,
      runFaceState: "thinking",
    });

    let currentConvId = activeConversation?.id;
    let sawError = false;

    try {
      await streamAgentRun({
        agentId: agent.id,
        message: prompt,
        conversationId: currentConvId,
        onEvent: (event) => {
          if (event.type === "meta") {
            currentConvId = event.conversationId;
            setSelectedConversationId(event.conversationId);
          } else if (event.type === "token") {
            setStreamingContent((prev) => prev + event.delta);
          } else if (event.type === "tool_start") {
            setStreamingTools((prev) => [...prev, event.event]);
          } else if (event.type === "tool_end") {
            setStreamingTools((prev) =>
              prev.map((item) =>
                item.id === event.event.id ? event.event : item
              )
            );
          } else if (event.type === "error") {
            sawError = true;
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
      sawError = true;
      toast.add({
        title: "Chat error",
        description:
          error instanceof Error ? error.message : "Could not stream response.",
        type: "error",
      });
    } finally {
      setIsStreaming(false);
      setPendingUserMessage(null);
      setStreamingContent("");
      setStreamingTools([]);
      setRunVisualState({
        isRunActive: false,
        activeNodeId: null,
        runFaceState: sawError ? "error" : "done",
      });
      faceResetTimerRef.current = setTimeout(
        () => {
          setRunVisualState({ runFaceState: "idle" });
        },
        sawError ? 2500 : 1000
      );
      await queryClient.invalidateQueries({
        queryKey: agentQueryKeys.conversations(agent.id),
      });
    }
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
              <SelectValue placeholder="New conversation" />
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
                {agent.welcomeMessage || "Send a message to test your friend."}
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
                  <Bubble
                    variant={msg.role === "user" ? "default" : "cream"}
                    align={msg.role === "user" ? "end" : "start"}
                  >
                    <BubbleContent className="whitespace-pre-wrap">
                      {msg.content}
                    </BubbleContent>
                  </Bubble>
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
                  <Bubble variant="cream" align="start">
                    <BubbleContent className="whitespace-pre-wrap">
                      {streamingContent || (
                        <span className="inline-flex items-center gap-2 font-mono text-xs text-ink-dark">
                          <Spinner className="size-3.5" /> Thinking...
                        </span>
                      )}
                    </BubbleContent>
                  </Bubble>
                </MessageContent>
              </Message>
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
            placeholder="Say hi to your agent..."
            disabled={isStreaming}
            className="min-h-11 resize-none text-sm"
          />
          <Button
            type="submit"
            variant="tangerine"
            size="icon-lg"
            disabled={isStreaming || !input.trim()}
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
