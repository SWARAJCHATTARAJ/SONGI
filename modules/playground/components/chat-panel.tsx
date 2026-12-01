"use client";

import { useState } from "react";
import {
  Add01Icon,
  AlertCircleIcon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  SentIcon,
} from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  Message,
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
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { toast } from "@/components/ui/toast";
import {
  useAgentConversations,
  useCreateConversation,
  useDeleteConversation,
} from "@/modules/agents/hooks/use-agents";
import { agentQueryKeys } from "@/modules/agents/lib/query-keys";
import type { AgentDto, MessageDto } from "@/modules/agents/lib/serializers";
import { streamAgentRun } from "@/modules/playground/lib/stream-client";
import type { ToolEvent } from "@/modules/workflows/lib/schema";
import { useQueryClient } from "@tanstack/react-query";

function ToolEventsTrace({ events }: { events: ToolEvent[] }) {
  if (events.length === 0) return null;

  return (
    <Trace className="mb-1.5">
      {events.map((ev) => (
        <TraceCollapsible key={ev.id}>
          <TraceCollapsibleTrigger>
            <TraceLine
              status={
                ev.status === "running"
                  ? "running"
                  : ev.status === "error"
                    ? "error"
                    : undefined
              }
            >
              <TraceIcon>
                {ev.status === "running" ? (
                  <Spinner className="size-3.5" />
                ) : ev.status === "error" ? (
                  <AppIcon icon={AlertCircleIcon} className="size-3.5" />
                ) : (
                  <AppIcon
                    icon={CheckmarkCircle02Icon}
                    className="size-3.5 text-primary"
                  />
                )}
              </TraceIcon>
              <TraceTitle>{ev.toolName}</TraceTitle>
              {ev.durationMs !== undefined && (
                <TraceDescription>{ev.durationMs}ms</TraceDescription>
              )}
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            <div className="flex flex-col gap-1.5 text-xs">
              {ev.input !== undefined && (
                <div>
                  <span className="font-semibold text-foreground">Input: </span>
                  <code className="break-all font-mono text-[11px]">
                    {JSON.stringify(ev.input)}
                  </code>
                </div>
              )}
              {ev.output && (
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-[11px]">
                  {ev.output}
                </pre>
              )}
              {ev.error && (
                <p className="text-destructive">{ev.error}</p>
              )}
            </div>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      ))}
    </Trace>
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

  const activeConversation =
    conversations.find((c) => c.id === selectedConversationId) ??
    conversations[0];
  const messages: MessageDto[] = activeConversation?.messages ?? [];

  async function handleSend(text?: string) {
    const prompt = (text ?? input).trim();
    if (!prompt || isStreaming) return;

    if (hasUnsavedChanges) {
      toast.add({
        title: "Unsaved canvas changes",
        description: "Save the canvas first so the test chat uses your latest edits.",
        type: "warning",
      });
    }

    setInput("");
    setIsStreaming(true);
    setPendingUserMessage(prompt);
    setStreamingContent("");
    setStreamingTools([]);

    let currentConvId = activeConversation?.id;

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
            toast.add({
              title: "Agent run failed",
              description: event.error,
              type: "error",
            });
          } else if (event.type === "done") {
            setSelectedConversationId(event.conversationId);
          }
        },
      });
    } catch (error) {
      toast.add({
        title: "Chat error",
        description:
          error instanceof Error ? error.message : "Failed to stream response",
        type: "error",
      });
    } finally {
      setIsStreaming(false);
      setPendingUserMessage(null);
      setStreamingContent("");
      setStreamingTools([]);
      await queryClient.invalidateQueries({
        queryKey: agentQueryKeys.conversations(agent.id),
      });
    }
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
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

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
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
              variant="ghost"
              size="icon-sm"
              disabled={isStreaming || deleteConversation.isPending}
              onClick={async () => {
                await deleteConversation.mutateAsync(activeConversation.id);
                setSelectedConversationId(undefined);
              }}
              aria-label="Delete conversation"
            >
              <AppIcon
                icon={Delete02Icon}
                className="size-4 text-muted-foreground hover:text-destructive"
              />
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
            <div className="text-3xl">{agent.icon}</div>
            <div className="max-w-xs space-y-1">
              <p className="text-sm font-semibold">{agent.name}</p>
              <p className="text-xs text-muted-foreground">
                {agent.welcomeMessage || "Send a message to test your agent."}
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
                <MessageContent>
                  {msg.role === "assistant" && (
                    <ToolEventsTrace events={msg.toolEvents} />
                  )}
                  <Bubble
                    variant={msg.role === "user" ? "default" : "muted"}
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
                <MessageContent>
                  <ToolEventsTrace events={streamingTools} />
                  <Bubble variant="muted" align="start">
                    <BubbleContent className="whitespace-pre-wrap">
                      {streamingContent || (
                        <span className="inline-flex items-center gap-2 text-muted-foreground">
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
        className="border-t border-border p-3"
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
            placeholder="Message your agent..."
            disabled={isStreaming}
            className="min-h-10 resize-none text-sm"
          />
          <Button
            type="submit"
            size="icon"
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
