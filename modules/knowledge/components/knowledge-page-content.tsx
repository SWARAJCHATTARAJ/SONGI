"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Add01Icon,
  AlertCircleIcon,
  BookOpen01Icon,
  Delete02Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  knowledgeQueryKeys,
  useCreateKnowledgeBase,
  useDeleteKbDocument,
  useDeleteKnowledgeBase,
  useKnowledgeBases,
  useKnowledgeConfigStatus,
} from "@/modules/knowledge/hooks/use-knowledge";

export function KnowledgePageContent() {
  const qc = useQueryClient();
  const kbQuery = useKnowledgeBases();
  const configQuery = useKnowledgeConfigStatus();
  const createKb = useCreateKnowledgeBase();
  const deleteKb = useDeleteKnowledgeBase();
  const deleteDoc = useDeleteKbDocument();

  const canUpload = Boolean(configQuery.data?.configured);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [uploadingKbId, setUploadingKbId] = useState<string | null>(null);

  async function handleCreateKb(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createKb.mutateAsync({ name, description });
      setName("");
      setDescription("");
      setCreateOpen(false);
      toast.add({ title: "Knowledge base created", type: "success" });
    } catch (error) {
      toast.add({
        title: "Could not create knowledge base",
        description: error instanceof Error ? error.message : "Error",
        type: "error",
      });
    }
  }

  async function handleFileUpload(kbId: string, file: File | null) {
    if (!file) return;
    setUploadingKbId(kbId);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/knowledge/${kbId}/documents`, {
        method: "POST",
        body: formData,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? `Upload failed (${res.status})`);
      }
      await qc.invalidateQueries({ queryKey: knowledgeQueryKeys.all });
      toast.add({
        title: "Document indexed",
        description: `${file.name} is ready for retrieval.`,
        type: "success",
      });
    } catch (error) {
      await qc.invalidateQueries({ queryKey: knowledgeQueryKeys.all });
      toast.add({
        title: "Upload failed",
        description: error instanceof Error ? error.message : "Could not index file.",
        type: "error",
      });
    } finally {
      setUploadingKbId(null);
    }
  }

  const bases = kbQuery.data ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">
            Knowledge bases
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload .txt, .md, or .pdf files to power semantic search in your workflows.
          </p>
        </div>

        <Button type="button" onClick={() => setCreateOpen(true)}>
          <AppIcon icon={Add01Icon} className="size-4" />
          New knowledge base
        </Button>
      </div>

      {configQuery.data && !configQuery.data.configured && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-card border-[3px] border-outline bg-lemon p-4 text-xs font-medium text-ink-dark shadow-hard-sm"
        >
          <AppIcon icon={AlertCircleIcon} className="mt-0.5 size-5 shrink-0" />
          <div className="space-y-1">
            <p className="font-heading text-sm font-extrabold">
              Knowledge embeddings setup required
            </p>
            {configQuery.data.dimensionMismatch ? (
              <p>
                Configured{" "}
                <code className="font-mono font-bold">
                  EMBEDDINGS_DIMENSIONS={configQuery.data.dimensions}
                </code>{" "}
                differs from the database{" "}
                <code className="font-mono font-bold">
                  vector({configQuery.data.columnDimensions})
                </code>{" "}
                column. Align the dimension or migrate the pgvector column
                before uploading.
              </p>
            ) : (
              <p>
                Document uploads are disabled until NVIDIA NIM embeddings are
                configured in <code className="font-mono font-bold">.env</code>:{" "}
                <code className="font-mono font-bold">
                  {configQuery.data.missing.join(", ")}
                </code>{" "}
                (and optional{" "}
                <code className="font-mono font-bold">
                  EMBEDDINGS_DIMENSIONS={configQuery.data.columnDimensions}
                </code>
                ).
              </p>
            )}
          </div>
        </div>
      )}

      {kbQuery.isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner className="size-6" />
        </div>
      ) : kbQuery.error ? (
        <Card>
          <CardContent className="p-6 text-sm text-destructive">
            {kbQuery.error.message}
          </CardContent>
        </Card>
      ) : bases.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-card border-2 border-outline bg-lemon text-ink-dark shadow-hard-sm">
              <AppIcon icon={BookOpen01Icon} className="size-6" />
            </div>
            <h2 className="font-heading text-lg font-extrabold">
              No knowledge bases yet
            </h2>
            <p className="max-w-md text-xs text-muted-foreground">
              Create a knowledge base and upload documents so Knowledge nodes and the search_knowledge tool can cite them.
            </p>
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <AppIcon icon={Add01Icon} className="size-4" />
              Create first knowledge base
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {bases.map((kb) => {
            const isUploading = uploadingKbId === kb.id;
            return (
              <Card key={kb.id}>
                <CardHeader className="border-b-2 border-outline pb-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-lg font-extrabold">
                        {kb.name}
                      </CardTitle>
                      {kb.description && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {kb.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-control border-2 border-outline bg-lemon px-3 text-xs font-extrabold text-ink-dark shadow-hard-sm transition-transform",
                          canUpload && !isUploading
                            ? "cursor-pointer hover:bg-lemon/90 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                            : "cursor-not-allowed opacity-50"
                        )}
                        title={
                          canUpload
                            ? "Upload .txt, .md, or .pdf"
                            : "Configure EMBEDDINGS_MODEL and NVIDIA_API_KEY in .env to enable uploads"
                        }
                      >
                        {isUploading ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <AppIcon icon={Upload01Icon} className="size-3.5" />
                        )}
                        {isUploading ? "Indexing..." : "Upload .txt / .md / .pdf"}
                        <input
                          type="file"
                          accept=".txt,.md,.pdf,text/plain,text/markdown,application/pdf"
                          disabled={isUploading || !canUpload}
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            e.target.value = "";
                            void handleFileUpload(kb.id, f);
                          }}
                        />
                      </label>

                      <Button
                        type="button"
                        size="xs"
                        variant="destructive"
                        disabled={deleteKb.isPending}
                        onClick={() => void deleteKb.mutateAsync(kb.id)}
                      >
                        <AppIcon icon={Delete02Icon} className="size-3" />
                        Delete
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4">
                  {kb.documents.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No documents uploaded yet.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {kb.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-control border-2 border-outline bg-background px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="truncate font-mono font-bold">
                              {doc.name}
                            </span>
                            <Badge
                              variant={
                                doc.status === "failed"
                                  ? "destructive"
                                  : doc.status === "processing"
                                    ? "lemon"
                                    : "mint"
                              }
                              className="text-[10px]"
                            >
                              {doc.status}
                            </Badge>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {doc.chunkCount} chunks ·{" "}
                              {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {doc.error && (
                              <span className="max-w-xs truncate text-[11px] text-destructive">
                                {doc.error}
                              </span>
                            )}
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              disabled={deleteDoc.isPending}
                              onClick={() => void deleteDoc.mutateAsync(doc.id)}
                              aria-label={`Delete ${doc.name}`}
                            >
                              <AppIcon icon={Delete02Icon} className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New knowledge base</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleCreateKb(e)}
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kb-name" className="text-xs font-extrabold">
                Name
              </Label>
              <Input
                id="kb-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Product docs"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kb-desc" className="text-xs font-extrabold">
                Description
              </Label>
              <Input
                id="kb-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional note"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createKb.isPending}>
                {createKb.isPending ? <Spinner className="size-4" /> : null}
                Create
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
