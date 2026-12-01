"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { GithubConfig } from "@/modules/workflows/lib/schema";

export function GithubSettings({
  value,
  onChange,
}: {
  value?: GithubConfig;
  onChange: (next: GithubConfig) => void;
}) {
  const current: GithubConfig = value ?? {
    owner: "",
    repo: "",
    defaultPrNumber: "",
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs font-semibold">GitHub Repository Defaults</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="gh-owner" className="text-[11px]">
            Owner
          </Label>
          <Input
            id="gh-owner"
            value={current.owner}
            onChange={(e) => onChange({ ...current, owner: e.target.value })}
            placeholder="vercel"
            className="h-8 text-xs"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="gh-repo" className="text-[11px]">
            Repo
          </Label>
          <Input
            id="gh-repo"
            value={current.repo}
            onChange={(e) => onChange({ ...current, repo: e.target.value })}
            placeholder="next.js"
            className="h-8 text-xs"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="gh-pr" className="text-[11px]">
          Default PR # (optional)
        </Label>
        <Input
          id="gh-pr"
          value={current.defaultPrNumber}
          onChange={(e) =>
            onChange({ ...current, defaultPrNumber: e.target.value })
          }
          placeholder="42"
          className="h-8 text-xs"
        />
      </div>
    </div>
  );
}
