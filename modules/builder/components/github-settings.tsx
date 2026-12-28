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
    <div className="flex flex-col gap-2.5 rounded-control border-2 border-outline bg-card p-3">
      <p className="text-xs font-extrabold">GitHub repository defaults</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="gh-owner" className="text-[11px] font-medium">
            Owner
          </Label>
          <Input
            id="gh-owner"
            value={current.owner}
            onChange={(e) => onChange({ ...current, owner: e.target.value })}
            placeholder="vercel"
            className="h-8 font-mono text-xs"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="gh-repo" className="text-[11px] font-medium">
            Repo
          </Label>
          <Input
            id="gh-repo"
            value={current.repo}
            onChange={(e) => onChange({ ...current, repo: e.target.value })}
            placeholder="next.js"
            className="h-8 font-mono text-xs"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="gh-pr" className="text-[11px] font-medium">
          Default PR # (optional)
        </Label>
        <Input
          id="gh-pr"
          value={current.defaultPrNumber}
          onChange={(e) =>
            onChange({ ...current, defaultPrNumber: e.target.value })
          }
          placeholder="42"
          className="h-8 font-mono text-xs"
        />
      </div>
    </div>
  );
}
