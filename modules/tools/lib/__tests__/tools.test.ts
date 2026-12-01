import { describe, expect, it } from "vitest";
import {
  createCalculatorTool,
  evaluateArithmetic,
} from "@/modules/tools/lib/calculator";
import { createCustomHttpTool } from "@/modules/tools/lib/custom-http";
import { createReadWebpageTool } from "@/modules/tools/lib/read-webpage";

describe("tools with bad input", () => {
  it("calculator rejects invalid expressions and division by zero cleanly", async () => {
    expect(() => evaluateArithmetic("1 / 0")).toThrow(/division by zero/i);
    expect(() => evaluateArithmetic("process.exit(1)")).toThrow(/unsupported/i);

    const calc = createCalculatorTool();
    const res = await calc.invoke({ expression: "10 / (5 - 5)" });
    expect(String(res)).toContain("Calculator error:");
  });

  it("read_webpage returns clean error string for blocked SSRF URLs", async () => {
    const reader = createReadWebpageTool();
    const res = await reader.invoke({ url: "http://127.0.0.1:8080/secret" });
    expect(String(res)).toContain("Read webpage error:");
    expect(String(res)).toContain("blocked");
  });

  it("custom_http returns clean error string for blocked SSRF URLs", async () => {
    const httpTool = createCustomHttpTool({
      name: "bad_http",
      description: "Test",
      url: "http://169.254.169.254/latest/meta-data/",
      method: "GET",
      headers: {},
      timeoutMs: 3000,
    });
    const res = await httpTool.invoke({});
    expect(String(res)).toContain("Custom HTTP error:");
    expect(String(res)).toContain("blocked");
  });
});
