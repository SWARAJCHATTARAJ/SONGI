"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { TemplateCard } from "@/modules/agents/components/template-card";
import { useCreateAgent } from "@/modules/agents/hooks/use-agents";
import { templates } from "@/modules/agents/lib/templates";

export function NewAgentPageContent() {
  const router = useRouter();
  const createAgent = useCreateAgent();

  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null
  );
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("🤖");

  function handleSelectTemplate(templateId: string) {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    setSelectedTemplateId(tpl.id);
    setName(tpl.name);
    setDescription(tpl.description);
    setIcon(tpl.icon);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await createAgent.mutateAsync({
        templateId: selectedTemplateId ?? undefined,
        name: name.trim(),
        description: description.trim(),
        icon: icon.trim() || "🤖",
      });
      toast.add({ title: "Agent created", type: "success" });
      router.push(`/agents/${created.id}/builder`);
    } catch (error) {
      toast.add({
        title: "Failed to create agent",
        description:
          error instanceof Error ? error.message : "Could not create agent.",
        type: "error",
      });
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <div className="flex items-center gap-3">
        <Link
          href="/agents"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-border hover:bg-muted"
          aria-label="Back to agents"
        >
          <AppIcon icon={ArrowLeft01Icon} className="size-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">New Agent</h1>
          <p className="text-sm text-muted-foreground">
            Pick a starter template or configure a blank agent.
          </p>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          Templates (optional)
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => (
            <TemplateCard
              key={tpl.id}
              template={tpl}
              selected={selectedTemplateId === tpl.id}
              onSelect={() => handleSelectTemplate(tpl.id)}
            />
          ))}
        </div>
      </section>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5"
      >
        <div className="grid grid-cols-[80px_1fr] gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="agent-icon" className="text-xs">
              Icon
            </Label>
            <Input
              id="agent-icon"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              maxLength={8}
              className="text-center text-lg"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="agent-name" className="text-xs">
              Name
            </Label>
            <Input
              id="agent-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Research Agent"
              required
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="agent-desc" className="text-xs">
            Description
          </Label>
          <Textarea
            id="agent-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does this agent help with?"
          />
        </div>

        <div className="flex justify-end gap-2">
          <Link
            href="/agents"
            className="inline-flex h-8 items-center justify-center rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted"
          >
            Cancel
          </Link>
          <Button
            type="submit"
            disabled={createAgent.isPending || !name.trim()}
          >
            {createAgent.isPending ? <Spinner className="size-4" /> : null}
            Create & Open Builder
          </Button>
        </div>
      </form>
    </div>
  );
}
