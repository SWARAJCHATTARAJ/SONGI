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
  const [icon, setIcon] = useState("face");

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
        icon: icon.trim() || "face",
      });
      toast.add({ title: "Agent created", type: "success" });
      router.push(`/agents/${created.id}/builder`);
    } catch (error) {
      toast.add({
        title: "Could not create agent",
        description:
          error instanceof Error ? error.message : "Could not create agent.",
        type: "error",
      });
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-7 px-4 py-8 sm:px-6">
      <div className="flex items-center gap-3">
        <Link
          href="/agents"
          className="inline-flex size-9 items-center justify-center rounded-control border-2 border-outline bg-panel shadow-hard-sm transition-transform hover:bg-lemon hover:text-ink-dark focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
          aria-label="Back to agents"
        >
          <AppIcon icon={ArrowLeft01Icon} className="size-4" />
        </Link>
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">New agent</h1>
          <p className="text-sm text-muted-foreground">
            Pick a starter template or start with a blank canvas.
          </p>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-extrabold tracking-tight text-foreground">
          Starter templates
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
        className="flex flex-col gap-4 rounded-card border-[3px] border-outline bg-panel p-5 shadow-hard"
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="agent-name" className="text-xs font-extrabold">
            Name
          </Label>
          <Input
            id="agent-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Research buddy"
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="agent-desc" className="text-xs font-extrabold">
            Description
          </Label>
          <Textarea
            id="agent-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What should this friend help with?"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-1">
          <Link
            href="/agents"
            className="inline-flex h-9 items-center justify-center rounded-control border-2 border-outline bg-card px-4 text-xs font-extrabold shadow-hard-sm transition-transform hover:bg-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
          >
            Cancel
          </Link>
          <Button
            type="submit"
            disabled={createAgent.isPending || !name.trim()}
          >
            {createAgent.isPending ? <Spinner className="size-4" /> : null}
            Create & open builder
          </Button>
        </div>
      </form>
    </div>
  );
}
