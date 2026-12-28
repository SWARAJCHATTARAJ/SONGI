"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MagicWand01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { generateAgentAction } from "@/modules/agents/actions/generate";
import { agentQueryKeys } from "@/modules/agents/lib/query-keys";

const EXAMPLES = [
  "Research a topic on the web, write a short brief, then fact-check it",
  "Route support messages to a billing expert or a technical expert",
  "Plan a weekend trip using the weather and a budget, and ask me to approve it",
];

export function DescribeAgent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState("");
  const [isPending, startTransition] = useTransition();

  function generate() {
    startTransition(async () => {
      const result = await generateAgentAction(prompt).catch(() => ({
        ok: false as const,
        error: "Could not reach the server. Try again.",
      }));
      if (!result.ok) {
        toast.add({
          title: "Could not build it",
          description: result.error,
          type: "error",
        });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: agentQueryKeys.list() });
      router.push(`/agents/${result.data.id}/builder`);
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        generate();
      }}
      className="flex flex-col gap-3 rounded-card border-[3px] border-outline bg-panel p-4 shadow-hard sm:p-5"
    >
      <label htmlFor="describe-agent" className="text-lg font-extrabold">
        Describe it, and Songi builds it
      </label>
      <Textarea
        id="describe-agent"
        rows={3}
        maxLength={1000}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        placeholder="What should your agents do?"
        disabled={isPending}
      />
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={isPending}
            onClick={() => setPrompt(example)}
            className="rounded-full border-2 border-outline bg-card px-3 py-1 text-left text-xs font-bold outline-none hover:bg-lemon hover:text-ink-dark focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            {example}
          </button>
        ))}
      </div>
      <Button
        type="submit"
        className="self-stretch sm:self-end"
        disabled={isPending || prompt.trim().length < 10}
      >
        {isPending ? (
          <Spinner className="size-4" />
        ) : (
          <AppIcon icon={MagicWand01Icon} className="size-4" />
        )}
        {isPending ? "Designing your workflow..." : "Generate workflow"}
      </Button>
    </form>
  );
}
