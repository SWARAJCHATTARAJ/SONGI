"use client";

import { useState } from "react";
import {
  Add01Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  Edit02Icon,
  Key01Icon,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import {
  useCreateCredential,
  useCredentials,
  useDeleteCredential,
  useRenameCredential,
  useTestCredential,
} from "@/modules/credentials/hooks/use-credentials";
import type {
  CredentialPayload,
  CredentialType,
  MaskedCredentialDto,
} from "@/modules/credentials/lib/types";

const TYPE_LABELS: Record<CredentialType, string> = {
  api_key: "API key",
  bearer: "Bearer token",
  basic: "Basic auth",
  slack: "Slack",
  smtp: "Email (SMTP)",
  google_sheets: "Google Sheets",
};

export function CredentialsPageContent() {
  const credentialsQuery = useCredentials();
  const createCred = useCreateCredential();
  const renameCred = useRenameCredential();
  const deleteCred = useDeleteCredential();
  const testCred = useTestCredential();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<CredentialType>("api_key");

  // Type-specific fields (never pre-populated from server)
  const [secretValue, setSecretValue] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [slackMode, setSlackMode] = useState<"bot_token" | "webhook">(
    "bot_token"
  );
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [smtpFrom, setSmtpFrom] = useState("");

  const [renameTarget, setRenameTarget] = useState<MaskedCredentialDto | null>(
    null
  );
  const [renameDraft, setRenameDraft] = useState("");
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});

  function resetCreateForm() {
    setName("");
    setType("api_key");
    setSecretValue("");
    setUsername("");
    setPassword("");
    setSlackMode("bot_token");
    setSmtpHost("");
    setSmtpPort("587");
    setSmtpUser("");
    setSmtpPass("");
    setSmtpFrom("");
  }

  function buildPayload(): CredentialPayload {
    switch (type) {
      case "api_key":
        return { type: "api_key", apiKey: secretValue };
      case "bearer":
        return { type: "bearer", token: secretValue };
      case "basic":
        return { type: "basic", username, password };
      case "slack":
        return { type: "slack", mode: slackMode, secret: secretValue };
      case "smtp":
        return {
          type: "smtp",
          host: smtpHost,
          port: Number(smtpPort) || 587,
          user: smtpUser,
          pass: smtpPass,
          from: smtpFrom,
        };
      case "google_sheets":
        return { type: "google_sheets", accessToken: secretValue };
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createCred.mutateAsync({
        name,
        payload: buildPayload(),
      });
      toast.add({
        title: "Credential saved",
        description: "Encrypted at rest with AES-256-GCM.",
        type: "success",
      });
      resetCreateForm();
      setCreateOpen(false);
    } catch (error) {
      toast.add({
        title: "Could not save credential",
        description:
          error instanceof Error ? error.message : "Validation failed.",
        type: "error",
      });
    }
  }

  async function handleRename(e: React.FormEvent) {
    e.preventDefault();
    if (!renameTarget) return;
    try {
      await renameCred.mutateAsync({ id: renameTarget.id, name: renameDraft });
      setRenameTarget(null);
      toast.add({ title: "Credential renamed", type: "success" });
    } catch (error) {
      toast.add({
        title: "Rename failed",
        description:
          error instanceof Error ? error.message : "Could not rename.",
        type: "error",
      });
    }
  }

  async function handleTest(id: string) {
    try {
      const res = await testCred.mutateAsync(id);
      setTestResults((prev) => ({ ...prev, [id]: res }));
      toast.add({
        title: res.ok ? "Credential check passed" : "Credential check failed",
        description: res.message,
        type: res.ok ? "success" : "error",
      });
    } catch (error) {
      toast.add({
        title: "Test failed",
        description:
          error instanceof Error ? error.message : "Could not test credential.",
        type: "error",
      });
    }
  }

  async function handleDelete(cred: MaskedCredentialDto) {
    try {
      await deleteCred.mutateAsync(cred.id);
      toast.add({
        title: "Credential deleted",
        description: `${cred.name} removed.`,
        type: "success",
      });
    } catch (error) {
      toast.add({
        title: "Delete failed",
        description:
          error instanceof Error ? error.message : "Could not delete.",
        type: "error",
      });
    }
  }

  const credentials = credentialsQuery.data ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">
            Credentials
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Encrypted keys and tokens used by your agents and app nodes. Secrets
            are never revealed again after saving.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            resetCreateForm();
            setCreateOpen(true);
          }}
        >
          <AppIcon icon={Add01Icon} className="size-4" />
          New credential
        </Button>
      </div>

      {credentialsQuery.isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner className="size-6" />
        </div>
      ) : credentialsQuery.error ? (
        <Card>
          <CardContent className="p-6 text-sm text-destructive">
            {credentialsQuery.error.message}
          </CardContent>
        </Card>
      ) : credentials.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-card border-2 border-outline bg-lemon text-ink-dark shadow-hard-sm">
              <AppIcon icon={Key01Icon} className="size-6" />
            </div>
            <h2 className="font-heading text-lg font-extrabold">
              No credentials yet
            </h2>
            <p className="max-w-md text-xs text-muted-foreground">
              Save your Groq, NVIDIA NIM, OpenAI, Slack, SMTP, or Google Sheets
              credentials here so workflows stay secret-free.
            </p>
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <AppIcon icon={Add01Icon} className="size-4" />
              Add first credential
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {credentials.map((cred) => {
            const testResult = testResults[cred.id];
            return (
              <Card key={cred.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate text-base font-extrabold">
                        {cred.name}
                      </CardTitle>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        {cred.maskedHint}
                      </p>
                    </div>
                    <Badge variant="lemon" className="-rotate-2 shrink-0">
                      {TYPE_LABELS[cred.type] ?? cred.type}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {testResult && (
                    <div className="flex items-center gap-1.5 rounded-control border-2 border-outline bg-background px-2.5 py-1.5 text-xs">
                      <AppIcon
                        icon={CheckmarkCircle02Icon}
                        className={
                          testResult.ok
                            ? "size-4 shrink-0 text-mint"
                            : "size-4 shrink-0 text-destructive"
                        }
                      />
                      <span className="truncate">{testResult.message}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={testCred.isPending}
                      onClick={() => void handleTest(cred.id)}
                    >
                      Test
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setRenameTarget(cred);
                        setRenameDraft(cred.name);
                      }}
                    >
                      <AppIcon icon={Edit02Icon} className="size-3" />
                      Rename
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="destructive"
                      disabled={deleteCred.isPending}
                      onClick={() => void handleDelete(cred)}
                    >
                      <AppIcon icon={Delete02Icon} className="size-3" />
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New encrypted credential</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cred-name" className="text-xs font-extrabold">
                Name
              </Label>
              <Input
                id="cred-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. My Groq key"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-xs font-extrabold">Type</Label>
              <Select
                value={type}
                onValueChange={(val) => {
                  if (val && val in TYPE_LABELS) {
                    setType(val as CredentialType);
                  }
                }}
              >
                <SelectTrigger className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TYPE_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {(type === "api_key" ||
              type === "bearer" ||
              type === "google_sheets") && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cred-secret" className="text-xs font-extrabold">
                  {type === "api_key"
                    ? "API key"
                    : type === "bearer"
                      ? "Bearer token"
                      : "Google OAuth access token"}
                </Label>
                <Input
                  id="cred-secret"
                  type="password"
                  value={secretValue}
                  onChange={(e) => setSecretValue(e.target.value)}
                  required
                  autoComplete="off"
                />
              </div>
            )}

            {type === "basic" && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="cred-user" className="text-xs font-extrabold">
                    Username
                  </Label>
                  <Input
                    id="cred-user"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="cred-pass" className="text-xs font-extrabold">
                    Password
                  </Label>
                  <Input
                    id="cred-pass"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="off"
                  />
                </div>
              </div>
            )}

            {type === "slack" && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs font-extrabold">Slack mode</Label>
                  <Select
                    value={slackMode}
                    onValueChange={(val) => {
                      if (val === "bot_token" || val === "webhook") {
                        setSlackMode(val);
                      }
                    }}
                  >
                    <SelectTrigger className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bot_token">Bot token (xoxb-...)</SelectItem>
                      <SelectItem value="webhook">Incoming webhook URL</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="cred-slack" className="text-xs font-extrabold">
                    {slackMode === "webhook" ? "Webhook URL" : "Bot token"}
                  </Label>
                  <Input
                    id="cred-slack"
                    type="password"
                    value={secretValue}
                    onChange={(e) => setSecretValue(e.target.value)}
                    required
                    autoComplete="off"
                  />
                </div>
              </>
            )}

            {type === "smtp" && (
              <div className="flex flex-col gap-2.5">
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2 flex flex-col gap-1">
                    <Label htmlFor="smtp-host" className="text-xs font-extrabold">
                      SMTP host
                    </Label>
                    <Input
                      id="smtp-host"
                      value={smtpHost}
                      onChange={(e) => setSmtpHost(e.target.value)}
                      placeholder="smtp.gmail.com"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="smtp-port" className="text-xs font-extrabold">
                      Port
                    </Label>
                    <Input
                      id="smtp-port"
                      type="number"
                      value={smtpPort}
                      onChange={(e) => setSmtpPort(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="smtp-user" className="text-xs font-extrabold">
                      Username
                    </Label>
                    <Input
                      id="smtp-user"
                      value={smtpUser}
                      onChange={(e) => setSmtpUser(e.target.value)}
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="smtp-pass" className="text-xs font-extrabold">
                      App password
                    </Label>
                    <Input
                      id="smtp-pass"
                      type="password"
                      value={smtpPass}
                      onChange={(e) => setSmtpPass(e.target.value)}
                      required
                      autoComplete="off"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="smtp-from" className="text-xs font-extrabold">
                    From email
                  </Label>
                  <Input
                    id="smtp-from"
                    type="email"
                    value={smtpFrom}
                    onChange={(e) => setSmtpFrom(e.target.value)}
                    placeholder="noreply@example.com"
                    required
                  />
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createCred.isPending}>
                {createCred.isPending ? <Spinner className="size-4" /> : null}
                Save encrypted
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename credential</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleRename(e)}
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rename-cred" className="text-xs font-extrabold">
                New name
              </Label>
              <Input
                id="rename-cred"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={renameCred.isPending}>
                {renameCred.isPending ? <Spinner className="size-4" /> : null}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
