import { describe, expect, it } from "vitest";
import { validateCanvasGraph } from "@/modules/runtime/lib/validate-graph";
import { autoLayout } from "../auto-layout";
import { buildCanvasFromSpec, parseWorkflowSpec } from "../generate-workflow";
import { emptyHistory, record, step } from "../history";

const agents = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    label: `Agent ${i + 1}`,
    instructions: "Do the work.",
    tools: ["web_search", "rm_rf"],
    keywords: `topic${i}`,
  }));

describe("generated workflows", () => {
  for (const mode of ["sequence", "router"] as const) {
    for (const requiresApproval of [false, true]) {
      for (const count of [1, 2, 4]) {
        it(`is valid: ${mode}, ${count} agents, approval ${requiresApproval}`, () => {
          const spec = parseWorkflowSpec(
            JSON.stringify({ name: "Team", mode, requiresApproval, agents: agents(count) })
          );
          const result = validateCanvasGraph(buildCanvasFromSpec(spec));
          expect(result.valid ? [] : result.errors).toEqual([]);
        });
      }
    }
  }

  it("reads fenced JSON and drops tools that are not allowed", () => {
    const spec = parseWorkflowSpec(
      "Sure!\n```json\n" + JSON.stringify({ name: "X", agents: agents(1) }) + "\n```"
    );
    expect(spec.agents[0].tools).toEqual(["web_search"]);
  });
});

describe("auto layout", () => {
  const node = (id: string, type = "agent") => ({ id, type, position: { x: 0, y: 0 } });

  it("orders columns along the path and survives loops", () => {
    const out = autoLayout(
      [node("s", "start"), node("a"), node("b"), node("e", "end")],
      [
        { source: "s", target: "a" },
        { source: "a", target: "b" },
        { source: "b", target: "a" },
        { source: "b", target: "e" },
      ]
    );
    expect(out.every((n) => Number.isFinite(n.position.x))).toBe(true);
    expect(out[0].position.x).toBe(0);
  });
});

describe("undo history", () => {
  it("merges quick edits of the same thing and can redo", () => {
    let h = emptyHistory<string>();
    h = record(h, "a", "type", 1000);
    h = record(h, "ab", "type", 1200);
    expect(h.past).toEqual(["a"]);
    const undone = step(h, "abc", "undo")!;
    expect(undone.value).toBe("a");
    expect(step(undone.history, "a", "redo")!.value).toBe("abc");
  });
});
