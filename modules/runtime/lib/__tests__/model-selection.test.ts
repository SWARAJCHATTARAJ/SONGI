import { describe, expect, it } from "vitest";
import { pickDefaultModel, pickSmallModel, type ListedModel } from "../list-models";
import { classifyLlmError } from "../llm-errors";

const listed = (...ids: string[]): ListedModel[] =>
  ids.map((id) => ({ id, label: id, provider: "groq", verified: true }));

describe("automatic model selection", () => {
  const models = listed(
    "allam-2-7b",
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b"
  );

  it("does not depend on the order the provider returns", () => {
    for (const list of [models, [...models].reverse()]) {
      expect(pickDefaultModel(list)).toBe("openai/gpt-oss-120b");
      expect(pickSmallModel(list)).toBe("openai/gpt-oss-20b");
    }
  });

  it("skips models that cannot call tools", () => {
    const list = listed("allam-2-7b", "vendor/other-8b");
    expect(pickDefaultModel(list)).toBe("vendor/other-8b");
    expect(pickSmallModel(list)).toBe("vendor/other-8b");
  });

  it("explains a tool calling rejection in plain words", () => {
    const error = new Error('400 {"error":{"message":"`tool calling` is not supported with this model"}}');
    expect(classifyLlmError(error).userMessage).toContain("can't call tools");
  });
});
