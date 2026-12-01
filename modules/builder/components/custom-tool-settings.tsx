"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { parseCustomToolConfig } from "@/modules/builder/lib/custom-tool";
import type { AgentToolRef } from "@/modules/workflows/lib/schema";

export function CustomToolSettings({
  toolRef,
  onChange,
}: {
  toolRef: AgentToolRef;
  onChange: (nextConfig: Record<string, unknown>) => void;
}) {
  const cfg = parseCustomToolConfig(toolRef.config);

  return (
    <div className="flex flex-col gap-2.5 rounded-control border-2 border-outline bg-card p-3">
      <p className="text-xs font-extrabold">Custom HTTP tool</p>
      <div className="flex flex-col gap-1">
        <Label className="text-[11px] font-medium">Tool name</Label>
        <Input
          value={cfg.name}
          onChange={(e) => onChange({ ...cfg, name: e.target.value })}
          placeholder="fetch_api"
          className="h-8 font-mono text-xs"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label className="text-[11px] font-medium">Description</Label>
        <Input
          value={cfg.description}
          onChange={(e) => onChange({ ...cfg, description: e.target.value })}
          placeholder="Describe when to call this endpoint"
          className="h-8 text-xs"
        />
      </div>
      <div className="grid grid-cols-[100px_1fr] gap-2">
        <div className="flex flex-col gap-1">
          <Label className="text-[11px] font-medium">Method</Label>
          <Select
            value={cfg.method}
            onValueChange={(val) => {
              if (val === "GET" || val === "POST") {
                onChange({ ...cfg, method: val });
              }
            }}
          >
            <SelectTrigger size="sm" className="w-full font-mono text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="GET">GET</SelectItem>
              <SelectItem value="POST">POST</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-[11px] font-medium">Endpoint URL</Label>
          <Input
            value={cfg.url}
            onChange={(e) => onChange({ ...cfg, url: e.target.value })}
            placeholder="https://api.example.com/data"
            className="h-8 font-mono text-xs"
          />
        </div>
      </div>
    </div>
  );
}
